// Load-time measurement with a slow connection and a slow phone (not part of the app, not part of the automatic tests).
//   node tests/perf-load.js
// Serves the repo under /nclex-prep/ with gzip (like GitHub Pages) over a simulated Slow 3G connection (400 kbit/s, 400 ms), then in a fresh
// browser profile with a 4x slower CPU:
//   - cold first visit: bytes over the wire and time until Home is shown, until every question is loaded, and until all is saved for offline use;
//   - second visit (everything cached): time until Home is shown, with the same throttling.
// The Google Fonts stylesheet is not counted (it loads without blocking and the sandbox has no internet).
const http = require("http"), fs = require("fs"), path = require("path"), zlib = require("zlib");
const { chromium } = require("playwright");
const root = path.join(__dirname, "..");
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".png": "image/png" };
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const arr = n => JSON.parse(sw.match(new RegExp("const " + n + " = (\\[[\\s\\S]*?\\]);"))[1].replace(/,\s*\]/, "]"));
const SHELL = arr("SHELL"), DATA = arr("DATA"), VIZ = sw.includes("const VIZ =") ? arr("VIZ") : [];

const sizes = {}; // raw and gzip size of every cached file
[...SHELL.filter(f => f !== "./"), ...DATA, ...VIZ].forEach(f => { const b = fs.readFileSync(path.join(root, f)); sizes[f] = { raw: b.length, gz: /\.png$/.test(f) ? b.length : zlib.gzipSync(b, { level: 6 }).length }; });
const sum = (files, k) => files.reduce((a, f) => a + (sizes[f] ? sizes[f][k] : 0), 0);

// The slow connection is simulated by the server itself (so the service worker's requests are slowed down too, which the browser's own network
// throttling would not do): 400 ms before each response starts, and one shared 400 kbit/s pipe (50 KB/s) for everything sent.
const RATE = 400 * 1000 / 8, LATENCY = 400;
let busyUntil = 0, sent = 0;
function slowSend(res, status, headers, buf) {
  setTimeout(() => {
    res.writeHead(status, Object.assign({ "Content-Length": buf.length }, headers));
    const CH = 4096; let off = 0;
    const next = () => {
      if (off >= buf.length) return res.end();
      const chunk = buf.slice(off, off + CH); off += chunk.length;
      const t = Math.max(Date.now(), busyUntil) + chunk.length / RATE * 1000; busyUntil = t;
      setTimeout(() => { sent += chunk.length; res.write(chunk); next(); }, Math.max(0, t - Date.now()));
    };
    next();
  }, LATENCY);
}
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (!p.startsWith("/nclex-prep/")) { res.writeHead(404); return res.end(); }
  p = path.join(root, p.slice(12) || "index.html");
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  const body = fs.readFileSync(p), type = TYPES[path.extname(p)] || "application/octet-stream", etag = '"' + require("crypto").createHash("sha1").update(body).digest("hex").slice(0, 16) + '"';
  const cache = { "ETag": etag, "Cache-Control": "max-age=600" }; // like GitHub Pages: a validator and 10 minutes
  if (req.headers["if-none-match"] === etag) return setTimeout(() => { res.writeHead(304, cache); res.end(); }, LATENCY); // revalidation: no body
  if (/\.(html|css|js|json)$/.test(p)) slowSend(res, 200, Object.assign({ "Content-Type": type, "Content-Encoding": "gzip" }, cache), zlib.gzipSync(body, { level: 6 }));
  else slowSend(res, 200, Object.assign({ "Content-Type": type }, cache), body);
});

(async () => {
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const U = `http://127.0.0.1:${server.address().port}/nclex-prep/`;
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 360, height: 740 } }), p = await ctx.newPage();
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const t0 = Date.now();
  await p.goto(U, { waitUntil: "commit" });
  await p.evaluate(() => localStorage.setItem("nclexDash2", JSON.stringify({ v: 10, setup: true, name: "Perf", prog: { placeSkip: true, installDismiss: true } }))).catch(() => {});
  await p.waitForSelector("#setup:not([hidden]), #app:not([hidden])", { timeout: 120000 });
  const tHome = Date.now() - t0, wireHome = sent;
  if (process.env.PERF_LOG) { const iv = setInterval(async () => { try { console.log(((Date.now() - t0) / 1000).toFixed(1) + " s", JSON.stringify(await p.evaluate(() => ({ loaded: LOADED.n, dl: OFF.dl })))); } catch (e) {} }, 3000); setTimeout(() => clearInterval(iv), 200000); }
  const critical = ["syllabus", "plan", "canada", "reference", "exam-guide", "questions"].map(f => "data/" + f + ".json");
  await p.waitForFunction(() => typeof LOADED !== "undefined" && LOADED.ready, null, { timeout: 300000 });
  const tQ = Date.now() - t0, wireQ = sent;
  await p.waitForFunction(() => OFF.dl.state === "ready" || OFF.dl.state === "error", null, { timeout: 300000 });
  const tOff = Date.now() - t0, wireOff = sent, state = await p.evaluate(() => OFF.dl.state);

  // second visit: the service worker serves everything
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem("nclexDash2")); s.setup = true; localStorage.setItem("nclexDash2", JSON.stringify(s)); });
  const w2 = sent, t1 = Date.now();
  await p.reload(); await p.waitForSelector("#app:not([hidden])", { timeout: 120000 });
  const tWarm = Date.now() - t1, wireWarm = sent - w2;
  await p.waitForFunction(() => LOADED.ready, null, { timeout: 60000 });
  const tWarmAll = Date.now() - t1;

  const kb = n => (n / 1024).toFixed(0) + " KB";
  const shellF = SHELL.filter(f => f !== "./"), css = shellF.filter(f => /^css\//.test(f)), js = shellF.filter(f => /^js\//.test(f));
  console.log("What the service worker keeps for offline use");
  console.log(`  app shell: ${shellF.length} files (index.html, manifest, ${css.length} stylesheet, ${js.length} scripts, 4 icons): ${kb(sum(shellF, "raw"))} raw, ${kb(sum(shellF, "gz"))} compressed`);
  console.log(`  data:      ${DATA.length} files (syllabus, plan, canada, reference, exam guide, 34 older questions, 8 question banks, case studies): ${kb(sum(DATA, "raw"))} raw, ${kb(sum(DATA, "gz"))} compressed`);
  console.log(`  total:     ${shellF.length + DATA.length} files, ${kb(sum(shellF, "raw") + sum(DATA, "raw"))} raw, ${kb(sum(shellF, "gz") + sum(DATA, "gz"))} compressed`);
  if (VIZ.length) console.log(`  visuals (saved after everything else, not part of the install or the first screen): ${VIZ.length} files, ${kb(sum(VIZ, "raw"))} raw, ${kb(sum(VIZ, "gz"))} compressed`);
  console.log("\nCold first visit, Slow 3G (400 kbit/s, 400 ms) and 4x slower CPU");
  console.log(`  first screen (setup or Home) after ${(tHome / 1000).toFixed(1)} s, ${kb(wireHome)} over the wire`);
  console.log(`  all questions loaded in the app after ${(tQ / 1000).toFixed(1)} s, ${kb(wireQ)} over the wire`);
  console.log(`  ready for offline (${state}) after ${(tOff / 1000).toFixed(1)} s, ${kb(wireOff)} over the wire in total`);
  console.log("  before the first screen, the critical files: " + kb(sum(critical, "gz") + sum(["index.html", "css/style.css"].concat(js), "gz")) + " compressed (app files + " + critical.length + " small data files)");
  console.log("\nSecond visit (everything cached), same throttling");
  console.log(`  Home shown after ${(tWarm / 1000).toFixed(2)} s with ${kb(wireWarm)} over the wire; every question loaded after ${(tWarmAll / 1000).toFixed(2)} s`);
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
