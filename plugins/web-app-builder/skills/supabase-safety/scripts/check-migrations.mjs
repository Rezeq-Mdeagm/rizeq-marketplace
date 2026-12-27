#!/usr/bin/env node
// Reads Supabase migrations in order and reports common access and money mistakes.
// Usage: node check-migrations.mjs [folder, default supabase/migrations]
// Exit code 1 when there is at least one FAIL. It reads text, so it can miss rules
// created by dynamic SQL. It does not replace testing with a real signed-in user.
import { readFileSync, readdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** Splits SQL into statements. Respects comments, quotes and $$ bodies. */
export function statements(sql) {
  const out = [];
  let text = "", line = 1, start = 1, i = 0;
  const take = (n) => { const s = sql.slice(i, i + n); line += s.split("\n").length - 1; i += n; return s; };
  while (i < sql.length) {
    const rest = sql.slice(i, i + 80);
    if (rest.startsWith("--")) { const end = sql.indexOf("\n", i); take((end < 0 ? sql.length : end) - i); continue; }
    if (rest.startsWith("/*")) { const end = sql.indexOf("*/", i); take((end < 0 ? sql.length : end + 2) - i); text += " "; continue; }
    const tag = rest.match(/^\$([A-Za-z_]\w*)?\$/)?.[0];
    if (tag) { const end = sql.indexOf(tag, i + tag.length); text += take((end < 0 ? sql.length : end + tag.length) - i); continue; }
    if (sql[i] === "'" || sql[i] === '"') { const end = sql.indexOf(sql[i], i + 1); text += take((end < 0 ? sql.length : end + 1) - i); continue; }
    if (sql[i] === ";") { take(1); if (text.trim()) out.push({ text: text.trim(), line: start }); text = ""; continue; }
    if (!text.trim() && /\S/.test(sql[i])) { text = ""; start = line; }
    text += take(1);
  }
  if (text.trim()) out.push({ text: text.trim(), line: start });
  return out;
}

const NAME = String.raw`((?:"[^"]+"|\w+)(?:\.(?:"[^"]+"|\w+))?)`;
const clean = (name) => { const n = name.replaceAll('"', "").toLowerCase(); return n.includes(".") ? n : `public.${n}`; };
const outsideBody = (s) => s.replace(/\$(\w*)\$[\s\S]*?\$\1\$/g, "$$body$$");

/** files: [{ name, sql }] in the order they run. Returns [{ level, where, message }]. */
export function checkMigrations(files) {
  const tables = new Map(), secured = new Set(), functions = new Map(), revoked = new Set(), found = [];
  const add = (level, where, message) => found.push({ level, where, message });

  for (const { name, sql } of files) for (const s of statements(sql)) {
    const where = `${name}:${s.line}`, head = outsideBody(s.text);
    let m;
    if ((m = head.match(new RegExp(String.raw`^create\s+(?:unlogged\s+)?table\s+(?:if\s+not\s+exists\s+)?${NAME}`, "i")))) {
      const table = clean(m[1]);
      if (!tables.has(table)) tables.set(table, where);
      const money = head.match(/\b(\w*(?:price|amount|total|balance|cost|fee)\w*)\s+(real|float\d?|double\s+precision)\b/i);
      if (money) add("FAIL", where, `${table}.${money[1]} stores money as ${money[2].toLowerCase()}. Use integer minor units or numeric.`);
      const time = head.match(/\b(\w+)\s+timestamp\b(?!\s*(?:\(\d\)\s*)?with\s+time)/i);
      if (time) add("WARN", where, `${table}.${time[1]} is a timestamp without a time zone. Use timestamptz.`);
    } else if ((m = head.match(new RegExp(String.raw`^drop\s+table\s+(?:if\s+exists\s+)?${NAME}`, "i")))) {
      tables.delete(clean(m[1]));
    } else if ((m = head.match(new RegExp(String.raw`^alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?${NAME}\s+(enable|disable)\s+row\s+level\s+security`, "i")))) {
      if (m[2].toLowerCase() === "enable") secured.add(clean(m[1])); else secured.delete(clean(m[1]));
    } else if ((m = head.match(new RegExp(String.raw`^create\s+(?:or\s+replace\s+)?function\s+${NAME}`, "i")))) {
      const fn = clean(m[1]), definer = /\bsecurity\s+definer\b/i.test(head);
      // A later version of the same function replaces the earlier one.
      functions.set(fn, { where, definer, path: /\bset\s+search_path\b/i.test(head), trigger: /\breturns\s+(?:event_)?trigger\b/i.test(head) });
    } else if ((m = head.match(new RegExp(String.raw`^alter\s+function\s+${NAME}[\s\S]*\bset\s+search_path\b`, "i")))) {
      const f = functions.get(clean(m[1])); if (f) f.path = true;
    } else if ((m = head.match(/^drop\s+function\s+(?:if\s+exists\s+)?([\s\S]+)/i))) {
      const fn = m[1].match(new RegExp(`^${NAME}`)); if (fn) functions.delete(clean(fn[1]));
    } else if (/^revoke\b[\s\S]*\bon\s+all\s+functions\b/i.test(head) || /^alter\s+default\s+privileges\b[\s\S]*\brevoke\b[\s\S]*\bfunctions\b/i.test(head)) {
      revoked.add("*");
    } else if ((m = head.match(/^revoke\b[\s\S]*?\bon\s+function\s+([\s\S]+?)\s+from\b/i))) {
      for (const f of m[1].replace(/\([^)]*\)/g, "").split(",")) revoked.add(clean(f.trim()));
    } else if ((m = head.match(new RegExp(String.raw`^create\s+policy\s+("[^"]+"|\w+)\s+on\s+${NAME}`, "i")))) {
      const policy = `Policy ${m[1]} on ${clean(m[2])}`;
      const action = head.match(/\bfor\s+(select|insert|update|delete|all)\b/i)?.[1].toLowerCase() ?? "all";
      const onlyServer = /\bto\s+service_role\b/i.test(head);
      if (!onlyServer && /\b(?:using|with\s+check)\s*\(\s*true\s*\)/i.test(head))
        add(action === "select" ? "WARN" : "FAIL", where, `${policy} lets everyone it applies to ${action === "select" ? "read every row" : `${action === "all" ? "change" : action} any row`}.`);
      if (/\bauth\.(uid|jwt|role)\s*\(\s*\)/i.test(head.replace(/\(\s*select\s+auth\.\w+\s*\(\s*\)[^()]*\)/gi, "")))
        add("WARN", where, `${policy} calls auth.uid() for every row. Write (select auth.uid()) so it runs once per query.`);
    }
  }
  for (const [table, where] of tables)
    if (table.startsWith("public.") && !secured.has(table)) add("FAIL", where, `${table} has no row level security, so the public key can reach it.`);
  for (const [fn, f] of functions) if (f.definer) {
    if (!f.path) add("FAIL", f.where, `${fn} is security definer without a fixed search_path. Add: set search_path = ''`);
    if (fn.startsWith("public.") && !f.trigger && !revoked.has(fn) && !revoked.has("*"))
      add("WARN", f.where, `${fn} is security definer and anyone can call it. Revoke execute from public and anon, or check the caller inside.`);
  }
  return found.sort((a, b) => a.level.localeCompare(b.level) || a.where.localeCompare(b.where, "en", { numeric: true }));
}

function main() {
  const dir = process.argv[2] ?? "supabase/migrations";
  let names;
  try { names = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort(); }
  catch { console.error(`No folder at ${dir}`); process.exit(2); }
  if (!names.length) { console.error(`No .sql files in ${dir}`); process.exit(2); }
  const found = checkMigrations(names.map((name) => ({ name, sql: readFileSync(join(dir, name), "utf8") })));
  for (const f of found) console.log(`${f.level}  ${f.where}  ${f.message}`);
  const fails = found.filter((f) => f.level === "FAIL").length;
  console.log(`${names.length} migrations checked: ${fails} to fix, ${found.length - fails} to look at.`);
  process.exit(fails ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main();
