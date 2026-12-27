#!/usr/bin/env node
// PreToolUse hook. Stops a `git commit` that would include secrets or build junk.
// It names the file and the kind of problem, never the secret itself.
// If the guard cannot run (no git, odd input), it lets the command through.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const ALLOW = "commit-guard: allow";

const SECRETS = [
  ["an AWS access key", /\bAKIA[0-9A-Z]{16}\b/],
  ["a GitHub token", /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})/],
  ["an Anthropic API key", /\bsk-ant-[A-Za-z0-9_-]{20,}/],
  ["a Stripe live key", /\b[sr]k_live_[A-Za-z0-9]{16,}/],
  ["a Slack token", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ["a Supabase secret key", /\bsb_secret_[A-Za-z0-9_-]{16,}/],
  ["a Meta or WhatsApp access token", /\bEAA[A-Za-z0-9]{60,}/],
  ["a private key", /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/],
];
const JWT = /\beyJ[A-Za-z0-9_-]+\.(eyJ[A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+/g;

/** What is wrong with committing a file of this name, or null. */
export function badFile(path) {
  const name = basename(path);
  if (/^\.env(\..+)?$/.test(name) && !/\.(example|sample|template)$/.test(name)) return "an environment file";
  if (/\.(pem|p12|pfx|jks|keystore)$/i.test(name) || /^id_(rsa|ed25519|ecdsa)$/.test(name)) return "a key file";
  if (/(^|\/)(node_modules|__pycache__)\//.test(path) || /\.pyc$/.test(name)) return "build output or installed packages";
  if (name === ".DS_Store" || name === "Thumbs.db") return "an operating system file";
  return null;
}

/** The kinds of secret found in one line of text. */
export function secretsIn(line) {
  if (line.includes(ALLOW)) return [];
  const found = SECRETS.filter(([, rx]) => rx.test(line)).map(([kind]) => kind);
  for (const [, payload] of line.matchAll(JWT)) {
    try {
      // Supabase's public "anon" key is also a JWT, and is fine to publish.
      if (JSON.parse(Buffer.from(payload, "base64url").toString()).role === "service_role") found.push("a Supabase service role key");
    } catch { /* not a readable token */ }
  }
  return found;
}

/** Secrets in the added lines of a unified diff, as "file: kind". */
export function secretsInDiff(diff) {
  const out = new Set();
  let file = "";
  let inHunk = false;
  for (const line of diff.split("\n")) {
    if (line.startsWith("diff --git ")) inHunk = false;
    else if (!inHunk && line.startsWith("+++ ")) file = line.slice(4).replace(/^b\//, "").replace(/\t$/, "");
    else if (line.startsWith("@@")) inHunk = true;
    else if (inHunk && line.startsWith("+")) for (const kind of secretsIn(line)) out.add(`${file}: contains ${kind}`);
  }
  return [...out];
}

/** Reads the parts of a shell command that matter here. */
export function parseCommand(command) {
  // Ignore quoted text, so a message that mentions "git commit" is not a commit.
  const bare = command.replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, '""');
  const git = String.raw`\bgit(?:\s+-[Cc]\s+\S+|\s+--?[\w-]+=\S+)*\s+`;
  const commit = bare.match(new RegExp(git + String.raw`commit\b([^;&|\n]*)`));
  if (!commit) return { commits: false };
  const adds = new RegExp(git + String.raw`add\b`).test(bare);
  const all = /\s(--all\b|-(?!-)[a-zA-Z]*a)/.test(commit[1]);
  const dir = command.match(/\bgit\s+-C\s+("[^"]+"|'[^']+'|\S+)/) ?? command.match(/^\s*cd\s+("[^"]+"|'[^']+'|[^\s;&]+)/);
  return { commits: true, adds, all, dir: dir ? dir[1].replace(/^["']|["']$/g, "") : null };
}

export function check(command, cwd) {
  const parsed = parseCommand(command);
  if (!parsed.commits) return [];
  const start = parsed.dir ? resolve(cwd, parsed.dir) : cwd;
  const run = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  const root = run(start, "rev-parse", "--show-toplevel").trim();
  const git = (...args) => run(root, ...args);
  const list = (...args) => git(...args, "-z").split("\0").filter(Boolean);
  const diffOptions = ["-U0", "--no-color", "--no-ext-diff", "--no-prefix"];

  const files = new Set(list("diff", "--cached", "--name-only", "--diff-filter=d"));
  let problems = secretsInDiff(git("diff", "--cached", ...diffOptions));

  // `git add … && git commit` and `git commit -a` stage files after this check, so look at those too.
  if (parsed.adds || parsed.all) {
    for (const f of list("diff", "--name-only", "--diff-filter=d")) files.add(f);
    problems = problems.concat(secretsInDiff(git("diff", ...diffOptions)));
  }
  if (parsed.adds) {
    for (const f of list("ls-files", "--others", "--exclude-standard")) {
      files.add(f);
      const path = join(root, f);
      if (!existsSync(path) || !statSync(path).isFile() || statSync(path).size > 1024 * 1024) continue;
      for (const line of readFileSync(path, "utf8").split("\n")) for (const kind of secretsIn(line)) problems.push(`${f}: contains ${kind}`);
    }
  }
  for (const f of files) { const why = badFile(f); if (why) problems.push(`${f}: is ${why}`); }
  return [...new Set(problems)];
}

function main() {
  let problems = [];
  try {
    const input = JSON.parse(readFileSync(0, "utf8"));
    problems = check(input.tool_input?.command ?? "", input.cwd ?? process.cwd());
  } catch { return; }
  if (!problems.length) return;
  const shown = problems.slice(0, 10).map((p) => `- ${p}`).join("\n");
  const more = problems.length > 10 ? `\n- and ${problems.length - 10} more` : "";
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason:
        `commit-guard stopped this commit:\n${shown}${more}\n` +
        "Unstage these files and add them to .gitignore, or move the secret to an environment variable. " +
        "If a real secret was ever pushed, it must be replaced, not only deleted. " +
        `For a fake value in a test, ask the user before adding "${ALLOW}" to that line.`,
    },
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
