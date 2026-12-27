import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import http from "node:http";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { badFile, parseCommand, secretsIn, secretsInDiff } from "../plugins/code-quality/scripts/commit-guard.mjs";
import { summarize } from "../plugins/browser-game-dev/skills/game-performance/scripts/frame-probe.mjs";
import { analyze } from "../plugins/idea-lab/skills/code-detective/scripts/hotspots.mjs";
import { createProxy, isLocal, picker } from "../plugins/idea-lab/skills/weak-signal/scripts/weak-signal.mjs";
import { checkFiles, checkReadme, links } from "../plugins/repo-showcase/skills/showcase-readme/scripts/check-repo.mjs";
import { isolate, latinDigits, parseAmount, searchKey, whatsappNumber } from "../plugins/web-app-builder/skills/multilingual-ui/scripts/text.mjs";
import { checkMigrations, statements } from "../plugins/web-app-builder/skills/supabase-safety/scripts/check-migrations.mjs";

const GUARD = fileURLToPath(new URL("../plugins/code-quality/scripts/commit-guard.mjs", import.meta.url));
// Built in pieces, so this file never contains anything that looks like a real key.
const FAKE_AWS = "AKIA" + "ABCDEFGHIJKLMNOP";
const jwt = (role) => ["eyJhbGciOiJIUzI1NiJ9", Buffer.from(JSON.stringify({ role })).toString("base64url"), "c2ln"].join(".");

const folders = [];
after(() => folders.forEach((f) => rmSync(f, { recursive: true, force: true })));
function repo(files, staged = []) {
  const dir = mkdtempSync(join(tmpdir(), "guard-")); folders.push(dir);
  execFileSync("git", ["init", "-q", dir]);
  for (const [name, body] of Object.entries(files)) { mkdirSync(dirname(join(dir, name)), { recursive: true }); writeFileSync(join(dir, name), body); }
  if (staged.length) execFileSync("git", ["-C", dir, "add", "-f", ...staged]);
  return dir;
}
function guard(command, cwd) {
  const r = spawnSync("node", [GUARD], { input: JSON.stringify({ cwd, tool_input: { command } }), encoding: "utf8" });
  assert.equal(r.status, 0);
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput : null;
}

test("guard: stops a staged environment file and a staged key, without printing the key", () => {
  const dir = repo({ ".env": "A=1", "config.js": `const k = "${FAKE_AWS}"` }, [".env", "config.js"]);
  const out = guard('git commit -m "add config"', dir);
  assert.equal(out.permissionDecision, "deny");
  assert.match(out.permissionDecisionReason, /\.env: is an environment file/);
  assert.match(out.permissionDecisionReason, /config\.js: contains an AWS access key/);
  assert.ok(!out.permissionDecisionReason.includes(FAKE_AWS));
});
test("guard: allows a clean commit, and ignores other commands", () => {
  const dir = repo({ "a.js": "1", ".env": "A=1", ".gitignore": ".env\n" }, ["a.js", ".gitignore"]);
  assert.equal(guard("git commit -m ok", dir), null);
  assert.equal(guard("git add . && git commit -m ok", dir), null); // .env is ignored by git
  assert.equal(guard("ls", dir), null);
  assert.equal(guard('echo "git commit"', repo({ ".env": "A" }, [".env"])), null);
});
test("guard: sees files that the same command is about to add", () => {
  const dir = repo({ "a.js": `x="${FAKE_AWS}"` });
  assert.equal(guard("git commit -m x", dir), null); // nothing is staged yet
  assert.equal(guard("git add -A && git commit -m x", dir).permissionDecision, "deny");
});
test("guard: works from a subfolder and through cd and git -C", () => {
  const dir = repo({ ".env": "A=1", "src/a.js": "1" }, [".env"]);
  for (const [command, cwd] of [["git commit -m x", join(dir, "src")], [`cd "${dir}" && git commit -m x`, tmpdir()], [`git -C ${dir} commit -m x`, tmpdir()]])
    assert.equal(guard(command, cwd)?.permissionDecision, "deny", command);
});
test("guard: lets the command through when it cannot check", () => {
  const dir = mkdtempSync(join(tmpdir(), "plain-")); folders.push(dir);
  assert.equal(guard("git commit -m x", dir), null);
  assert.equal(spawnSync("node", [GUARD], { input: "not json", encoding: "utf8" }).status, 0);
});
test("guard: knows file names, keys and commands", () => {
  for (const f of [".env", "app/.env.local", "x/__pycache__/a.pyc", "node_modules/a/b.js", "release.keystore", "id_rsa", ".DS_Store"]) assert.ok(badFile(f), f);
  for (const f of [".env.example", "src/env.ts", "keys.ts", "docs/id_rsa.md"]) assert.equal(badFile(f), null, f);
  assert.deepEqual(secretsIn(jwt("service_role")), ["a Supabase service role key"]);
  assert.deepEqual(secretsIn(jwt("anon")), []);
  assert.deepEqual(secretsIn(`${FAKE_AWS} // commit-guard: allow`), []);
  assert.deepEqual(secretsInDiff(`diff --git a.js a.js\n--- a.js\n+++ a.js\n@@ -1 +1 @@\n-${FAKE_AWS}\n+clean`), []); // removing a key is fine
  assert.equal(parseCommand("git commit --amend --no-edit").all, false);
  assert.equal(parseCommand("git commit -am x").all, true);
  assert.equal(parseCommand("git log --grep commit").commits, false);
});

test("amounts: decimal comma, Arabic digits and thousands", () => {
  const cases = { "10,5": 1050, "10.5": 1050, "٥٠": 5000, "۱۲٫۵": 1250, "1,234": 123400, "1,234.50": 123450, "1.234,50": 123450, "١٬٢٣٤٫٥٠": 123450, "₪ 99.90": 9990, "0": 0, "1,234,567": 123456700, "7.": 700 };
  for (const [typed, minor] of Object.entries(cases)) assert.equal(parseAmount(typed), minor, typed);
  for (const bad of ["", " ", "abc", "-5", "1.234", "1,2,3", "10,555.1.2", "5.123", "12,34.5", "99999999999999", "1e5", ",5"]) assert.equal(parseAmount(bad), null, bad);
});
test("search: finds names across spellings", () => {
  for (const [a, b] of [["أحمد", "احمد"], ["فاطمة", "فاطمه"], ["مُحَمَّد", "محمد"], ["ليلى", "ليلي"], ["שָׁלוֹם", "שלומ"], ["José", "jose"], ["٠٥٠", "050"], ["  Rizeq   A ", "rizeq a"], ["Алёна", "алена"]]) assert.equal(searchKey(a), searchKey(b), a);
  assert.notEqual(searchKey("احمد"), searchKey("حمد"));
  assert.equal(latinDigits("٠١٢٣٤٥٦٧٨٩۰۹"), "012345678909");
  assert.equal(isolate("a@b.co").length, 8);
});
test("phones: every common way to write an Israeli mobile number", () => {
  for (const n of ["050-123-4567", "0501234567", "501234567", "+972 (0)50 123 4567", "+972501234567", "00972501234567", "٠٥٠١٢٣٤٥٦٧", "972501234567"]) assert.equal(whatsappNumber(n), "972501234567", n);
  assert.equal(whatsappNumber("+44 7700 900123"), "447700900123");
  for (const n of ["", "123", "050123456789"]) assert.equal(whatsappNumber(n), null, n);
});

const run = (...sql) => checkMigrations(sql.map((s, i) => ({ name: `${i + 1}.sql`, sql: s })));
test("migrations: a table needs row level security, also when a later file adds it", () => {
  assert.match(run("create table notes(id int);")[0].message, /public\.notes has no row level security/);
  assert.deepEqual(run("create table notes(id int);", 'alter table public."notes" enable row level security;'), []);
  assert.deepEqual(run("create table private.notes(id int);"), []);
  assert.equal(run("-- create table a(id int);\n/* create table b(id int); */").length, 0);
});
test("migrations: security definer needs a fixed search_path and a closed door", () => {
  const open = run("create function f() returns int language sql security definer as $$ select 1; $$;");
  assert.deepEqual(open.map((f) => f.level), ["FAIL", "WARN"]);
  assert.deepEqual(run("create function f() returns int language sql security definer set search_path = '' as $$ select 1 $$;", "revoke execute on function f() from public, anon;"), []);
  assert.deepEqual(run("create function f() returns trigger language plpgsql security definer set search_path = '' as $x$ begin return new; end $x$;"), []);
});
test("migrations: open policies, slow policies and money", () => {
  const t = "create table n(id int); alter table n enable row level security;";
  assert.equal(run(t, 'create policy "p" on n for update using (true);')[0].level, "FAIL");
  assert.equal(run(t, 'create policy "p" on n for select using (true);')[0].level, "WARN");
  assert.match(run(t, 'create policy "p" on n for select using (auth.uid() = id);')[0].message, /once per query/);
  assert.deepEqual(run(t, 'create policy "p" on n for select using ((select auth.uid()) = id);'), []);
  assert.match(run("create table o(price float, at timestamptz); alter table o enable row level security;")[0].message, /stores money as float/);
  assert.match(run("create table o(at timestamp); alter table o enable row level security;")[0].message, /without a time zone/);
});
test("migrations: line numbers point at the statement", () => {
  assert.deepEqual(statements("select 1;\n\n-- note\ncreate table a(id int);").map((s) => s.line), [1, 4]);
  assert.equal(statements("select ';' ; select $$ a; b $$;").length, 2);
});

test("readme: finds broken links, missing descriptions and a missing introduction", () => {
  const messages = (md) => checkReadme(md, (p) => p === "docs/ok.png").map((f) => f.message).join("\n");
  const good = "# App\n\nA booking app for barbers, with reminders and an owner view.\n\n![Booking page](docs/ok.png)\n\n## Run it\n\n`npm start`\n";
  assert.equal(messages(good), "");
  assert.match(messages(good.replace("ok.png", "gone.png")), /gone\.png, which does not exist/);
  assert.match(messages(good.replace("Booking page", "")), /no description/);
  assert.match(messages(good.replace("Booking page", "3")), /described only as "3"/);
  assert.match(messages("# App\n\n## Run it\n"), /does not say what the project is/);
  assert.equal(messages(good + "```md\n![x](nope.png)\n```\n"), "");
  assert.deepEqual(links("[![Demo](a.png)](https://x.co)").map((l) => l.target), ["https://x.co", "a.png"]);
});
test("repo: finds junk and a missing license", () => {
  const out = checkFiles(["README.md", "a/__pycache__/x.pyc", ".env", ".env.example", ".gitignore"]).map((f) => f.message).join("\n");
  assert.match(out, /Python build output/); assert.match(out, /environment file/); assert.match(out, /No license/);
  assert.deepEqual(checkFiles(["README.md", "LICENSE", ".gitignore", ".env.example"]), []);
});

test("frames: summary of frame times", () => {
  const s = summarize([...Array(99).fill(16), 100]);
  assert.equal(s.medianMs, 16); assert.equal(s.p99Ms, 16); assert.equal(s.worstMs, 100); assert.equal(s.stutters, 1);
  assert.equal(summarize([]), null);
});

const listen = (server) => new Promise((done) => server.listen(0, "127.0.0.1", () => done(`http://127.0.0.1:${server.address().port}`)));
async function behindProxy(options, use) {
  const saved = [];
  const app = http.createServer((req, res) => {
    let body = ""; req.on("data", (c) => (body += c));
    req.on("end", () => { if (req.method === "POST") saved.push(body); if (req.url === "/old") return res.writeHead(302, { location: `http://${req.headers.host}/new` }).end(); res.end("ok"); });
  });
  const origin = await listen(app), proxy = createProxy(origin, options);
  const post = (body) => fetch(url + "/pay", { method: "POST", body }).then((r) => r.status, () => "lost");
  const url = await listen(proxy);
  try { await use({ url, post, saved }); } finally { for (const s of [proxy, app]) { s.closeAllConnections(); s.close(); } }
}
test("weak signal: the server saves although the answer is lost, so a second tap saves twice", () =>
  behindProxy({}, async ({ url, post, saved }) => {
    assert.equal(await (await fetch(url)).text(), "ok"); // reading is not disturbed
    assert.equal(await post("100"), "lost"); assert.deepEqual(saved, ["100"]);
    assert.equal(await post("100"), 200); assert.deepEqual(saved, ["100", "100"]);
  }));
test("weak signal: a dropped request never arrives, and only matching requests count", () =>
  behindProxy({ lose: "none", drop: "1", match: "^POST /pay" }, async ({ url, post, saved }) => {
    assert.equal((await fetch(url + "/other", { method: "POST", body: "x" })).status, 200);
    assert.equal(await post("100"), "lost"); assert.deepEqual(saved, ["x"]);
    assert.equal(await post("100"), 200); assert.deepEqual(saved, ["x", "100"]);
  }));
test("weak signal: waits, keeps redirects inside the proxy, and knows local addresses", async () => {
  await behindProxy({ delay: 120 }, async ({ url }) => {
    const start = Date.now(), r = await fetch(url + "/old", { redirect: "manual" });
    assert.ok(Date.now() - start >= 110); assert.equal(r.headers.get("location"), "/new");
  });
  assert.ok(picker("1,3")(3) && !picker("1,3")(2)); assert.throws(() => picker("two"));
  for (const h of ["localhost", "127.0.0.1", "[::1]", "app.localhost"]) assert.ok(isLocal(h), h);
  for (const h of ["example.com", "localhost.evil.com", "127.example.com"]) assert.ok(!isLocal(h), h);
});

test("detective: counts changes, fixes and files that move together", () => {
  const c = (subject, ...files) => ({ subject, files });
  const r = analyze([c("Add pay", "pay.js", "tax.js"), c("Fix rounding", "pay.js", "tax.js"), c("fixed again", "pay.js", "tax.js", "package-lock.json"), c("Prefix names", "pay.js"), c("Remove", "gone.js")], new Set(["pay.js", "tax.js", "package-lock.json"]));
  assert.deepEqual(r.changing[0], { file: "pay.js", changes: 4, fixes: 2 });
  assert.deepEqual(r.changing.map((f) => f.file), ["pay.js", "tax.js"]);
  assert.deepEqual(r.together, [{ a: "pay.js", b: "tax.js", times: 3, share: 1 }]);
});
