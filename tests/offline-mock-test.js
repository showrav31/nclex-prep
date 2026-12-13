// The offline mini-mock test on its own, repeated: node tests/offline-mock-test.js [times]   (default 30)
// Each round uses a brand-new browser profile: the app is installed and saved for offline use, the network is turned off, the page is reloaded,
// a mini mock is started and its first 3 questions are answered on screen. A failed round prints what the screen showed.
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const root = path.join(__dirname, "..");
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (!p.startsWith("/nclex-prep/")) { res.writeHead(404); return res.end(); }
  p = path.join(root, p.slice("/nclex-prep/".length) || "index.html");
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(p)] || "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
});
const { tapRight } = require("./tap-right.js");

const TIMES = +process.argv[2] || 30, ANSWERS = +process.argv[3] || 3;
(async () => {
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const U = `http://127.0.0.1:${server.address().port}/nclex-prep/`;
  const b = await chromium.launch();
  let failed = 0; const seenTypes = {};
  for (let round = 1; round <= TIMES; round++) {
    const ctx = await b.newContext({ viewport: { width: 360, height: 740 } }), p = await ctx.newPage();
    p.errs = [];
    p.on("pageerror", e => p.errs.push(e.message));
    p.on("console", m => m.type() === "error" && p.errs.push(m.text()));
    p.on("dialog", d => d.accept());
    let last = null;
    try {
      await ctx.addInitScript(() => { if (!localStorage.getItem("nclexDash2")) localStorage.setItem("nclexDash2", JSON.stringify({ v: 10, setup: true, name: "Offline", exam: "2028-07-01", minutes: 30, prog: { placeSkip: true, installDismiss: true } })); });
      await p.goto(U); await p.waitForSelector("#home.on");
      await p.waitForFunction(() => OFF.dl.state === "ready", null, { timeout: 40000 });
      await ctx.setOffline(true);
      await p.reload(); await p.waitForSelector("#home.on", { timeout: 15000 });
      await p.waitForFunction(() => LOADED.ready, null, { timeout: 15000 });
      // as in the full browser test: a case study is opened (and left open) before the exam, so its ids are still in the hidden quiz area
      await p.goto(U + "#practice/cases"); await p.waitForSelector("#caseList .item");
      await p.click("#caseList .item:nth-child(1) button"); await p.waitForSelector("#drill.on #quiz #caseWrap");
      await p.evaluate(() => { QZ = null; $("quiz").hidden = true; });
      await p.goto(U + "#practice/mock"); await p.waitForSelector("#mockHome .item");
      await p.click('#mockHome button:has-text("Start mini mock")'); await p.waitForSelector("#mockRun .mockbar");
      tapRight.root = "#mockRun";
      for (let i = 0; i < ANSWERS; i++) {
        const q = await p.evaluate(() => JSON.parse(JSON.stringify(qById(S.mockRun.cur.id)))); last = q;
        seenTypes[q.type] = (seenTypes[q.type] || 0) + 1;
        await tapRight(p, q);
        await p.waitForSelector('#mockRun button:has-text("Next"):not([disabled])', { timeout: 5000 });
        await p.click('#mockRun button:has-text("Next")'); await p.waitForFunction(n => !S.mockRun || S.mockRun.items.length === n, i + 1, { timeout: 5000 });
      }
      console.log(`round ${String(round).padStart(2)}: ok`);
    } catch (e) {
      failed++;
      const info = await p.evaluate(() => ({ sel: QZ && QZ.sel, type: QZ && QZ.list && QZ.list[0] && QZ.list[0].type, html: (document.querySelector("#mockRun") || {}).innerHTML.slice(0, 600) })).catch(() => ({}));
      console.log(`round ${String(round).padStart(2)}: FAILED at ${last ? last.id + " (" + last.type + ")" : "start"}: ${e.message.split("\n")[0]}\n   selection: ${JSON.stringify(info.sel)}\n   errors: ${p.errs.join(" | ")}`);
    }
    await ctx.close();
  }
  console.log(`\n${TIMES - failed} of ${TIMES} rounds passed. Question types answered: ${Object.entries(seenTypes).map(([k, v]) => k + " " + v).join(", ")}`);
  await b.close(); server.close();
  process.exit(failed ? 1 : 0);
})();
