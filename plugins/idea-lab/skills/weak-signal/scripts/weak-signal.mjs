#!/usr/bin/env node
// A small proxy that behaves like a phone with a bad connection.
// Its special trick: the server gets the request and does the work, but the answer is lost.
// That is what happens in a lift, and it is how one tap becomes two payments.
//
//   node weak-signal.mjs http://localhost:3000
//   then open http://localhost:8899 and use the app
//
//   --port <n>        port of the proxy (default 8899)
//   --lose <list>     which matching requests lose their answer: "1" (default), "1,3", "all" or "none"
//   --drop <list>     which matching requests never reach the server (default "none")
//   --match <regex>   which requests count, tested on "METHOD /path" (default: every POST, PUT, PATCH, DELETE)
//   --delay <ms>      wait this long before every answer (default 0)
//   --allow-remote    allow a server that is not on this machine. Never use this on a live system
import { realpathSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

/** "1,3" → n => n is 1 or 3 */
export function picker(list) {
  if (list === "all") return () => true;
  if (list === "none") return () => false;
  const numbers = list.split(",").map(Number);
  if (!numbers.every((n) => Number.isInteger(n) && n > 0)) throw new Error(`"${list}" should be "all", "none" or numbers such as 1,3`);
  return (n) => numbers.includes(n);
}

export const isLocal = (host) => /^(localhost|127(\.\d{1,3}){3}|\[::1\]|.+\.localhost)$/i.test(host);

export function createProxy(target, { lose = "1", drop = "none", match = "^(POST|PUT|PATCH|DELETE) ", delay = 0, log = () => {} } = {}) {
  const to = new URL(target), client = to.protocol === "https:" ? https : http;
  const loses = picker(lose), drops = picker(drop), counts = new RegExp(match);
  let seen = 0;
  const options = (req) => ({ protocol: to.protocol, hostname: to.hostname.replace(/^\[|\]$/g, ""), port: to.port, method: req.method, path: req.url, headers: { ...req.headers, host: to.host } });

  const server = http.createServer((req, res) => {
    const name = `${req.method} ${req.url}`, n = counts.test(name) ? ++seen : 0;
    const label = n ? `#${n} ${name.split("?")[0]}` : "";
    if (n && drops(n)) { log(`${label}  never reached the server`); req.resume(); req.on("end", () => req.socket.destroy()); return; }
    const up = client.request(options(req), (answer) => {
      setTimeout(() => {
        if (n && loses(n)) {
          // Read the answer to its end, so the server really finished. Then hang up.
          answer.resume();
          answer.on("end", () => { log(`${label}  server answered ${answer.statusCode}, answer lost`); res.socket?.destroy(); });
          return;
        }
        if (n) log(`${label}  ${answer.statusCode}`);
        const headers = { ...answer.headers, connection: "close" }; // a new connection each time, so browsers don't quietly retry
        if (headers.location?.startsWith(to.origin)) headers.location = headers.location.slice(to.origin.length) || "/";
        res.writeHead(answer.statusCode, headers);
        answer.pipe(res);
      }, delay);
    });
    up.on("error", (e) => { log(`${name}  ${e.message}`); if (!res.headersSent) res.writeHead(502); res.end("The server behind weak-signal did not answer."); });
    req.pipe(up);
  });
  // Live reload and realtime connections pass through untouched.
  server.on("upgrade", (req, socket, head) => {
    const up = client.request(options(req));
    const close = () => { socket.destroy(); up.destroy(); };
    up.on("upgrade", (answer, upstream, first) => {
      const raw = answer.rawHeaders, lines = [];
      for (let i = 0; i < raw.length; i += 2) lines.push(`${raw[i]}: ${raw[i + 1]}`);
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${lines.join("\r\n")}\r\n\r\n`);
      if (first.length) socket.write(first);
      if (head.length) upstream.write(head);
      upstream.pipe(socket).pipe(upstream);
      upstream.on("error", close); upstream.on("close", close);
    });
    up.on("response", close); up.on("error", close); socket.on("error", close); socket.on("close", () => up.destroy());
    up.end();
  });
  return server;
}

function main() {
  const { values: o, positionals: [target] } = parseArgs({
    allowPositionals: true,
    options: { port: { type: "string", default: "8899" }, lose: { type: "string", default: "1" }, drop: { type: "string", default: "none" }, match: { type: "string" }, delay: { type: "string", default: "0" }, "allow-remote": { type: "boolean", default: false } },
  });
  if (!target) throw new Error("Give the address of your app or API, such as http://localhost:3000");
  if (!isLocal(new URL(target).hostname) && !o["allow-remote"]) throw new Error("That server is not on this machine. Losing answers creates duplicate data, so use a local or test copy.");
  const server = createProxy(target, { lose: o.lose, drop: o.drop, delay: Number(o.delay), ...(o.match ? { match: o.match } : {}), log: console.log });
  server.on("error", (e) => { console.error(e.message); process.exit(2); });
  server.listen(Number(o.port), "127.0.0.1", () => console.log(`Weak signal at http://localhost:${o.port} in front of ${target}. Losing: ${o.lose}. Dropping: ${o.drop}.`));
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try { main(); } catch (e) { console.error(e.message); process.exit(2); }
}
