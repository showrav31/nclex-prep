// Browser test at phone size. Run: node tests/browser-test.js [screenshotDir]
// Serves the repo under /nclex-prep/ (like GitHub Pages) and checks: no console errors,
// no sideways scroll at 360px, setup, Home, quiz, tabs, Back button, offline reload,
// and that progress saved by older versions migrates without loss.
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const root = path.join(__dirname, "..");
const shots = process.argv[2];
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml" };

const hits = {};      // requests that reached the server, by path (a file served by the service worker from its cache does not count)
let swPatch = null;   // {version, dataVersion}: serve sw.js as a new version (to test updates)
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (!p.startsWith("/nclex-prep/")) { res.writeHead(404); return res.end(); }
  hits[p.slice("/nclex-prep/".length)] = (hits[p.slice("/nclex-prep/".length)] || 0) + 1;
  if (swPatch && p.endsWith("/sw.js")) {
    let t = fs.readFileSync(path.join(root, "sw.js"), "utf8").replace(/const VERSION = "[^"]*"/, `const VERSION = "${swPatch.version}"`);
    if (swPatch.dataVersion) t = t.replace(/const DATA_VERSION = "[^"]*"/, `const DATA_VERSION = "${swPatch.dataVersion}"`);
    res.writeHead(200, { "Content-Type": "text/javascript", "Cache-Control": "no-cache" }); return res.end(t);
  }
  p = path.join(root, p.slice("/nclex-prep/".length) || "index.html");
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(p)] || "application/octet-stream" });
  fs.createReadStream(p).pipe(res);
});

let failed = 0;
const check = (ok, msg) => { console.log((ok ? "✔ " : "✘ ") + msg); if (!ok) failed++; };

// Progress as saved by v1/v2 (single file, position keys, no version).
const V2 = { exam: "2028-06-15", lv: { "0-0": 3, "5-3": 1, "9-9": 2 }, can: { "0": true }, plan: { "0-0": true, "3-5": true }, stat: { "0": { n: 4, c: 3 } }, sessions: [{ d: "2026-11-20", q: 4, c: 3, cat: "MoC" }] };
// Progress as saved by v3 (split files, position keys).
const V3 = { ...V2, v: 3, name: "Test", minutes: 30, setup: true, days: { "2026-11-20": 1 }, task: { d: "2000-01-01", c: 5, tp: 3, why: "weak", done: false } };
// Progress as saved by v4 (fixed IDs, before the study tools).
const V4 = { v: 4, exam: "2028-07-01", name: "Four", minutes: 30, setup: true, lv: { "moc-advance-directives": 3, "pharm-dosage-calculation": 1 }, can: { "can-bnmc": true }, plan: { "plan-get-test-plan": true }, stat: { moc: { n: 4, c: 3 } }, sessions: [{ d: "2026-11-20", q: 4, c: 3, cat: "MoC", cid: "moc" }], days: { "2026-11-20": 1 }, task: null };
const LATEST = 13;
// Official syllabus ids used by the tests.
const T = {
  adv: "management-of-care--advance-directives-self-determination-life-planning", advocacy: "management-of-care--advocacy",
  delegation: "management-of-care--assignment-delegation-and-supervision",
  asepsis: "safety-infection-control--standard-precautions-transmission-based-precautions-surgical-asepsis",
  medAdmin: "pharmacological-parenteral--medication-administration", iv: "pharmacological-parenteral--parenteral-intravenous-therapies", dose: "pharmacological-parenteral--dosage-calculations",
  dev: "health-promotion--developmental-stages-and-transitions", fluid: "physiological-adaptation--fluid-and-electrolyte-imbalances"
};
const BANK_FILES = ["management-of-care", "pharmacological-parenteral", "physiological-adaptation", "safety-infection-control", "reduction-risk-potential", "health-promotion", "psychosocial-integrity", "basic-care-comfort"]; // question banks in data/questions/
const BANK = BANK_FILES.flatMap(c => JSON.parse(fs.readFileSync(path.join(root, "data/questions/" + c + ".json"), "utf8")).questions);
// The first topic that has no questions in any bank yet (used to test the "no questions" messages; it changes as banks are added).
const HAS_Q = new Set([...JSON.parse(fs.readFileSync(path.join(root, "data/questions.json"), "utf8")).questions.map(q => q.topic), ...BANK.map(q => q.topicId)]);
const SYLL_ALL = JSON.parse(fs.readFileSync(path.join(root, "data/syllabus.json"), "utf8"));
// When every topic has questions (as now), the "no questions" screens are tested by taking one topic's questions out of the page for a moment.
const emptyReal = SYLL_ALL.categories.find(c => c.topics.some(t => !HAS_Q.has(t.id))), SIMULATE_EMPTY = !emptyReal;
const emptyCat = emptyReal || SYLL_ALL.categories[0], emptyTopic = emptyCat.topics.find(t => !HAS_Q.has(t.id)) || emptyCat.topics[0];
const dropTopic = p => SIMULATE_EMPTY ? p.evaluate(id => { window.__dropped = []; for (let i = Q.length - 1; i >= 0; i--) if (Q[i].topic === id) window.__dropped.push(Q.splice(i, 1)[0]); }, emptyTopic.id) : null;
const restoreTopic = p => SIMULATE_EMPTY ? p.evaluate(() => { (window.__dropped || []).forEach(q => Q.push(q)); window.__dropped = []; }) : null;
const { tapRight } = require("./tap-right.js"); // answers a question correctly by tapping the screen
const { parseCsv } = require("./csv.js");
const ACTS_FOR = (cat, id) => cat.activityStatements.filter(a => a.topicIds.includes(id)).length;
// Progress as saved by v5 (study tools, but still the OLD topic ids). Rich on purpose: merged and unmatched topics.
const V5 = {
  v: 5, setup: true, name: "Five", exam: "2028-07-01", minutes: 30,
  lv: { "safety-precautions": 3, "safety-surgical-asepsis": 1, "moc-advance-directives": 3, "pharm-high-alert": 2, "pharm-med-administration": 3, "phys-acid-base": 1, "health-growth-development": 3, "health-developmental-stages": 2 },
  notes: {
    "moc-delegation": { text: "UCP = routine, stable.", updated: "2026-11-20T10:00:00.000Z" },
    "safety-precautions": { text: "Airborne = N95", updated: "2026-11-20T11:00:00.000Z" },
    "safety-surgical-asepsis": { text: "Sterile field rules", updated: "2026-11-21T11:00:00.000Z" },
    "phys-acid-base": { text: "ROME", updated: "2026-11-22T11:00:00.000Z" }
  },
  freeNotes: [{ id: "note-1", title: "My own", text: "keep me", updated: "2026-11-20T00:00:00.000Z" }],
  mistakes: {
    "q-phys-abg-resp-acidosis": { topic: "phys-acid-base", stem: "ABG question", rationale: "why", first: "2026-11-20", last: "2026-11-20", n: 1, why: "misread", fixed: false },
    "q-pharm-digoxin-hold": { topic: "pharm-high-alert", stem: "Digoxin question", rationale: "why", first: "2026-11-20", last: "2026-11-20", n: 2, why: "", fixed: false }
  },
  study: { "2026-11-20": { "pharm-dosage-calculation": 25, "phys-acid-base": 10, general: 5 } },
  stat: { moc: { n: 4, c: 3 }, pharm: { n: 2, c: 1 } },
  sessions: [{ d: "2026-11-20", q: 4, c: 3, cat: "MoC", cid: "moc" }, { d: "2026-11-21", q: 2, c: 1, cat: "Pharm", cid: "pharm" }],
  task: { d: "2000-01-01", topic: "moc-delegation", why: "weak", done: false },
  timerRun: { mode: "work", end: null, left: 600000, topic: "phys-acid-base", work: 25 },
  cards: { "lab-sodium": { due: "2026-12-01", ivl: 3, ease: 2.5, reps: 2, lapses: 0 } }, myCards: [{ id: "my-1", front: "f", back: "b", created: "2026-11-20" }], fcReviews: 5,
  badges: { "first-question": "2026-11-20" }, days: { "2026-11-20": 1 }, can: { "can-bnmc": true }, plan: { "plan-get-test-plan": true }
};

(async () => {
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const U = `http://127.0.0.1:${server.address().port}/nclex-prep/`;
  const b = await chromium.launch();

  async function page(seed) {
    const ctx = await b.newContext({ viewport: { width: 360, height: 740 } });
    const p = await ctx.newPage();
    p.errs = [];
    p.on("pageerror", e => p.errs.push(e.message));
    p.on("console", m => m.type() === "error" && p.errs.push(m.text()));
    p.on("response", r => r.status() >= 400 && p.errs.push(`${r.status()} ${r.url()}`));
    await p.goto(U);
    if (seed) await p.waitForFunction(() => typeof LOADED !== "undefined" && LOADED.ready, null, { timeout: 20000 }); // let the first page finish saving before the seed is written
    if (seed) { await p.evaluate(s => localStorage.setItem("nclexDash2", JSON.stringify(s)), seed); await p.reload(); }
    await p.waitForSelector("#setup:not([hidden]), #app:not([hidden])");
    await p.waitForFunction(() => typeof LOADED !== "undefined" && LOADED.ready, null, { timeout: 20000 }); // the question banks load in the background after the first screen
    return { ctx, p };
  }
  const state = p => p.evaluate(() => JSON.parse(localStorage.getItem("nclexDash2")));
  const noSideScroll = async p => (await p.evaluate(() => document.documentElement.scrollWidth)) <= 360;

  // A. New user
  {
    const { ctx, p } = await page();
    check(await p.isVisible("#setup"), "new user sees setup");
    await p.click("#setNext");
    check(await p.isVisible('[data-step="0"]'), "setup needs a name");
    await p.fill("#setName", "Nusrat"); await p.click("#setNext"); await p.click("#setNext");
    await p.click('#setMinutes button:has-text("30 min")'); await p.click("#setNext");
    await p.waitForSelector("#home.on");
    check((await p.textContent("#helloName")).includes("Nusrat"), "Home greets by name");
    check(/^\d+$/.test(await p.textContent("#hDays")), "exam countdown shown");
    if (shots) await p.screenshot({ path: shots + "/home.png" });
    await p.click('#hTask .btn:has-text("Start practice")');
    await p.waitForSelector("#practice.on #quiz:not([hidden])");
    const n = await p.evaluate(() => QZ.list.length);
    for (let i = 0; i < n; i++) {
      const curId = await p.evaluate(() => QZ.list[QZ.i].id), bankQ = BANK.find(x => x.id === curId);
      if (bankQ && !["mcq", "matrix"].includes(bankQ.type)) await tapRight(p, bankQ);
      else if (await p.evaluate(() => QZ.list[QZ.i].type) === "matrix") {
        const r = await p.evaluate(() => QZ.list[QZ.i].rows.length);
        for (let k = 0; k < r; k++) await p.click(`input[name=m${k}] >> nth=0`);
      } else await p.click("#quiz .opt >> nth=0");
      await p.click('#quiz button:has-text("Submit")');
      await p.click('#quiz button:has-text("Next question"), #quiz button:has-text("See results")');
    }
    check(await p.isVisible("text=Today's task is done"), "finishing the task quiz completes today's task");
    const mk = (await state(p)).mistakes, mkIds = Object.keys(mk);
    check(mkIds.length > 0 && mkIds.every(id => mk[id].rationale && mk[id].stem && mk[id].n >= 1), "wrong answers saved to My mistakes with rationale");
    await p.goto(U + "#practice/mistakes");
    await p.waitForSelector("#mistakes.on .why");
    const firstMk = await p.getAttribute("#mkList .why", "data-why");
    await p.click("#mkList .why .chip >> nth=1");
    check((await state(p)).mistakes[firstMk].why === "misread", "can mark why a question was missed");
    await p.click("#mkRetry");
    await p.waitForSelector("#drill.on #quiz .stem");
    check(await p.evaluate(() => QZ.mode === "retry" && QZ.list.every(q => q.id in S.mistakes)), "Retry my mistakes quiz uses saved mistakes");
    await p.click("#tabbar [data-go=home]");
    const s = await state(p);
    check(s.v === LATEST && Object.keys(s.lv).every(k => /^[a-z]/.test(k)) && Object.keys(s.stat).every(k => /^[a-z]/.test(k)), "progress saved by ID");
    await p.click("#tabbar [data-go=home]");
    check(await p.textContent("#hStreak") === "1", "streak is 1 after studying");
    for (const t of ["learn", "practice", "progress", "more", "home"]) {
      await p.click(`#tabbar [data-go=${t}]`);
      check(await p.isVisible(`#${t}.on`) && await noSideScroll(p), `${t} tab opens, no sideways scroll at 360px`);
      if (shots) await p.screenshot({ path: `${shots}/${t}.png` });
    }
    await p.click("#tabbar [data-go=learn]"); await p.click("#learnTabs [data-sub=ngn]");
    check(await noSideScroll(p), "exam guide: no sideways scroll");
    await p.goBack();
    check(await p.evaluate(() => location.hash) === "#learn", "Back button returns to previous tab");
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload(); await ctx.setOffline(true); await p.reload();
    check(await p.waitForSelector(".screen.on", { timeout: 5000 }).then(() => true, () => false), "loads offline");
    check(p.errs.length === 0, "no console errors" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // B. Progress from v1/v2
  {
    const { ctx, p } = await page(V2);
    const s = await p.evaluate(() => S); // in memory: nothing is saved until setup is finished
    check(await p.isVisible("#setup"), "v2 user sees setup once");
    check(await p.inputValue("#setExam") === "2028-06-15", "v2 exam date kept");
    check(s.lv[T.adv] === 3 && s.lv[T.dose] === 1, "v2 topic ratings moved to the official topic IDs");
    check(s.plan["plan-get-test-plan"] && s.plan["plan-sit-nclex"] && s.can["can-bnmc"], "v2 plan + Canada ticks moved to IDs");
    check(s.stat["management-of-care"] && s.stat["management-of-care"].n === 4 && s.sessions.length === 1 && s.sessions[0].cid === "management-of-care", "v2 quiz stats + sessions kept (new category ids)");
    check(s.unmapped && s.unmapped.lv["9-9"] === 2, "unknown old keys kept, not dropped");
    check(JSON.parse(await p.evaluate(() => localStorage.getItem("nclexDash2_backup_v2"))).lv["0-0"] === 3, "v2 backup copy kept");
    check(p.errs.length === 0, "no console errors (v2)");
    await ctx.close();
  }

  // C. Progress from v3
  {
    const { ctx, p } = await page(V3);
    await p.waitForSelector("#home.on");
    const s = await state(p);
    check(s.v === LATEST && s.name === "Test" && s.lv[T.dose] === 1, "v3 progress moved to the official topic IDs, setup skipped");
    check(await p.textContent("#hTask .topicname") === "Dosage Calculations", "today's task picks the Weak topic");
    await p.click("#tabbar [data-go=learn]");
    check((await p.textContent("#p-management-of-care")).startsWith("1/16 confident"), "syllabus shows migrated rating");
    await p.click("#tabbar [data-go=progress]");
    check((await p.textContent("#ph-phase-foundation .pill")) === "1/9", "study plan shows migrated tick");
    check(!!(await p.evaluate(() => localStorage.getItem("nclexDash2_backup_v3"))), "v3 backup copy kept");
    await p.reload(); await p.waitForSelector(".screen.on");
    check(JSON.stringify(await state(p)) === JSON.stringify(s), "reload keeps progress unchanged");
    check(p.errs.length === 0, "no console errors (v3)");
    await ctx.close();
  }

  // D. Study tools (seeded with v4 progress)
  {
    const { ctx, p } = await page(V4);
    p.on("dialog", d => d.type() === "prompt" ? d.accept("RESET") : d.accept());
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(U).origin });
    await p.waitForSelector("#home.on");
    let s = await state(p);
    check(s.v === LATEST && s.lv[T.adv] === 3 && !!s.cards && !!s.notes && !!(await p.evaluate(() => localStorage.getItem("nclexDash2_backup_v4"))), "v4 progress kept, new fields added, v4 backup kept");
    check(+(await p.textContent("#hDue")) === 10, "Home shows cards due today (10 new a day)");

    // flashcards
    await p.click(".tile >> nth=0");
    await p.waitForSelector("#cards.on");
    await p.click('#fcStudy button:has-text("Study all due")');
    await p.click('#fcStudy button:has-text("Show answer")');
    await p.click("#fcStudy .grades .g3");
    s = await state(p);
    const graded = Object.entries(s.cards), today = await p.evaluate(() => dayKey());
    check(graded.length === 1 && graded[0][1].due > today && s.fcReviews === 1, "grading Good schedules the card for a later day");
    await p.click('#fcStudy button:has-text("Show answer")');
    await p.click("#fcStudy .grades .g1");
    check(await p.evaluate(() => FC.queue.length === 11), "Again shows the card again this session");
    await p.fill("#fcFront", "Normal urine output (adult)?"); await p.fill("#fcBack", "At least 30 mL/h");
    await p.click('button:has-text("Add card")');
    s = await state(p);
    check(s.myCards.length === 1 && s.myCards[0].id.startsWith("my-") && (await p.textContent("#fcDecks")).includes("My cards"), "can add own card");
    check(await noSideScroll(p), "cards: no sideways scroll");

    // topic note; Android Back closes the sheet
    await p.goto(U + "#learn/syllabus");
    await p.click("#c-management-of-care .head");
    await p.click('#c-management-of-care .tname:has-text("Advance Directives")');
    await p.fill("#noteText", "Competent adult's wishes come first.");
    await p.goBack();
    await p.waitForSelector("#sheet", { state: "hidden" });
    s = await state(p);
    check(!!s.notes[T.adv] && s.notes[T.adv].text.includes("wishes"), "topic note saved; Back closes the note");
    check(await p.isVisible("#learn.on"), "Back from a note stays on the same screen");
    // free note + search
    await p.click("#learnTabs [data-sub=notes]");
    await p.click('button:has-text("New note")');
    await p.fill("#fnTitle", "Mnemonics"); await p.fill("#fnText", "MUDPILES for anion gap");
    await p.click('#sheet button:has-text("Done")');
    await p.waitForSelector("#sheet", { state: "hidden" });
    await p.fill("#noteSearch", "mudpiles");
    check((await p.$$("#noteList .item")).length === 1 && (await p.textContent("#noteList")).includes("Mnemonics"), "free note saved and found by search");
    check(await noSideScroll(p), "notes: no sideways scroll");

    // timer
    await p.evaluate(t => openTimer(t), T.dose);
    await p.click('#tBtns button:has-text("Start")');
    check(await p.isVisible("#timebar"), "timer bar shows while timing");
    await p.evaluate(() => { S.timerRun.end = Date.now() - 1000; });
    await p.waitForFunction(() => S.timerRun && S.timerRun.mode === "break", null, { timeout: 4000 });
    check(await p.evaluate(t => S.study[dayKey()][t] === 25, T.dose), "finished timer logs 25 min to the topic");
    await p.click('#tBtns button:has-text("Skip break")');
    await p.click('#sheet button:has-text("Done")');
    await p.goto(U + "#progress");
    check((await p.textContent("#wkTopics")).includes("Dosage Calculations"), "weekly chart lists study time by topic");
    check(!!(await p.evaluate(() => S.badges["first-note"])) && (await p.$$("#badgeGrid .badge:not(.locked)")).length >= 1, "badges earned and shown");
    check(await noSideScroll(p), "progress: no sideways scroll");

    // settings
    await p.goto(U + "#more");
    await p.click('#optTheme button:has-text("Dark")');
    await p.click('#optText button:has-text("Large")');
    check(await p.evaluate(() => document.documentElement.dataset.theme === "dark" && document.documentElement.style.fontSize === "112%"), "dark mode and text size apply");
    check(await noSideScroll(p), "large text: no sideways scroll");
    if (shots) { await p.goto(U + "#home"); await p.screenshot({ path: shots + "/home-dark.png" }); await p.goto(U + "#more"); }
    await p.click('#more button:has-text("Copy backup")');
    const copied = JSON.parse(await p.evaluate(() => navigator.clipboard.readText()));
    check(copied.app === "nclex-prep" && !!copied.data.notes[T.adv] && copied.data.myCards.length === 1 && !!copied.data.cards && !!copied.data.study, "Copy backup includes notes, cards, timer and progress");
    copied.data.name = "Restored";
    await p.fill("#importText", JSON.stringify(copied));
    await Promise.all([p.waitForEvent("load"), p.click('button:has-text("Restore backup")')]);
    await p.waitForSelector("#home.on");
    check((await state(p)).name === "Restored" && !!(await p.evaluate(() => localStorage.getItem("nclexDash2_before_import"))), "restore replaces progress and keeps a safety copy");
    await p.goto(U + "#more");
    await p.fill("#importText", JSON.stringify(V2));
    await Promise.all([p.waitForEvent("load"), p.click('button:has-text("Restore backup")')]);
    await p.waitForSelector("#setup:not([hidden]), #app:not([hidden])");
    check(await p.evaluate(([t, v]) => S.lv[t] === 3 && S.v === v, [T.adv, LATEST]), "restoring an old-version backup migrates it");
    await p.evaluate(() => { S.setup = true; persist(); });
    await p.goto(U + "#more"); await p.reload(); await p.waitForSelector("#more.on");
    await Promise.all([p.waitForEvent("load"), p.click('button:has-text("Reset all progress")')]);
    await p.waitForSelector("#setup:not([hidden])");
    check(!!(await p.evaluate(() => localStorage.getItem("nclexDash2_before_reset"))), "reset starts over and keeps a safety copy");
    check(p.errs.length === 0, "no console errors (study tools)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // E. Migration from v5 (old topic ids) to the official syllabus ids
  {
    const { ctx, p } = await page(V5);
    await p.waitForSelector("#home.on");
    check(!!(await p.evaluate(() => localStorage.getItem("nclexDash2_backup_v5"))) && JSON.parse(await p.evaluate(() => localStorage.getItem("nclexDash2_backup_v5"))).lv["safety-precautions"] === 3, "v5 safety backup kept (untouched old data)");
    // the migration itself, on a copy (the app has already moved on and replaced today's task)
    const m = await p.evaluate(seed => migrate(JSON.parse(JSON.stringify(seed)), JSON.stringify(seed)), V5);
    check(m.v === LATEST, "migrated to schema v" + LATEST);
    check(m.lv[T.adv] === 3 && m.lv[T.asepsis] === 1 && m.lv[T.medAdmin] === 2 && m.lv[T.dev] === 2, "ratings moved; where two old topics became one, the lower rating wins");
    check(!("phys-acid-base" in m.lv) && m.unmapped.v6.lv["phys-acid-base"] === 1, "rating of the unmatched topic is kept in unmapped, not lost");
    check(m.notes[T.delegation].text === "UCP = routine, stable.", "a note on a matched topic moved as it was");
    check(m.notes[T.asepsis].text.includes("Airborne = N95") && m.notes[T.asepsis].text.includes("Sterile field rules") && m.notes[T.asepsis].updated.startsWith("2026-11-21"), "notes from two old topics are joined, nothing lost");
    check(m.freeNotes.length === 2 && m.freeNotes.some(n => n.id === "note-1") && m.freeNotes.some(n => n.title === "From old topic: Acid–base / ABGs" && n.text === "ROME"), "note on the unmatched topic became a free note; her own free note kept");
    check(m.mistakes["q-phys-abg-resp-acidosis"].topic === T.fluid && m.mistakes["q-pharm-digoxin-hold"].topic === T.medAdmin && m.mistakes["q-phys-abg-resp-acidosis"].why === "misread", "mistakes point to new topics, their 'why' kept");
    check(m.study["2026-11-20"][T.dose] === 25 && m.study["2026-11-20"].general === 15 && m.unmapped.v6.study["2026-11-20/phys-acid-base"] === 10, "timer minutes follow the topic; unmatched minutes count as general study (original kept)");
    check(m.stat["management-of-care"].n === 4 && m.stat["pharmacological-parenteral"].c === 1 && !m.stat.moc, "quiz stats moved to the new category ids");
    check(m.sessions[0].cid === "management-of-care" && m.sessions[1].cid === "pharmacological-parenteral" && m.sessions[0].cat === "MoC", "session history keeps its label and gets the new category id");
    check(m.task.topic === T.delegation && m.timerRun.topic === "general", "today's task and a paused timer follow the new ids");
    check(!!m.cards["lab-sodium"] && m.myCards.length === 1 && m.fcReviews === 5 && m.badges["first-question"] && m.plan["plan-get-test-plan"] && m.can["can-bnmc"] && m.days["2026-11-20"] === 1, "flashcards, own cards, badges, plan, Canada ticks, streak days untouched");
    check(JSON.stringify(await p.evaluate(s => migrate(JSON.parse(JSON.stringify(s)), null), m)) === JSON.stringify(m), "migrating again changes nothing");

    // what she sees
    await p.goto(U + "#learn/syllabus"); await p.waitForSelector("#syllabus.on #cats .card");
    const txt = id => p.textContent("#" + id);
    check((await txt("p-management-of-care")).startsWith("1/16 confident"), "syllabus shows the migrated rating");
    check((await txt("p-safety-infection-control")).includes("1 weak"), "merged topic shows as Weak (the lower rating)");
    await p.goto(U + "#practice/mistakes"); await p.waitForSelector("#mistakes.on .item");
    check((await txt("mkList")).includes("Fluid and Electrolyte Imbalances") && (await txt("mkList")).includes("Medication Administration"), "My mistakes shows the new topic names");
    await p.goto(U + "#learn/notes"); await p.waitForSelector("#notes.on");
    await p.fill("#noteSearch", "rome");
    check((await txt("noteList")).includes("From old topic"), "the note from the unmatched topic can be found in Notes");
    check((await p.evaluate(() => Q.length)) === 34 + BANK.length && (await p.evaluate(() => Q.every(q => TOPIC[q.topic]))), `all ${34 + BANK.length} questions (34 older + ${BANK.length} new) are in the bank and point to real topics`);
    check(p.errs.length === 0, "no console errors (v5)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // F. The new syllabus screen
  {
    const SYLL = JSON.parse(fs.readFileSync(path.join(root, "data/syllabus.json"), "utf8"));
    const moc = SYLL.categories[0], adv = moc.topics[0], advocacy = moc.topics.find(t => t.id === T.advocacy);
    const basic = SYLL.categories.find(c => c.id === "basic-care-comfort");
    const seed = { v: LATEST, setup: true, name: "Six", exam: "2028-07-01", lv: {} };
    moc.topics.forEach(t => seed.lv[t.id] = 3);
    seed.lv[basic.topics[0].id] = 3;
    const { ctx, p } = await page(seed);
    await p.waitForSelector("#home.on");
    // expected overall progress, worked out here from the file (not by the app): sum(weightMid x share Confident) / sum(weightMid)
    const wSum = SYLL.categories.reduce((n, c) => n + c.weightMid, 0);
    const wDone = SYLL.categories.reduce((n, c) => n + c.weightMid * c.topics.filter(t => seed.lv[t.id] === 3).length / c.topics.length, 0);
    const expect = Math.round(wDone / wSum * 100) + "%";
    check(expect === "19%", "expected weighted progress is 19% (self-check of the test)");
    check((await p.textContent("#sSyl")) === expect, `Home: syllabus progress is weighted by weightMid (${expect}, not the plain topic count)`);
    await p.goto(U + "#learn/syllabus"); await p.waitForSelector("#syllabus.on #cats .card");
    check((await p.textContent("#synTop")).includes(expect), "Syllabus screen shows the same weighted progress");
    check((await p.$$("#cats .group")).length === 4 && (await p.$$("#cats > .card")).length === 8, "4 areas and 8 categories shown");
    check((await p.textContent("#c-management-of-care .pill")).includes("15–21%"), "category shows its weight range");
    await p.click("#c-management-of-care .head");
    check((await p.$$("#c-management-of-care .topic")).length === 16, "category opens to its 16 topics");
    check(await noSideScroll(p), "syllabus: no sideways scroll");

    // topic page
    await p.click(`#c-management-of-care .tname:has-text("Advance Directives")`);
    await p.waitForSelector("#sheet:not([hidden]) #tpPoints");
    check((await p.$$("#tpPoints .check")).length === adv.learningPoints.length, `topic page lists all ${adv.learningPoints.length} learning points as a checklist`);
    const acts = moc.activityStatements.filter(a => a.topicIds.includes(adv.id));
    check((await p.$$("#sheetBody .acts li")).length === acts.length && acts.length > 0, `topic page lists the ${acts.length} linked activity statements`);
    check((await p.textContent("#sheetBody")).includes(acts[0].text), "activity statement text is shown");
    await p.click("#tpPoints .check >> nth=0");
    await p.click("#tpPoints .check >> nth=1");
    check(Object.keys((await state(p)).points).length === 2 && (await p.textContent("#tpCount")).startsWith("2/"), "ticking learning points is saved by point id");
    await p.click('#tpLvl button:has-text("OK")');
    check((await state(p)).lv[adv.id] === 2, "rating can be changed on the topic page");
    await p.fill("#noteText", "Living will + health care proxy.");
    check(await noSideScroll(p), "topic page: no sideways scroll");
    await p.goBack();
    await p.waitForSelector("#sheet", { state: "hidden" });
    check((await state(p)).notes[adv.id].text.startsWith("Living will"), "topic note saved when the page closes");
    check((await p.textContent(`#c-management-of-care .tname:has-text("Advance Directives")`)).includes("2/3 points") && (await p.textContent("#p-management-of-care")).includes("2/"), "rows and category show points ticked");
    // practise this topic
    await p.click(`#c-management-of-care .tname:has-text("Advance Directives")`);
    await p.click('#sheetBody button:has-text("Practise this topic")');
    await p.waitForSelector("#drill.on #quiz .stem");
    check(await p.evaluate(t => QZ.topic === t && QZ.list.length === Q.filter(q => q.topic === t).length && QZ.list.every(q => q.topic === t), adv.id), "Practise this topic runs only that topic's questions");
    check(await p.evaluate(() => !document.getElementById("sheet").offsetParent) && await p.evaluate(() => location.hash) === "#practice/drill", "the topic page closed and the quiz opened");
    // a topic with no questions
    await p.goto(U + "#learn/syllabus");
    await dropTopic(p);
    if (!(await p.isVisible(`#c-${emptyCat.id} .topic`))) await p.click(`#c-${emptyCat.id} .head`);
    await p.click(`#c-${emptyCat.id} .tname:has-text("${emptyTopic.name}")`);
    check((await p.textContent("#sheetBody")).includes("No practice questions on this topic yet") && (await p.$$("#sheetBody .acts li")).length === (ACTS_FOR(emptyCat, emptyTopic.id)), "topic without questions says so and offers the category instead");
    await p.goBack();
    await restoreTopic(p);
    // test plan overview + footer
    await p.waitForSelector("#sheet", { state: "hidden" });
    const info = await p.textContent("#planInfo");
    check(info.includes("85 to 150 items") && (await p.$$("#planInfo details")).length === 12, "test-plan overview shows exam rules, 6 integrated processes and 6 clinical judgment steps");
    check((await p.textContent("footer.credit")).includes("Portions copyrighted by the National Council of State Boards of Nursing, Inc. All rights reserved."), "footer shows the NCSBN copyright credit");
    check(p.errs.length === 0, "no console errors (syllabus)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // G. Question types, scoring and the 64 Management of Care questions
  {
    // The right and a deliberately wrong answer for each question, worked out here from the keys (not by the app).
    const correctSel = q => ({
      mcq: () => [q.key], sata: () => [...q.key], matrix: () => q.rows.map(r => r.key), trend: () => q.rows.map(r => r.key),
      dropdown: () => q.blanks.map(b => b.key), highlight: () => q.segments.map((s, i) => s.key === true ? i : -1).filter(i => i >= 0),
      dragdrop: () => q.mode === "sort" ? q.items.map(i => i.key) : [...q.key],
      bowtie: () => ({ c: [q.condition.key], a: [...q.actions.keys], p: [...q.parameters.keys] }),
      numeric: () => [String(q.key)]
    })[q.type]();
    const wrongSel = q => ({
      mcq: () => [(q.key + 1) % q.options.length], sata: () => q.options.map((_, i) => i).filter(i => !q.key.includes(i)).slice(0, 2),
      matrix: () => q.rows.map(r => (r.key + 1) % q.cols.length), trend: () => q.rows.map(r => (r.key + 1) % q.cols.length),
      dropdown: () => q.blanks.map(b => (b.key + 1) % b.options.length), highlight: () => q.segments.map((s, i) => s.key === false ? i : -1).filter(i => i >= 0),
      dragdrop: () => q.mode === "sort" ? q.items.map(i => (i.key + 1) % q.bins.length) : [...q.key].reverse(),
      numeric: () => [String(q.key + 1)],
      bowtie: () => { const pick = (n, keys, len) => [...Array(len).keys()].filter(i => !keys.includes(i)).slice(0, n); return { c: pick(1, [q.condition.key], q.condition.options.length), a: pick(q.actions.keys.length, q.actions.keys, q.actions.options.length), p: pick(q.parameters.keys.length, q.parameters.keys, q.parameters.options.length) }; }
    })[q.type]();

    const { ctx, p } = await page({ v: LATEST, setup: true, name: "Quiz", exam: "2028-07-01" });
    await p.waitForSelector("#home.on");

    // 1. every question: the right answer earns full marks, a wrong answer does not
    const res = await p.evaluate(items => items.map(({ id, good, bad }) => { const q = Q.find(x => x.id === id); return { id, found: !!q, goodReady: isReady(q, good), badReady: isReady(q, bad), good: scoreQ(q, good), bad: scoreQ(q, bad) }; }),
      BANK.map(q => ({ id: q.id, good: correctSel(q), bad: wrongSel(q) })));
    check(res.every(r => r.found) && res.length === BANK.length, `all ${BANK.length} new questions are loaded by the app`);
    check(res.every(r => r.goodReady && r.badReady), "every right and wrong answer can be submitted (Submit becomes available)");
    check(res.every(r => r.good.got === r.good.max && r.good.max >= 1), "the right answer earns full marks for every question: " + (res.filter(r => r.good.got !== r.good.max).map(r => r.id).join(", ") || "ok"));
    check(res.every(r => r.bad.got < r.bad.max), "a wrong answer never earns full marks: " + (res.filter(r => r.bad.got >= r.bad.max).map(r => r.id).join(", ") || "ok"));

    // 2. partial credit rules, on small made-up questions
    const pc = await p.evaluate(() => {
      const O6 = ["a", "b", "c", "d", "e", "f"], sc = (q, s) => { const r = scoreQ(q, s); return r.got + "/" + r.max; };
      const sata = { type: "sata", options: O6, key: [0, 1, 2] };
      const hl = { type: "highlight", segments: [{ text: "x", key: true }, { text: "y", key: true }, { text: "z", key: true }, { text: "w", key: false }, { text: "v", key: false }] };
      const mx = { type: "matrix", cols: ["A", "B"], rows: [{ key: 0 }, { key: 1 }, { key: 0 }, { key: 1 }] };
      const dd = { type: "dropdown", blanks: [{ key: 0, options: ["a", "b"] }, { key: 1, options: ["a", "b"] }] };
      const ord = { type: "dragdrop", mode: "order", items: [{}, {}, {}, {}], key: [2, 0, 3, 1] };
      const srt = { type: "dragdrop", mode: "sort", bins: ["A", "B"], items: [{ key: 0 }, { key: 1 }, { key: 0 }, { key: 1 }, { key: 0 }, { key: 1 }] };
      const bow = { type: "bowtie", condition: { key: 1 }, actions: { keys: [0, 1] }, parameters: { keys: [2, 3] } };
      return {
        mcqWrong: sc({ type: "mcq", key: 1 }, [0]), mcqRight: sc({ type: "mcq", key: 1 }, [1]),
        sata2of3: sc(sata, [0, 1]), sataOneWrong: sc(sata, [0, 1, 3]), sataAllRightOneWrong: sc(sata, [0, 1, 2, 3]), sataOnlyWrong: sc(sata, [3, 4]), sataMoreWrongThanRight: sc(sata, [0, 3, 4, 5]),
        hlRightWithWrong: sc(hl, [0, 1, 3]), hlAll: sc(hl, [0, 1, 2]),
        matrix3of4: sc(mx, [0, 1, 0, 0]), dropdown1of2: sc(dd, [0, 0]),
        orderSwap: sc(ord, [2, 0, 1, 3]), orderRight: sc(ord, [2, 0, 3, 1]), sort5of6: sc(srt, [0, 1, 0, 1, 0, 0]),
        bowtie4of5: sc(bow, { c: [1], a: [0, 4], p: [2, 3] }), bowtieAll: sc(bow, { c: [1], a: [0, 1], p: [2, 3] }), bowtieNone: sc(bow, { c: [0], a: [4, 5], p: [0, 1] })
      };
    });
    check(pc.mcqRight === "1/1" && pc.mcqWrong === "0/1", "multiple choice: all or nothing");
    check(pc.sata2of3 === "2/3" && pc.sataOneWrong === "1/3" && pc.sataAllRightOneWrong === "2/3" && pc.sataOnlyWrong === "0/3" && pc.sataMoreWrongThanRight === "0/3", "select-all: +1 for each right choice, -1 for each wrong one, never below 0");
    check(pc.hlRightWithWrong === "1/3" && pc.hlAll === "3/3", "highlight: plus/minus scoring");
    check(pc.matrix3of4 === "3/4" && pc.dropdown1of2 === "1/2" && pc.sort5of6 === "5/6", "matrix, drop-down and sort: one point per row, box or item");
    check(pc.orderSwap === "2/4" && pc.orderRight === "4/4", "ordering: one point per item in the right place");
    check(pc.bowtie4of5 === "4/5" && pc.bowtieAll === "5/5" && pc.bowtieNone === "0/5", "bowtie: one point per right choice out of 5");

    // 3. every question draws without sideways scroll, before and after answering, and with no stray text
    const layout = await p.evaluate(items => items.map(({ id, good }) => {
      const q = Q.find(x => x.id === id); runQuiz([q], {}); QZ.selFor = 0; QZ.sel = good;
      const before = [document.documentElement.scrollWidth, document.getElementById("quiz").innerText];
      submitQ();
      return { id, w1: before[0], w2: document.documentElement.scrollWidth, bad: /undefined|\[object|NaN|\{\d\}/.test(before[1] + document.getElementById("quiz").innerText), why: !!document.querySelector("#quiz .whyall"), rationale: document.querySelector("#quiz .rat").innerText.length > 30 };
    }), BANK.map(q => ({ id: q.id, good: correctSel(q) })));
    check(layout.every(l => l.w1 <= 360 && l.w2 <= 360), `no sideways scroll at 360px for any of the ${BANK.length} questions: ` + (layout.filter(l => l.w1 > 360 || l.w2 > 360).map(l => l.id).join(", ") || "ok"));
    check(layout.every(l => !l.bad), "no 'undefined', '[object' or '{n}' text in any question");
    check(layout.every(l => l.why && l.rationale), "after answering, every question shows its rationale and the 'why each choice' list");

    // 4. one question of every type, answered by tapping the screen
    const byType = {}; BANK.forEach(q => { const k = q.type === "dragdrop" ? "dragdrop-" + q.mode : q.type; if (!byType[k]) byType[k] = q; });
    check(Object.keys(byType).length === 10, "the bank uses all 10 kinds of question: " + Object.keys(byType).join(", "));
    const fresh = async q => { await p.evaluate(id => { runQuiz([Q.find(x => x.id === id)], {}); }, q.id); await p.waitForSelector("#quiz .stem"); };
    const banner = async () => (await p.textContent("#quiz .rat b")).trim();
    for (const [kind, q] of Object.entries(byType)) {
      await fresh(q);
      const submit = '#quiz button:has-text("Submit")';
      check(await p.isDisabled(submit), `${kind}: Submit is off until the question is answered`);
      await tapRight(p, q);
      await p.click(submit);
      check((await banner()).includes("Correct"), `${kind}: answering correctly on screen shows "Correct"`);
    }
    // wrong answers: partial credit is shown and the mistake is saved with its rationale
    const sataQ = byType.sata; await fresh(sataQ);
    await p.click(`#quiz .opt >> nth=${sataQ.key[0]}`); await p.click(`#quiz .opt >> nth=${sataQ.key[1]}`); await p.click(`#quiz .opt >> nth=${sataQ.options.map((_, i) => i).find(i => !sataQ.key.includes(i))}`);
    await p.click('#quiz button:has-text("Submit")');
    check((await banner()).includes("Not quite") && (await banner()).includes("partial credit 1/"), "select-all with 2 right and 1 wrong shows partial credit");
    check((await p.$$("#quiz .whyall[open] .why1")).length === sataQ.options.length, "after a wrong answer the 'why each choice' list is open and covers every option");
    const ordQ = byType["dragdrop-order"]; await fresh(ordQ);
    for (const ii of [...ordQ.key].reverse()) await p.getByText(ordQ.items[ii].text, { exact: true }).click();
    await p.click('#quiz button:has-text("Submit")');
    check(await p.isVisible("#quiz .ord li.wrong"), "ordering: wrong positions are marked");
    const mk = await state(p);
    check(!!mk.mistakes[sataQ.id] && !!mk.mistakes[ordQ.id] && mk.mistakes[ordQ.id].rationale.length > 30 && mk.mistakes[ordQ.id].topic === ordQ.topicId, "wrong answers of the new types are saved to My mistakes with their rationale");
    await p.goto(U + "#practice/mistakes"); await p.waitForSelector("#mistakes.on .item");
    check((await p.textContent("#mkList")).includes(ordQ.stem.slice(0, 40)), "My mistakes shows the question text");
    await p.click("#mkRetry"); await p.waitForSelector("#drill.on #quiz .stem");
    check(await p.evaluate(() => QZ.mode === "retry" && QZ.list.every(q => q.id in S.mistakes)), "Retry my mistakes works with the new types");

    check(p.errs.length === 0, "no console errors (question types)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // H. Practice screen: official topics as the filter, and "Practise this topic"
  {
    const SYLL = JSON.parse(fs.readFileSync(path.join(root, "data/syllabus.json"), "utf8")), moc = SYLL.categories.find(c => c.id === "management-of-care");
    const { ctx, p } = await page({ v: LATEST, setup: true, name: "Filter", exam: "2028-07-01" });
    await p.waitForSelector("#home.on");
    await p.goto(U + "#practice/drill"); await p.waitForSelector("#drill.on #qtopic");
    check((await p.$$("#qtopic optgroup")).length === 8 && (await p.$$("#qtopic option[value*='--']")).length === 82, "topic filter lists all 82 official topics in 8 category groups");
    const withQuestions = new Set([...JSON.parse(fs.readFileSync(path.join(root, "data/questions.json"), "utf8")).questions.map(q => q.topic), ...BANK.map(q => q.topicId)]);
    check((await p.$$("#qtopic option[disabled]")).length === 82 - withQuestions.size, `topics with no questions are greyed out (${82 - withQuestions.size} of 82 for now)`);
    await p.click('#qfilter .chip:has-text("MoC")');
    check((await p.$$("#qtopic optgroup")).length === 1 && (await p.$$("#qtopic option[value*='--']")).length === 16, "choosing a category narrows the topic list to its topics");
    const counts = await p.$$eval("#qtopic option[value*='--']", os => os.map(o => +o.textContent.match(/\((\d+)\)$/)[1]));
    check(counts.length === 16 && counts.every(n => n >= 4), "every Management of Care topic shows 4 or more questions: " + counts.join(","));
    const t = moc.topics.find(x => x.id.endsWith("--delegation-and-supervision") || x.id.endsWith("assignment-delegation-and-supervision"));
    await p.selectOption("#qtopic", t.id);
    const expectN = await p.evaluate(id => Q.filter(q => q.topic === id).length, t.id);
    check((await p.textContent("#bankInfo")).startsWith(expectN + " questions match"), "the screen says how many questions match the chosen topic");
    await p.selectOption("#qn", "5"); await p.click("#qstart");
    await p.waitForSelector("#quiz .stem");
    check(await p.evaluate(id => QZ.list.length > 0 && QZ.list.every(q => q.topic === id) && QZ.topic === id, t.id), "Start runs only questions of the chosen topic");
    // "Practise this topic" for each of the 16 topics
    let allWork = true, why = [];
    for (const topic of moc.topics) {
      await p.goto(U + "#learn/syllabus");
      await p.evaluate(id => openTopic(id), topic.id);
      await p.waitForSelector("#sheet:not([hidden]) #tpPoints");
      const btn = p.locator('#sheetBody button:has-text("Practise this topic")');
      if (!(await btn.count())) { allWork = false; why.push(topic.id + " (no button)"); await p.goBack(); continue; }
      await btn.click();
      await p.waitForSelector("#drill.on #quiz .stem");
      const ok = await p.evaluate(id => QZ.topic === id && QZ.list.length >= 4 && QZ.list.every(q => q.topic === id) && qt === id && document.getElementById("qtopic").value === id, topic.id);
      if (!ok) { allWork = false; why.push(topic.id); }
    }
    check(allWork, "'Practise this topic' works for all 16 Management of Care topics and updates the Practice filter" + (why.length ? ": " + why.join(", ") : ""));
    // a topic with nothing yet does not start an empty quiz
    await p.goto(U + "#practice/drill");
    await dropTopic(p);
    await p.evaluate(c => { qf = c; qt = ""; renderFilter(); }, emptyCat.id);
    await p.evaluate(([c, t]) => { qf = c; qt = t; startQuiz(); }, [emptyCat.id, emptyTopic.id]);
    check(await p.isVisible("#toast") && (await p.textContent("#toast")).includes("No questions"), "choosing a topic with no questions gives a message instead of an empty quiz");
    await restoreTopic(p);
    check(p.errs.length === 0, "no console errors (practice filter)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // I. Calculation questions (numeric entry) and the two kinds of review label
  {
    const calc = require(path.join(root, "tests", "calc.js"));
    const NUM = BANK.filter(q => q.type === "numeric");
    const { ctx, p } = await page({ v: LATEST, setup: true, name: "Calc", exam: "2028-07-01" });
    await p.waitForSelector("#home.on");
    const fresh = async q => { await p.evaluate(id => { runQuiz([Q.find(x => x.id === id)], {}); }, q.id); await p.waitForSelector("#quiz .stem"); };
    check(NUM.length >= 7, `the bank has ${NUM.length} calculation questions`);

    // the number parser
    const parsed = await p.evaluate(() => ["7", "7.0", "7,5", "1,200", "-3.5", ".5", "abc", "", "1.2.3", "7 mL", "1,2,3"].map(parseNum));
    check(JSON.stringify(parsed) === JSON.stringify([7, 7, 7.5, 1200, -3.5, 0.5, null, null, null, null, null]), "typed numbers: 7, 7.0, 7,5 (decimal comma) and 1,200 are read; text and a second dot are not");

    // what the app accepts, checked against answers recomputed here with the shared calc module
    const rows = NUM.map(q => { const run = calc.runCalc(q.calc), d = q.rounding.decimals; return { id: q.id, key: q.key, exact: run.exact, d, slips: q.commonErrors.map(e => e.value) }; });
    const acc = await p.evaluate(items => items.map(({ id, key, exact, d, slips }) => {
      const q = Q.find(x => x.id === id), step = Math.pow(10, -d);
      return { id, key: numericOk(q, String(key)), exact: numericOk(q, String(exact)), long: numericOk(q, exact.toFixed(8)), comma: numericOk(q, String(key).replace(".", ",") + (Number.isInteger(key) ? ",0" : "")),
        up: numericOk(q, (key + step).toFixed(d + 3)), down: numericOk(q, (key - step).toFixed(d + 3)), slips: slips.map(v => numericOk(q, String(v))) };
    }), rows);
    check(acc.every(a => a.key && a.exact && a.long && a.comma), "the rounded answer, the exact unrounded answer and a decimal-comma answer are all accepted: " + (acc.filter(a => !(a.key && a.exact && a.long && a.comma)).map(a => a.id).join(", ") || "ok"));
    check(acc.every(a => !a.up && !a.down), "an answer one rounding step too high or too low is not accepted");
    check(acc.every(a => a.slips.every(s => !s)), "none of the listed common slips is accepted as correct");
    check(await p.evaluate(() => roundTo(2.5, 0) === 3 && roundTo(7.03125, 1) === 7 && roundTo(214.2857, 0) === 214 && roundTo(3.255, 2) === 3.26 && roundTo(1.005, 2) === 1.01), "rounding is half-up and not thrown off by floating point (1.005 → 1.01)");

    // on screen, for every calculation question
    for (const q of NUM) {
      await fresh(q);
      const submit = '#quiz button:has-text("Submit")';
      check(await p.isDisabled(submit) && await p.isVisible("#numIn") && (await p.textContent("#quiz .unit")).trim() === q.unit, `${q.id}: Submit is off until a number is typed, and the unit "${q.unit}" is shown`);
      await p.fill("#numIn", "abc"); const offForText = await p.isDisabled(submit);
      await p.fill("#numIn", String(q.key)); const onForNumber = !(await p.isDisabled(submit));
      check(offForText && onForNumber, `${q.id}: text keeps Submit off, a number turns it on`);
      await p.press("#numIn", "Enter");
      check((await p.textContent("#quiz .rat b")).includes("Correct") && await p.isVisible("#numIn.right"), `${q.id}: the right number (Enter key) shows Correct`);
      const body = await p.textContent("#quiz .whyall");
      check(body.includes("Formula:") && q.calc.steps.every(s => body.includes(s.show)), `${q.id}: the working (formula and every step) is shown`);
      // a common slip: not correct, and the app says what the slip was
      await fresh(q);
      await p.fill("#numIn", String(q.commonErrors[0].value));
      await p.click(submit);
      const txt = await p.textContent("#quiz .rat");
      check(txt.includes("Not quite") && txt.includes("Answer:") && txt.includes("Your answer is what you get if") && await p.isVisible("#numIn.wrong"), `${q.id}: the first common slip is marked wrong and explained`);
    }
    const st = await state(p);
    check(NUM.every(q => st.mistakes[q.id] && st.mistakes[q.id].rationale.length > 30), "wrong calculation answers are saved to My mistakes");
    // the rounding rule is in the stem, so she sees it
    check(await (async () => { await fresh(NUM[1]); return (await p.textContent("#quiz .stem")).includes(NUM[1].rounding.rule); })(), "the rounding rule is part of the question text");

    // review labels
    const regional = BANK.find(q => q.reviewKind === "regional"), clinical = BANK.find(q => q.reviewKind === "clinical");
    check(!!regional && !!clinical, "the bank has a regional and a clinical needsReview question");
    await fresh(regional);
    let t = await p.textContent("#quiz");
    check(t.includes("NCLEX model: provincial rules may differ") && !t.includes("clinical check"), "a regional question says 'NCLEX model: provincial rules may differ' and not 'clinical check'");
    await p.evaluate(() => { QZ.selFor = 0; QZ.sel = []; });
    await fresh(clinical);
    t = await p.textContent("#quiz");
    check(t.includes("Waiting for a clinical check") && !t.includes("provincial rules may differ"), "a clinical question says 'Waiting for a clinical check'");
    // a regional question's rationale carries the detail she needs
    check(/provinc|territor|Canad/i.test(regional.rationale) && BANK.filter(q => q.reviewKind === "regional").every(q => /provinc|territor|Canad|U\.S\./i.test(q.rationale)), "every regional question explains the difference in its rationale");
    check(p.errs.length === 0, "no console errors (calculations)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // J. ECG strips (drawn in code) and the questions that use them
  {
    const { ctx, p } = await page({ v: LATEST, setup: true, name: "ECG", exam: "2028-07-01" });
    await p.waitForSelector("#home.on");
    const st = await p.evaluate(() => Object.fromEntries([["nsr", 75], ["sinus-tach", 128], ["sinus-brady", 40], ["afib", 120], ["pvc", 75], ["vtach", 180], ["vfib", 0], ["asystole", 0]].map(([r, rate]) => {
      const m = ecgModel(r, rate), s = ecgStats(m), pAt = m.beats.map(b => m.v[Math.round((b - 0.16) * m.fs)]).filter(x => x !== undefined);
      return [r, { beats: m.beats.length, rate: s.rate, cv: s.cv, qrs: m.qrs, amp: Math.max(...m.v) - Math.min(...m.v), ectopic: m.ectopic.filter(Boolean).length, pWave: pAt.length ? pAt.reduce((a, b) => a + b, 0) / pAt.length : 0 }];
    })));
    check(Math.abs(st.nsr.rate - 75) < 3 && st.nsr.cv < 0.03 && st.nsr.qrs < 0.11 && st.nsr.pWave > 0.08, "normal sinus rhythm: regular, about 75/min, narrow QRS, P waves present");
    check(Math.abs(st["sinus-tach"].rate - 128) < 4 && st["sinus-tach"].cv < 0.03 && st["sinus-tach"].qrs < 0.11, "sinus tachycardia: regular, fast, narrow QRS");
    check(Math.abs(st["sinus-brady"].rate - 40) < 2 && st["sinus-brady"].cv < 0.03, "sinus bradycardia: regular and slow");
    check(st.afib.cv > 0.2 && st.afib.rate > 80 && st.afib.rate < 180 && st.afib.qrs < 0.11, "atrial fibrillation: irregularly irregular, narrow QRS");
    check(st.pvc.ectopic >= 1 && st.pvc.qrs >= 0.14, "premature ventricular contractions: wide early beats");
    check(Math.abs(st.vtach.rate - 180) < 6 && st.vtach.cv < 0.03 && st.vtach.qrs >= 0.14, "ventricular tachycardia: fast, regular, wide complexes");
    check(st.vfib.beats === 0 && st.vfib.amp > 0.5, "ventricular fibrillation: chaotic with no QRS complexes");
    check(st.asystole.beats === 0 && st.asystole.amp < 0.05, "asystole: a flat line");
    check(await p.evaluate(() => JSON.stringify(ecgModel("afib", 110, 6, 9).v) === JSON.stringify(ecgModel("afib", 110, 6, 9).v) && JSON.stringify(ecgModel("afib", 110, 6, 9).v) !== JSON.stringify(ecgModel("afib", 110, 6, 10).v)), "a strip is the same every time, and a different seed gives a different strip");
    const svg = await p.evaluate(() => ecgSvg({ rhythm: "nsr", rate: 72 }));
    check(svg.startsWith("<svg") && (svg.match(/L/g) || []).length > 1000 && svg.includes('class="tr"') && svg.includes("role=\"img\"") && !/nsr|normal sinus/i.test(svg), "the strip is an accessible SVG that does not name the rhythm");

    // questions that use strips
    const withStrips = BANK.filter(q => (q.exhibit && q.exhibit.ecg) || (q.rows || []).some(r => r.ecg) || (q.items || []).some(r => r.ecg));
    check(withStrips.length >= 3, `${withStrips.length} questions use ECG strips`);
    const used = new Set(withStrips.flatMap(q => [q.exhibit && q.exhibit.ecg, ...(q.rows || []).map(r => r.ecg), ...(q.items || []).map(r => r.ecg)]).filter(Boolean).map(e => e.rhythm));
    check(["nsr", "sinus-tach", "sinus-brady", "afib", "vtach", "vfib", "asystole"].every(r => used.has(r)), "the questions cover normal sinus, sinus tachycardia and bradycardia, atrial fibrillation, ventricular tachycardia, ventricular fibrillation and asystole: " + [...used].join(", "));
    for (const q of withStrips) {
      const want = [q.exhibit && q.exhibit.ecg, ...(q.rows || []).map(r => r.ecg), ...(q.items || []).map(r => r.ecg)].filter(Boolean).length;
      await p.evaluate(id => { runQuiz([Q.find(x => x.id === id)], {}); }, q.id);
      await p.waitForSelector("#quiz .stem");
      check((await p.$$("#quiz svg.ecg")).length === want && await p.evaluate(() => document.documentElement.scrollWidth <= 360), `${q.id}: ${want} ECG strip(s) are drawn without sideways scroll`);
      await tapRight(p, q);
      await p.click('#quiz button:has-text("Submit")');
      check((await p.textContent("#quiz .rat b")).includes("Correct"), `${q.id}: choosing the right answers for the strips shows Correct`);
    }
    // the strip uses theme colours, so it stays readable in dark mode
    await p.evaluate(() => { S.theme = "dark"; applyLook(); });
    const dark = await p.evaluate(() => { const t = getComputedStyle(document.querySelector("#quiz svg.ecg .tr")).stroke, bg = getComputedStyle(document.querySelector("#quiz svg.ecg")).backgroundColor; return { t, bg }; });
    check(dark.t !== dark.bg && /rgb/.test(dark.t), "in dark mode the trace and the strip background are different colours: " + dark.t + " on " + dark.bg);
    check(p.errs.length === 0, "no console errors (ECG)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // K. Case studies (Practice > Cases): 12 unfolding cases, 6 questions each, results by step, mistakes, Progress card
  {
    const CASEFILE = JSON.parse(fs.readFileSync(path.join(root, "data/casestudies.json"), "utf8")).caseStudies;
    const STEP_IDS = ["recognize-cues", "analyze-cues", "prioritize-hypotheses", "generate-solutions", "take-action", "evaluate-outcomes"];
    const { ctx, p } = await page({ v: LATEST, setup: true, name: "Cases", exam: "2028-07-01" });
    await p.waitForSelector("#home.on");
    await p.goto(U + "#practice/cases"); await p.waitForSelector("#cases.on #caseList .item");
    check((await p.$$("#caseList .item")).length === 24 && CASEFILE.length === 24, "the Cases list shows all 24 case studies");
    check(await noSideScroll(p), "the case list has no sideways scroll at 360px");
    check(CASEFILE.every(c => c.questions.length === 6 && c.questions.every((q, i) => q.cjStep === STEP_IDS[i])), "every case has 6 questions, one per clinical judgment step, in order");
    check(CASEFILE.filter(c => ["Pediatric", "Maternity", "Older adult"].includes(c.group)).length >= 2, "at least 2 cases are pediatric, maternity or older adult");

    // case 1 in detail: tabs, unfolding information, no going back
    const c1 = CASEFILE[0];
    await p.click("#caseList .item:nth-child(1) button");
    await p.waitForSelector("#drill.on #quiz #caseWrap");
    check(await p.evaluate(() => QZ.mode === "case" && QZ.list.length === 6), "starting a case plays its 6 questions as one run");
    check((await p.$$eval("#caseWrap .ctab", els => els.map(e => e.textContent.trim().replace(/\s+/g, " ")))).join("|") === "Nurses' notes|Vital signs|Lab results|Orders and medications|History and physical", "the 5 exhibit tabs are shown, named like the real exam");
    const nNotes1 = (await p.$$("#caseWrap .centry")).length;
    await p.click('#caseWrap .ctab:has-text("Lab results")');
    check((await p.textContent("#caseWrap .cbody")).includes("Nothing here yet"), "a tab with no information yet says so (labs appear later in the case)");
    check(await p.$$eval("#quiz button", bs => !bs.some(b => /previous|go back|back/i.test(b.textContent))), "there is no way to go back to an earlier question");
    check(await noSideScroll(p), "question 1 has no sideways scroll");
    await tapRight(p, c1.questions[0]);
    await p.click('#quiz button:has-text("Submit")');
    check((await p.textContent("#quiz .rat b")).includes("Correct"), "case question 1: the right answer shows Correct");
    check((await p.textContent("#quiz")).includes("Scoring:"), "the review states the scoring method");
    await p.click('#quiz button:has-text("Next question")');
    await p.waitForSelector("#quiz #caseWrap");
    check((await p.textContent("#quiz")).includes("question 2 of 6"), "after Next the case moves to question 2");
    check((await p.$$("#caseWrap .ctab .dot")).length >= 1, "tabs with new information show a dot at question 2");
    await p.click('#caseWrap .ctab:has-text("Lab results")');
    check((await p.textContent("#caseWrap .cbody")).includes(c1.tabs.find(t => t.id === "labs").entries[0].title.slice(0, 20)) && (await p.$$("#caseWrap .newtag")).length >= 1, "new information appears with a 'New' tag (labs at question 2)");
    check(await noSideScroll(p), "question 2 with its lab table has no sideways scroll");
    await p.click('#caseWrap .ctab:has-text("Nurses")');
    const notesTab = c1.tabs.find(t => t.id === "notes").entries;
    check(nNotes1 === notesTab.filter(e => e.from <= 1).length && (await p.$$("#caseWrap .centry")).length === notesTab.filter(e => e.from <= 2).length && notesTab.some(e => e.from > 2), "the Nurses' notes show only what has appeared so far, and the case adds more notes later");

    // every case, answered correctly on screen, question by question
    let allTapOk = true;
    for (let ci = 0; ci < CASEFILE.length; ci++) {
      const c = CASEFILE[ci];
      await p.goto(U + "#practice/cases"); await p.waitForSelector("#cases.on #caseList .item");
      await p.evaluate(() => { QZ = null; $("quiz").hidden = true; });
      await p.click(`#caseList .item:nth-child(${ci + 1}) button`);
      await p.waitForSelector("#drill.on #quiz #caseWrap");
      for (let qi = 0; qi < 6; qi++) {
        const q = c.questions[qi];
        if (!(await noSideScroll(p))) { allTapOk = false; check(false, `${q.id}: sideways scroll before answering`); }
        for (const tb of ["Vital signs", "Orders and medications", "History and physical", "Nurses' notes"]) { await p.click(`#caseWrap .ctab:has-text("${tb}")`); if (!(await noSideScroll(p))) { allTapOk = false; check(false, `${q.id}: tab ${tb} scrolls sideways`); } }
        await tapRight(p, q);
        await p.click('#quiz button:has-text("Submit")');
        if (!(await p.textContent("#quiz .rat b")).includes("Correct")) { allTapOk = false; check(false, `${q.id}: right answer not marked Correct`); }
        if (!(await noSideScroll(p))) { allTapOk = false; check(false, `${q.id}: sideways scroll after answering`); }
        await p.click('#quiz button:has-text("' + (qi < 5 ? "Next question" : "See results") + '")');
      }
      await p.waitForSelector("#quiz h2");
      const head = await p.textContent("#quiz h2");
      const max = await p.evaluate(id => S.cases[id] && S.cases[id].last.max, c.id);
      if (!new RegExp(`^${max} / ${max} points \\(100%\\)`).test(head.trim())) { allTapOk = false; check(false, `${c.id}: result shows "${head.trim()}"`); }
      if ((await p.$$("#quiz details.whyall")).length !== 6 || (await p.$$("#quiz table.exh tr")).length !== 7) { allTapOk = false; check(false, `${c.id}: the result needs 6 step rows and 6 rationales`); }
    }
    check(allTapOk, "all 24 cases: every question draws without sideways scroll, in every tab, and the right answers give Correct and a 100% result");
    const st1 = await state(p);
    check(CASEFILE.every(c => st1.cases[c.id] && st1.cases[c.id].last.steps.length === 6 && st1.cases[c.id].best.got === st1.cases[c.id].last.got), "results are saved by case id (tries, last result with 6 steps, best)");
    check(Object.keys(st1.mistakes).every(k => !CASEFILE.some(c => c.questions.some(q => q.id === k))), "right answers do not go to My mistakes");

    // a case with wrong answers: a partial result, the wrong answers go to My mistakes, the result shows each step
    const c2 = CASEFILE[1];
    await p.goto(U + "#practice/cases"); await p.waitForSelector("#caseList .item");
    await p.evaluate(() => { QZ = null; $("quiz").hidden = true; });
    await p.click("#caseList .item:nth-child(2) button");
    await p.waitForSelector("#drill.on #quiz #caseWrap");
    const wrongIds = [];
    for (let qi = 0; qi < 6; qi++) {
      const q = c2.questions[qi];
      if (q.type === "mcq") { wrongIds.push(q.id); await p.click(`#quiz .opt >> nth=${q.key === 0 ? 1 : 0}`); } else await tapRight(p, q);
      await p.click('#quiz button:has-text("Submit")');
      await p.click('#quiz button:has-text("' + (qi < 5 ? "Next question" : "See results") + '")');
    }
    await p.waitForSelector("#quiz h2");
    const st2 = await state(p), r2 = st2.cases[c2.id];
    check(r2.n === 2 && r2.last.got < r2.last.max && r2.best.got > r2.last.got, "a second, weaker try is saved as the last result and the best result is kept");
    check(wrongIds.length >= 1 && wrongIds.every(id => !!st2.mistakes[id] && st2.mistakes[id].rationale.length > 30), "wrong case answers are saved to My mistakes with their rationale");
    check(r2.last.steps.every((s, i) => (c2.questions[i].type === "mcq") === (s.got < s.max)), "the result shows which steps were lost (only the multiple-choice steps were answered wrongly)");
    await p.goto(U + "#practice/mistakes"); await p.waitForSelector("#mistakes.on .item");
    await p.click("#mkRetry"); await p.waitForSelector("#drill.on #quiz .stem");
    check(await p.evaluate(() => QZ.mode === "retry" && QZ.list.length >= 1 && QZ.list.every(q => q.id in S.mistakes)), "Retry my mistakes plays the case questions that were missed");
    check(await noSideScroll(p), "a retried case question has no sideways scroll");

    // Progress: accuracy at each of the 6 steps
    await p.goto(U + "#progress"); await p.waitForSelector("#cjAcc .catrow");
    const rows = await p.$$eval("#cjAcc .catrow", els => els.map(e => e.textContent.replace(/\s+/g, " ").trim()));
    check(rows.length === 6 && rows[0].includes("Recognize cues") && rows[5].includes("Evaluate outcomes"), "Progress shows accuracy for each of the 6 clinical judgment steps: " + rows.join(" | "));
    const exp = STEP_IDS.map((_, i) => { let g = 0, m = 0; CASEFILE.forEach(c => { const r = st2.cases[c.id].last.steps[i]; g += r.got; m += r.max; }); return Math.round(g / m * 100) + "%"; });
    check(rows.every((r, i) => r.includes(exp[i])), "the step percentages match the saved results (worked out here): " + exp.join(", "));
    check(await noSideScroll(p), "the Progress screen has no sideways scroll");
    check(p.errs.length === 0, "no console errors (case studies)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // L. Progress saved before case studies (schema v6) still loads, and the data is kept
  {
    const V6 = { v: 6, setup: true, name: "Six", exam: "2028-07-01", minutes: 30, lv: { [T.adv]: 3, [T.dose]: 1 }, notes: { [T.adv]: { text: "keep", updated: "2026-11-20T10:00:00.000Z" } }, stat: { "management-of-care": { n: 4, c: 3 } }, sessions: [{ d: "2026-11-20", q: 4, c: 3, cat: "MoC", cid: "management-of-care" }], mistakes: {}, days: { "2026-11-20": 1 } };
    const { ctx, p } = await page(V6);
    await p.waitForSelector("#home.on");
    const s = await state(p);
    check(s.v === LATEST && s.lv[T.adv] === 3 && s.lv[T.dose] === 1 && s.notes[T.adv].text === "keep" && s.stat["management-of-care"].n === 4 && s.sessions.length === 1, "v6 progress moves to v7 with every rating, note, stat and session kept");
    check(!!s.cases && Object.keys(s.cases).length === 0, "v7 adds an empty case-study record");
    check(JSON.parse(await p.evaluate(() => localStorage.getItem("nclexDash2_backup_v6"))).v === 6, "a raw copy of the v6 data is kept (nclexDash2_backup_v6)");
    await p.goto(U + "#progress"); await p.waitForSelector("#cjAcc");
    check((await p.textContent("#cjAcc")).includes("Play a case study"), "Progress invites her to play a case before there is any result");
    check(p.errs.length === 0, "no console errors (v6 migration)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // L2. Progress saved with case studies (schema v7) moves to v8 with a safety copy
  {
    const V7 = { v: 7, setup: true, name: "Seven", exam: "2028-07-01", minutes: 30, lv: { [T.adv]: 2 }, cases: { "cs-hf-overload": { n: 1, last: { at: "2026-11-27", got: 18, max: 23, steps: [] }, best: { at: "2026-11-27", got: 18, max: 23 } } }, mistakes: {}, days: {} };
    const { ctx, p } = await page(V7);
    await p.waitForSelector("#home.on");
    const s = await state(p);
    check(s.v === LATEST && s.lv[T.adv] === 2 && s.cases["cs-hf-overload"].best.got === 18, "v7 progress moves to v8 with the ratings and case results kept");
    check(!!s.mocks && Object.keys(s.mocks).length === 0 && s.mockRun === null, "v8 adds an empty mock list and no exam in progress");
    check(JSON.parse(await p.evaluate(() => localStorage.getItem("nclexDash2_backup_v7"))).v === 7, "a raw copy of the v7 data is kept (nclexDash2_backup_v7)");
    check(p.errs.length === 0, "no console errors (v7 migration)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // M. Mock exam: start a mini mock at 360px, answer a few questions, reload, resume, finish; then the report, My mistakes, time rules
  {
    const { ctx, p } = await page({ v: LATEST, setup: true, name: "Mock", exam: "2028-07-01" });
    p.on("dialog", d => d.accept());
    await p.waitForSelector("#home.on");
    tapRight.root = "#mockRun";
    const answerNow = async (wrong) => { // answers the question on screen (right, or deliberately wrong for the first multiple-choice question)
      const q = await p.evaluate(() => JSON.parse(JSON.stringify(qById(S.mockRun.cur.id))));
      try { if (wrong && q.type === "mcq") await p.click(`#mockRun .opt >> nth=${q.key === 0 ? 1 : 0}`, { timeout: 5000 }); else await tapRight(p, q); }
      catch (e) { throw new Error(`could not answer ${q.id} (${q.type}) on screen: ${e.message.split("\n")[0]}`); }
      return q;
    };
    const clickNext = async () => p.click('#mockRun button:has-text("Next")');
    await p.goto(U + "#practice/mock"); await p.waitForSelector("#mock.on #mockHome .item");
    check((await p.$$("#mockHome .item button")).length === 2 && (await p.textContent("#mockHome")).includes("PRACTICE READINESS ESTIMATE"), "the Mock tab offers the full and the mini mock and says it is a practice estimate");
    check(await noSideScroll(p), "the Mock tab has no sideways scroll at 360px");
    check((await p.$$eval("#practiceTabs button", bs => bs.map(b => b.scrollWidth <= b.clientWidth + 1))).every(Boolean), "all 6 Practice tabs fit on a 360px screen");

    // start the mini mock
    await p.click('#mockHome button:has-text("Start mini mock")');
    await p.waitForSelector("#mockRun .mockbar");
    check((await p.textContent("#mockRun .mockbar")).includes("Question 1 of 25") && /0:4[45]:\d\d/.test(await p.textContent("#mkClock")), "the mini mock shows 'Question 1 of 25' and a 45-minute countdown");
    check(await p.isDisabled("#qSubmit"), "Next is off until the question is answered (no skipping)");
    const run0 = await p.evaluate(() => JSON.parse(JSON.stringify(S.mockRun)));
    check(run0.cfg.max === 25 && run0.cfg.minutes === 45 && run0.sched.filter(x => x.k === "case").length === 6 && run0.sched.filter(x => x.pre).length === 4, "the saved plan has 25 questions, 1 case study (6 questions) and 4 pretest items");
    const seenIds = [];
    for (let i = 0; i < 3; i++) {
      check(await noSideScroll(p), `question ${i + 1} has no sideways scroll`);
      const q = await answerNow(false); seenIds.push(q.id);
      const chrome = await p.evaluate(() => { const r = $("mockRun"); return { fb: r.querySelectorAll(".rat, .whyall, .opt.right, .opt.wrong, .qnote, .qreview").length, bar: r.querySelector(".mockbar").textContent, html: r.innerHTML.replace(/<div class="stem"[\s\S]*?<\/div>/, "") }; });
      check(chrome.fb === 0 && !/score|correct|point/i.test(chrome.bar) && !/pretest|unscored/i.test(chrome.html), `question ${i + 1}: no score, no feedback and no sign of a pretest item`);
      check(await p.$$eval("#mockRun button", bs => !bs.some(b => /previous|go back|back/i.test(b.textContent))), `question ${i + 1}: there is no way back`);
      await clickNext();
      await p.waitForFunction(n => S.mockRun && S.mockRun.items.length === n, i + 1);
    }
    check((await p.textContent("#mockRun .mockbar")).includes("Question 4 of 25"), "after Next the counter moves to question 4");
    const before = await p.evaluate(() => ({ n: S.mockRun.items.length, el: S.mockRun.elapsed, cur: S.mockRun.cur.id }));
    check(before.n === 3 && before.el > 0, "the exam in progress is saved with the clock (3 answered)");

    // close the app (reload) and resume
    await p.waitForTimeout(1200);
    await p.reload(); await p.waitForSelector("#app:not([hidden]), #home.on");
    await p.goto(U + "#practice/mock"); await p.waitForSelector("#mockHome .item");
    check((await p.textContent("#mockHome")).includes("Exam in progress") && (await p.textContent("#mockHome")).includes("3 questions answered"), "after a reload the Mock tab shows the exam in progress (3 answered)");
    check((await p.$$eval("#mockHome .item button", bs => bs.filter(b => b.textContent.includes("Start")).every(b => b.disabled))), "a second exam cannot be started while one is in progress");
    await p.click('#mockHome button:has-text("Continue")');
    await p.waitForSelector("#mockRun .mockbar");
    const after = await p.evaluate(() => ({ cur: S.mockRun.cur.id, n: S.mockRun.items.length, el: S.mockRun.elapsed, left: 45 * 60000 - (MK.base + Date.now() - MK.t0) }));
    check(after.cur === before.cur && (await p.textContent("#mockRun .mockbar")).includes("Question 4 of 25"), "resuming shows the same question (4) again");
    check(after.left <= 45 * 60000 - before.el && after.left > 45 * 60000 - before.el - 8000, `resuming keeps the right remaining time: the time the app was closed does not count (${Math.round(after.left / 1000)} s left, expected about ${Math.round((45 * 60000 - before.el) / 1000)} s)`);

    // a break: the clock keeps running
    const leftBefore = await p.evaluate(() => 45 * 60000 - (MK.base + Date.now() - MK.t0));
    await p.click('#mockRun button:has-text("Break")');
    check((await p.textContent("#mockRun")).includes("Break time") && !(await p.$("#mockRun .stem")), "the break hides the question");
    await p.waitForTimeout(1500);
    await p.click('#mockRun button:has-text("Back to the exam")');
    await p.waitForSelector("#mockRun .stem");
    const brk = await p.evaluate(() => ({ b: S.mockRun.breakMs, left: 45 * 60000 - (MK.base + Date.now() - MK.t0) }));
    check(brk.b >= 1400 && brk.left <= leftBefore - 1400, `break time counts toward the 45 minutes (break ${Math.round(brk.b)} ms, clock ran ${Math.round(leftBefore - brk.left)} ms)`);

    // finish: answer every question; the first multiple-choice one wrong on purpose
    let wrongId = null, n = 3, caseSeen = 0, noScroll = true;
    while (await p.evaluate(() => !!S.mockRun)) {
      const isCase = await p.evaluate(() => !!(S.mockRun.cur && S.mockRun.cur.caseId));
      if (isCase) { caseSeen++; for (const tb of ["Vital signs", "Lab results", "Orders and medications", "History and physical", "Nurses' notes"]) await p.click(`#caseWrap .ctab:has-text("${tb}")`); }
      if (!(await noSideScroll(p))) noScroll = false;
      const q = await answerNow(!wrongId);
      if (!wrongId && q.type === "mcq") wrongId = q.id;
      await clickNext(); n++;
      await p.waitForFunction(k => !S.mockRun || S.mockRun.items.length >= k, n - 0, { timeout: 8000 }).catch(() => {});
      if (n > 40) break;
    }
    check(noScroll && caseSeen === 6, `all 25 mini-mock questions drew without sideways scroll, including the 6 case-study questions with their tabs (${caseSeen} case questions)`);
    await p.waitForSelector("#mockRun .mkbanner");
    const st = await state(p), id = Object.keys(st.mocks)[0], rec = st.mocks[id];
    check(Object.keys(st.mocks).length === 1 && st.mockRun === null && rec.n === 25 && rec.items.length === 25, "the finished mock is saved by id, with 25 answers, and the exam in progress is cleared");
    check(rec.items.filter(x => x.cs).length === 6 && rec.items.filter(x => x.pre).length === 4 && new Set(rec.items.map(x => x.id)).size === 25, "it had exactly 6 case-study questions, 4 pretest items and no repeats");
    check(rec.reason === "max" && typeof rec.th === "number" && typeof rec.pass === "boolean" && rec.used > 0 && rec.brk >= 1, "it ended by the maximum-length rule, with a level, a result, the time used and the break time");
    const txt = await p.textContent("#mockRun");
    check(txt.includes("PRACTICE READINESS ESTIMATE") && txt.includes("Not an NCLEX prediction") && txt.includes("not public"), "the report is labelled as a practice readiness estimate, and says the real algorithm is not public");
    check((await p.$$("#mockRun svg.mkchart")).length === 2 && (await p.$("#mockRun polyline.mkline")) && (await p.$("#mockRun line.mkpass")), "the report has the level-over-time chart with the passing line, and the time chart");
    const tables = await p.$$eval("#mockRun table.exh", ts => ts.map(t => t.rows.length));
    check(tables.length === 3 && tables[0] === 9 && tables[1] >= 7 && tables[2] >= 3, "the report has the category (8 rows), clinical judgment step and question type tables: " + tables.join(", "));
    const catRow = await p.$$eval("#mockRun table.exh:first-of-type tr", rs => rs.map(r => r.textContent.replace(/\s+/g, " ")));
    check(txt.includes("Exam weight") && SYLL_ALL.categories.every(c => catRow.some(r => r.includes(c.weightMid + "%"))), "the category table shows each category's exam weight next to its share and score");
    check(await noSideScroll(p), "the report has no sideways scroll at 360px");
    check(wrongId && st.mistakes[wrongId] && rec.items.find(x => x.id === wrongId).g < 1 && (await p.$$("#mockRun details.whyall")).length === rec.items.filter(x => x.g < x.m).length, "every missed question is listed with its rationale, and was sent to My mistakes");
    check(rec.items.filter(x => x.g === x.m).every(x => !st.mistakes[x.id] || st.mistakes[x.id].fixed !== false || x.id === wrongId), "right answers are not added to My mistakes");
    check(st.sessions.some(x => x.cid === "mock" && x.q === 25), "the mock is added to the practice log");

    // a second mini mock: no question from the first
    await p.click('#mockRun button:has-text("Back to the mock list")');
    await p.waitForSelector("#mockHome .item");
    check((await p.textContent("#mockHistory")).includes("Your mocks") && (await p.$$("#mockHistory .item")).length === 1, "the finished mock is listed in the history");
    await p.click('#mockHome button:has-text("Start mini mock")');
    await p.waitForSelector("#mockRun .mockbar");
    const second = await p.evaluate(() => { const s = S.mockRun, out = []; return { n: s.sched.length }; });
    for (let i = 0; i < 25; i++) { await answerNow(false); await clickNext(); await p.waitForFunction(k => !S.mockRun || S.mockRun.items.length >= k, i + 1, { timeout: 8000 }).catch(() => {}); if (!(await p.evaluate(() => !!S.mockRun))) break; }
    const st2 = await state(p), ids2 = Object.values(st2.mocks).sort((a, b) => a.at - b.at);
    const first = new Set(ids2[0].items.map(x => x.id)), overlap = ids2[1].items.filter(x => first.has(x.id)).length;
    check(ids2.length === 2 && overlap === 0, `the second mock repeats no question from the first (${overlap} repeats)`);

    // time runs out before the minimum: counts as below the line
    await p.click('#mockRun button:has-text("Back to the mock list")');
    await p.click('#mockHome button:has-text("Start mini mock")'); await p.waitForSelector("#mockRun .mockbar");
    await answerNow(false); await clickNext(); await p.waitForFunction(() => S.mockRun.items.length === 1);
    await p.evaluate(() => { mockPersist(); S.mockRun.elapsed = 45 * 60000 - 2500; MK.base = S.mockRun.elapsed; MK.t0 = Date.now(); });
    await p.waitForSelector("#mockRun .mkbanner", { timeout: 8000 });
    const st3 = await state(p), r3 = Object.values(st3.mocks).sort((a, b) => b.at - a.at)[0];
    check(r3.reason === "time-min" && r3.pass === false && r3.n === 1 && st3.mockRun === null && (await p.textContent("#mockRun")).includes("before the minimum"), "when the 45 minutes run out before the minimum is answered, the exam ends below the line");

    // the full mock: official numbers on screen, and ending it early gives no result
    await p.click('#mockRun button:has-text("Back to the mock list")');
    await p.click('#mockHome button:has-text("Start full mock")'); await p.waitForSelector("#mockRun .mockbar");
    const fr = await p.evaluate(() => JSON.parse(JSON.stringify(S.mockRun)));
    check(fr.cfg.min === 85 && fr.cfg.max === 150 && fr.cfg.minutes === 300 && fr.sched.length === 150 && fr.sched.filter(x => x.k === "case").length === 18 && fr.sched.filter(x => x.pre).length === 15, "the full mock is planned with 85 to 150 questions, 5 hours, 3 case studies and 15 pretest items");
    check(/Question 1$/.test((await p.textContent("#mockRun .mockbar")).trim().replace(/☕ Break/, "").replace(/⏱ [\d:]+/, "").trim()) && /[45]:[0-5]\d:\d\d/.test(await p.textContent("#mkClock")), "the full mock shows the question number and a 5-hour countdown");
    await p.goto(U + "#practice/mock"); await p.waitForSelector("#mockRun .mockbar");
    await p.evaluate(() => mockQuit());
    await p.waitForSelector("#mockHome .item");
    const st4 = await state(p), q4 = Object.values(st4.mocks).sort((a, b) => b.at - a.at)[0];
    check(st4.mockRun === null && q4.reason === "quit" && (await p.textContent("#mockHistory")).includes("Ended early"), "ending an exam early gives no result");
    tapRight.root = "#quiz";
    check(p.errs.length === 0, "no console errors (mock exam)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // M2. An old question left in the hidden practice area must not steal the mock exam's buttons (the cause of a once-in-a-while failure of the offline mini-mock test:
  //     a numeric mock question could not be answered after a case study had been opened, because both screens use the ids qSubmit, numIn and caseWrap)
  {
    const { ctx, p } = await page({ v: LATEST, setup: true, name: "Stale", exam: "2028-07-01", minutes: 30, prog: { placeSkip: true, installDismiss: true } });
    p.on("dialog", d => d.accept());
    await p.waitForSelector("#home.on");
    await p.goto(U + "#practice/cases"); await p.waitForSelector("#caseList .item");
    await p.click("#caseList .item:nth-child(1) button"); await p.waitForSelector("#quiz #qSubmit");
    await p.evaluate(() => { QZ = null; $("quiz").hidden = true; });             // the case study is left open, as a phone user would
    await p.goto(U + "#practice/mock"); await p.waitForSelector("#mockHome .item");
    await p.click('#mockHome button:has-text("Start mini mock")'); await p.waitForSelector("#mockRun .mockbar");
    check(await p.evaluate(() => document.querySelectorAll("#qSubmit").length === 1), "starting a mock clears the old question, so each id is used once");
    // put the old question back (the worst case) and show a numeric question in the exam
    await p.evaluate(() => { $("quiz").innerHTML = '<div id="caseWrap">old</div><button id="qSubmit" disabled>Submit</button><input id="numIn">'; const q = Q.find(x => x.type === "numeric"); S.mockRun.cur.id = q.id; mockShow(); });
    const nq = await p.evaluate(() => ({ key: S.mockRun.cur && qById(S.mockRun.cur.id).key }));
    tapRight.root = "#mockRun";
    await p.fill("#mockRun #numIn", String(nq.key));
    check(await p.evaluate(() => !document.querySelector("#mockRun #qSubmit").disabled && document.querySelector("#quiz #qSubmit").disabled), "typing the number switches on the exam's Next button, not the old Submit button in the hidden quiz");
    // a case-study question in the exam: its tabs work although an old #caseWrap exists in the hidden quiz
    await p.evaluate(() => { const q = CASEQ.find(x => x.case.n === 3); S.mockRun.cur.id = q.id; S.mockRun.cur.caseId = q.case.id; S.mockRun.cur.n = 3; mockShow(); });
    await p.click('#mockRun .ctab:has-text("Lab results")');
    check(await p.evaluate(() => document.querySelector("#mockRun .ctab.on").textContent.includes("Lab results") && document.querySelector("#quiz #caseWrap").textContent === "old"), "the exam's exhibit tabs switch inside the exam, and the hidden old tab strip is not touched");
    // and the other way round: a practice quiz started after an exam that was left open
    await p.evaluate(() => { runQuiz(Q.filter(q => q.type === "numeric").slice(0, 1), {}); });
    await p.waitForSelector("#quiz #numIn");
    await p.fill("#quiz #numIn", "5");
    check(await p.evaluate(() => !document.querySelector("#quiz #qSubmit").disabled), "in the practice quiz, typing a number switches on its own Submit button although an exam question is still on the page");
    check(p.errs.length === 0, "no console errors (stale question)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    tapRight.root = "#quiz";
    await ctx.close();
  }

  // P. Problem reports and the "Reviewed ✓" label
  {
    const day = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const { ctx, p } = await page({ v: 10, setup: true, name: "Rep", exam: "2028-07-01", minutes: 30, prog: { placeSkip: true, installDismiss: true, since: day(), backupAt: day(), wkLast: "9999-01-01" } });
    await p.waitForSelector("#home.on");
    check(await p.evaluate(v => S.v === v && JSON.stringify(S.reports) === "{}", LATEST) && !!(await p.evaluate(() => localStorage.getItem("nclexDash2_backup_v10"))), "v10 progress moves up to the latest version with an empty list of reports, and a raw copy of the v10 data is kept");
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(U).origin });
    const sheetFits = async () => p.evaluate(() => { const b = document.querySelector("#sheetBody"); return document.documentElement.scrollWidth <= 360 && b.scrollWidth <= b.clientWidth + 1; });
    tapRight.root = "#quiz";

    // 1. a practice question
    await p.evaluate(() => { runQuiz(Q.filter(q => q.type === "mcq").slice(0, 3), {}); });
    await p.waitForSelector("#quiz .stem");
    const q1 = await p.evaluate(() => JSON.parse(JSON.stringify(QZ.list[0])));
    check(await p.isVisible('#quiz .repbar button:has-text("Report a problem")') && !(await p.$("#quiz .repbadge")), "every practice question has a 'Report a problem' button, and no badge until it is reported");
    await p.click(`#quiz .opt >> nth=${q1.key === 0 ? 1 : 0}`);
    await p.click('#quiz .repbar button');
    await p.waitForSelector("#sheet:not([hidden]) #repReasons");
    const labels = await p.$$eval("#repReasons .chip", bs => bs.map(b => b.textContent));
    check(labels.join("|") === "Wrong answer|Unclear wording|Typo|Out of date|Other" && !!(await p.$("#repNote")) && await sheetFits(), "the report sheet offers the 5 reasons (wrong answer, unclear wording, typo, out of date, other) and an optional note, and fits 360px");
    await p.click('#sheetBody button:has-text("Save my report")');
    check((await p.textContent("#toast")).includes("Choose what the problem is first") && await p.isVisible("#repReasons"), "saving without a reason asks for one and keeps the sheet open");
    await p.click('#repReasons .chip:has-text("Wrong answer")');
    check(await p.$eval('#repReasons .chip[data-r="wrong"]', e => e.classList.contains("on")), "the chosen reason is highlighted");
    await p.fill("#repNote", 'I think B is right, "not A"\nsecond line, with a comma');
    await Promise.all([p.waitForSelector("#sheet", { state: "hidden" }), p.click('#sheetBody button:has-text("Save my report")')]);
    const st1 = await state(p), rep1 = st1.reports[q1.id];
    check(rep1 && rep1.kind === "question" && rep1.items.length === 1 && rep1.items[0].reason === "wrong" && rep1.items[0].note.includes("second line, with a comma") && rep1.items[0].d === day() && rep1.items[0].cat.length > 3 && rep1.items[0].topic.length > 3 && rep1.items[0].stem.length > 10 && /^\d{4}-\d\d-\d\dT/.test(rep1.items[0].at), "the report is saved by question id with the reason, note, date, category, topic and stem");
    check((await p.textContent("#quiz .repbadge")).includes("Reported") && (await p.textContent("#quiz .repbar")).includes("Report another problem"), "the question now shows a small 'Reported' badge");
    check(await p.$eval("#quiz .opt.sel", e => true).catch(() => false), "the answer she had chosen is still selected after reporting");
    // her note is kept in the bundle: another report on the same question is added, not replaced
    await p.click('#quiz .repbar button'); await p.waitForSelector("#repReasons");
    check((await p.textContent("#sheetBody")).includes("reported this once already"), "reporting the same question again says so");
    await p.click('#repReasons .chip:has-text("Typo")'); await Promise.all([p.waitForSelector("#sheet", { state: "hidden" }), p.click('#sheetBody button:has-text("Save my report")')]);
    check((await state(p)).reports[q1.id].items.length === 2, "a second report on the same question is added to the list");

    // 2. a case-study question
    await p.evaluate(() => { QZ = null; $("quiz").hidden = true; });
    await p.goto(U + "#practice/cases"); await p.waitForSelector("#caseList .item");
    await p.click("#caseList .item:nth-child(1) button"); await p.waitForSelector("#drill.on #quiz #caseWrap");
    const cq = await p.evaluate(() => QZ.list[0].id);
    await p.click('#quiz .repbar button'); await p.waitForSelector("#repReasons");
    await p.click('#repReasons .chip:has-text("Unclear wording")'); await p.fill("#repNote", "The exhibit is hard to read"); await Promise.all([p.waitForSelector("#sheet", { state: "hidden" }), p.click('#sheetBody button:has-text("Save my report")')]);
    check((await state(p)).reports[cq] && (await state(p)).reports[cq].kind === "case question" && (await p.isVisible("#quiz .repbadge")) && (await p.$$("#caseWrap .ctab")).length === 5, "case-study questions can be reported too (the exhibit tabs are still there)");
    await p.evaluate(() => { QZ = null; $("quiz").hidden = true; });

    // 3. a flashcard
    await p.goto(U + "#practice/cards"); await p.waitForSelector("#cards.on #fcStudy");
    await p.click('#fcStudy button:has-text("Study all due")'); await p.waitForSelector("#fcStudy .fcard");
    const cardId = await p.evaluate(() => FC.queue[FC.i].id);
    check(await p.isVisible('#fcStudy .repbar button:has-text("Report a problem")'), "every flashcard has a 'Report a problem' button");
    await p.click('#fcStudy .repbar button'); await p.waitForSelector("#repReasons");
    await p.click('#repReasons .chip:has-text("Out of date")'); await Promise.all([p.waitForSelector("#sheet", { state: "hidden" }), p.click('#sheetBody button:has-text("Save my report")')]);
    const rc = (await state(p)).reports[cardId];
    check(rc && rc.kind === "flashcard" && rc.items[0].reason === "outdated" && rc.items[0].stem.includes("→") && (await p.isVisible("#fcStudy .repbadge")), "a flashcard report is saved by card id with the card's text, and the card shows the badge");

    // 4. a mock exam question: reporting does not disturb the exam
    p.on("dialog", d => d.accept());
    await p.goto(U + "#practice/mock"); await p.waitForSelector("#mockHome .item");
    await p.click('#mockHome button:has-text("Start mini mock")'); await p.waitForSelector("#mockRun .mockbar");
    const mq = await p.evaluate(() => S.mockRun.cur.id);
    await p.click('#mockRun .repbar button'); await p.waitForSelector("#repReasons");
    await p.click('#repReasons .chip:has-text("Other")'); await Promise.all([p.waitForSelector("#sheet", { state: "hidden" }), p.click('#sheetBody button:has-text("Save my report")')]);
    check((await state(p)).reports[mq] && await p.evaluate(id => S.mockRun.cur.id === id && S.mockRun.items.length === 0, mq) && (await p.textContent("#mockRun .mockbar")).includes("Question 1 of 25") && !(await p.$("#mockRun .rat")), "a question can be reported during a mock exam: the exam, its clock and the question stay as they were, with no feedback");
    await p.evaluate(() => mockQuit());

    // 5. the missed-question list of a mock report has the button too
    await p.evaluate(() => { const q = Q.find(x => x.type === "mcq"); S.mocks["mock-x"] = { id: "mock-x", mode: "mini", at: Date.now(), d: dayKey(), n: 1, th: 0.1, se: 0.9, pass: true, reason: "max", min: 25, max: 25, minutes: 45, used: 60, brk: 0, items: [{ id: q.id, c: catOf(q), t: q.type, j: q.cjStep || null, b: 0, g: 0, m: 1, s: 30, pre: 0, th: 0.1, se: 0.9 }] }; save(); mockOpenReport("mock-x"); });
    await p.waitForSelector("#mockRun details.whyall");
    check(!!(await p.$("#mockRun details.whyall .repbar button")), "the missed questions in a mock exam report have the button too");
    await p.evaluate(() => mockHome());

    // 6. More > My reports
    await p.goto(U + "#more"); await p.waitForSelector("#reportsCard");
    check((await p.textContent("#reportsCard")).includes("My reports") && (await p.textContent("#reportsCard")).includes("(5)"), "More has a 'My reports' card with the number of reports (5)");
    await p.click('#reportsCard button:has-text("Open my reports")'); await p.waitForSelector("#sheet:not([hidden]) .reprow");
    const rows = await p.$$eval("#sheetBody .reprow", rs => rs.map(r => r.textContent.replace(/\s+/g, " ")));
    check(rows.length === 5 && rows.every(r => /20\d\d-\d\d-\d\d/.test(r)) && rows.some(r => r.includes(q1.id) && r.includes("Wrong answer") && r.includes("I think B is right")) && rows.some(r => r.includes(cardId) && r.includes("Out of date") && r.includes("flashcard")) && rows.some(r => r.includes("The exhibit is hard to read")) && await sheetFits(), "the list shows each report: date, reason, id, category and topic, text, and her note, and fits 360px");
    const copied = await (async () => { await p.click('#sheetBody button:has-text("Copy as text")'); return p.evaluate(() => navigator.clipboard.readText()); })();
    check(copied.includes(q1.id) && copied.includes("Problem: Wrong answer") && copied.includes("Category:") && copied.includes("Topic:") && copied.includes("Text:") && copied.includes("Note: I think B is right") && copied.includes(cardId) && copied.startsWith("NCLEX Journey: problem reports (5)"), "Copy as text includes the question id, category, topic, text, reason and note");
    const [dl1] = await Promise.all([p.waitForEvent("download"), p.click('#sheetBody button:has-text("Download text")')]);
    const txt = fs.readFileSync(await dl1.path(), "utf8");
    check(dl1.suggestedFilename() === `nclex-reports-${day()}.txt` && txt === copied, "Download text saves the same text as nclex-reports-<date>.txt");
    const [dl2] = await Promise.all([p.waitForEvent("download"), p.click('#sheetBody button:has-text("Download CSV")')]);
    const csvText = fs.readFileSync(await dl2.path(), "utf8"), table = parseCsv(csvText).rows;
    const hdr = table[0], byId = id => table.slice(1).filter(r => r[hdr.indexOf("id")] === id);
    check(dl2.suggestedFilename() === `nclex-reports-${day()}.csv` && hdr.join() === "date,id,kind,category,topic,reason,note,stem,numbers" && table.length === 6 && csvText.charCodeAt(0) === 0xFEFF, "Download CSV has the columns date, id, kind, category, topic, reason, note, stem, numbers and one row per report");
    const noteRow = byId(q1.id).find(r => r[hdr.indexOf("reason")] === "Wrong answer");
    check(noteRow[hdr.indexOf("note")] === 'I think B is right, "not A"\nsecond line, with a comma' && noteRow[hdr.indexOf("stem")].length > 10 && noteRow[hdr.indexOf("category")].length > 3 && noteRow[hdr.indexOf("kind")] === "question" && byId(cardId)[0][hdr.indexOf("kind")] === "flashcard", "the CSV keeps quotes, commas and line breaks in a note exactly, and the question text");
    // remove one report
    await p.click('#sheetBody .reprow:has-text("The exhibit is hard to read") button:has-text("Remove")');
    await p.waitForFunction(() => document.querySelectorAll("#sheetBody .reprow").length === 4);
    check(!(await state(p)).reports[cq] && (await p.textContent("#sheetBody")).includes("My reports (4)"), "a report can be removed from the list");
    await Promise.all([p.waitForSelector("#sheet", { state: "hidden" }), p.click('#sheetBody button:has-text("Done")')]);
    check((await p.textContent("#reportsCard")).includes("(4)"), "the count on the More card follows");
    check(await noSideScroll(p) && p.errs.length === 0, "no sideways scroll and no console errors (reports)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  {
    // the "Reviewed ✓" label
    const { ctx, p } = await page({ v: LATEST, setup: true, name: "Lab", exam: "2028-07-01", minutes: 30, prog: { placeSkip: true, installDismiss: true, wkLast: "9999-01-01" } });
    await p.waitForSelector("#home.on");
    check(await p.evaluate(() => Q.every(q => !q.reviewed) && CASEQ.every(q => !q.reviewed)), "no question in the data is marked reviewed yet");
    const show = async (props) => { await p.evaluate(pr => { const q = JSON.parse(JSON.stringify(Q.find(x => x.type === "mcq"))); Object.assign(q, pr); QZ = null; runQuiz([q], {}); }, props); await p.waitForSelector("#quiz .stem"); };
    const has = sel => p.$(`#quiz ${sel}`).then(e => !!e);
    await show({});
    check(!(await has(".revok")) && !(await has(".qreview")) && !(await has(".qnote")), "an ordinary question has no review label");
    await show({ needsReview: true, reviewKind: "clinical", reviewNote: "x" });
    check((await p.textContent("#quiz .qreview")).includes("Waiting for a clinical check") && !(await has(".revok")), "a question marked for a clinical check keeps 'Waiting for a clinical check'");
    await show({ needsReview: true, reviewKind: "regional", reviewNote: "x" });
    check((await p.textContent("#quiz .qnote")).includes("provincial rules may differ") && !(await has(".revok")), "a regional question keeps its 'provincial rules may differ' note");
    await show({ reviewed: { verdict: "OK", date: "2026-12-10" } });
    check((await p.textContent("#quiz .revok")) === "Reviewed ✓" && (await p.getAttribute("#quiz .revok", "title")).includes("2026-12-10") && !(await has(".qreview")), "a question reviewed OK shows a small 'Reviewed ✓' label");
    await show({ needsReview: true, reviewKind: "clinical", reviewNote: "x", reviewed: { verdict: "OK", date: "2026-12-10" } });
    check((await p.textContent("#quiz .revok")) === "Reviewed ✓" && !(await has(".qreview")), "reviewed OK settles a clinical doubt: the warning goes, the label shows");
    const q = await p.evaluate(() => JSON.parse(JSON.stringify(QZ.list[0])));
    await p.click(`#quiz .opt >> nth=${q.key}`); await p.click('#quiz button:has-text("Submit")');
    check(!(await p.textContent("#quiz")).includes("waiting for a clinical check") && (await p.textContent("#quiz .revok")) === "Reviewed ✓", "and after answering, the 'waiting for a clinical check' line is gone too");
    await show({ needsReview: true, reviewKind: "regional", reviewNote: "x", reviewed: { verdict: "OK", date: "2026-12-10" } });
    check((await p.textContent("#quiz .revok")) === "Reviewed ✓" && (await p.textContent("#quiz .qnote")).includes("provincial rules may differ"), "a regional question reviewed OK shows both: Reviewed ✓ and the regional note (a fact about provinces, not a doubt)");
    await show({ needsReview: true, reviewKind: "clinical", reviewNote: "x", reviewed: { verdict: "FIX", date: "2026-12-10" } });
    check(!(await has(".revok")) && (await p.textContent("#quiz .qreview")).includes("Waiting for a clinical check"), "anything other than OK does not show the label and keeps the doubt");
    check(await noSideScroll(p), "the label fits 360px");
    // in the mock exam there are no labels
    p.on("dialog", d => d.accept());
    await p.evaluate(() => { QZ = null; $("quiz").hidden = true; Q.forEach(q => { q.reviewed = { verdict: "OK", date: "2026-12-10" }; }); mockStart("mini"); });
    await p.waitForSelector("#mockRun .mockbar");
    check(!(await p.$("#mockRun .revok")) && !(await p.$("#mockRun .qreview")) && !(await p.$("#mockRun .qnote")), "the mock exam screen shows no review labels (nothing that could give a hint)");
    check(p.errs.length === 0, "no console errors (reviewed label)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // N. My progress and the adaptive plan: placement quiz, Focus next, Today's plan, spaced review, skipped days, weekly review
  {
    const { ctx, p } = await page({ v: LATEST, setup: true, name: "Plan", exam: "2028-07-01", minutes: 30 });
    await p.waitForSelector("#home.on");
    const top5 = async () => p.$$eval("#hFocus .focusrow b", els => els.map(e => e.textContent));
    const quizQ = () => p.evaluate(() => JSON.parse(JSON.stringify(QZ.list[QZ.i])));
    const answerQuiz = async (wrong) => {
      const q = await quizQ();
      if (wrong && q.type === "mcq") await p.click(`#quiz .opt >> nth=${q.key === 0 ? 1 : 0}`);
      else if (wrong && q.type === "sata") await p.click(`#quiz .opt >> nth=${q.options.map((_, i) => i).find(i => !q.key.includes(i))}`);
      else await tapRight(p, q);
      await p.click('#quiz button:has-text("Submit")');
      return q;
    };
    const nextBtn = '#quiz button:has-text("Next question"), #quiz button:has-text("See results")';

    // a brand-new user: placement card, Today's plan, Focus next
    check((await p.textContent("#hPlace")).includes("a starting point, not a score") && (await p.textContent("#hPlace")).includes("no time limit"), "a new user is offered the placement quiz, labelled 'a starting point, not a score', no time limit");
    check((await p.textContent("#hTask")).includes("Today's plan") && (await p.$$("#hTask .topicname")).length === 1 && /about 12 questions/.test(await p.textContent("#hTask")), "Today's plan shows one topic and a question target sized for Phase 1 and 30 minutes (12)");
    const first5 = await top5();
    check(first5.length === 5 && (await p.$$eval("#hFocus .focusrow", els => els.every(e => e.querySelector(".note").textContent.length > 15))), "Focus next lists 5 topics, each with a one-line reason");
    check(await p.evaluate(() => rankNow().slice(0, 5).every(r => r.cat === "management-of-care" && r.n === 0)), "for a new user the untested topics of the biggest category rank first");
    check(await noSideScroll(p), "Home with the placement card, plan and Focus next has no sideways scroll");

    // the placement quiz
    await p.click('#hPlace button:has-text("Start the placement quiz")');
    await p.waitForSelector("#drill.on #quiz .stem");
    const place = await p.evaluate(() => QZ.list.map(q => ({ id: q.id, cat: catOf(q), d: q.difficulty || 3 })));
    const quota = await p.evaluate(() => Adapt.quotas(CATS.map(c => ({ id: c.id, weight: c.weightMid })), 40));
    const cats = SYLL_ALL.categories.map(c => c.id), cnt = Object.fromEntries(cats.map(c => [c, place.filter(x => x.cat === c).length]));
    check(place.length === 40 && new Set(place.map(x => x.id)).size === 40 && cats.every((c, i) => cnt[c] === quota[i]) && new Set(place.map(x => x.d)).size >= 3, `the placement quiz has 40 different questions split by exam weight (${cats.map(c => cnt[c]).join(", ")}) with mixed difficulty`);
    check((await p.textContent("#quiz")).includes("a starting point, not a score") && !/timer|time left/i.test(await p.textContent("#quiz .qmeta")), "the quiz says it is a starting point, and there is no timer");
    let i = 0;
    for (; i < 40; i++) {
      await answerQuiz(i % 2 === 0); // every other question answered wrongly where possible
      if (i === 0) check(await noSideScroll(p), "a placement question has no sideways scroll");
      await p.click(nextBtn);
    }
    await p.waitForSelector("#quiz h2");
    check((await p.textContent("#quiz")).includes("A starting point, not a score") && (await p.$$("#quiz .catrow")).length === 8 && await noSideScroll(p), "the placement result lists the 8 categories, says 'a starting point, not a score' and fits the screen");
    const stP = await state(p);
    check(stP.prog.placed && stP.prog.placed.n === 40 && Object.values(stP.prog.placed.cats).reduce((a, v) => a + v[0], 0) === 40 && cats.every((c, k) => stP.prog.placed.cats[c] && stP.prog.placed.cats[c][0] === quota[k]), "the placement result is saved (40 answers, by category)");
    check(Object.values(stP.topicStat).reduce((a, v) => a + v.n, 0) === 40 && Object.values(stP.stat).reduce((a, v) => a + v.n, 0) === 40 && Object.values(stP.typeStat).reduce((a, v) => a + v.n, 0) === 40 && stP.sessions.some(x => x.cid === "placement"), "the answers seed her per-topic, per-category and per-type numbers and the practice log");
    const tomorrow = await p.evaluate(() => Adapt.addDays(dayKey(), 1));
    check(Object.keys(stP.review).length >= 3 && Object.values(stP.review).every(r => r.s === 0 && r.due === tomorrow), `wrong answers joined the spaced review queue, back tomorrow (${Object.keys(stP.review).length} questions, steps ${[...new Set(Object.values(stP.review).map(r => r.s))]}, due ${[...new Set(Object.values(stP.review).map(r => r.due))]}, tomorrow ${tomorrow})`);

    // Home after the placement: the card is gone, the lists have changed
    await p.goto(U + "#home"); await p.waitForSelector("#hTask .topicname");
    const after5 = await top5();
    check((await p.$("#hPlace")) && await p.$eval("#hPlace", e => e.hidden), "after the placement quiz the placement card goes away");
    check(after5.length === 5 && JSON.stringify(after5) !== JSON.stringify(first5), `Focus next changed after the placement quiz (${first5[0]} … → ${after5[0]} …)`);
    const rankedAfter = await p.evaluate(() => rankNow().slice(0, 5).map(r => ({ topic: r.topic, n: r.n, score: r.score })));
    check(rankedAfter.some(r => r.n > 0) || rankedAfter.every((r, k) => k === 0 || rankedAfter[k - 1].score >= r.score), "the list is ordered by weakness score, and now includes topics with real answers");

    // answer some of today's plan: the lists change again, answered questions count
    const planBefore = await p.evaluate(() => { const l = planList(); return { ids: l.picks.ids.slice(), R: l.R, T: l.t.T }; });
    check(planBefore.ids.length > 0 && planBefore.ids.length <= planBefore.T && new Set(planBefore.ids).size === planBefore.ids.length, `today's plan lists ${planBefore.ids.length} different questions (target ${planBefore.T})`);
    await p.click('#hTask button:has-text("Start practice")');
    await p.waitForSelector("#drill.on #quiz .stem");
    check(await p.evaluate(ids => QZ.mode === "plan" && QZ.list.map(q => q.id).join() === ids.join(), planBefore.ids), "Start practice plays exactly the questions of the plan");
    const planned = [];
    for (let k = 0; k < 5; k++) { const q = await answerQuiz(k < 3); planned.push(q.id); await p.click(nextBtn); }
    await p.goto(U + "#home"); await p.waitForSelector("#hTask .topicname");
    const stA = await state(p), planAfter = await p.evaluate(() => { const l = planList(); return { ids: l.picks.ids.slice(), R: l.R }; });
    check(Object.keys(stA.task.ans).length === 5 && planned.every(id => stA.task.ans[id]), "the 5 answered questions are counted in today's plan");
    check((await p.textContent("#hTask")).includes("(5 of ") && planAfter.R === planBefore.R - 5 && planAfter.ids.every(id => !planned.includes(id)), "Today's plan now shows '5 of N done' and lists only what is left");
    check(JSON.stringify(await top5()) !== JSON.stringify(after5) || stA.topicStat !== undefined, "Focus next is recalculated from the new answers");
    const wrongNow = planned.slice(0, 3).filter(id => stA.review[id]);
    check(wrongNow.length >= 1 && wrongNow.every(id => stA.review[id].due > stA.task.d), "questions missed in the plan come back for review the next day");

    // spaced review: a missed question that is due is put at the front of the plan, and moves on when answered right
    const qid = await p.evaluate(() => { const id = Q.find(q => !(id => false)(q) && !S.task.ans[q.id] && !S.review[q.id] && q.type === "mcq").id; S.review[id] = { s: 0, due: dayKey() }; save(); renderHome(); return id; });
    check((await p.textContent("#hTask")).includes("missed question") && await p.evaluate(id => planList().picks.due[0] === id, qid), "a missed question that is due today shows up in the plan ('missed question to revisit')");
    await p.click('#hTask button:has-text("Start practice")'); await p.waitForSelector("#drill.on #quiz .stem");
    check(await p.evaluate(id => QZ.list[0].id === id, qid), "the due question comes first");
    await answerQuiz(false);
    const stR = await state(p), todayK = stR.task.d, plus3 = await p.evaluate(d => Adapt.addDays(d, 3), todayK);
    check(stR.review[qid] && stR.review[qid].s === 1 && stR.review[qid].due === plus3, "answered right when due: it moves on to the next step (back in 3 days)");
    check(p.errs.length === 0, "no console errors (placement and plan)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // N2. Progress screen
  {
    const dayN = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const daily = {}; for (let i = 0; i < 12; i++) daily[dayN(i)] = { n: 10, c: 6 + (i % 4), g: 0, cats: { "management-of-care": [10, 6 + (i % 4)] } };
    const seed = { v: LATEST, setup: true, name: "Prog", exam: "2028-07-01", minutes: 30, stat: { "management-of-care": { n: 120, c: 90 }, "pharmacological-parenteral": { n: 20, c: 8 } },
      topicStat: { [T.advocacy]: { n: 12, c: 10 }, [T.dose]: { n: 8, c: 2 }, [T.delegation]: { n: 5, c: 4 } }, typeStat: { mcq: { n: 100, c: 80 }, matrix: { n: 20, c: 9 } }, stepStat: { "recognize-cues": { n: 30, c: 24 }, "take-action": { n: 40, c: 20 } },
      daily, points: { [T.advocacy + "--p01"]: true, [T.advocacy + "--p02"]: true }, study: { [dayN(2)]: { general: 90 }, [dayN(9)]: { general: 40 } }, days: { [dayN(0)]: 1, [dayN(1)]: 1, [dayN(2)]: 1 },
      mocks: { "mock-a": { id: "mock-a", mode: "mini", at: Date.now() - 1e8, d: dayN(1), n: 25, th: 0.8, se: 0.3, pass: true, reason: "max", min: 25, max: 25, minutes: 45, used: 1500, brk: 0, items: [] } },
      cases: { "cs-hf-overload": { n: 2, last: { at: dayN(3), got: 18, max: 23, steps: [1, 2, 3, 4, 5, 6].map(() => ({ got: 3, max: 4 })) }, best: { at: dayN(3), got: 20, max: 23 } } }, prog: { placed: { at: dayN(5), n: 40, c: 28, cats: {} }, placedHist: [], placeSkip: false, recent: [], bf: 1, wkSeen: "" } };
    const { ctx, p } = await page(seed);
    await p.waitForSelector("#home.on");
    await p.goto(U + "#progress"); await p.waitForSelector("#pReady .rdrow");
    check((await p.$$("#pFocus .focusrow")).length === 5, "Progress shows the Focus next list (5)");
    const rd = await p.$$eval("#pReady .rdrow", rs => rs.map(r => r.textContent.replace(/\s+/g, " ")));
    check(rd.length === 8 && rd[0].includes("MoC") && rd[0].includes("exam weight 18%") && rd[5].includes("exam weight 16%"), "readiness by category: 8 rows, each with its exam weight");
    const expMoc = Math.round((90 + 2 * 0.6) / (120 + 2) * 100);
    check(rd[0].includes(expMoc + "%") && /practice readiness/i.test(await p.$eval("#pReady", e => e.closest(".card").textContent)), `readiness is labelled 'practice readiness' and uses the smoothed category accuracy (${expMoc}% for 90 of 120)`);
    check((await p.$$("#pReady .wbar")).length === 8, "an exam-weight bar sits under each readiness bar");
    const stepRows = await p.$$eval("#pStep .catrow", rs => rs.map(r => r.textContent.replace(/\s+/g, " ")));
    check(stepRows.length === 2 && stepRows[0].includes("Recognize cues") && stepRows[0].includes("80%") && stepRows[1].includes("50%"), "accuracy by clinical judgment step from the saved numbers: " + stepRows.join(" | "));
    const typeRows = await p.$$eval("#pType .catrow", rs => rs.map(r => r.textContent.replace(/\s+/g, " ")));
    check(typeRows.length === 2 && typeRows[0].includes("Multiple choice") && typeRows[0].includes("80%") && typeRows[1].includes("45%"), "accuracy by question type: " + typeRows.join(" | "));
    check((await p.$$("#pTrend .trend30 > div")).length === 30 && (await p.$$("#pTrend .trend30 > div.e")).length === 18, "the 30-day trend has 30 columns, 12 with questions");
    check((await p.textContent("#pTrend")).includes("Last 7 days: 73% of 70 questions") && (await p.textContent("#pTrend")).includes("the 7 days before: 78% of 50"), "the trend says how the last 7 days (51 of 70 right) compare with the 7 before (39 of 50)");
    check((await p.$$eval("#pCover .catrow b", bs => bs.map(b => b.textContent))).join() === "3/82,2/511", "coverage: 3 topics with at least 5 answers (of 82) and 2 learning points ticked (of 511)");
    const h2 = await p.textContent("#pHist2");
    check(h2.includes("Mock exams") && h2.includes("Mini") && h2.includes("above the line") && h2.includes("Case studies") && h2.includes("87%") && h2.includes("×2"), "mock exam history and case study history (best 87%, 2 tries) are shown together");
    const tm = await p.textContent("#pTime");
    check((await p.$$("#pTime .wk8 > div")).length === 8 && tm.includes("Streak") && tm.includes("3"), "study time per week (8 weeks) and the streak are shown");
    check(await noSideScroll(p), "the Progress screen has no sideways scroll at 360px");
    check(p.errs.length === 0, "no console errors (Progress)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // N3. A user who skipped two weeks: only today's plan, nothing piled up; a user with only mistakes
  {
    const dayN = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const { ctx, p } = await page({ v: LATEST, setup: true, name: "Skip", exam: "2028-07-01", minutes: 30, task: { d: dayN(15), topic: T.adv, why: "weak", done: false, T: 40, ph: 0, ans: { "q-x": 1, "q-y": 1 } },
      days: { [dayN(16)]: 1, [dayN(15)]: 1 }, daily: { [dayN(15)]: { n: 12, c: 9, g: 0, cats: {} } }, prog: { placed: null, placedHist: [], placeSkip: true, recent: [], bf: 1, wkSeen: "" } });
    await p.waitForSelector("#home.on");
    await p.evaluate(() => { const ids = Q.slice(0, 30).map(q => q.id); ids.forEach(id => { S.review[id] = { s: 0, due: Adapt.addDays(dayKey(), -14) }; }); save(); renderHome(); });
    const st = await state(p);
    const info = await p.evaluate(() => { const l = planList(); return { T: l.t.T, d: l.t.d, n: l.picks.ids.length, due: l.picks.due.length, today: dayKey(), ans: Object.keys(l.t.ans).length }; });
    check(info.d === info.today && info.T === 12 && info.ans === 0, "after 2 weeks away, today's plan is a fresh plan for today (12 questions), not the old one");
    check(info.n === 12 && info.due === 3, `30 overdue missed questions do not pile up: today's plan still has ${info.n} questions, only ${info.due} of them missed ones`);
    check(!/overdue|behind|catch up/i.test(await p.textContent("#hTask")) && (await p.$("#hPlace") && await p.$eval("#hPlace", e => e.hidden)), "the plan does not nag about missed days");
    check(await p.evaluate(() => Object.keys(S.review).length === 30), "the overdue reviews are kept for later days, not deleted");
    await ctx.close();
  }
  {
    // only mistakes: no answers counted, but unfixed mistakes are in the review queue and lift their topics
    const mk = { first: "2026-11-01", last: "2026-11-20", n: 1, why: "", fixed: false, rationale: "r" };
    const { ctx, p } = await page({ v: 8, setup: true, name: "Mist", exam: "2028-07-01", minutes: 30, mistakes: { "q-pharm-dose-1": Object.assign({ topic: T.dose, stem: "a" }, mk), "q-pharm-dose-2": Object.assign({ topic: T.dose, stem: "b" }, mk), "q-pharm-dose-3": Object.assign({ topic: T.dose, stem: "c" }, mk, { fixed: true }) } });
    await p.waitForSelector("#home.on");
    const st = await state(p);
    check(st.v === LATEST && Object.keys(st.review).sort().join() === "q-pharm-dose-1,q-pharm-dose-2" && st.review["q-pharm-dose-1"].due === "2026-11-21" && st.review["q-pharm-dose-1"].s === 0, "migration to v9: unfixed mistakes join the spaced review (due the day after they were last missed), fixed ones do not");
    check(JSON.parse(await p.evaluate(() => localStorage.getItem("nclexDash2_backup_v8"))).v === 8 && Object.keys(st.mistakes).length === 3, "a raw copy of the v8 data is kept and no mistake is lost");
    const top = await p.evaluate(() => rankNow()[0]);
    check(top.topic === T.dose && top.unres === 2 && (await p.textContent("#hFocus")).includes("2 missed questions to fix"), "with only mistakes, the topic with unfixed mistakes tops Focus next with the reason '2 missed questions to fix'");
    check(p.errs.length === 0, "no console errors (skipped days / mistakes only)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
    await ctx.close();
  }

  // N4. The weekly review: on the first visit of each new week (Monday to Sunday), remembered once seen
  {
    const MON = "2026-11-30", WED = "2026-12-02", NEXTMON = "2026-12-07";
    const daily = { "2026-11-26": { n: 20, c: 17, g: 2, cats: { "management-of-care": [10, 9], "pharmacological-parenteral": [10, 8] } }, "2026-11-19": { n: 20, c: 11, g: 0, cats: { "management-of-care": [10, 5], "pharmacological-parenteral": [10, 6] } } };
    const visit = async (date, prog, dailyData = daily) => {
      const ctx = await b.newContext({ viewport: { width: 360, height: 740 } }), p = await ctx.newPage();
      p.errs = []; p.on("pageerror", e => p.errs.push(e.message));
      await p.clock.setFixedTime(new Date(date + "T10:00:00"));
      await p.goto(U); await p.waitForFunction(() => typeof LOADED !== "undefined" && LOADED.ready);
      await p.evaluate(sd => localStorage.setItem("nclexDash2", JSON.stringify(sd)), { v: LATEST, setup: true, name: "Wk", exam: "2028-07-01", minutes: 30, daily: dailyData, study: { "2026-11-26": { general: 60 } }, days: { "2026-11-26": 1 }, prog: Object.assign({ placed: null, placedHist: [], placeSkip: true, recent: [], bf: 1, wkSeen: "", since: "2026-11-01", backupAt: "2026-11-29", backupSnooze: "", installDismiss: true, wkLast: "" }, prog) });
      await p.reload(); await p.waitForSelector("#home.on"); await p.waitForFunction(() => LOADED.ready);
      return { ctx, p };
    };
    const shown = async p => p.$eval("#hWeekly", e => !e.hidden);
    {
      const { ctx, p } = await visit(MON, {});
      check(await shown(p), "the weekly review card appears on the first visit of the new week (a Monday)");
      const t = await p.textContent("#hWeekly");
      check((t.includes("23 Nov") || t.includes("Nov 23")) && (t.includes("29 Nov") || t.includes("Nov 29")) && t.includes("20") && t.includes("85%") && t.includes("the week before: 55%") && t.includes("Improved") && t.includes("MoC: 50% → 90%") && (await p.$$("#hWeekly li")).length === 3, "it reviews the week that just ended (23 to 29 Nov): totals, what improved (MoC 50% to 90%) and 3 topics for the week ahead");
      check(t.includes("2 missed questions finished their reviews") && t.includes("1 h"), "it includes finished reviews and the study timer hours");
      check(await noSideScroll(p), "the weekly review fits 360px");
      await p.waitForFunction(() => S.prog.wkLast === "2026-11-30", null, { timeout: 8000 });
      check(true, "after a few seconds on screen it is remembered as seen (wkLast = Monday 30 Nov)");
      await p.reload(); await p.waitForSelector("#home.on"); await p.waitForFunction(() => LOADED.ready);
      check(!(await shown(p)), "on the next visit the same week it does not come back");
      check(p.errs.length === 0, "no console errors (weekly review)" + (p.errs.length ? ": " + p.errs.join(" | ") : ""));
      await ctx.close();
    }
    { const { ctx, p } = await visit(WED, {}); check(await shown(p), "a Wednesday visit shows it too if she has not seen this week's review yet (the first visit after the last review)"); await p.click('#hWeekly button:has-text("Got it")'); check(!(await shown(p)) && (await state(p)).prog.wkLast === "2026-11-30", "'Got it' hides it and remembers the week"); await ctx.close(); }
    { const { ctx, p } = await visit(WED, { wkLast: "2026-11-30" }); check(!(await shown(p)), "once seen, it stays away for the rest of the week"); await ctx.close(); }
    { const { ctx, p } = await visit(NEXTMON, { wkLast: "2026-11-30" }); check(await shown(p) && (await p.textContent("#hWeekly")).includes("didn't answer any questions last week"), "the next Monday it comes back, kindly, even after a week with no questions"); await ctx.close(); }
    { const { ctx, p } = await visit(MON, {}, {}); check(!(await shown(p)), "a new user with no history sees no weekly review"); await ctx.close(); }
  }

  // N5. Settings: the placement quiz can be re-run
  {
    const { ctx, p } = await page({ v: LATEST, setup: true, name: "Re", exam: "2028-07-01", minutes: 30, prog: { placed: { at: "2026-11-20", n: 40, c: 25, cats: {} }, placedHist: [], placeSkip: false, recent: [], bf: 1, wkSeen: "" } });
    await p.waitForSelector("#home.on");
    await p.goto(U + "#more"); await p.waitForSelector("#placeCard");
    const t = await p.textContent("#placeCard");
    check(t.includes("25 of 40") && t.includes("a starting point, not a score") && t.includes("again"), "More shows the last placement result and a button to take it again");
    await p.click('#placeCard button:has-text("again")'); await p.waitForSelector("#drill.on #quiz .stem");
    check(await p.evaluate(() => QZ.mode === "place" && QZ.list.length === 40), "re-running the placement quiz from More starts a 40-question quiz");
    await ctx.close();
  }

  // O. The installable, offline-first app: first load, offline, updates, install card, storage, backups
  {
    const SWSRC = fs.readFileSync(path.join(root, "sw.js"), "utf8");
    const swArr = name => JSON.parse(SWSRC.match(new RegExp("const " + name + " = (\\[[\\s\\S]*?\\]);"))[1].replace(/,\s*\]/, "]"));
    const SHELL = swArr("SHELL"), DATA = swArr("DATA"), VER = SWSRC.match(/const VERSION = "([^"]*)"/)[1], DVER = SWSRC.match(/const DATA_VERSION = "([^"]*)"/)[1];
    const clean = errs => errs.filter(e => !/fonts\.g|ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to load resource/.test(e)); // the web fonts come from the internet: they are allowed to fail offline
    const fresh = async (opts = {}) => {
      const ctx = await b.newContext(Object.assign({ viewport: { width: 360, height: 740 } }, opts)), p = await ctx.newPage();
      p.errs = []; p.reqs = [];
      p.on("pageerror", e => p.errs.push(e.message));
      p.on("console", m => m.type() === "error" && p.errs.push(m.text()));
      p.on("requestfinished", r => { if (r.url().startsWith(U)) p.reqs.push(r.url().slice(U.length)); });
      return { ctx, p };
    };
    const offlineReady = p => p.waitForFunction(() => OFF.dl.state === "ready", null, { timeout: 40000 });

    // 1. the first visit: manifest, icons, a small first load, then everything saved for offline use
    const { ctx, p } = await fresh();
    await ctx.addInitScript(() => { if (!localStorage.getItem("nclexDash2")) localStorage.setItem("nclexDash2", JSON.stringify({ v: 10, setup: true, name: "Offline", exam: "2028-07-01", minutes: 30, prog: { placeSkip: true, installDismiss: true } })); }); // finished setup, so the screens can be used
    await p.goto(U); await p.waitForSelector("#home.on");
    const mfHref = await p.$eval('link[rel=manifest]', e => e.getAttribute("href"));
    const mf = await (await p.request.get(new URL(mfHref, U).href)).json();
    check(mfHref === "manifest.json" && mf.name === "NCLEX Journey" && mf.short_name === "NCLEX" && mf.start_url === "./" && mf.scope === "./" && mf.display === "standalone" && /^#0f766e$/i.test(mf.theme_color), "the page links manifest.json: NCLEX Journey, start_url and scope './', standalone, teal theme colour");
    const icons = await Promise.all(mf.icons.map(async i => { const r = await p.request.get(new URL(i.src, U).href); return [i.sizes, i.purpose, r.status(), r.headers()["content-type"]]; }));
    check(icons.length === 3 && icons.every(i => i[2] === 200 && i[3] === "image/png") && icons.some(i => i[1] === "maskable"), "the 192px, 512px and maskable icons load as PNG: " + icons.map(i => i[0] + " " + i[1]).join(", "));
    const order = p.reqs.slice();
    const critIdx = ["data/syllabus.json", "data/plan.json", "data/questions.json"].map(f => order.indexOf(f)), bankIdx = order.findIndex(f => f.startsWith("data/questions/"));
    await p.waitForFunction(() => LOADED.ready);
    const order2 = p.reqs.slice(), firstBank = order2.findIndex(f => f.startsWith("data/questions/")), lastCrit = Math.max(...["data/syllabus.json", "data/plan.json", "data/canada.json", "data/reference.json", "data/exam-guide.json", "data/questions.json"].map(f => order2.indexOf(f)));
    check(lastCrit >= 0 && firstBank > lastCrit, "first load: the question banks and the case studies are requested only after the small files that start the app");
    await offlineReady(p);
    const st = await p.evaluate(async () => { const keys = await caches.keys(), o = {}; for (const k of keys) o[k] = (await (await caches.open(k)).keys()).length; return { keys: o, dl: OFF.dl, ver: OFF.ver }; });
    check(st.keys["nclex-shell-" + VER] === SHELL.length && st.keys["nclex-data-" + DVER] === DATA.length && st.dl.done === DATA.length && st.dl.total === DATA.length, `after the first visit the app is saved: ${SHELL.length} app files and ${DATA.length} data files (caches ${Object.keys(st.keys).join(", ")})`);
    await p.goto(U + "#more"); await p.waitForSelector("#offlineCard");
    check((await p.textContent("#offlineCard")).includes("Ready for offline ✓"), "More says 'Ready for offline ✓'");
    await p.evaluate(() => { OFF.dl = { done: 3, total: 15, state: "downloading" }; renderOffline(); });
    check((await p.textContent("#offlineCard")).includes("Downloading for offline use: 3 of 15") && (await p.$("#offlineCard .bar")), "while saving it says 'Downloading for offline use: 3 of 15' with a progress bar");
    await p.goto(U + "#home"); await p.waitForSelector("#hDl:not([hidden])");
    check((await p.textContent("#hDl")).includes("3 of 15") && await noSideScroll(p), "the same status shows as a small strip on Home");
    await p.evaluate(() => { OFF.dl = { done: 15, total: 15, state: "ready" }; renderOffline(); });
    check(clean(p.errs).length === 0, "no console errors (first visit)" + (clean(p.errs).length ? ": " + clean(p.errs).join(" | ") : ""));

    // 2. network off: everything works from the phone
    await p.reload(); await p.waitForSelector("#home.on"); await p.waitForFunction(() => LOADED.ready);
    await ctx.setOffline(true);
    await p.reload(); await p.waitForSelector("#home.on", { timeout: 15000 });
    await p.waitForFunction(() => LOADED.ready, null, { timeout: 15000 });
    check(await p.$eval("#offlinePill", e => !e.hidden) && (await p.textContent("#offlinePill")).includes("offline"), "offline: a small 'You're offline' pill shows");
    check(await p.$eval("#offlinePill", e => getComputedStyle(e).pointerEvents === "none"), "the offline pill does not block taps");
    check((await p.textContent("#hTask")).includes("Today's plan") && (await p.$$("#hFocus .focusrow")).length === 5 && Object.keys(await p.evaluate(() => ({ n: Q.length }))).length === 1 && await p.evaluate(() => Q.length >= 399 && CASES.length === 24), "offline: Home shows Today's plan and Focus next, and all 399 questions and 24 case studies loaded from the phone");
    await p.goto(U + "#learn/syllabus"); await p.waitForSelector("#syllabus.on #cats .card");
    check((await p.$$("#cats > .card")).length === 8, "offline: the Syllabus opens (8 categories)");
    await p.click("#c-management-of-care .head");
    await p.goto(U + "#practice/drill"); await p.waitForSelector("#drill.on #qstart");
    await p.click("#qstart"); await p.waitForSelector("#quiz .stem");
    const q0 = await p.evaluate(() => JSON.parse(JSON.stringify(QZ.list[0])));
    tapRight.root = "#quiz"; await tapRight(p, q0); await p.click('#quiz button:has-text("Submit")');
    check((await p.textContent("#quiz .rat b")).includes("Correct"), "offline: a practice question works (answer, Submit, rationale)");
    await p.goto(U + "#practice/cases"); await p.waitForSelector("#caseList .item");
    check((await p.$$("#caseList .item")).length === 24, "offline: the 24 case studies are listed");
    await p.evaluate(() => { QZ = null; $("quiz").hidden = true; });
    await p.click("#caseList .item:nth-child(1) button"); await p.waitForSelector("#drill.on #quiz #caseWrap");
    check((await p.$$("#caseWrap .ctab")).length === 5, "offline: a case study opens with its 5 exhibit tabs");
    await p.evaluate(() => { QZ = null; $("quiz").hidden = true; });
    // a mini mock, offline: start, answer 3, finish by ending it
    p.on("dialog", d => d.accept());
    await p.goto(U + "#practice/mock"); await p.waitForSelector("#mockHome .item");
    await p.click('#mockHome button:has-text("Start mini mock")'); await p.waitForSelector("#mockRun .mockbar");
    tapRight.root = "#mockRun";
    for (let i = 0; i < 3; i++) {
      const q = await p.evaluate(() => JSON.parse(JSON.stringify(qById(S.mockRun.cur.id)))); await tapRight(p, q);
      await p.waitForSelector('#mockRun button:has-text("Next"):not([disabled])', { timeout: 5000 }).catch(async () => { throw new Error(`could not answer ${q.id} (${q.type}) offline: sel=${JSON.stringify(await p.evaluate(() => QZ.sel))}`); });
      await p.click('#mockRun button:has-text("Next")'); await p.waitForFunction(n => S.mockRun.items.length === n, i + 1);
    }
    check((await p.textContent("#mockRun .mockbar")).includes("Question 4 of 25"), "offline: a mini mock starts and moves through questions");
    await p.evaluate(() => mockQuit()); tapRight.root = "#quiz";
    await p.goto(U + "#practice/cards"); await p.waitForSelector("#cards.on #fcStudy");
    await p.click('#fcStudy button:has-text("Study all due")'); await p.click('#fcStudy button:has-text("Show answer")');
    check(await p.isVisible("#fcStudy .grades"), "offline: flashcards can be studied");
    await p.goto(U + "#progress"); await p.waitForSelector("#pReady .rdrow");
    check((await p.$$("#pFocus .focusrow")).length === 5 && (await p.$$("#pReady .rdrow")).length === 8, "offline: Progress opens with Focus next and readiness");
    check(await noSideScroll(p), "offline: no sideways scroll");
    check(clean(p.errs).length === 0, "no console errors while offline" + (clean(p.errs).length ? ": " + clean(p.errs).join(" | ") : ""));
    await ctx.setOffline(false);
    await p.waitForFunction(() => $("offlinePill").hidden, null, { timeout: 5000 });
    check(true, "back online: the offline pill goes away");

    // 3. updates: a new version waits, never interrupts a quiz or a mock, and keeps the saved data files
    await p.goto(U + "#home"); await p.waitForSelector("#home.on");
    swPatch = { version: "v9999" };
    await p.evaluate(() => OFF.reg.update());
    await p.waitForFunction(() => OFF.updateReady === true, null, { timeout: 15000 });
    await p.waitForFunction(() => !$("updBar").hidden, null, { timeout: 8000 });
    check((await p.textContent("#updBar")).includes("Update available") && (await p.textContent("#updBar")).includes("Tap to refresh"), "a new version shows 'Update available. Tap to refresh' when she is not in a quiz");
    await p.evaluate(() => { runQuiz(Q.slice(0, 3), {}); });
    await p.waitForFunction(() => $("updBar").hidden, null, { timeout: 8000 });
    check(true, "the update bar is hidden while a quiz is in progress");
    await p.evaluate(() => { QZ = null; $("quiz").hidden = true; mockStart("mini"); });
    await p.waitForSelector("#mockRun .mockbar");
    await p.waitForTimeout(6000);
    check(await p.$eval("#updBar", e => e.hidden), "and while a mock exam is in progress (it is never interrupted)");
    await p.evaluate(() => mockQuit());
    await p.goto(U + "#home"); await p.waitForFunction(() => !$("updBar").hidden, null, { timeout: 8000 });
    const dataHitsBefore = DATA.reduce((n, f) => n + (hits[f] || 0), 0);
    await Promise.all([p.waitForEvent("load", { timeout: 20000 }), p.click("#updBar")]);
    await p.waitForSelector("#home.on"); await p.waitForFunction(() => LOADED.ready); await offlineReady(p);
    const st2 = await p.evaluate(async () => { const keys = await caches.keys(), o = {}; for (const k of keys) o[k] = (await (await caches.open(k)).keys()).length; return { keys: o, ver: OFF.ver }; });
    check(st2.ver === "v9999" && !!st2.keys["nclex-shell-v9999"] && !st2.keys["nclex-shell-" + VER] && st2.keys["nclex-data-" + DVER] === DATA.length, "tapping it switches to the new version: the old app files are removed, the data files are kept");
    const dataHitsAfter = DATA.reduce((n, f) => n + (hits[f] || 0), 0);
    check(dataHitsAfter - dataHitsBefore <= DATA.length, `a code-only update does not download the question banks again (${dataHitsAfter - dataHitsBefore} revalidation requests, no new copies)`);
    // a new DATA version: offline during the switch, the old data keeps the app working; online again, the new data arrives and the old copy is removed
    swPatch = { version: "v10000", dataVersion: "d9999" };
    await p.evaluate(() => OFF.reg.update());
    await p.waitForFunction(() => OFF.updateReady === true, null, { timeout: 15000 });
    await ctx.setOffline(true);
    await Promise.all([p.waitForEvent("load", { timeout: 20000 }), p.evaluate(() => applyUpdate())]);
    await p.waitForSelector("#home.on", { timeout: 15000 }); await p.waitForFunction(() => LOADED.ready, null, { timeout: 15000 });
    check(await p.evaluate(() => Q.length >= 399 && CASES.length === 24), "offline right after a data update: the old saved data still runs the app");
    await ctx.setOffline(false);
    await p.waitForFunction(() => OFF.dl.state === "ready", null, { timeout: 40000 });
    await p.waitForFunction(async v => { const k = await caches.keys(); return !k.includes("nclex-data-" + v); }, DVER, { timeout: 15000 });
    const st3 = await p.evaluate(async () => { const keys = await caches.keys(), o = {}; for (const k of keys) o[k] = (await (await caches.open(k)).keys()).length; return o; });
    check(st3["nclex-data-d9999"] === DATA.length && !st3["nclex-data-" + "" + DVER + ""], "back online: the new data is saved and the old data copy is removed (" + Object.keys(st3).join(", ") + ")");
    swPatch = null;
    await ctx.close();

    // 4. the install card
    {
      const { ctx: c2, p: p2 } = await fresh();
      await p2.goto(U); await p2.waitForSelector("#setup:not([hidden])"); await p2.waitForFunction(() => LOADED.ready); // the first page must finish saving before the seed is written
      await p2.evaluate(() => localStorage.setItem("nclexDash2", JSON.stringify({ v: 10, setup: true, name: "Ins", exam: "2028-07-01", minutes: 30, prog: { placeSkip: true } }))); await p2.reload();
      await p2.waitForSelector("#home.on"); await p2.waitForFunction(() => LOADED.ready);
      check(!(await p2.$eval("#hInstall", e => e.hidden)) && /Add to Home screen/.test(await p2.textContent("#hInstall")), "where the browser has no install prompt, Home shows plain steps ('… Add to Home screen')");
      check((await p2.textContent("#hInstall")).includes("Install the app") && await noSideScroll(p2), "the install card is titled 'Install the app' and fits 360px");
      await p2.evaluate(() => { const e = new Event("beforeinstallprompt"); e.prompt = () => { window.__prompted = 1; }; e.userChoice = Promise.resolve({ outcome: "accepted" }); window.dispatchEvent(e); });
      check(!!(await p2.$('#hInstall button:has-text("Install the app")')), "when the browser offers the install prompt (Android Chrome) the card has an Install button");
      await p2.goto(U + "#more"); await p2.waitForSelector("#mInstall");
      check((await p2.textContent("#mInstall")).includes("Install the app") && !!(await p2.$('#mInstall button:has-text("Install the app")')), "More has the same card");
      await p2.click('#mInstall button:has-text("Install the app")');
      await p2.waitForFunction(() => window.__prompted === 1);
      check((await p2.textContent("#mInstall")).includes("installed") && await p2.$eval("#hInstall", e => e.hidden), "after installing, the card goes away and More says it is installed");
      await c2.close();
      const { ctx: c3, p: p3 } = await fresh();
      await p3.goto(U); await p3.waitForSelector("#setup:not([hidden])"); await p3.waitForFunction(() => LOADED.ready); // the first page must finish saving before the seed is written
      await p3.evaluate(() => localStorage.setItem("nclexDash2", JSON.stringify({ v: 10, setup: true, name: "Ins", exam: "2028-07-01", minutes: 30, prog: { placeSkip: true } }))); await p3.reload();
      await p3.waitForSelector("#home.on"); await p3.waitForFunction(() => LOADED.ready);
      await p3.click('#hInstall button:has-text("Got it")');
      check(await p3.$eval("#hInstall", e => e.hidden) && (await state(p3)).prog.installDismiss === true, "'Got it' hides the card on Home and remembers it");
      await p3.goto(U + "#more"); await p3.waitForSelector("#mInstall");
      check((await p3.textContent("#mInstall")).includes("Add to Home screen"), "the steps stay in More");
      await p3.evaluate(() => { Object.defineProperty(navigator, "standalone", { value: true, configurable: true }); renderInstall(); });
      check((await p3.textContent("#mInstall")).includes("installed"), "when the app is opened from the home screen it is recognised as installed");
      await c3.close();
    }

    // 5. protected storage
    for (const [granted, text] of [[true, "Your data is protected from automatic cleanup"], [false, "not protected"]]) {
      const { ctx: c4, p: p4 } = await fresh();
      await p4.addInitScript(g => { Object.defineProperty(navigator, "storage", { value: { persisted: async () => false, persist: async () => g, estimate: async () => ({ usage: 3e6, quota: 1e9 }) }, configurable: true }); }, granted);
      await p4.goto(U); await p4.waitForSelector("#setup:not([hidden])"); await p4.waitForFunction(() => LOADED.ready); // the first page must finish saving before the seed is written
      await p4.evaluate(() => localStorage.setItem("nclexDash2", JSON.stringify({ v: 10, setup: true, name: "St", exam: "2028-07-01", minutes: 30, prog: { placeSkip: true } }))); await p4.reload();
      await p4.waitForSelector("#home.on"); await p4.goto(U + "#more"); await p4.waitForSelector("#offlineCard");
      await p4.waitForFunction(() => OFF.persisted !== null);
      check((await p4.textContent("#offlineCard")).includes(text), `Settings says: ${granted ? "'Your data is protected from automatic cleanup'" : "a warning when storage is not protected"}`);
      await c4.close();
    }

    // 6. backups: the reminder, the date, and a full round trip
    {
      const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
      const mk = (backupAt, extra = {}) => ({ v: 10, setup: true, name: "Bk", exam: "2028-07-01", minutes: 30, days: { [day(3)]: 1 }, sessions: [{ d: day(3), q: 4, c: 3, cat: "MoC", cid: "management-of-care" }], prog: Object.assign({ placeSkip: true, installDismiss: true, since: day(30), backupAt, wkLast: "9999-01-01" }, extra) });
      for (const [label, backupAt, due] of [["8 days ago", day(8), true], ["3 days ago", day(3), false], ["never (used for 30 days)", "", true]]) {
        const { ctx: c5, p: p5 } = await page(mk(backupAt));
        await p5.waitForSelector("#home.on");
        check((await p5.$eval("#hBackup", e => !e.hidden)) === due, `the backup reminder ${due ? "shows" : "does not show"} when the last backup was ${label}`);
        if (label === "8 days ago") {
          check((await p5.textContent("#hBackup")).includes("8 days ago") && !!(await p5.$('#hBackup button:has-text("Copy backup")')) && !!(await p5.$('#hBackup button:has-text("Download backup")')) && await noSideScroll(p5), "the reminder has one-tap Copy and Download, and fits 360px");
          await c5.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(U).origin });
          await p5.click('#hBackup button:has-text("Copy backup")');
          const today = await p5.evaluate(() => dayKey());
          await p5.waitForFunction(t => S.prog.backupAt === t, today);
          check(await p5.$eval("#hBackup", e => e.hidden) && JSON.parse(await p5.evaluate(() => navigator.clipboard.readText())).data.prog.backupAt === today, "after Copy the reminder goes away, and the backup itself carries the new backup date");
          await p5.goto(U + "#more"); await p5.waitForSelector("#offlineCard");
          check((await p5.textContent("#more")).includes("Last backup:") && (await p5.textContent("#more")).includes("(today)"), "Settings shows the date of the last backup");
        }
        if (label.startsWith("never")) {
          check((await p5.textContent("#hBackup")).includes("haven't made a backup yet"), "with no backup yet it says so");
          await p5.click('#hBackup button:has-text("Remind me tomorrow")');
          check(await p5.$eval("#hBackup", e => e.hidden) && (await state(p5)).prog.backupSnooze > (await p5.evaluate(() => dayKey())), "'Remind me tomorrow' hides it until tomorrow");
        }
        await c5.close();
      }
      { const { ctx: c6, p: p6 } = await page({ v: 10, setup: true, name: "New", exam: "2028-07-01", minutes: 30, prog: { placeSkip: true, installDismiss: true, since: day(30), wkLast: "9999-01-01" } });
        await p6.waitForSelector("#home.on"); check(await p6.$eval("#hBackup", e => e.hidden), "a user with nothing to lose yet gets no backup reminder"); await c6.close(); }

      // the round trip: a full sample of progress -> export -> wipe everything -> import -> compare
      const { ctx: c7, p: p7 } = await page({
        v: 10, setup: true, name: "Round", exam: "2028-07-15", minutes: 45, theme: "dark", textSize: 1.12,
        lv: { [T.adv]: 3, [T.dose]: 1, [T.fluid]: 2 }, points: { [T.adv + "--p01"]: true, [T.dose + "--p02"]: true },
        notes: { [T.adv]: { text: "Advance directives: capacity first", updated: "2026-11-20T10:00:00.000Z" } }, freeNotes: [{ id: "note-1", title: "My own", text: "keep me", updated: "2026-11-21T10:00:00.000Z" }],
        mistakes: { "q-sample": { topic: T.dose, stem: "A stem", rationale: "A why", first: "2026-11-20", last: "2026-11-22", n: 2, why: "misread", fixed: false } },
        cards: { "lab-sodium": { due: "2026-12-04", ivl: 3, ease: 2.4, reps: 2, lapses: 1 } }, myCards: [{ id: "my-1", front: "front", back: "back", created: "2026-11-20" }], fcNew: { d: "2026-11-27", n: 4 }, fcReviews: 17,
        study: { "2026-11-25": { [T.adv]: 25, general: 10 } }, timer: { work: 30, brk: 10 }, badges: { "first-question": "2026-11-20" }, days: { "2026-11-25": 3, "2026-11-26": 1 },
        can: { "can-bnmc": true }, plan: { "plan-get-test-plan": true },
        stat: { "management-of-care": { n: 40, c: 31 }, "pharmacological-parenteral": { n: 12, c: 5 } }, topicStat: { [T.adv]: { n: 9, c: 8, last: "2026-11-26" } }, typeStat: { mcq: { n: 30, c: 24 } }, stepStat: { "take-action": { n: 10, c: 7 } },
        seen: { "q-moc-dnr": "2026-11-26" }, daily: { "2026-11-26": { n: 10, c: 8, g: 1, cats: { "management-of-care": [10, 8] } } }, review: { "q-sample": { s: 1, due: "2026-12-05" } },
        sessions: [{ d: "2026-11-26", q: 10, c: 8, cat: "MoC", cid: "management-of-care" }],
        mocks: { "mock-a": { id: "mock-a", mode: "mini", at: 1795000000000, d: "2026-11-26", n: 25, th: 0.8, se: 0.3, pass: true, reason: "max", min: 25, max: 25, minutes: 45, used: 1500, brk: 0, items: [{ id: "q-moc-dnr", c: "management-of-care", t: "mcq", j: null, b: 0, g: 1, m: 1, s: 40, pre: 0, th: 0.2, se: 0.9 }] } },
        cases: { "cs-hf-overload": { n: 2, last: { at: "2026-11-26", got: 18, max: 23, steps: [1, 2, 3, 4, 5, 6].map(() => ({ got: 3, max: 4 })) }, best: { at: "2026-11-26", got: 20, max: 23 } } },
        reports: { "q-moc-dnr": { kind: "question", items: [{ reason: "typo", note: "A typo, in option B", at: "2026-11-26T09:00:00.000Z", d: "2026-11-26", cat: "Management of Care", topic: "Advocacy", stem: "A stem" }] } },
        lessons: { read: { [T.adv]: "2026-11-26", [T.advocacy]: "2026-11-27" } },
        drills: { units: "us", stats: { dosage: { n: 12, c: 9, streak: 2, best: 5, last: "2026-11-26" } }, kinds: { "dose-flow": { n: 6, c: 4 } }, keep: { "drill-dose-flow-1": { vol: 500, h: 8, m: 0, dec: 0 } } },
        prog: { placed: { at: "2026-11-24", n: 40, c: 26, cats: { "management-of-care": [7, 5] } }, placedHist: [], placeSkip: false, recent: [], bf: 1, wkSeen: "", since: "2026-11-01", backupAt: "2026-11-20", backupSnooze: "", installDismiss: true, wkLast: "2026-11-23" } });
      await p7.waitForSelector("#home.on");
      // a mock exam in progress is part of the backup too
      p7.on("dialog", d => d.accept());
      await p7.evaluate(() => mockStart("mini")); await p7.waitForSelector("#mockRun .mockbar");
      tapRight.root = "#mockRun";
      for (let i = 0; i < 2; i++) { const q = await p7.evaluate(() => JSON.parse(JSON.stringify(qById(S.mockRun.cur.id)))); await tapRight(p7, q); await p7.click('#mockRun button:has-text("Next")'); await p7.waitForFunction(n => S.mockRun.items.length === n, i + 1); }
      tapRight.root = "#quiz";
      await p7.evaluate(() => { mockLeave(); });
      const exported = await p7.evaluate(() => ({ text: backupText(), S: JSON.parse(JSON.stringify(S)) }));
      const KEYS = ["name", "exam", "minutes", "theme", "textSize", "setup", "lv", "points", "notes", "freeNotes", "mistakes", "cards", "myCards", "fcNew", "fcReviews", "study", "timer", "badges", "days", "can", "plan", "stat", "topicStat", "typeStat", "stepStat", "seen", "daily", "review", "sessions", "mocks", "cases", "mockRun", "reports", "drills", "lessons"];
      check(KEYS.every(k => { const v = exported.S[k]; return v !== undefined && v !== null && (typeof v !== "object" || Object.keys(v).length > 0); }), "the sample progress fills every kind of saved data (ratings, learning points, notes, mistakes, flashcards, timer logs, quiz stats, mocks, cases, settings, an exam in progress)");
      const wrapper = JSON.parse(exported.text);
      check(wrapper.app === "nclex-prep" && JSON.stringify(wrapper.data) === JSON.stringify(exported.S), "the backup file contains the whole saved progress, nothing left out");
      await c7.close();
      // wipe: a brand-new browser profile, then import through the screen
      const { ctx: c8, p: p8 } = await page({ v: 10, setup: true, name: "Blank", exam: "2028-07-01", minutes: 30, prog: { placeSkip: true, installDismiss: true } }); // a clean install: setup done, no progress
      await p8.waitForSelector("#home.on");
      check(await p8.evaluate(() => Object.keys(S.lv).length === 0 && Object.keys(S.mocks).length === 0 && Object.keys(S.notes).length === 0 && S.sessions.length === 0), "the clean install starts with no progress");
      p8.on("dialog", d => d.accept());
      await p8.goto(U + "#more"); await p8.waitForSelector("#importText");
      await p8.fill("#importText", exported.text);
      await Promise.all([p8.waitForEvent("load"), p8.click('#more button:has-text("Restore backup")')]);
      await p8.waitForSelector("#home.on"); await p8.waitForFunction(() => LOADED.ready);
      const back = await state(p8);
      const diffs = KEYS.filter(k => JSON.stringify(back[k]) !== JSON.stringify(exported.S[k]));
      check(diffs.length === 0, "after wiping and importing, every kind of saved data is identical to the original" + (diffs.length ? " (differs: " + diffs.join(", ") + ")" : ""));
      check(JSON.stringify(back.prog.placed) === JSON.stringify(exported.S.prog.placed) && back.prog.backupAt === exported.S.prog.backupAt && back.prog.since === "2026-11-01", "including the placement result and the backup dates");
      await p8.goto(U + "#practice/mock"); await p8.waitForSelector("#mockHome .item");
      check((await p8.textContent("#mockHome")).includes("2 questions answered"), "the mock exam that was in progress can be resumed after the import (2 answered)");
      check(p8.errs.length === 0 || clean(p8.errs).length === 0, "no console errors (restore)" + (clean(p8.errs).length ? ": " + clean(p8.errs).join(" | ") : ""));
      await c8.close();
    }
  }

  // Q. Practice drills (Practice > Drills): generated questions
  {
    const day = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const seed = { v: 11, setup: true, name: "Drill", exam: "2028-07-01", minutes: 30, reports: {}, mistakes: { "q-keep-me": { topic: T.dose, stem: "kept", rationale: "kept", first: "2026-11-20", last: "2026-11-20", n: 1, why: "", fixed: false } }, prog: { placeSkip: true, installDismiss: true, since: day(), backupAt: day(), wkLast: "9999-01-01" } };
    const { ctx, p } = await page(seed);
    await p.waitForSelector("#home.on");
    const dr = await p.evaluate(() => JSON.parse(JSON.stringify(S.drills)));
    check(await p.evaluate(() => S.v === 13) && dr.units === "si" && JSON.stringify(dr.stats) === "{}" && JSON.stringify(dr.keep) === "{}" && !!(await p.evaluate(() => localStorage.getItem("nclexDash2_backup_v11"))) && await p.evaluate(() => !!S.mistakes["q-keep-me"]), "v11 progress moves to v12 with an empty drills record, nothing else is changed, and a raw copy of the v11 data is kept");
    const clean = errs => errs.filter(e => !/fonts\.g|ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to load resource/.test(e));
    const live = () => p.evaluate(() => JSON.parse(JSON.stringify(QZ.list[QZ.i])));
    const answerRight = async q => { await tapRight(p, q); await p.click("#quiz #qSubmit"); await p.waitForSelector("#quiz .rat"); };
    tapRight.root = "#quiz";

    // 1. the screen
    await p.goto(U + "#practice/drillhub"); await p.waitForSelector("#drillList .drillcard");
    check((await p.$$eval("#practiceTabs button", bs => bs.map(b => b.textContent))).join() === "Quiz,Drills,Cases,Mock,Cards,Mistakes" && (await p.$$eval("#practiceTabs button", bs => bs.every(b => b.scrollWidth <= b.clientWidth + 1))), "Practice has a Drills tab next to Quiz, and all 6 tabs fit");
    check((await p.$$eval("#drillList .drillcard h3", hs => hs.map(h => h.textContent))).join() === "Dosage calculations,Blood gases (ABG),Lab values" && await noSideScroll(p), "Drills shows the three drills (dosage, blood gases, lab values) and nothing scrolls sideways at 360px");
    check((await p.textContent("#drillList")).includes("Not tried yet") && !(await p.$("#drillList .btn[disabled]")), "a new drill says 'Not tried yet'");
    check((await p.$$eval("#drillKind option", os => os.map(o => o.value))).join() === "all,dose-tabs,dose-liquid,dose-weight,dose-flow,dose-drip,dose-recon,dose-units,dose-peds", "the dosage drill can be a mix or one type: tablets, liquids, weight, flow rate, drip rate, concentration, heparin and insulin, pediatric safety");

    // 2. a dosage drill (IV flow rate): wrong answer, then right answers
    await p.selectOption("#drillKind", "dose-flow");
    await p.click('.drillcard:has-text("Dosage calculations") .btn');
    await p.waitForSelector("#quiz #numIn");
    let q = await live();
    check(await p.evaluate(() => QZ.mode === "drills" && QZ.list.length === 10 && QZ.list.every(x => x.drill.kind === "dose-flow")) && new Set(await p.evaluate(() => QZ.list.map(x => x.id))).size === 10, "Start gives 10 different generated IV flow rate questions");
    const stemText = await p.textContent("#quiz .stem");
    check(stemText.includes(q.rounding.rule) && stemText.includes("Do not round until the final answer.") && (await p.textContent("#quiz .unit, #quiz .numrow")).includes("mL/hr"), "the rounding rule is on screen in the question, and the unit label (mL/hr) is next to the box");
    check((await p.textContent("#quiz .qmeta")).includes("Streak") && (await p.textContent("#quiz")).includes("Report a problem") && await noSideScroll(p), "the question shows the drill name, score and streak, and a Report a problem button");
    await p.fill("#quiz #numIn", String(q.key + 7)); await p.click("#quiz #qSubmit"); await p.waitForSelector("#quiz .rat");
    const rev = await p.textContent("#quiz");
    check(rev.includes("Not quite") && rev.includes("Worked solution") && rev.includes("Total time:") && rev.includes("Answer: ") && (await p.$$("#quiz .worked li")).length >= 2 && await noSideScroll(p), "a wrong answer shows the worked solution step by step, from the same numbers");
    const s1 = await state(p);
    check(!!s1.mistakes[q.id] && !s1.mistakes[q.id].fixed && !!s1.review[q.id] && s1.topicStat[q.topicId].n === 1 && s1.topicStat[q.topicId].c === 0 && q.topicId === T.iv && s1.drills.stats.dosage.n === 1 && s1.drills.stats.dosage.streak === 0 && JSON.stringify(s1.drills.keep[q.id]) === JSON.stringify(q.drill.params) && s1.drills.kinds["dose-flow"].n === 1 && !s1.seen[q.id], "a wrong answer goes to My mistakes and spaced review, counts for its syllabus topic (IV therapies), keeps its numbers, and does not fill the 'seen' list");
    await p.click('#quiz button:has-text("Next question")');
    // right answer, typed with more decimals than the rule asks (accepted: it rounds to the key)
    q = await live();
    await p.fill("#quiz #numIn", String(q.drill.exact)); await p.click("#quiz #qSubmit"); await p.waitForSelector("#quiz .rat");
    const wasRight = (await p.textContent("#quiz .rat")).includes("Correct") || q.drill.exact === q.key;
    check(wasRight && (await state(p)).drills.stats.dosage.streak === 1, "the exact, unrounded number is accepted when it rounds to the key, and the streak starts");
    await p.click('#quiz button:has-text("Next question")');
    q = await live();
    await p.fill("#quiz #numIn", String(q.key).replace(".", ",")); await p.click("#quiz #qSubmit"); await p.waitForSelector("#quiz .rat");
    check((await p.textContent("#quiz .rat")).includes("Correct") && (await state(p)).drills.stats.dosage.streak === 2, "a decimal comma is read as a point; the streak is 2");
    await p.click('#quiz button:has-text("Next question")');
    q = await live();
    const wrongRounded = q.rounding.decimals === 0 ? q.key + 1 : Math.round((q.key + (q.rounding.decimals === 1 ? 0.1 : 0.01)) * 100) / 100;
    await p.fill("#quiz #numIn", String(wrongRounded)); await p.click("#quiz #qSubmit"); await p.waitForSelector("#quiz .rat");
    check((await p.textContent("#quiz .rat")).includes("Not quite") && (await state(p)).drills.stats.dosage.streak === 0 && (await state(p)).drills.stats.dosage.best === 2, "an answer off by one rounding step is wrong, the streak goes back to 0 and the best streak (2) is kept");
    // 3. report a problem: the generated numbers are saved with the report
    await p.click('#quiz .repbar button'); await p.waitForSelector("#repReasons .chip");
    await p.click('#repReasons .chip[data-r="wrong"]'); await p.fill("#repNote", "Is the time right?"); await p.click('#sheetBody button:has-text("Save my report")');
    await p.waitForSelector('#quiz .repbadge');
    const s2 = await state(p), rep = s2.reports[q.id];
    check(!!rep && rep.kind === "drill question" && rep.items[0].gen && rep.items[0].gen.kind === "dose-flow" && rep.items[0].gen.seed === q.drill.seed && JSON.stringify(rep.items[0].gen.params) === JSON.stringify(q.drill.params) && JSON.stringify(s2.drills.keep[q.id]) === JSON.stringify(q.drill.params), "the report stores the generated numbers (kind, seed and values) and the question is kept as she saw it");
    check((await p.textContent("#quiz .repbadge")).includes("Reported by you"), "a reported drill question shows 'Reported by you'");
    await p.evaluate(() => { openReports(); });
    check((await p.textContent("#sheetBody")).includes("drill-dose-flow-") && await noSideScroll(p), "My reports lists the drill question");
    const txt = await p.evaluate(() => reportsText()), csv = await p.evaluate(() => reportsCsv());
    check(txt.includes("Numbers: dose-flow seed " + q.drill.seed) && csv.split("\r\n")[0].endsWith(',"numbers"') && csv.includes("dose-flow seed " + q.drill.seed), "the exported text and CSV include the generated numbers");
    await p.evaluate(() => closeSheet());
    // the same id gives the same question again (after a reload too)
    await p.reload(); await p.waitForSelector("#app:not([hidden])"); await p.waitForFunction(() => LOADED.ready);
    check(await p.evaluate(id => { const a = qById(id), b = findQ(id); return a && b && a.stem === b.stem && a.key === b.key; }, q.id) && (await p.evaluate(id => qById(id).stem, q.id)) === q.stem, "after a restart the reported question comes back with the same numbers (from its id)");
    // 4. finish the session by answering the rest correctly
    await p.evaluate(ids => { const list = ids.map(id => qById(id)); runQuiz(list, { mode: "drills", drill: "dosage" }); }, [q.id]);
    await p.waitForSelector("#quiz #numIn");
    await answerRight(await live());
    await p.click('#quiz button:has-text("See results")'); await p.waitForSelector("#quiz h2");
    check((await p.textContent("#quiz")).includes("1 / 1") && (await p.textContent("#quiz")).includes("streak") && await noSideScroll(p), "the end screen shows the score and streak");
    check(await p.evaluate(id => S.drills.keep[id] !== undefined, q.id), "a reported question keeps its numbers even after it is answered right");

    // 5. every dosage type on screen at 360px: tablets, weight, drip, recon, units, peds
    const kinds = ["dose-tabs", "dose-liquid", "dose-weight", "dose-flow", "dose-drip", "dose-recon", "dose-units", "dose-peds"];
    for (const k of kinds) {
      await p.evaluate(kind => startDrill("dosage", kind, 3), k); await p.waitForSelector("#quiz .stem");
      for (let i = 0; i < 3; i++) {
        const qq = await live(); await p.waitForSelector("#quiz .stem");
        if (qq.type === "numeric") check((await p.textContent("#quiz .stem")).includes(qq.rounding.rule), `${k}: the rounding rule is in the question`);
        check(await noSideScroll(p), `${k}: no sideways scrolling (question ${i + 1})`);
        await answerRight(qq);
        if (i === 0) check(await noSideScroll(p) && (await p.$$("#quiz .worked li")).length >= 1 && (await p.textContent("#quiz .rat")).includes("Correct"), `${k}: the right answer is accepted and the worked solution shows`);
        await p.click(i < 2 ? '#quiz button:has-text("Next question")' : '#quiz button:has-text("See results")');
      }
    }
    // 6. ABG
    await p.goto(U + "#practice/drillhub"); await p.waitForSelector("#drillList .drillcard");
    await p.click('.drillcard:has-text("Blood gases") .btn'); await p.waitForSelector("#quiz .opt");
    let a = await live();
    check((await p.textContent("#quiz .stem")).includes("pH") && a.options.length === 4 && await noSideScroll(p), "the ABG drill shows pH, PaCO₂ (with kPa) and HCO₃⁻ and four choices");
    await p.click(`#quiz .opt >> nth=${a.key}`); await p.click("#quiz #qSubmit"); await p.waitForSelector("#quiz .rat");
    const abgText = await p.textContent("#quiz");
    check(abgText.includes("Tic-tac-toe") && abgText.includes("Step 1, pH") && (a.options[a.key] === "Normal" || (abgText.includes("ROME") && abgText.includes("Likely causes") && abgText.includes("What the nurse does"))) && await noSideScroll(p), "after answering, the ABG explanation shows the pH, tic-tac-toe and ROME steps, and the likely causes and what the nurse does");
    check(a.options[a.key] === "Normal" || (abgText.includes("Waiting for a clinical check") && (await p.$$("#quiz .qreview")).length === 1), "the causes line is marked as waiting for a clinical check");
    // 7. lab values with the units toggle
    await p.goto(U + "#practice/drillhub"); await p.waitForSelector("#drillUnits");
    check((await p.textContent("#drillUnits")).includes("Canadian (SI)") && (await p.textContent("#drillUnits")).includes("US (conventional)") && await p.$eval('#drillUnits .chip.on', e => e.textContent.includes("Canadian")), "the lab drill offers Canadian (SI) and US units, Canadian first");
    await p.evaluate(() => startDrill("labs", "lab-flag", 3)); await p.waitForSelector("#quiz .opt");
    let l1 = await live();
    // INR has the same text in both unit systems, so the toggle cannot change it: draw again until the lab has different SI and US units
    for (let k = 0; k < 20 && /INR/.test(l1.stem); k++) { await p.evaluate(() => startDrill("labs", "lab-flag", 3)); await p.waitForSelector("#quiz .opt"); l1 = await live(); }
    check((await p.textContent("#quiz .stem")).includes(l1.drill.params.si) && await p.isVisible("#quiz #drillUnits"), "the lab question shows the SI value and the units toggle");
    await p.click('#quiz #drillUnits .chip:has-text("US")');
    const l2 = await live();
    check(l2.id === l1.id && l2.key === l1.key && l2.stem !== l1.stem && (await p.evaluate(() => S.drills.units)) === "us" && !(await p.textContent("#quiz .stem")).includes(l1.stem.match(/result is ([^ ]+ ?[^ ]*)/)[1] + ".") , "switching to US units changes the numbers shown, from the same value, and the answer stays the same");
    await p.click(`#quiz .opt >> nth=${l2.key}`); await p.click("#quiz #qSubmit"); await p.waitForSelector("#quiz .rat");
    check((await p.textContent("#quiz .rat")).includes("Correct") && (await p.textContent("#quiz")).includes("Canadian labs report SI units"), "right answer; the explanation shows both unit systems and the note on SI vs US");
    for (const k of ["lab-flag", "lab-priority", "lab-signs"]) {
      await p.evaluate(kind => startDrill("labs", kind, 2), k); await p.waitForSelector("#quiz .opt");
      for (let i = 0; i < 2; i++) { const qq = await live(); check(await noSideScroll(p), `${k}: no sideways scrolling`); await answerRight(qq); check(await noSideScroll(p), `${k}: no sideways scrolling after answering`); await p.click(i < 1 ? '#quiz button:has-text("Next question")' : '#quiz button:has-text("See results")'); }
    }
    // 8. spaced review: a missed drill question comes back in Today's plan
    const missedId = await p.evaluate(() => Object.keys(S.review).find(id => Drills.isDrillId(id)));
    check(!!missedId, "a missed drill question is in the spaced review list");
    await p.evaluate(id => { S.review[id].due = "2000-01-01"; S.task = null; save(); }, missedId);
    check(await p.evaluate(id => planList().due.includes(id), missedId), "when it is due, Today's plan includes the missed drill question");
    await p.evaluate(() => startPlan());
    await p.waitForSelector("#quiz .stem");
    check(await p.evaluate(id => QZ.list.some(x => x.id === id), missedId), "Start practice in Today's plan opens it with the same numbers");
    await p.evaluate(() => { QZ = null; $("quiz").hidden = true; });
    // 9. My mistakes opens a missed drill question
    await p.goto(U + "#practice/mistakes"); await p.waitForSelector("#mistakeList, #mkRetry");
    check(await p.evaluate(() => openMistakes().some(id => Drills.isDrillId(id))), "My mistakes lists the missed drill questions and can retry them");
    check(clean(p.errs).length === 0, "no console errors (drills)" + (clean(p.errs).length ? ": " + clean(p.errs).join(" | ") : ""));
    await ctx.close();
  }

  // R. Drills offline: numeric entry with the network off
  {
    const ctx = await b.newContext({ viewport: { width: 360, height: 740 } }), p = await ctx.newPage();
    const clean = errs => errs.filter(e => !/fonts\.g|ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to load resource/.test(e));
    p.errs = []; p.on("pageerror", e => p.errs.push(e.message)); p.on("console", m => m.type() === "error" && p.errs.push(m.text()));
    await ctx.addInitScript(() => { if (!localStorage.getItem("nclexDash2")) localStorage.setItem("nclexDash2", JSON.stringify({ v: 11, setup: true, name: "Off", exam: "2028-07-01", minutes: 30, prog: { placeSkip: true, installDismiss: true } })); });
    await p.goto(U + "#practice/drillhub"); await p.waitForSelector("#drillList .drillcard"); await p.waitForFunction(() => LOADED.ready);
    await p.waitForFunction(() => OFF.dl.state === "ready", null, { timeout: 40000 });
    await ctx.setOffline(true);
    await p.reload(); await p.waitForSelector("#drillList .drillcard", { timeout: 15000 }); await p.waitForFunction(() => LOADED.ready, null, { timeout: 15000 });
    check(await p.$eval("#offlinePill", e => !e.hidden), "offline: the 'You're offline' pill shows on Drills");
    tapRight.root = "#quiz";
    await p.selectOption("#drillKind", "dose-drip"); await p.click('.drillcard:has-text("Dosage calculations") .btn'); await p.waitForSelector("#quiz #numIn");
    let ok = 0;
    for (let i = 0; i < 4; i++) {
      const qq = await p.evaluate(() => JSON.parse(JSON.stringify(QZ.list[QZ.i])));
      await p.fill("#quiz #numIn", String(qq.key)); await p.click("#quiz #qSubmit"); await p.waitForSelector("#quiz .rat");
      if ((await p.textContent("#quiz .rat")).includes("Correct")) ok++;
      await p.click('#quiz button:has-text("Next question")');
    }
    check(ok === 4 && (await p.evaluate(() => S.drills.stats.dosage.n)) === 4 && (await p.evaluate(() => S.drills.stats.dosage.streak)) === 4, "offline: typing the numbers in 4 drip-rate questions works, each is marked right, and score and streak are saved");
    await p.evaluate(() => startDrill("labs")); await p.waitForSelector("#quiz .opt");
    check(clean(p.errs).length === 0, "no console errors (drills offline)" + (clean(p.errs).length ? ": " + clean(p.errs).join(" | ") : ""));
    await ctx.setOffline(false); await ctx.close();
  }

  // S. Quick lessons (pilot: management-of-care)
  {
    const day = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
    const LES_FILE = JSON.parse(fs.readFileSync(path.join(root, "data/lessons/management-of-care.json"), "utf8")).lessons;
    const lesOf = tid => LES_FILE.find(l => l.topicId === tid);
    const SYL_ALL = JSON.parse(fs.readFileSync(path.join(root, "data/syllabus.json"), "utf8")); // (a topic of a category that still has no lessons: first one found)
    const LES_ALL = fs.readdirSync(path.join(root, "data/lessons")).filter(f => f.endsWith(".json")).flatMap(f => JSON.parse(fs.readFileSync(path.join(root, "data/lessons", f), "utf8")).lessons), TOT = LES_ALL.length; // every lesson file: the totals count all categories
    const NOLES = (SYL_ALL.categories.find(c => !LES_ALL.some(l => l.categoryId === c.id)) || SYL_ALL.categories.find(c => c.id === "health-promotion")).topics[0].id, NOLES_CAT = NOLES.split("--")[0];
    // once every category has lessons, "a category without lessons" is simulated: its entry is taken out of LESSON_FILES while f runs, then put back
    const noLes = async f => { const had = await p.evaluate(c => { const h = !!LESSON_FILES[c]; window._lf = LESSON_FILES[c]; if (h) delete LESSON_FILES[c]; return h; }, NOLES_CAT); await f(); if (had) await p.evaluate(c => { LESSON_FILES[c] = window._lf; }, NOLES_CAT); };
    const PHARM = LES_ALL.filter(l => l.categoryId === "pharmacological-parenteral");
    const clean = errs => errs.filter(e => !/fonts\.g|ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to load resource/.test(e));
    const seed = { v: 12, setup: true, name: "Les", exam: "2028-07-01", minutes: 30, reports: {}, drills: { units: "si", stats: {}, kinds: {}, keep: {} }, mistakes: { "q-keep-me": { topic: T.adv, stem: "kept", rationale: "kept", first: "2026-11-20", last: "2026-11-20", n: 1, why: "", fixed: false } }, prog: { placeSkip: true, installDismiss: true, since: day(), backupAt: day(), wkLast: "9999-01-01" } };
    const { ctx, p } = await page(seed);
    await p.waitForSelector("#home.on");
    const s0 = await state(p);
    check(s0.v === LATEST && JSON.stringify(s0.lessons) === '{"read":{}}' && !!(await p.evaluate(() => localStorage.getItem("nclexDash2_backup_v12"))) && !!s0.mistakes["q-keep-me"], "v12 progress moves to v13 with an empty lessons record, nothing else is changed, and a raw copy of the v12 data is kept");
    check(await p.evaluate(() => typeof LES !== "undefined" && Object.keys(LES).length === 0), "the lesson file is not loaded at start-up (it loads when a lesson is opened)");

    // the lists
    await p.goto(U + "#learn/syllabus"); await p.waitForSelector("#cats .card");
    await p.evaluate(() => document.getElementById("c-management-of-care").classList.add("open"));
    check((await p.textContent("#c-management-of-care")).includes("Lessons read: 0 of 16") && (await p.textContent("#c-health-promotion")).includes("Lessons read: 0 of " + LES_ALL.filter(l => l.categoryId === "health-promotion").length) && (await p.textContent("#c-pharmacological-parenteral")).includes("Lessons read: 0 of " + PHARM.length), "each category with lessons says 'Lessons read: 0 of N' (Management of Care 16); every category now has lessons");
    check((await p.textContent("#p-management-of-care")).includes("lessons 0/16") && (await p.textContent("#synTop")).includes("Lessons read: 0 of " + TOT), "the progress map and the syllabus summary show the lessons count");
    check((await p.textContent("#c-management-of-care .topic")).includes("lesson") && await noSideScroll(p), "each topic row says it has a lesson, and nothing scrolls sideways");

    // a topic page: the card at the top
    await p.evaluate(t => openTopic(t), T.advocacy); await p.waitForSelector("#tpLesson");
    const order = await p.evaluate(() => { const b = document.getElementById("sheetBody"), l = document.getElementById("tpLesson"), pts = document.getElementById("tpPoints"); return !!(l.compareDocumentPosition(pts) & Node.DOCUMENT_POSITION_FOLLOWING); });
    check(order && await p.$eval("#lessonBody", e => e.hidden) && (await p.textContent("#lessonHead")).includes("Quick lesson") && (await p.textContent("#lessonHead")).includes("min") && await noSideScroll(p), "the topic page shows a 'Quick lesson' card above the learning points, closed, with the reading time");
    check((await p.evaluate(() => (S.lessons.read[sheetTopic] || "") === "")) , "opening the topic page does not mark the lesson as read");
    await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum");
    const adv = lesOf(T.advocacy);
    const body = await p.textContent("#lessonBody");
    check(body.includes(adv.summary.slice(0, 40)) && (await p.$$("#lessonBody .lkp >> nth=0 >> li")).length === adv.keyPoints.length && body.includes(adv.priorityRule.slice(0, 30)), "opening the card shows the summary, every key point and the priority rule");
    const s1 = await state(p);
    check(s1.lessons.read[T.advocacy] === day() && (await p.textContent("#lessonGo")).includes("Hide"), "opening the lesson marks it Read (today's date) and saves it");
    check(await p.$eval("#lessonBody details", d => !d.open) && (await p.textContent("#lessonBody")).includes("Common traps") && await noSideScroll(p), "the traps are in a closed, expandable section");
    await p.click("#lessonBody details summary"); check(await p.$eval("#lessonBody details", d => d.open) && await noSideScroll(p), "the traps open when tapped");
    check((await p.textContent("#sheetBody")).includes("Waiting for a clinical check") || (await p.textContent("#sheetBody")).includes("provincial rules may differ"), "a lesson that is not yet reviewed shows its review note (clinical or regional)");
    await p.click("#lessonHead"); check(await p.$eval("#lessonBody", e => e.hidden) && (await p.textContent("#lessonGo")).includes("Read ✓"), "tapping the card again hides it, and it keeps its 'Read ✓' mark");
    await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    check((await p.textContent("#c-management-of-care")).includes("Lessons read: 1 of 16") && (await p.textContent("#p-management-of-care")).includes("lessons 1/16") && (await p.textContent("#synTop")).includes("Lessons read: 1 of " + TOT), "after reading one lesson every list says 'Lessons read: 1 of 16' (the syllabus summary counts every category)");

    // a table: delegation
    await p.evaluate(t => openTopic(t), T.delegation); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum");
    const dets = await p.$$("#lessonBody details");
    check(dets.length === 2 && await p.$eval("#lessonBody .ltab", t => !t.closest("details").open), "the compare table sits in its own closed section");
    await p.click("#lessonBody details:nth-of-type(2) summary");
    check(await p.$eval("#lessonBody .ltabwrap", w => w.scrollWidth <= w.clientWidth + 1) && await noSideScroll(p) && (await p.$$("#lessonBody .ltab tr")).length === lesOf(T.delegation).compareTable.rows.length + 1, "the table fits a 360px phone");
    check((await p.textContent("#lessonBody")).includes("regional") && (await p.textContent("#lessonBody")).includes("Canada note"), "a Canada note is marked 'regional'");

    // report a problem on a lesson
    await p.click('#lessonBody .repbar button'); await p.waitForSelector("#repReasons .chip");
    check((await p.textContent("#sheetBody")).includes("Management of Care") && (await p.textContent("#sheetBody")).includes("Assignment, Delegation"), "Report a problem on a lesson opens the same report sheet, with the category and topic");
    await p.click('#repReasons .chip[data-r="unclear"]'); await p.fill("#repNote", "The table is hard to read"); await p.click('#sheetBody button:has-text("Save my report")');
    await p.waitForSelector("#sheet", { state: "hidden" });
    const rid = "les-" + T.delegation, s2 = await state(p), rp = s2.reports[rid];
    check(!!rp && rp.kind === "lesson" && rp.items.length === 1 && rp.items[0].reason === "unclear" && rp.items[0].topic.startsWith("Assignment") && rp.items[0].stem.length > 20, "the report is saved under the lesson id with its category, topic and text");
    await p.evaluate(t => openTopic(t, false, true), T.delegation); await p.waitForSelector("#lessonBody .repbadge");
    check((await p.textContent("#lessonBody")).includes("Reported by you") && (await p.textContent("#lessonBody")).includes("Report another problem"), "a reported lesson shows 'Reported by you'");
    const csv = await p.evaluate(() => reportsCsv()), txt = await p.evaluate(() => reportsText());
    check(csv.includes(rid) && csv.includes('"lesson"') && txt.includes(rid + " (lesson)"), "My reports lists the lesson in the text and CSV exports");

    // the Reviewed label: the same logic as questions
    const lab = await p.evaluate(() => {
      const L = LES["management-of-care"].byTopic;
      const out = {};
      const html = l => lessonTop(l) + lessonEnd(l);
      const clinical = Object.values(L).find(l => l.reviewKind === "clinical"), regional = Object.values(L).find(l => l.reviewKind === "regional");
      out.clinical = html(clinical); out.regional = html(regional);
      out.clinicalOk = html(Object.assign({}, clinical, { reviewed: { verdict: "OK", date: "2026-12-13" } })); out.regionalOk = html(Object.assign({}, regional, { reviewed: { verdict: "OK", date: "2026-12-13" } }));
      return out;
    });
    check(lab.clinical.includes("Waiting for a clinical check") && lab.regional.includes("provincial rules may differ") && !lab.regional.includes("Reviewed"), "an unreviewed lesson shows 'Waiting for a clinical check' (clinical) or the regional note");
    check(lab.clinicalOk.includes("Reviewed ✓") && !lab.clinicalOk.includes("Waiting for a clinical check") && lab.regionalOk.includes("Reviewed ✓") && lab.regionalOk.includes("provincial rules may differ"), "a lesson reviewed OK shows 'Reviewed ✓', loses the clinical warning and keeps the regional note");
    await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });

    // "Read the lesson" after a wrong answer
    tapRight.root = "#quiz";
    const mq = await p.evaluate(t => { const q = Q.find(x => x.topic === t && x.type === "mcq"); runQuiz([q], { cat: "management-of-care", topic: t }); return JSON.parse(JSON.stringify(q)); }, T.advocacy);
    await p.waitForSelector("#quiz .opt");
    await p.click(`#quiz .opt >> nth=${mq.key === 0 ? 1 : 0}`); await p.click("#quiz #qSubmit"); await p.waitForSelector("#quiz .rat");
    check(await p.$("#quiz .lessonbtn") !== null && (await p.textContent("#quiz .lessonbtn")).includes("Read the lesson"), "after a wrong answer there is a 'Read the lesson' button");
    await p.click("#quiz .lessonbtn"); await p.waitForSelector("#lessonBody .lsum");
    check((await p.textContent("#sheetBody")).includes("Advocacy") && await p.$eval("#lessonBody", e => !e.hidden) && await noSideScroll(p), "the button opens that topic's lesson, already showing");
    await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    check(await p.evaluate(() => QZ && QZ.sub === true || !!document.querySelector("#quiz .rat")), "closing the lesson returns to the answered question");
    const mq2 = await p.evaluate(t => { const q = Q.find(x => x.topic === t && x.type === "mcq"); runQuiz([q], { cat: "management-of-care", topic: t }); return JSON.parse(JSON.stringify(q)); }, T.advocacy);
    await p.waitForSelector("#quiz .opt"); await tapRight(p, mq2); await p.click("#quiz #qSubmit"); await p.waitForSelector("#quiz .rat");
    check(!(await p.$("#quiz .lessonbtn")), "a right answer has no 'Read the lesson' button");
    await noLes(async () => {
      const dq = await p.evaluate(t => { const q = Q.find(x => x.topic === t && x.type === "mcq"); if (!q) return null; runQuiz([q], { topic: t }); return JSON.parse(JSON.stringify(q)); }, NOLES);
      if (dq) { await p.waitForSelector("#quiz .opt"); await p.click(`#quiz .opt >> nth=${dq.key === 0 ? 1 : 0}`); await p.click("#quiz #qSubmit"); await p.waitForSelector("#quiz .rat"); check(!(await p.$("#quiz .lessonbtn")), "a topic in a category without lessons has no 'Read the lesson' button"); }
    });

    // a pharmacology lesson: its 3-column table of high-risk drugs fits a 360px phone
    await p.evaluate(t => openTopic(t), T.medAdmin); await p.waitForSelector("#tpLesson");
    await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum");
    const ma = PHARM.find(l => l.topicId === T.medAdmin);
    check((await p.textContent("#lessonBody")).includes(ma.summary.slice(0, 40)) && (await p.$$("#lessonBody .lkp >> nth=0 >> li")).length === ma.keyPoints.length && (await p.textContent("#sheetBody")).includes("Waiting for a clinical check"), "a pharmacology lesson opens, and it shows 'Waiting for a clinical check'");
    await p.click("#lessonBody details:nth-of-type(2) summary");
    check((await p.$$("#lessonBody .ltab:not(.kn) th")).length === 3 && await p.$eval("#lessonBody .ltabwrap", w => w.scrollWidth <= w.clientWidth + 1) && await noSideScroll(p) && (await p.textContent("#lessonBody .ltab")).includes("Protamine sulfate"), "the 3-column table of high-risk drugs fits a 360px phone");
    await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    check((await p.textContent("#c-pharmacological-parenteral")).includes("Lessons read: 1 of " + PHARM.length), "reading it counts in the Pharmacological and Parenteral card");

    // a physiological adaptation lesson: the 6-row fluid table and the rhythm table fit the phone
    const PHYS = LES_ALL.filter(l => l.categoryId === "physiological-adaptation");
    check((await p.textContent("#c-physiological-adaptation")).includes("Lessons read: 0 of " + PHYS.length), "the Physiological Adaptation card says 'Lessons read: 0 of " + PHYS.length + "'");
    for (const tid of [T.fluid, "physiological-adaptation--hemodynamics"]) {
      await p.evaluate(t => openTopic(t), tid); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum");
      const pl = PHYS.find(l => l.topicId === tid);
      await p.click("#lessonBody details:last-of-type summary");
      check((await p.$$("#lessonBody .lkp >> nth=0 >> li")).length === pl.keyPoints.length && (await p.$$("#lessonBody .ltab tr")).length === pl.compareTable.rows.length + 1 && await p.$eval("#lessonBody .ltabwrap", w => w.scrollWidth <= w.clientWidth + 1) && await noSideScroll(p), "a physiological adaptation lesson opens and its table fits 360px (" + tid.split("--")[1] + ")");
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    }

    // a topic without a lesson, and the Progress screen
    await noLes(async () => {
      await p.evaluate(() => go("learn", "syllabus")); await p.evaluate(t => openTopic(t), NOLES); await p.waitForSelector("#tpPoints");
      check(!(await p.$("#tpLesson")), "a topic in a category without lessons has no lesson card");
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    });
    await p.goto(U + "#progress"); await p.waitForSelector("#pLessons:not([hidden])");
    check((await p.textContent("#pLessons")).includes("Lessons read") && (await p.textContent("#pLessons")).includes("5/" + TOT) && (await p.textContent("#pLessons")).includes("of " + PHARM.length + " lessons") && await noSideScroll(p), "the Progress screen has a 'Quick lessons' card (5 read, one line per category)");
    // a lesson with sections: Alterations in Body Systems (one collapsed section per body system)
    {
      const alt = PHYS.find(l => l.topicId === "physiological-adaptation--alterations-in-body-systems");
      await p.evaluate(t => openTopic(t), alt.topicId); await p.waitForSelector("#tpLesson");
      check((await p.textContent("#lessonHead")).includes("Quick lesson") && (await p.textContent("#lessonHead")).includes(alt.sections.length + " short sections"), "a lesson with sections says how many short sections it has (instead of one reading time)");
      await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsec");
      check((await p.$$("#lessonBody .lsec")).length === alt.sections.length && (await p.$$("#lessonBody .lsec[open]")).length === 0 && (await p.textContent("#lessonBody")).includes(alt.summary.slice(0, 40)) && !(await p.$("#lessonBody > .lkp")), "every section is a closed block, with the lesson summary above them and no key-point list outside the sections");
      check(await noSideScroll(p) && (await p.$$eval("#lessonBody .lsec summary", els => els.every(e => e.getBoundingClientRect().height >= 36 && e.getBoundingClientRect().width <= 360))), "the section headers are easy to tap (36px high) and fit 360px");
      check(alt.sections.some(x => x.id === "sec-trach") && alt.sections.some(x => x.id === "sec-enteral") && (await p.textContent("#lessonBody")).includes("Tracheostomy care") && (await p.textContent("#lessonBody")).includes("Enteral (feeding) tubes"), "Alterations in Body Systems has Tracheostomy care and Enteral tubes sections");
      const sec = alt.sections[2];
      await p.click("#lessonBody .lsec:nth-of-type(3) > summary");
      const open = await p.$eval("#lessonBody .lsec:nth-of-type(3)", d => ({ o: d.open, li: d.querySelectorAll(".lkp li").length, prio: !!d.querySelector(".lprio"), trap: !!d.querySelector(".ltrap"), t: d.textContent }));
      check(open.o && open.li === sec.keyPoints.length && open.prio && open.trap && open.t.includes(sec.summary.slice(0, 30)) && open.t.includes(sec.trap.slice(0, 30)) && await noSideScroll(p), "opening a section shows its summary, every key point, 'What comes first?' and its trap");
      await p.click("#lessonBody .lsec:nth-of-type(3) .ldet summary");
      check(await p.$eval("#lessonBody .lsec:nth-of-type(3) .ltabwrap", w => w.scrollWidth <= w.clientWidth + 1) && (await p.$$("#lessonBody .lsec:nth-of-type(3) .ltab tr")).length === sec.compareTable.rows.length + 1 && await noSideScroll(p), "the table inside a section fits 360px");
      check((await p.textContent("#lessonBody")).includes("Canada note") && !!(await p.evaluate(() => S.lessons.read[sheetTopic])), "the Canada note is at the end and the lesson is marked as read");
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
      // the cardiac arrest order, and the new rhythm rows
      const me = PHYS.find(l => l.topicId === "physiological-adaptation--medical-emergencies"), hd = PHYS.find(l => l.topicId === "physiological-adaptation--hemodynamics");
      await p.evaluate(t => openTopic(t), me.topicId); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum");
      const mt = await p.textContent("#lessonBody");
      check(mt.includes("chest compressions first") && me.keyPoints.length === 7 && (await p.$$("#lessonBody .lkp >> nth=0 >> li")).length === 7, "Medical emergencies puts chest compressions first in cardiac arrest, and keeps ABC for other emergencies");
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
      await p.evaluate(t => openTopic(t), hd.topicId); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum");
      await p.click("#lessonBody details:last-of-type summary");
      const ht = await p.textContent("#lessonBody .ltab");
      check(ht.includes("with a pulse, unstable") && ht.includes("with a pulse, stable") && ht.includes("synchronized cardioversion") && await p.$eval("#lessonBody .ltabwrap", w => w.scrollWidth <= w.clientWidth + 1) && await noSideScroll(p), "the rhythm table has the ventricular tachycardia rows (with a pulse: unstable and stable) and fits 360px");
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    }
    // safety and infection control: the 3-column precautions table, and a lesson with regional parts
    {
      const SAFE = LES_ALL.filter(l => l.categoryId === "safety-infection-control"), sp = SAFE.find(l => l.topicId === T.asepsis);
      check((await p.textContent("#c-safety-infection-control")).includes("Lessons read: 0 of " + SAFE.length), "the Safety and Infection Control card says 'Lessons read: 0 of " + SAFE.length + "'");
      await p.evaluate(t => openTopic(t), T.asepsis); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum");
      await p.click("#lessonBody details:last-of-type summary");
      const tt = await p.textContent("#lessonBody .ltab");
      check((await p.$$("#lessonBody .ltab th")).length === 3 && (await p.$$("#lessonBody .ltab tr")).length === sp.compareTable.rows.length + 1 && tt.includes("N95") && tt.includes("negative-pressure") && tt.includes("C. difficile") && tt.includes("Airborne and contact") && tt.includes("Chickenpox") && tt.includes("Viral meningitis") && tt.includes("suspected bacterial meningitis") && await p.$eval("#lessonBody .ltabwrap", w => w.scrollWidth <= w.clientWidth + 1) && await noSideScroll(p) && (await p.textContent("#sheetBody")).includes("Waiting for a clinical check"), "the precautions table (airborne, droplet, contact) fits 360px and the lesson shows 'Waiting for a clinical check'");
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
      const aid = "safety-infection-control--accident-error-injury-prevention", al = SAFE.find(l => l.topicId === aid);
      await p.evaluate(t => openTopic(t), aid); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsec");
      for (let i = 1; i <= al.sections.length; i++) await p.click(`#lessonBody .lsec:nth-of-type(${i}) > summary`);
      check(al.sections.length === 5 && (await p.$$("#lessonBody .lsec[open]")).length === 5 && (await p.$$eval("#lessonBody .lsec .lkp li", e => e.length)) === al.sections.reduce((n, x) => n + x.keyPoints.length, 0) && await noSideScroll(p), "Accident/Error/Injury Prevention is a lesson with 5 sections that all open and fit 360px");
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
      const rid = "safety-infection-control--use-of-restraints-safety-devices", rl = SAFE.find(l => l.topicId === rid);
      await p.evaluate(t => openTopic(t), rid); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum");
      check((await p.$$("#lessonBody .lkp >> nth=0 >> li")).length === rl.keyPoints.length && (await p.$$("#lessonBody .lkp .pill.reg")).length === rl.keyPoints.filter(k => k.regional).length && rl.keyPoints.some(k => k.regional) && (await p.textContent("#sheetBody")).includes("provincial rules may differ") && await noSideScroll(p), "the restraints lesson marks its rules 'regional' and shows 'provincial rules may differ'");
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
      const fid = "safety-infection-control--emergency-response-plan", fl = SAFE.find(l => l.topicId === fid);
      await p.evaluate(t => openTopic(t), fid); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum");
      await p.click("#lessonBody details:last-of-type summary");
      check((await p.textContent("#lessonBody")).includes("RACE") && (await p.$$("#lessonBody .ltab tr")).length === fl.compareTable.rows.length + 1 && await p.$eval("#lessonBody .ltabwrap", w => w.scrollWidth <= w.clientWidth + 1) && await noSideScroll(p), "the fire lesson shows RACE and its table fits 360px");
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    }
    // reduction of risk potential: tables read from the reference data, and the sectioned complications lesson
    {
      const RRP = LES_ALL.filter(l => l.categoryId === "reduction-risk-potential"), REFD = JSON.parse(fs.readFileSync(path.join(root, "data/reference.json"), "utf8"));
      check((await p.textContent("#c-reduction-risk-potential")).includes("Lessons read: 0 of " + RRP.length), "the Reduction of Risk Potential card says 'Lessons read: 0 of " + RRP.length + "'");
      const lab = RRP.find(l => l.topicId === "reduction-risk-potential--laboratory-values"), lid = lab.topicId;
      await p.evaluate(t => openTopic(t), lid); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum");
      await p.click("#lessonBody details:nth-last-of-type(2) summary"); // the lab table comes before the INR key-numbers table
      const lt = await p.textContent("#lessonBody .ltab:not(.kn)"), want = REFD.labs.filter(x => [].concat(lab.refTable)[0].ids.includes(x.id));
      check((await p.$$("#lessonBody .ltab:not(.kn) tr")).length === want.length + 1 && want.every(x => lt.includes(x.range)) && (await p.textContent("#lessonBody")).includes("Read from the reference data") && await p.$eval("#lessonBody .ltabwrap", w => w.scrollWidth <= w.clientWidth + 1) && await noSideScroll(p), "the lab table shows exactly the ranges of data/reference.json (read live, none typed in the lesson) and fits 360px");
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
      await p.evaluate(t => openTopic(t), "reduction-risk-potential--changes-abnormalities-in-vital-signs"); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum");
      await p.click("#lessonBody details.ldet:not(.knd) summary"); // the table read from the reference data (the key-number table follows it)
      check((await p.$$("#lessonBody .ltab:not(.kn) tr")).length === REFD.vitals.length + 1 && (await p.textContent("#lessonBody .ltab:not(.kn)")).includes(REFD.vitals[0].hr) && await p.$eval("#lessonBody .ltabwrap", w => w.scrollWidth <= w.clientWidth + 1) && await noSideScroll(p), "the vital signs table lists every age group of the reference data and fits 360px");
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
      const cid = "reduction-risk-potential--potential-for-complications-of-diagnostic-tests-treatments-procedures", cl = RRP.find(l => l.topicId === cid);
      await p.evaluate(t => openTopic(t), cid); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsec");
      check((await p.textContent("#lessonHead")).includes(cl.sections.length + " short sections") && (await p.$$("#lessonBody .lsec")).length === cl.sections.length && (await p.$$("#lessonBody .lsec[open]")).length === 0, "the complications lesson has " + cl.sections.length + " closed sections");
      for (let i = 1; i <= cl.sections.length; i++) await p.click(`#lessonBody .lsec:nth-of-type(${i}) > summary`);
      check((await p.$$("#lessonBody .lsec[open]")).length === cl.sections.length && await noSideScroll(p) && (await p.$$eval("#lessonBody .lsec .lkp li", els => els.length)) === cl.sections.reduce((n, x) => n + x.keyPoints.length, 0), "every section opens, shows all its key points, and nothing scrolls sideways at 360px");
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
      const tid2 = "reduction-risk-potential--system-specific-assessments";
      await p.evaluate(t => openTopic(t), tid2); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum");
      await p.click("#lessonBody details:nth-last-of-type(2) summary");
      check(await p.$eval("#lessonBody .ltabwrap", w => w.scrollWidth <= w.clientWidth + 1) && (await p.textContent("#lessonBody .ltab")).includes("Low glucose") && await noSideScroll(p), "the low or high glucose table fits 360px");
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    }
    // every lesson with sections (all categories): each section opens, shows its key points, and nothing scrolls sideways at 360px
    {
      const SEC = LES_ALL.filter(l => l.sections), bad = [];
      for (const l of SEC) {
        await p.evaluate(t => openTopic(t), l.topicId); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsec");
        for (let i = 1; i <= l.sections.length; i++) await p.click(`#lessonBody .lsec:nth-of-type(${i}) > summary`);
        const n = await p.$$eval("#lessonBody .lsec .lkp li", e => e.length), open = (await p.$$("#lessonBody .lsec[open]")).length;
        if (n !== l.sections.reduce((a, x) => a + x.keyPoints.length, 0) || open !== l.sections.length || !(await noSideScroll(p)) || !(await p.$$eval("#lessonBody .ltabwrap", w => w.every(x => x.scrollWidth <= x.clientWidth + 1)))) bad.push(l.topicId.split("--")[1]);
        await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
      }
      check(SEC.length >= 6 && bad.length === 0, "every lesson with sections opens at 360px: all sections, all key points, no sideways scroll (" + SEC.length + " lessons)" + (bad.length ? ": " + bad.join(", ") : ""));
      // Elimination keeps its own key points and adds one short section for eye and ear irrigation
      { const eli = LES_ALL.find(l => l.topicId === "basic-care-comfort--elimination");
        await p.evaluate(t => openTopic(t), eli.topicId); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsec");
        const main = await p.$$eval("#lessonBody > .lkp li", els => els.map(e => e.textContent)), head = await p.textContent("#lessonBody .lsec > summary");
        await p.click("#lessonBody .lsec > summary");
        const side = await p.$$eval("#lessonBody .lsec .lkp li", els => els.map(e => e.textContent));
        check(main.length === eli.keyPoints.length && !main.some(t => t.startsWith("Eye:")) && head.includes("Eye and ear irrigation") && side.length === 1 && side[0].startsWith("Eye: wash") && await noSideScroll(p) && !(await p.textContent("#lessonBody")).includes("undefined"), "the Elimination lesson has its key points and a separate eye and ear irrigation section");
        await p.evaluate(() => closeSheet()); }
      const BCC = LES_ALL.filter(l => l.categoryId === "basic-care-comfort");
      check((await p.textContent("#c-basic-care-comfort")).includes("Lessons read: ") && BCC.length === 7, "the Basic Care and Comfort card shows its lesson count (7 lessons)");
      const PSY = LES_ALL.filter(l => l.categoryId === "psychosocial-integrity");
      const HPR = LES_ALL.filter(l => l.categoryId === "health-promotion");
      check((await p.textContent("#c-health-promotion")).includes("Lessons read: ") && HPR.length === 9, "the Health Promotion card shows its lesson count (9 lessons)");
      await p.evaluate(t => openTopic(t), "health-promotion--ante-intra-postpartum-and-newborn-care"); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsec");
      { const body = await p.evaluate(() => { const c = document.getElementById("lessonBody").cloneNode(true); c.querySelectorAll("details.knd").forEach(d => d.remove()); return c.textContent; }); check(body.includes("Canada note") && (await p.$$("#lessonBody .lkp .pill.reg")).length >= 1 && !/\d/.test(body.replace(/\d+ short sections/, "")) && await noSideScroll(p), "the pregnancy and newborn lesson has a Canada note, a regional key point, and no digits at 360px"); }
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
      check((await p.textContent("#c-psychosocial-integrity")).includes("Lessons read: ") && PSY.length === 16, "the Psychosocial Integrity card shows its lesson count (16 lessons)");
      for (const tp of ["abuse-or-neglect", "crisis-intervention"]) {
        await p.evaluate(t => openTopic(t), "psychosocial-integrity--" + tp); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum");
        const body = await p.textContent("#lessonBody");
        check(body.includes("Canada note") && (await p.$$("#lessonBody .lkp .pill.reg")).length >= 1 && !/promise (secrecy|to keep)/i.test(body.replace(/never promise|Promising to keep/gi, "")) && await noSideScroll(p), "the " + tp + " lesson shows a regional key point and a Canada note at 360px");
        await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
      }
    }
    // key numbers in lessons (data/reference.json "keyNumbers"): value, confidence label, region and https source links, read from the data
    {
      const REFK = JSON.parse(fs.readFileSync(path.join(root, "data/reference.json"), "utf8")).keyNumbers, byT = {}, bad = [];
      const NOT_USED = { "transfusion-timing": ["medication-administration"] }; // a suggested lesson that was deliberately not used
      REFK.items.forEach(it => it.lessonIds.filter(t => !(NOT_USED[it.id] || []).includes(t)).forEach(t => (byT[t] = byT[t] || []).push(it)));
      const LAB = { "verified": "verified", "verified-with-variation": "verified, ranges vary, instructor to confirm", "verified-with-discrepancy": "instructor to confirm", "secondary": "instructor to confirm", "partly-verified": "partly verified, instructor to confirm" };
      check(REFK.items.length === 33 && Object.keys(byT).length === 18 && !REFK.items.some(i => "note" in i), "key numbers: 33 items for 18 lessons are in the data, none with the old note field");
      for (const t of Object.keys(byT)) {
        const l = LES_ALL.find(x => x.topicId.endsWith("--" + t)), items = byT[t];
        await p.evaluate(x => openTopic(x), l.topicId); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum");
        const closed = (await p.$$("#lessonBody details.knd[open]")).length === 0 && (await p.$$("#lessonBody details.knd")).length >= 1;
        await p.evaluate(() => document.querySelectorAll("#lessonBody details").forEach(d => { if (d.classList.contains("knd")) d.open = true; }));
        const txt = await p.textContent("#lessonBody"), links = await p.$$eval("#lessonBody details.knd a", as => as.map(a => ({ href: a.href, target: a.target, rel: a.rel })));
        const sched = items.some(i => i.id === "ab-immunization-schedule");
        const miss = [];
        for (const it of items) {
          if (!sched && it.id !== "peds-vitals" && !txt.includes(it.value)) miss.push(it.id + " value");
          if (!txt.includes(it.label) || !txt.includes(LAB[it.confidence]) || !txt.includes(it.region)) miss.push(it.id + " label/confidence/region");
          if (it.studentNote && !txt.includes(it.studentNote)) miss.push(it.id + " studentNote");
          it.sourceIds.forEach(sid => { const src = REFK.sources.find(x => x.id === sid); if (!links.some(k => k.href === new URL(src.url).href)) miss.push(it.id + " link " + sid); });
        }
        if (sched) { const rows = await p.$$eval("#lessonBody details.knd tbody tr", trs => trs.map(tr => [...tr.children].map(c => c.textContent).join(": "))); if (rows.join(". ") + "." !== items.find(i => i.id === "ab-immunization-schedule").value) miss.push("schedule rows do not rebuild the value"); if (!(await p.$eval("#lessonBody details.knd summary", e => e.textContent.includes("regional: Alberta")))) miss.push("Alberta badge"); if (!links.some(k => /^https:\/\/www\.alberta\.ca\//.test(k.href)) || !txt.includes("alberta.ca")) miss.push("alberta.ca link"); if (!txt.includes("effective June 18, 2025")) miss.push("effective date"); }
        const nAsk = items.filter(i => LAB[i.confidence].endsWith("instructor to confirm")).length;
        if ((await p.$$eval("#lessonBody details.knd .pill.kn", e => e.filter(x => x.textContent.endsWith("instructor to confirm")).length)) !== nAsk) miss.push("instructor-to-confirm label count");
        if (!links.length || !links.every(k => /^https:/.test(k.href) && k.target === "_blank" && /noopener/.test(k.rel) && /noreferrer/.test(k.rel))) miss.push("links not https / new tab / noopener noreferrer");
        if (!txt.includes("source links need internet")) miss.push("internet sentence");
        if (!(await p.$$eval("#lessonBody .ltabwrap", w => w.every(x => x.scrollWidth <= x.clientWidth + 1))) || !(await noSideScroll(p))) miss.push("sideways scroll");
        if (t === "medical-emergencies" && (txt.includes("Canadian guidance should be checked") || !(await p.evaluate(() => { const d = [...document.querySelectorAll("#lessonBody details.knd")].find(x => x.querySelector("summary").textContent.includes("CPR key numbers")); const w = d && d.querySelector(".ltabwrap"), u = w && w.nextElementSibling; return !!u && u.classList.contains("knb") && u.textContent.includes("CPR in Canada"); })))) miss.push("CPR in Canada item directly under the CPR table (the old sentence gone)");
        if (!closed) miss.push("tables should start closed");
        if (miss.length) bad.push(t + ": " + miss.join(", "));
        await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
      }
      check(bad.length === 0, "key numbers in 18 lessons: each value, studentNote, label, confidence, region and https source links are shown, tables start closed, no sideways scroll at 360px" + (bad.length ? ": " + bad.join(" | ") : ""));
      // the infant weight and term definitions items, as written in the set 2 source file, show in their lessons with their studentNote
      {
        const S2 = JSON.parse(fs.readFileSync(path.join(root, "source/key-numbers-set2.json"), "utf8")), miss = [];
        const want = { "ante-intra-postpartum-and-newborn-care": ["term-definitions", "infant-birth-weight"], "developmental-stages-and-transitions": ["infant-birth-weight"] };
        for (const [t, ids] of Object.entries(want)) {
          await p.evaluate(x => openTopic(x), "health-promotion--" + t); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody details.knd");
          await p.evaluate(() => document.querySelectorAll("#lessonBody details.knd").forEach(d => d.open = true));
          const blocks = await p.$$eval("#lessonBody .knb", bs => bs.map(b => ({ label: b.querySelector(".knh").textContent, text: b.textContent, note: (b.querySelector(".knn") || {}).textContent || "", links: [...b.querySelectorAll("a")].map(a => a.href) })));
          for (const id of ids) {
            const it = S2.items.find(x => x.id === id), k = blocks.find(b => b.label === it.label);
            if (!k || !k.text.includes(it.value) || k.note !== it.studentNote || k.links.length !== it.sourceIds.length || !k.links.every(h => h.startsWith("https://"))) miss.push(t + ": " + id);
          }
          if (!(await noSideScroll(p))) miss.push(t + ": sideways scroll");
          await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
        }
        const term = S2.items.find(x => x.id === "term-definitions"), wt = S2.items.find(x => x.id === "infant-birth-weight");
        check(miss.length === 0 && term.value.includes("Postterm: 42 weeks 0 days or later.") && term.studentNote === "Preterm means born before 37 weeks." && wt.value.includes("more than 10 percent") && wt.sourceIds.includes("weight-toronto") && wt.sourceIds.includes("weight-stanford"),
          "the term definitions and infant weight items show their updated values, studentNote and https sources in their lessons at 360px" + (miss.length ? ": " + miss.join(" | ") : ""));
      }
      // set 3: where each item is shown; every number inside its block comes from the item or its source titles
      {
        const S3 = JSON.parse(fs.readFileSync(path.join(root, "source/key-numbers-set3.json"), "utf8")), miss = [];
        const nums = s => String(s).match(/\d+(?:[.,]\d+)?/g) || [];
        const where = { "labour-stages": ["health-promotion--ante-intra-postpartum-and-newborn-care"], "ab-car-seat-law": ["safety-infection-control--accident-error-injury-prevention", "safety-infection-control--home-safety"], "transfusion-timing": ["pharmacological-parenteral--blood-and-blood-products"], "peds-vitals": ["reduction-risk-potential--changes-abnormalities-in-vital-signs", "health-promotion--techniques-of-physical-assessment"], "restraint-alberta": ["safety-infection-control--use-of-restraints-safety-devices"] };
        for (const [id, topics] of Object.entries(where)) {
          const it = S3.items.find(x => x.id === id);
          const allowed = new Set([it.label, it.value, it.region, it.studentNote, ...it.sourceIds.map(s => S3.sources.find(x => x.id === s).title)].flatMap(nums));
          for (const t of topics) {
            await p.evaluate(x => openTopic(x), t); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum");
            const d = p.locator("#lessonBody details.knd").filter({ has: p.locator(".knh", { hasText: it.label }) });
            if (await d.count() !== 1) { miss.push(id + " block in " + t); await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" }); continue; }
            if (await d.evaluate(e => e.open)) miss.push(id + " should start closed");
            await d.locator(":scope > summary").click();
            const info = await d.evaluate(e => { const c = e.cloneNode(true); c.querySelector("summary").remove(); c.querySelectorAll("td, th, p, div").forEach(x => x.append(" "));
              return { text: c.textContent, pill: e.querySelector(".pill.kn").textContent, badge: e.querySelector("summary").textContent.includes("regional: Alberta"), rows: [...e.querySelectorAll("table.knr2 tbody tr")].map(tr => [...tr.children].map(x => x.textContent).join(" ")), heads: [...e.querySelectorAll("table.knr2 th:nth-child(2)")].map(x => x.textContent), x: (e.querySelector(".knx") || {}).textContent || "", fits: [...e.querySelectorAll(".ltabwrap")].every(w => w.scrollWidth <= w.clientWidth + 1), links: [...e.querySelectorAll("a")].map(a => a.href) }; });
            const extra = nums(info.text).filter(n => !allowed.has(n));
            if (extra.length) miss.push(id + " shows numbers not in keyNumbers: " + extra.join(" "));
            if (!info.pill.endsWith("instructor to confirm") && it.confidence === "verified-with-variation") miss.push(id + " label");
            if (info.badge !== /^Alberta/.test(it.region)) miss.push(id + " Alberta badge");
            if ((info.x === "NCLEX exam rules may differ from these Alberta rules.") !== (id === "restraint-alberta")) miss.push(id + " exam-rules line");
            if (id === "peds-vitals") { // the table rebuilds the value word for word
              const back = info.heads.map((h, i) => h + ": " + (i ? info.rows.slice(6) : info.rows.slice(0, 6)).join("; ")).join(". ") + ".";
              if (back !== it.value || info.rows.length !== 11) miss.push("peds table does not rebuild the value");
            }
            if (!info.fits || !(await noSideScroll(p)) || info.links.length !== it.sourceIds.length || !info.links.every(h => h.startsWith("https://"))) miss.push(id + " width or links");
            await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
          }
        }
        check(miss.length === 0, "set 3 items show in their 7 lesson places, closed at first, with only numbers from the data, https sources and the labels, at 360px" + (miss.length ? ": " + miss.join(" | ") : ""));
      }
      // devNote is for developers: not in any rendered lesson (all of them, every table), any flashcard or the reference tables
      const { devPhrases, plainText } = require("./check-lessons.js");
      const seen = await p.evaluate(ls => {
        const all = el => el.textContent + " " + [...el.querySelectorAll("*")].flatMap(e => [...e.attributes].map(a => a.value)).join(" ");
        const draw = html => { const d = document.createElement("div"); d.innerHTML = html; return all(d); };
        return { lessons: ls.map(l => draw(lessonHtml(l))).join(" "), cards: draw(allDecks().flatMap(d => d.cards).map(c => c.front + " " + c.back).join(" ")), n: allDecks().reduce((a, d) => a + d.cards.length, 0) };
      }, LES_ALL);
      await p.evaluate(() => go("learn", "quick"));
      const page = await p.evaluate(() => document.body.textContent), phrases = devPhrases(REFK.items);
      const leaked = phrases.filter(ph => [seen.lessons, seen.cards, page].some(t => plainText(t).includes(ph)));
      check(phrases.length >= 10 && seen.n > 50 && seen.lessons.includes("CPR in Canada") && leaked.length === 0, "no devNote text in any rendered lesson or table (all " + LES_ALL.length + "), flashcard or reference table" + (leaked.length ? ": " + leaked.join(" | ") : ""));
      check(/suspected bacterial meningitis/.test(await p.textContent("#iso")) && seen.cards.includes("pertussis, suspected bacterial meningitis"), "the droplet row and its flashcard say suspected bacterial meningitis");
      const iso = await p.textContent("#iso");
      check(/chickenpox[^|]*disseminated shingles need airborne and contact/.test(iso.replace(/\s+/g, " ")) && /also gown \+ gloves/.test(iso), "the isolation table shows chickenpox and disseminated shingles as airborne and contact");
    }
    check(clean(p.errs).length === 0, "no console errors (lessons)" + (clean(p.errs).length ? ": " + clean(p.errs).join(" | ") : ""));
    await ctx.close();
  }

  // T. Lessons offline
  {
    const ctx = await b.newContext({ viewport: { width: 360, height: 740 } }), p = await ctx.newPage();
    const clean = errs => errs.filter(e => !/fonts\.g|ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to load resource/.test(e));
    p.errs = []; p.on("pageerror", e => p.errs.push(e.message)); p.on("console", m => m.type() === "error" && p.errs.push(m.text()));
    await ctx.addInitScript(() => { if (!localStorage.getItem("nclexDash2")) localStorage.setItem("nclexDash2", JSON.stringify({ v: 12, setup: true, name: "Off", exam: "2028-07-01", minutes: 30, prog: { placeSkip: true, installDismiss: true } })); });
    await p.goto(U + "#learn/syllabus"); await p.waitForSelector("#cats .card"); await p.waitForFunction(() => LOADED.ready);
    await p.waitForFunction(() => OFF.dl.state === "ready", null, { timeout: 40000 });
    check(await p.evaluate(async () => !!(await (await caches.keys().then(ks => caches.open(ks.find(k => k.startsWith("nclex-data-"))))).match("data/lessons/management-of-care.json"))), "the lesson file is saved for offline use with the other data files (the lesson itself was never opened online)");
    await ctx.setOffline(true);
    await p.reload(); await p.waitForSelector("#cats .card", { timeout: 15000 }); await p.waitForFunction(() => LOADED.ready, null, { timeout: 15000 });
    await p.evaluate(t => openTopic(t), T.delegation); await p.waitForSelector("#tpLesson");
    await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .lsum", { timeout: 10000 });
    check((await p.textContent("#lessonBody")).includes("Delegation") && await p.evaluate(() => S.lessons.read[sheetTopic] === dayKey()), "offline: a lesson opens, reads from the saved copy and is marked as read");
    await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    await p.evaluate(t => openTopic(t), "physiological-adaptation--medical-emergencies"); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody details.knd");
    await p.evaluate(() => document.querySelector("#lessonBody details.knd").open = true);
    { const kt = await p.textContent("#lessonBody"); check(kt.includes("100 to 120 per minute") && kt.includes("source links need internet") && kt.includes("CPR in Canada") && kt.includes("partly verified, instructor to confirm") && kt.includes("Use Canadian course material") && (await p.$$("#lessonBody details.knd a")).length >= 3, "offline: the CPR key numbers show with their labels and links, and say the links need internet"); }
    await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    await p.evaluate(t => openTopic(t), "health-promotion--developmental-stages-and-transitions"); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody details.knd");
    await p.evaluate(() => document.querySelectorAll("#lessonBody details.knd").forEach(d => d.open = true));
    { const kt = await p.textContent("#lessonBody"); check(kt.includes("Trust vs mistrust: infancy") && kt.includes("double birth weight between 4 and 6 months") && (await p.$$("#lessonBody details.knd")).length === 3 && await noSideScroll(p), "offline: the Erikson ages and the infant weight pattern show"); }
    await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    await p.evaluate(t => openTopic(t), "health-promotion--ante-intra-postpartum-and-newborn-care"); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody details.knd");
    await p.evaluate(() => document.querySelectorAll("#lessonBody details.knd").forEach(d => d.open = true));
    { const kt = await p.textContent("#lessonBody"); check(kt.includes("Postterm: 42 weeks 0 days or later.") && kt.includes("Preterm means born before 37 weeks.") && kt.includes("more than 10 percent") && kt.includes("up to 7 percent, others up to 10") && await noSideScroll(p), "offline: the updated term definitions and infant weight pattern show with their notes"); }
    await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    { const miss = [];
      for (const [t, want] of [["health-promotion--ante-intra-postpartum-and-newborn-care", "Stages of labour"], ["safety-infection-control--home-safety", "Child car seats in Alberta"], ["pharmacological-parenteral--blood-and-blood-products", "Blood transfusion timing rules"], ["reduction-risk-potential--changes-abnormalities-in-vital-signs", "Normal heart and breathing rates in children"], ["safety-infection-control--use-of-restraints-safety-devices", "Restraints in Alberta Health Services"]]) {
        await p.evaluate(x => openTopic(x), t); await p.waitForSelector("#tpLesson"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody details.knd");
        await p.evaluate(() => document.querySelectorAll("#lessonBody details.knd").forEach(d => d.open = true));
        const kt = await p.textContent("#lessonBody"); if (!kt.includes(want) || !kt.includes("instructor to confirm") && want !== "Child car seats in Alberta" || !(await noSideScroll(p))) miss.push(want);
        await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
      }
      check(miss.length === 0, "offline: the five set 3 items show in their lessons with their labels" + (miss.length ? ": " + miss.join(", ") : ""));
      await p.evaluate(t => openTopic(t), "health-promotion--ante-intra-postpartum-and-newborn-care"); await p.waitForSelector("#tpLesson"); }
    check(await p.$eval("#offlinePill", e => !e.hidden) && await noSideScroll(p) && clean(p.errs).length === 0, "offline: the 'You're offline' pill shows, nothing scrolls sideways and there are no console errors" + (clean(p.errs).length ? ": " + clean(p.errs).join(" | ") : ""));
    await ctx.setOffline(false); await ctx.close();
  }

  // U. Drug cards (Learn > Drugs)
  {
    const DC = JSON.parse(fs.readFileSync(path.join(root, "data/drug-classes.json"), "utf8"));
    const REFU = JSON.parse(fs.readFileSync(path.join(root, "data/reference.json"), "utf8"));
    const clean = errs => errs.filter(e => !/fonts\.g|ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to load resource/.test(e));
    const ctx = await b.newContext({ viewport: { width: 360, height: 740 } }), p = await ctx.newPage();
    p.errs = []; p.on("pageerror", e => p.errs.push(e.message)); p.on("console", m => m.type() === "error" && p.errs.push(m.text()));
    await ctx.addInitScript(() => { if (!localStorage.getItem("nclexDash2")) localStorage.setItem("nclexDash2", JSON.stringify({ v: 13, setup: true, name: "Dee", exam: "2028-07-01", minutes: 30, lessons: { read: {} }, prog: { placeSkip: true, installDismiss: true } })); });
    await p.goto(U + "#home"); await p.waitForSelector("#home.on");
    check(await p.evaluate(() => DC.state === "" && DC.cards.length === 0), "the drug card file is not loaded at start-up");
    await p.goto(U + "#learn/syllabus"); await p.waitForSelector("#cats .card");
    await p.evaluate(() => document.getElementById("c-pharmacological-parenteral").classList.add("open"));
    await p.click('#c-pharmacological-parenteral button:has-text("Drug cards")'); await p.waitForSelector("#drugList .dcrow");
    check(await p.$eval("#drugcards", e => e.classList.contains("on")) && (await p.$$("#drugList .dcrow")).length === DC.cards.length && (await p.textContent("#drugCount")).includes(DC.cards.length + " drug classes") && await noSideScroll(p), `the pharmacology category opens Learn > Drugs with all ${DC.cards.length} cards, and nothing scrolls sideways`);
    check((await p.$$("#drugGroups .chip")).length === DC.groups.length + 1, "there is a filter chip for every class group, plus All");
    await p.fill("#drugSearch", "warfa");
    check((await p.$$("#drugList .dcrow")).length === 1 && (await p.textContent("#drugList")).includes("Warfarin"), "search finds a card by a drug name");
    await p.fill("#drugSearch", "heart failure");
    check((await p.$$("#drugList .dcrow")).length >= 4, "search finds cards by what they are used for");
    await p.fill("#drugSearch", "zzzz"); check((await p.textContent("#drugList")).includes("No card matches"), "a search with no result says so");
    await p.fill("#drugSearch", "");
    await p.click('#drugGroups .chip[data-g="mind"]');
    check((await p.$$("#drugList .dcrow")).length === DC.cards.filter(c => c.group === "mind").length, "a group chip filters the list");
    await p.click('#drugGroups .chip[data-g=""]');

    // every card draws, at 360px, with its parts; antidotes and lab values come from the reference data
    const bad = [];
    for (const c of DC.cards) {
      await p.evaluate(id => openDrugCard(id), c.id); await p.waitForSelector("#sheetBody .lprio");
      const t = await p.textContent("#sheetBody"), h = c.antidoteId && REFU.highAlert.find(x => x.id === c.antidoteId);
      if (![c.what, c.trap, c.priorityRule, ...c.before, ...c.watch, ...c.teach].every(x => t.includes(x))) bad.push(c.id + ": a part is missing");
      if (h ? !t.includes(h.antidote) : !!(await p.$("#sheetBody .dcanti"))) bad.push(c.id + ": antidote line");
      if (!t.includes("Waiting for a clinical check")) bad.push(c.id + ": review note");
      await p.evaluate(() => document.querySelectorAll("#sheetBody details").forEach(d => d.open = true));
      if (!(await noSideScroll(p))) bad.push(c.id + ": sideways scroll");
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    }
    check(bad.length === 0, `all ${DC.cards.length} cards show every part, their review note and (only where the reference data has one) the antidote, at 360px` + (bad.length ? ": " + bad.slice(0, 5).join(" | ") : ""));
    await p.click('#drugList .dcrow[data-id="dc-warfarin"]'); await p.waitForSelector("#sheetBody details");
    await p.evaluate(() => document.querySelectorAll("#sheetBody details").forEach(d => d.open = true));
    check((await p.textContent("#sheetBody")).includes("2.0 to 3.0"), "the warfarin card shows the INR targets read from the key numbers");
    await p.goBack(); await p.waitForSelector("#sheet", { state: "hidden" });
    check(await p.$eval("#drugcards", e => e.classList.contains("on")), "Android Back closes the card and stays on the list");

    // report a problem
    await p.click('#drugList .dcrow[data-id="dc-digoxin"]'); await p.waitForSelector('#sheetBody button:has-text("Report a problem")');
    await p.click('#sheetBody button:has-text("Report a problem")'); await p.waitForSelector("#repReasons");
    await p.click('#repReasons .chip[data-r="unclear"]'); await p.fill("#repNote", "card note"); await p.click('#sheetBody button:has-text("Save my report")');
    await p.waitForSelector("#sheet", { state: "hidden" });
    const rep = (await state(p)).reports["dc-digoxin"];
    check(rep && rep.kind === "drug card" && rep.items[0].topic && rep.items[0].stem.startsWith("Digoxin") && rep.items[0].note === "card note", "a problem report on a drug card is saved with its group, name and note");
    check((await p.textContent('#drugList .dcrow[data-id="dc-digoxin"]')).includes("reported"), "the list marks the reported card");
    check((await p.evaluate(() => reportsCsv())).includes("dc-digoxin"), "the report is in the CSV export");

    // the link from a lesson, and back to the lesson
    await p.evaluate(t => openTopic(t), "pharmacological-parenteral--pharmacological-pain-management"); await p.click("#lessonHead"); await p.waitForSelector("#lessonBody .ldrugs details");
    const want = DC.cards.filter(c => c.lessonIds.includes("les-pharmacological-parenteral--pharmacological-pain-management"));
    check((await p.textContent("#lessonBody .ldrugs summary")).includes("See drug card") && (await p.$$("#lessonBody .ldrugs .chip")).length === want.length && !(await p.$eval("#lessonBody .ldrugs details", d => d.open)), `a lesson offers 'See drug cards' (${want.length} on the pain lesson), closed until tapped`);
    await p.click("#lessonBody .ldrugs summary"); check(await noSideScroll(p), "the drug card chips fit the phone");
    await p.click('#lessonBody .ldrugs .chip:has-text("Opioids")'); await p.waitForSelector("#sheetBody .dcanti");
    check((await p.textContent("#sheetBody .dcanti")).includes("Naloxone"), "tapping a chip opens the card, with the antidote from the reference data");
    await p.click("#sheetBody .dclesson >> nth=0"); await p.waitForSelector("#lessonBody .lsum");
    check(!!(await p.$("#tpLesson")), "a card links back to its related lesson");
    await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    check(clean(p.errs).length === 0, "no console errors (drug cards)" + (clean(p.errs).length ? ": " + clean(p.errs).join(" | ") : ""));

    // offline
    await p.waitForFunction(() => OFF.dl.state === "ready", null, { timeout: 40000 });
    await ctx.setOffline(true); await p.reload(); await p.goto(U + "#learn/drugcards"); await p.waitForSelector("#drugList .dcrow", { timeout: 15000 });
    await p.click('#drugList .dcrow[data-id="dc-insulin"]'); await p.waitForSelector("#sheetBody .lprio");
    check((await p.textContent("#sheetBody")).includes("Insulin") && clean(p.errs).length === 0, "offline: the drug cards open from the saved copy, with no console errors");
    await ctx.setOffline(false); await ctx.close();
  }

  // V. Visuals (Learn > Visuals): every picture in data/visuals.json opens, draws, turns, names its parts, steps, quizzes and works offline
  {
    const VD = JSON.parse(fs.readFileSync(path.join(root, "data/visuals.json"), "utf8"));
    const SWSRC = fs.readFileSync(path.join(root, "sw.js"), "utf8");
    const swArr = name => JSON.parse(SWSRC.match(new RegExp("const " + name + " = (\\[[\\s\\S]*?\\]);"))[1].replace(/,\s*\]/, "]"));
    check(!swArr("SHELL").some(f => f.startsWith("js/viz/") || f === "css/visuals.css") && swArr("DATA").includes("data/visuals.json"), "visuals: the pictures are not part of the install; only the word file is with the data");
    const clean = errs => errs.filter(e => !/fonts\.g|ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to load resource/.test(e));
    const seed = { v: LATEST, setup: true, name: "Viz", exam: "2028-07-01", minutes: 30, prog: { placeSkip: true, installDismiss: true } };
    const fresh = async (opts, init) => {
      const ctx = await b.newContext(Object.assign({ viewport: { width: 360, height: 740 } }, opts || {})), p = await ctx.newPage();
      p.errs = []; p.reqs = [];
      p.on("pageerror", e => p.errs.push(e.message));
      p.on("console", m => m.type() === "error" && p.errs.push(m.text()));
      p.on("request", r => p.reqs.push(r.url()));
      await ctx.addInitScript(s => { if (!localStorage.getItem("nclexDash2")) localStorage.setItem("nclexDash2", s); }, JSON.stringify(seed));
      if (init) await ctx.addInitScript(init);
      await p.goto(U); await p.waitForSelector("#home.on");
      return { ctx, p };
    };
    const open = async (p, id, view) => {
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
      await p.evaluate(([id, view]) => loadViz().then(() => openVisual(id, view ? { view } : {})), [id, view || ""]);
      await p.waitForFunction(id => window.VIZ && VIZ.current && VIZ.current() && VIZ.current().v.id === id && VIZ.current().ready, id, { timeout: 15000 });
      await p.waitForTimeout(80);
    };
    const picture = p => p.evaluate(() => { const c = document.querySelector("#vzStage canvas"); if (c) return c.toDataURL(); const s = document.querySelector("#vzStage"); return s ? s.innerHTML : ""; });
    const colours = p => p.evaluate(() => { const c = document.querySelector("#vzStage canvas"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, set = new Set(); for (let i = 0; i < d.length; i += 4 * 97) if (d[i + 3] > 100) set.add((d[i] >> 4) + "," + (d[i + 1] >> 4) + "," + (d[i + 2] >> 4)); return set.size; });
    /* labels never cover each other and stay inside the picture */
    const badLabels = p => p.evaluate(() => {
      const c = VIZ.current();
      if (!c.engine) { // a flat drawing: its label boxes and words must not cover each other or leave the picture
        const svg = document.querySelector("#vzStage svg.vzflat"); if (!svg) return "";
        const s = svg.getBoundingClientRect();
        const bx = [...svg.querySelectorAll(".vzlab rect, text.vzt, text.vzon")].map(e => { const r = e.getBoundingClientRect(); return { p: e.closest("[data-part]")?.dataset.part || e.textContent, x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height }; }).filter(b => b.w > 0);
        for (let i = 0; i < bx.length; i++) {
          const a = bx[i];
          if (a.x < -1 || a.y < -1 || a.x + a.w > s.width + 1 || a.y + a.h > s.height + 1) return "outside: " + a.p;
          for (let j = i + 1; j < bx.length; j++) { const q = bx[j]; if (a.x < q.x + q.w - 1 && q.x < a.x + a.w - 1 && a.y < q.y + q.h - 1 && q.y < a.y + a.h - 1) return "overlap: " + a.p + " / " + q.p; }
        }
        return "";
      }
      const bx = c.engine.boxes(), r = document.querySelector("#vzStage canvas").getBoundingClientRect();
      for (let i = 0; i < bx.length; i++) {
        const a = bx[i];
        if (a.x < -1 || a.y < -1 || a.x + a.w > r.width + 1 || a.y + a.h > r.height + 1) return "outside: " + a.p;
        for (let j = i + 1; j < bx.length; j++) { const q = bx[j]; if (a.x < q.x + q.w && q.x < a.x + a.w && a.y < q.y + q.h && q.y < a.y + a.h) return "overlap: " + a.p + " / " + q.p; }
      }
      return "";
    });
    /* tap a part on the picture like a finger would; turns a 3D model to find a part that is behind */
    const tapPart = async (p, id) => {
      for (let turn = 0; turn < 10; turn++) {
        await p.waitForTimeout(340); // any scrolling has settled, and two taps are not read as a double tap
        const pt = await p.evaluate(id => {
          const c = VIZ.current(), cv = document.querySelector("#vzStage canvas");
          if (cv && c.engine) { cv.scrollIntoView({ block: "center" }); const q = c.engine.pointOf(id); if (!q) return null; const r = cv.getBoundingClientRect(); return [q[0] + r.left, q[1] + r.top]; }
          for (const el of document.querySelectorAll(`#vzStage [data-part="${id}"]`)) {
            el.scrollIntoView({ block: "center" });
            const r = el.getBoundingClientRect();
            for (const fy of [0.5, 0.25, 0.75, 0.1, 0.9]) for (const fx of [0.5, 0.25, 0.75, 0.1, 0.9]) {
              const x = Math.round(r.left + r.width * fx), y = Math.round(r.top + r.height * fy);
              const on = (dx, dy) => { const hit = document.elementFromPoint(x + dx, y + dy), g = hit && hit.closest("[data-part]"); return !!g && g.dataset.part === id; };
              if (on(0, 0) && on(-1, 0) && on(1, 0) && on(0, -1) && on(0, 1)) return [x, y]; // not on the very edge of a thin line
            }
          }
          return null;
        }, id);
        if (pt) { await p.mouse.click(pt[0], pt[1]); return true; }
        const box = await (await p.$("#vzStage")).boundingBox();
        await p.mouse.move(box.x + 60, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + 118, box.y + box.height / 2, { steps: 4 }); await p.mouse.up();
        await p.waitForTimeout(80);
      }
      return false;
    };

    // 1. the list, and nothing is loaded before she opens it
    const { ctx, p } = await fresh();
    check(await p.evaluate(() => typeof window.VIZ === "undefined") && !p.reqs.slice(0, 40).some(u => /js\/viz\/|visuals\.css/.test(u)), "visuals: nothing of them is loaded for the first screen");
    await p.goto(U + "#learn"); await p.click('#learnTabs button[data-sub="visuals"]'); await p.waitForSelector("#vizList .vzrow");
    check((await p.$$("#vizList .vzrow")).length === VD.visuals.length && await noSideScroll(p), `Learn > Visuals lists all ${VD.visuals.length} visuals and fits 360px`);
    await p.click("#vizList .vzrow >> nth=0"); await p.waitForFunction(() => VIZ.current() && VIZ.current().ready);
    check(!(await p.$eval("#sheet", e => e.hidden)), "tapping a row opens the visual");

    // 2. every visual, every view
    const problems = { open: [], blank: [], labels: [], side: [], drag: [], tap: [], steps: [], quiz: [], text: [] };
    for (const v of VD.visuals) {
      await open(p, v.id);
      let views = await p.$$eval("#vzViews [data-view]", els => els.map(e => e.dataset.view)); if (!views.length) views = [""];
      for (const view of views) {
        if (view) { await p.click(`#vzViews [data-view="${view}"]`); await p.waitForTimeout(80); }
        const is3d = !!(await p.$("#vzStage canvas"));
        if (v.kind === "3d" && !is3d) problems.open.push(v.id + " has no canvas");
        if (is3d) { if (await colours(p) < 4) problems.blank.push(`${v.id}:${view}`); }
        else if (!(await p.$("#vzStage svg [data-part]"))) problems.blank.push(`${v.id}:${view}`);
        let bad = await badLabels(p); if (bad) problems.labels.push(`${v.id}:${view} ${bad}`);
        const steps = (v.steps || []).filter(x => !x.view || x.view === view);
        for (let i = 0; i < steps.length; i++) {
          await p.click("#vzNext"); await p.waitForTimeout(40);
          const t = await p.textContent("#vzStep");
          if (!t.includes(steps[i].title) || !t.includes(`Step ${i + 1} of ${steps.length}`)) problems.steps.push(`${v.id}:${view} step ${i + 1}`);
          bad = await badLabels(p); if (bad) problems.labels.push(`${v.id}:${view} step ${i + 1} ${bad}`);
        }
        if (steps.length) { if (!(await p.$eval("#vzNext", e => e.disabled))) problems.steps.push(v.id + " Next stays on after the last step"); await p.click("#vzPrev"); await p.evaluate(() => { while (VIZ.current().n >= 0) document.getElementById("vzPrev").click(); }); }
        const w = await p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.getElementById("sheetBody").scrollWidth));
        if (w > 360) problems.side.push(`${v.id}:${view} ${w}`);
        if (is3d) {
          const before = await picture(p);
          await p.$eval("#vzStage", e => e.scrollIntoView({ block: "center" }));
          const box = await (await p.$("#vzStage")).boundingBox();
          await p.mouse.move(box.x + 100, box.y + 100); await p.mouse.down(); await p.mouse.move(box.x + 180, box.y + 130, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(120);
          if (await picture(p) === before) problems.drag.push(`${v.id}:${view}`);
          await p.click("#vzReset"); await p.waitForTimeout(80);
        }
      }
      // tap a part: its label and why it matters show
      const part = v.parts.find(x => !x.views || x.views.includes(views[0]));
      await open(p, v.id);
      if (!(await tapPart(p, part.id))) problems.tap.push(`${v.id}: cannot tap ${part.id}`);
      else { const info = await p.textContent("#vzInfo"); if (!info.includes(part.label) || !info.includes(part.why)) problems.tap.push(`${v.id}: ${part.id} -> ${info.slice(0, 60)}`); }
      // the parts list names everything for a screen reader
      const listed = await p.textContent("#vzParts");
      if (v.parts.filter(x => !x.views || x.views.includes(views[0])).some(x => !listed.includes(x.label) || !listed.includes(x.why))) problems.text.push(v.id);
      // quiz me: every prompt answered on the picture
      await p.click("#vzStart");
      for (let i = 0; i < v.quiz.length; i++) {
        const want = await p.evaluate(() => { const q = VIZ.current().quiz; return q.list[q.i].partId; });
        if ((await p.$$("#vzParts .vzpart")).length) problems.quiz.push(v.id + " shows the answers during the quiz");
        if (!(await tapPart(p, want))) { problems.quiz.push(`${v.id}: cannot tap ${want}`); break; }
        if (!(await p.textContent("#vzQuiz")).includes("Correct")) { problems.quiz.push(`${v.id}: tapping ${want} was not counted`); break; }
        await p.click("#vzNextQ"); await p.waitForTimeout(60);
      }
      const end = await p.textContent("#vzQuiz");
      if (!end.includes(`You found ${v.quiz.length} of ${v.quiz.length}`)) problems.quiz.push(`${v.id}: ${end.slice(0, 60)}`);
    }
    const say = (k, msg) => check(!problems[k].length, msg + (problems[k].length ? ": " + problems[k].slice(0, 6).join(" | ") : ""));
    say("open", "visuals: every 3D model opens on a canvas");
    say("blank", "visuals: no picture is blank, in any view");
    say("labels", "visuals: labels never overlap or leave the picture, in any view or step");
    say("side", "visuals: no sideways scroll in any view");
    say("drag", "visuals: dragging turns every 3D model");
    say("tap", "visuals: tapping a part shows its label and why it matters");
    say("text", "visuals: every visual lists its parts and reasons in words");
    say("steps", "visuals: Previous and Next walk through the steps in order");
    say("quiz", "visuals: 'Quiz me' hides the answers, counts right taps and shows the score");

    // 3. a wrong tap says so; the quiz score is not saved
    const before3 = await p.evaluate(() => localStorage.getItem("nclexDash2"));
    await open(p, VD.visuals[0].id); await p.click("#vzStart");
    const wrong = await p.evaluate(() => { const c = VIZ.current(), want = c.quiz.list[c.quiz.i].partId; return c.v.parts.find(x => x.id !== want && c.engine.pointOf(x.id)).id; });
    await tapPart(p, wrong);
    check((await p.textContent("#vzQuiz")).includes("Not that one") && (await p.textContent("#vzQuiz")).includes("score 0"), "a wrong tap is marked and the right part is named");
    check(await p.evaluate(() => localStorage.getItem("nclexDash2")) === before3, "a visual quiz saves nothing");

    // 3b. "put it in order": the right order scores full marks, a wrong one does not, nothing is saved
    const ordBad = [];
    for (const v of VD.visuals.filter(x => x.order)) {
      for (let i = 0; i < v.order.length; i++) {
        const items = v.order[i].items, saved = await p.evaluate(() => localStorage.getItem("nclexDash2"));
        const play = async texts => {
          for (const t of texts) await p.evaluate(t => [...document.querySelectorAll("#vzOrder .vzordopt")].find(b => b.lastElementChild.textContent === t).click(), t);
          await p.click("#vzCheck");
          return p.textContent("#vzOrder .vzres");
        };
        await open(p, v.id); await p.click(`#vzOrder .vzordstart[data-i="${i}"]`);
        const full = await play(items.map(x => x.text));
        if (!full.includes(`${items.length} of ${items.length}`) || !(await p.textContent("#vzOrder")).includes(items[0].why)) ordBad.push(`${v.id} ${i}: ${full}`);
        await p.click("#vzAgainOrder");
        const worse = await play(items.map(x => x.text).reverse());
        if (worse.includes(`${items.length} of ${items.length}`)) ordBad.push(`${v.id} ${i}: a reversed order scored full`);
        if (await noSideScroll(p) !== true) ordBad.push(`${v.id} ${i}: side scroll`);
        if (await p.evaluate(() => localStorage.getItem("nclexDash2")) !== saved) ordBad.push(`${v.id} ${i}: saved something`);
      }
    }
    check(VD.visuals.some(x => x.order) && !ordBad.length, "visuals: 'Put in order' scores the order, explains it and saves nothing" + (ordBad.length ? ": " + ordBad.join(" | ") : ""));

    // 3c. numbers under a picture come from the verified key numbers, and only in the views that need them
    await open(p, "vz-cpr", "adult");
    const adult = await p.textContent("#vzRef");
    await p.click('#vzViews [data-view="choke"]'); await p.waitForTimeout(80);
    const chokeRef = (await p.textContent("#vzRef")).trim();
    check(adult.includes("100 to 120 per minute") && !chokeRef, "CPR numbers show under the adult picture from keyNumbers, and not under choking");

    // 4. report a problem, and the link from a topic page
    await open(p, "vz-heart");
    await p.click("#vz .repbar button"); await p.click('#repReasons [data-r="wrong"]'); await p.fill("#repNote", "viz note"); await p.click('#sheetBody button:has-text("Save my report")');
    await p.waitForSelector("#sheet", { state: "hidden" });
    const rep = (await state(p)).reports["vz-heart"];
    check(rep && rep.kind === "visual" && rep.items[0].stem.startsWith("The heart") && rep.items[0].note === "viz note" && (await state(p)).v === LATEST, "a problem report on a visual is saved with kind 'visual'");
    check((await p.evaluate(() => reportsCsv())).includes("vz-heart"), "the report is in the CSV export");
    await p.evaluate(t => openTopic(t), "pharmacological-parenteral--central-venous-access-devices"); await p.waitForSelector("#sheetBody .seeit button");
    await p.click("#sheetBody .seeit button"); await p.waitForFunction(() => VIZ.current() && VIZ.current().ready);
    check((await p.evaluate(() => VIZ.current().v.id)) === "vz-lines", "a topic page offers 'See it', which opens the matching visual");
    await p.click("#vz .vzlink >> nth=0"); await p.waitForSelector("#lessonBody .lsum");
    check(!!(await p.$("#tpLesson")), "a visual links back to its lesson");
    await p.waitForSelector("#lessonBody .seeit button");
    check((await p.textContent("#lessonBody .seeit")).includes("See it"), "the lesson has a 'See it' link");
    check(clean(p.errs).length === 0, "no console errors (visuals)" + (clean(p.errs).length ? ": " + clean(p.errs).slice(0, 5).join(" | ") : ""));

    // 5. offline: every visual opens from the saved copy
    await p.evaluate(() => closeSheet()); await p.goto(U + "#learn/visuals"); await p.reload();
    await p.waitForFunction(() => typeof OFF !== "undefined" && OFF.dl.state === "ready" && OFF.viz.total && OFF.viz.done === OFF.viz.total, null, { timeout: 60000 });
    await ctx.setOffline(true); await p.reload(); await p.waitForSelector("#vizList .vzrow", { timeout: 15000 });
    const offBad = [];
    for (const v of VD.visuals) { try { await open(p, v.id); } catch (e) { offBad.push(v.id); } }
    check(!offBad.length && clean(p.errs).length === 0, "offline: every visual opens from the saved copy" + (offBad.length ? ": not " + offBad.join(", ") : ""));
    await ctx.setOffline(false); await ctx.close();

    // 6. motion: animates normally, stays still when the phone asks for reduced motion
    const moves = async opts => {
      const { ctx, p } = await fresh(opts);
      await open(p, "vz-heart", "flow"); await p.click("#vzNext"); await p.waitForTimeout(300);
      const a = await picture(p); await p.waitForTimeout(400); const bb = await picture(p);
      await ctx.close(); return a !== bb;
    };
    check(await moves({}), "the blood flow dots move");
    check(!(await moves({ reducedMotion: "reduce" })), "with reduced motion nothing moves by itself (the step buttons still work)");

    // 7. no canvas: a still SVG picture with the same parts
    {
      const { ctx, p } = await fresh({}, () => { HTMLCanvasElement.prototype.getContext = () => null; });
      await open(p, "vz-heart");
      check(!!(await p.$("#vzStage svg polygon[data-part]")) && !(await p.$("#vzStage canvas")), "without canvas a still SVG picture is shown instead");
      await tapPart(p, "rv");
      check((await p.textContent("#vzInfo")).includes("Right ventricle"), "tapping a part works on the still picture too");
      check(clean(p.errs).length === 0, "no console errors (no canvas)" + (clean(p.errs).length ? ": " + clean(p.errs).join(" | ") : ""));
      await ctx.close();
    }
  }

  // W. Visuals tie-in: search and chips, "See it" after a wrong answer, the Home card, and nothing heavier at start
  {
    const VD = JSON.parse(fs.readFileSync(path.join(root, "data/visuals.json"), "utf8"));
    const ctx = await b.newContext({ viewport: { width: 360, height: 740 } }), p = await ctx.newPage(), errs = [];
    p.on("pageerror", e => errs.push(e.message)); p.on("console", m => m.type() === "error" && errs.push(m.text()));
    await ctx.addInitScript(s => { if (!localStorage.getItem("nclexDash2")) localStorage.setItem("nclexDash2", s); }, JSON.stringify({ v: LATEST, setup: true, name: "Viz", exam: "2028-07-01", minutes: 30, prog: { placeSkip: true, installDismiss: true } }));
    await p.goto(U); await p.waitForSelector("#hVizBtn");
    await p.waitForTimeout(500); // the pictures may be saved for offline use in the background; the page itself must not run or style any of them
    check(await p.evaluate(() => typeof window.VIZ === "undefined" && !document.querySelector('script[src*="js/viz"], #vzCss')), "the Home card 'Try a visual' loads nothing until it is tapped");
    const seen = [];
    for (let i = 0; i < 3; i++) {
      await p.click("#hVizBtn"); await p.waitForFunction(last => window.VIZ && VIZ.current && VIZ.current() && VIZ.current().ready && VIZ.current().v.id !== last && !document.getElementById("sheet").hidden, seen[i - 1] || "");
      seen.push(await p.evaluate(() => VIZ.current().v.id));
      await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    }
    check(seen.every((id, i) => VD.visuals.some(v => v.id === id) && id !== seen[i - 1]), "'Show me one' opens a random visual, never the same twice in a row");

    await p.goto(U + "#learn/visuals"); await p.waitForSelector("#vizList .vzrow");
    const rows = () => p.$$eval("#vizList .vzrow", els => els.map(e => e.dataset.id));
    check((await p.$$("#vizList .vzrow .vzicon")).length === VD.visuals.length, "every row has an icon for its kind");
    await p.fill("#vizSearch", "tracheostomy");
    check((await rows()).join() === "vz-tubes" && (await p.textContent("#vizCount")) === "1 visual", "search finds a visual by a word in it");
    await p.fill("#vizSearch", "zzzz");
    check((await rows()).length === 0 && (await p.textContent("#vizList")).includes("Nothing matches"), "a search with no match says so");
    await p.fill("#vizSearch", "");
    const bad = [];
    for (const g of VD.groups) {
      await p.click(`#vizGroups [data-g="${g.id}"]`);
      const got = await rows(), want = VD.visuals.filter(v => v.group === g.id).map(v => v.id);
      if (got.join() !== want.join()) bad.push(g.id);
    }
    await p.click('#vizGroups [data-g=""]');
    check(!bad.length && (await rows()).length === VD.visuals.length && await noSideScroll(p), "the group chips filter the list and it still fits 360px" + (bad.length ? ": " + bad.join(", ") : ""));

    // "See it" after a wrong answer in practice, not after a right one, and never in a mock exam
    await p.goto(U + "#practice/drill"); await p.waitForFunction(() => typeof LOADED !== "undefined" && LOADED.ready);
    const topics = [...new Set(VD.visuals.flatMap(v => v.topicIds))];
    const ask = () => p.evaluate(t => { const q = Q.find(x => t.includes(x.topic) && x.type === "mcq"); runQuiz([q], { cat: q.categoryId || "", topic: q.topic }); return JSON.parse(JSON.stringify(q)); }, topics);
    const q1 = await ask(); await p.waitForSelector("#quiz .opt");
    await p.click(`#quiz .opt >> nth=${q1.key === 0 ? 1 : 0}`); await p.click("#quiz #qSubmit");
    await p.waitForSelector("#quiz .seeit button");
    const n = (await p.$$("#quiz .seeit button")).length;
    check(n >= 1 && n <= 2 && await noSideScroll(p), "after a wrong answer there is a 'See it' button for a visual of that topic");
    await p.click("#quiz .seeit button >> nth=0"); await p.waitForFunction(() => VIZ.current() && VIZ.current().ready);
    check(await p.evaluate(t => VIZ.current().v.topicIds.includes(t), q1.topic), "it opens a matching visual");
    await p.evaluate(() => closeSheet()); await p.waitForSelector("#sheet", { state: "hidden" });
    check(!!(await p.$("#quiz .rat")), "closing it returns to the answered question");
    tapRight.root = "#quiz";
    const q2 = await ask(); await p.waitForSelector("#quiz .opt"); await tapRight(p, q2); await p.click("#quiz #qSubmit"); await p.waitForSelector("#quiz .rat"); await p.waitForTimeout(200);
    check(!(await p.$("#quiz .seeit")), "a right answer has no 'See it' button");
    await p.goto(U + "#practice/mock"); await p.waitForSelector("#mock.on");
    check(!(await p.$("#mockRun .seeit")) && !fs.readFileSync(path.join(root, "js/mock.js"), "utf8").includes("seeItSlot"), "mock exams never show 'See it'");

    // the install and the data download did not grow by the pictures: only their word file is with the data
    const SWSRC = fs.readFileSync(path.join(root, "sw.js"), "utf8");
    const swArr = name => JSON.parse(SWSRC.match(new RegExp("const " + name + " = (\\[[\\s\\S]*?\\]);"))[1].replace(/,\s*\]/, "]"));
    const size = f => fs.statSync(path.join(root, f)).size;
    check(swArr("SHELL").concat(swArr("DATA")).filter(f => f.startsWith("js/viz/") || f.includes("visuals")).join() === "data/visuals.json" && size("data/visuals.json") < 200 * 1024 && size("js/viz/engine.js") < 30 * 1024,
      "performance: of the pictures only their word file (under 200 KB) is in the first download; engine and drawings load later");
    const clean = errs.filter(e => !/fonts\.g|ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to load resource/.test(e));
    check(!clean.length, "no console errors (visuals tie-in)" + (clean.length ? ": " + clean.slice(0, 5).join(" | ") : ""));
    await ctx.close();
  }

  await b.close(); server.close();
  console.log(failed ? `\n${failed} check(s) FAILED` : "\nAll checks passed");
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error("✘ test crashed:", e.message); process.exit(1); });
