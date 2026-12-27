#!/usr/bin/env node
// Opens a browser game, plays a few inputs and measures its frames.
//
// Run it from a project that has Playwright installed:
//   node frame-probe.mjs http://localhost:5173 --click "#play" --hold KeyW --seconds 10
//
//   --click <selector>   click this first, such as the Play button. Can be repeated.
//   --hold <key>         keep this key down while measuring. Can be repeated.
//   --seconds <n>        how long to measure (default 10)
//   --warmup <n>         seconds to wait before measuring (default 3)
//   --phone              a 390x844 touch screen instead of 1280x720
//   --headed             a visible window that uses the real graphics card
//   --shot <file.png>    save a picture at the end
//   --json               print the result as JSON
//
// Without --headed the browser may draw in software, which is far slower than a real
// device. Use those numbers only to compare before and after on the same machine.
import { realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

/** Summary of a list of frame times in milliseconds. */
export function summarize(frames) {
  if (!frames.length) return null;
  const sorted = [...frames].sort((a, b) => a - b);
  const at = (p) => sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];
  const total = frames.reduce((a, b) => a + b, 0), round = (n) => Math.round(n * 10) / 10;
  return {
    frames: frames.length,
    averageFps: round((1000 * frames.length) / total),
    medianMs: round(at(0.5)), p95Ms: round(at(0.95)), p99Ms: round(at(0.99)), worstMs: round(sorted.at(-1)),
    // A frame that takes twice the median is one a player can feel as a stutter.
    stutters: frames.filter((f) => f > Math.max(2 * at(0.5), 25)).length,
  };
}

async function main() {
  const { values: o, positionals: [url] } = parseArgs({
    allowPositionals: true,
    options: {
      click: { type: "string", multiple: true, default: [] }, hold: { type: "string", multiple: true, default: [] },
      seconds: { type: "string", default: "10" }, warmup: { type: "string", default: "3" }, shot: { type: "string" },
      phone: { type: "boolean", default: false }, headed: { type: "boolean", default: false }, json: { type: "boolean", default: false },
    },
  });
  if (!url) { console.error("Give the address of the game, such as http://localhost:5173"); process.exit(2); }
  let chromium;
  // Look in the project, because this script lives in the plugin's own folder.
  const require = createRequire(join(process.cwd(), "noop.js"));
  for (const name of ["playwright", "@playwright/test"]) try { ({ chromium } = require(name)); break; } catch { /* try the next */ }
  if (!chromium) { console.error("Playwright is not installed here. Run: npm install --save-dev playwright && npx playwright install chromium"); process.exit(2); }

  const browser = await chromium.launch({ headless: !o.headed });
  try {
    const page = await browser.newPage(o.phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    await page.goto(url, { waitUntil: "load" });
    for (const selector of o.click) await page.locator(selector).first().click({ timeout: 15000 });
    await page.waitForTimeout(Number(o.warmup) * 1000);
    const heap = () => page.evaluate(() => performance.memory?.usedJSHeapSize ?? null);
    const before = await heap();
    for (const key of o.hold) await page.keyboard.down(key);
    const frames = await page.evaluate((ms) => new Promise((done) => {
      const out = []; let last, end;
      const tick = (t) => { if (last === undefined) end = t + ms; else out.push(t - last); last = t; if (t < end) requestAnimationFrame(tick); else done(out); };
      requestAnimationFrame(tick);
    }), Number(o.seconds) * 1000);
    for (const key of o.hold) await page.keyboard.up(key);
    const after = await heap();
    const gpu = await page.evaluate(() => {
      const gl = document.createElement("canvas").getContext("webgl2"), ext = gl?.getExtension("WEBGL_debug_renderer_info");
      return gl ? gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : "no WebGL 2";
    });
    if (o.shot) await page.screenshot({ path: o.shot });
    const result = { url, ...summarize(frames), heapGrowthMb: before === null ? null : Math.round((after - before) / 104857.6) / 10, softwareRendering: /swiftshader|llvmpipe|software/i.test(gpu), gpu, errors: [...new Set(errors)] };
    if (o.json) console.log(JSON.stringify(result, null, 2));
    else {
      console.log(`${result.averageFps} frames a second on average. Frame time: median ${result.medianMs} ms, 95% under ${result.p95Ms} ms, 99% under ${result.p99Ms} ms, worst ${result.worstMs} ms.`);
      console.log(`${result.stutters} stutters in ${result.frames} frames. Memory changed by ${result.heapGrowthMb ?? "?"} MB.`);
      console.log(`Drawn by: ${gpu}${result.softwareRendering ? " (software: only compare with runs on this machine)" : ""}`);
      console.log(result.errors.length ? `${result.errors.length} errors on the page:\n${result.errors.slice(0, 10).map((e) => `- ${e}`).join("\n")}` : "No errors on the page.");
    }
    process.exitCode = result.errors.length ? 1 : 0;
  } finally { await browser.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) main().catch((e) => { console.error(e.message); process.exit(2); });
