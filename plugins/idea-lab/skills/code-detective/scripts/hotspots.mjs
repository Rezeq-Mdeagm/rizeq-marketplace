#!/usr/bin/env node
// Finds where a project keeps changing, where it keeps breaking, and which files move together.
// Usage: node hotspots.mjs [folder] [--since "1 year ago"] [--top 10]
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

const FIX = /\b(fix(es|ed)?|bug|hotfix|revert(s|ed)?|regression|broken|crash(es|ed)?)\b/i;
const SKIP = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|deno\.lock|poetry\.lock|node_modules\/|dist\/|vendor\/)|\.(png|jpe?g|webp|gif|svg|ico|glb|gltf|bin|wasm|mp3|ogg|ttf|woff2?|min\.js|map)$/i;

/** commits: [{ subject, files }]. tracked: a Set of files that still exist. */
export function analyze(commits, tracked, top = 10) {
  const files = new Map(), pairs = new Map();
  for (const { subject, files: all } of commits) {
    const changed = [...new Set(all)].filter((f) => tracked.has(f) && !SKIP.test(f)).sort(), fix = FIX.test(subject);
    for (const f of changed) { const x = files.get(f) ?? { file: f, changes: 0, fixes: 0 }; x.changes++; if (fix) x.fixes++; files.set(f, x); }
    if (changed.length > 25) continue; // a mass edit says nothing about which files belong together
    for (let i = 0; i < changed.length; i++) for (let j = i + 1; j < changed.length; j++) { const k = `${changed[i]}\0${changed[j]}`; pairs.set(k, (pairs.get(k) ?? 0) + 1); }
  }
  const list = [...files.values()], by = (...keys) => (a, b) => { for (const k of keys) if (a[k] !== b[k]) return b[k] - a[k]; return a.file.localeCompare(b.file); };
  return {
    changing: [...list].sort(by("changes", "fixes")).slice(0, top),
    breaking: list.filter((f) => f.fixes > 1).sort(by("fixes", "changes")).slice(0, top),
    together: [...pairs].map(([k, times]) => {
      const [a, b] = k.split("\0");
      return { a, b, times, share: times / Math.min(files.get(a).changes, files.get(b).changes) };
    }).filter((p) => p.times >= 3 && p.share >= 0.6).sort((x, y) => y.times - x.times || y.share - x.share || x.a.localeCompare(y.a)).slice(0, top),
  };
}

function main() {
  const { values: o, positionals: [dir = "."] } = parseArgs({ allowPositionals: true, options: { since: { type: "string" }, top: { type: "string", default: "10" } } });
  const git = (...args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", maxBuffer: 512 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] });
  let log;
  try { log = git("log", "--no-merges", "--name-only", "-z", "--relative", "--format=%x01%s", ...(o.since ? [`--since=${o.since}`] : [])); }
  catch { console.error(`${dir} is not a git repository with commits`); process.exit(2); }
  const commits = log.split("\x01").slice(1).map((c) => { const [subject, ...files] = c.split("\0"); return { subject, files: files.map((f) => f.replace(/^\n/, "")).filter(Boolean) }; });
  const r = analyze(commits, new Set(git("ls-files", "-z").split("\0")), Number(o.top));
  console.log(`${commits.length} commits read.${git("rev-parse", "--is-shallow-repository").trim() === "true" ? " This is a shallow clone, so most of the history is missing. Run: git fetch --unshallow" : ""}`);
  if (commits.length < 20) console.log("With so few commits, take these numbers lightly.");
  const show = (title, rows, line) => { console.log(`\n${title}`); console.log(rows.length ? rows.map((x) => `  ${line(x)}`).join("\n") : "  nothing stands out"); };
  show("Changes most often", r.changing, (f) => `${String(f.changes).padStart(4)}  ${f.file}`);
  show("Fixed most often", r.breaking, (f) => `${String(f.fixes).padStart(4)}  ${f.file} (of ${f.changes} changes)`);
  show("Changes together", r.together, (p) => `${String(p.times).padStart(4)}  ${p.a} + ${p.b} (${Math.round(p.share * 100)}%)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
