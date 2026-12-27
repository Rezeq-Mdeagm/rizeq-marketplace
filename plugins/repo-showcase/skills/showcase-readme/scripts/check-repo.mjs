#!/usr/bin/env node
// Checks what a visitor notices first in a repository: the README, the license and stray files.
// Usage: node check-repo.mjs [folder, default the current one]
// Exit code 1 when there is at least one FAIL.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const JUNK = [
  [/(^|\/)node_modules\//, "installed packages"],
  [/(^|\/)__pycache__\/|\.pyc$/, "Python build output"],
  [/(^|\/)\.vs\/|(^|\/)obj\/(Debug|Release)\//, "Visual Studio build output"],
  [/(^|\/)(\.DS_Store|Thumbs\.db)$/, "operating system files"],
  [/(^|\/)\.env(\.(?!example$|sample$|template$)[^/]+)?$/, "an environment file, which may hold secrets"],
];

/** Markdown without code, where a link would only be an example. */
const prose = (md) => md.replace(/^(```|~~~)[\s\S]*?^\1/gm, "").replace(/`[^`\n]*`/g, "").replace(/<!--[\s\S]*?-->/g, "");

/** Every link and image in the README: { target, alt, image }. */
export function links(md) {
  const text = prose(md), out = [];
  for (const m of text.matchAll(/(!?)\[((?:[^[\]]|\[[^\]]*\])*)\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^)]*["'])?\s*\)/g)) {
    out.push({ image: m[1] === "!", alt: m[2], target: m[3] });
    if (m[1] !== "!") out.push(...links(m[2])); // an image inside a link
  }
  for (const m of text.matchAll(/<img\b[^>]*>/gi)) {
    const attr = (name) => m[0].match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, "i"))?.[1];
    out.push({ image: true, alt: attr("alt") ?? "", target: attr("src") ?? "" });
  }
  return out;
}

export function checkReadme(md, exists) {
  const found = [], add = (level, message) => found.push({ level, message });
  const text = prose(md);
  if (!/^#\s+\S/m.test(text) && !/<h1\b/i.test(text)) add("FAIL", "README has no title.");
  const intro = (text.split(/^#\s+.*$/m)[1] ?? text).split(/^#{1,6}\s/m)[0].replace(/!?\[[^\]]*\]\([^)]*\)|<[^>]+>|[*_|]/g, " ").trim();
  if (intro.split(/\s+/).filter(Boolean).length < 8) add("FAIL", "README does not say what the project is before its first section.");
  if (!/^#{1,6}\s.*\b(run|install|installation|set\s?up|setup|getting started|quick ?start|usage|build)\b/im.test(text) && !/^\s*(?:\$ )?(?:npm (?:start|run|install|ci)|pnpm |yarn |pip3? install|python3? |docker |cargo run|go run|dotnet |make\b|gcc |\.\/)/m.test(md)) add("WARN", "README has no section on how to run the project.");
  const all = links(md);
  if (!all.some((l) => l.image)) add("WARN", "README has no picture of the project.");
  for (const l of all) {
    if (l.image && !l.alt.trim()) add("WARN", `Image ${l.target} has no description for people who can't see it.`);
    else if (l.image && /^(\d+|image|img|screenshot|untitled)$/i.test(l.alt.trim())) add("WARN", `Image ${l.target} is described only as "${l.alt.trim()}".`);
    if (!l.target || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(l.target)) continue;
    let path = l.target.split(/[?#]/)[0];
    try { path = decodeURIComponent(path); } catch { /* keep it as written */ }
    if (path && !exists(path)) add("FAIL", `README links to ${l.target}, which does not exist.`);
  }
  const left = text.match(/\b(lorem ipsum|TODO|TBD|coming soon|your-username|YOUR_USERNAME)\b/);
  if (left) add("WARN", `README still says "${left[0]}".`);
  return found;
}

export function checkFiles(files, size = () => 0) {
  const found = [];
  for (const [rx, what] of JUNK) {
    const hit = files.filter((f) => rx.test(f));
    if (hit.length) found.push({ level: "FAIL", message: `${hit.length} tracked file${hit.length > 1 ? "s are" : " is"} ${what}, such as ${hit[0]}.` });
  }
  const top = files.filter((f) => !f.includes("/"));
  if (!top.some((f) => /^(licen[sc]e|copying)(\.|$)/i.test(f))) found.push({ level: "WARN", message: "No license, so others may not legally reuse the code." });
  if (!files.some((f) => basename(f) === ".gitignore")) found.push({ level: "WARN", message: "No .gitignore." });
  for (const f of files) { const mb = size(f) / 1048576; if (mb > 25) found.push({ level: "WARN", message: `${f} is ${Math.round(mb)} MB. Consider a release download instead.` }); }
  return found;
}

function main() {
  const root = resolve(process.argv[2] ?? ".");
  let files;
  try { files = execFileSync("git", ["-C", root, "ls-files", "-z"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] }).split("\0").filter(Boolean); }
  catch { console.error(`${root} is not a git repository`); process.exit(2); }
  const size = (f) => { try { return statSync(join(root, f)).size; } catch { return 0; } };
  const found = checkFiles(files, size);
  const readme = files.find((f) => /^(\.github\/|docs\/)?readme(\.md|\.markdown)?$/i.test(f));
  if (!readme) found.unshift({ level: "FAIL", message: "No README." });
  else {
    const base = join(root, dirname(readme));
    found.unshift(...checkReadme(readFileSync(join(root, readme), "utf8"), (p) => existsSync(p.startsWith("/") ? join(root, p) : join(base, p))));
  }
  found.sort((a, b) => a.level.localeCompare(b.level));
  for (const f of found) console.log(`${f.level}  ${f.message}`);
  const fails = found.filter((f) => f.level === "FAIL").length;
  console.log(`${basename(root)}: ${fails} to fix, ${found.length - fails} to look at.`);
  process.exit(fails ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
