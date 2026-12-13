/* Mock exam (Practice > Mock): a simplified, adaptive practice version of the NCLEX-RN administration rules (js/mockengine.js has the logic).
   It is a PRACTICE READINESS ESTIMATE, not an NCLEX prediction: the real algorithm and its difficulty values are not public.

   Saved in S (so Backup / Restore covers it):
     S.mockRun  the exam in progress (the engine's state, see MockEngine.create) or null. Includes the clock (`elapsed`, in ms).
     S.mocks    finished mocks by id: {id, mode, at, d, n, th, se, pass, reason, min, max, minutes, used, brk, items: [engine items]}.
   The clock runs while the app is open (breaks count) and stops while it is closed, so closing the app never costs her exam time. */

const MK = { view: "home", base: 0, t0: 0, pool: null, seen: {}, timer: null, saveAt: 0, breakAt: 0, reportId: "" };
const MK_TYPE = { mcq: "Multiple choice", sata: "Select all that apply", matrix: "Matrix", trend: "Trend", dropdown: "Drop-down", highlight: "Highlight", dragdrop: "Drag and drop", bowtie: "Bow-tie", numeric: "Calculation" };
const MK_STEP = Object.fromEntries(CJ_STEPS.map(([id, name]) => [id, name]));
const mockElapsed = () => MK.base + (Date.now() - MK.t0);
const mockLeft = st => st.cfg.minutes * 60000 - mockElapsed();
const pad2 = n => String(n).padStart(2, "0");
const clockText = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600); return `${h}:${pad2(Math.floor(s % 3600 / 60))}:${pad2(s % 60)}`; };
const minText = secs => secs >= 3600 ? `${Math.floor(secs / 3600)} h ${Math.round(secs % 3600 / 60)} min` : `${Math.round(secs / 60)} min`;
const qById = id => Q.find(q => q.id === id) || CASEQ.find(q => q.id === id) || drillQ(id); // drillQ: a generated drill question (js/drills.js)

/* The pool the engine picks from: every stand-alone question, and the case studies. */
function mockPool() {
  const w = {}; CATS.forEach(c => { w[c.id] = c.weightMid; });
  const it = q => ({ id: q.id, cat: catOf(q), d: q.difficulty, type: q.type, cj: q.cjStep || null });
  return MockEngine.buildPool(Q.map(it), CASES.map(c => ({ id: c.id, items: c.qs.map(it) })), w);
}
/* Questions she has seen in earlier mocks: id -> how recently (the engine shows unseen questions first, then the least recently seen). */
function mockSeen() {
  const seen = {};
  Object.values(S.mocks).sort((a, b) => a.at - b.at).forEach((m, i) => m.items.forEach(x => { seen[x.id] = i; }));
  return seen;
}

/* ---------- the Mock tab: start, resume, history ---------- */
function renderMock() {
  const home = $("mockHomeWrap"), run = $("mockRun");
  const inExam = MK.view === "exam" || MK.view === "break", showRep = MK.view === "report" && S.mocks[MK.reportId];
  if (inExam && !S.mockRun) MK.view = "home";
  if (MK.view === "report" && !showRep) MK.view = "home";
  home.hidden = MK.view !== "home"; run.hidden = MK.view === "home";
  if (MK.view === "home") return renderMockHome();
  if (MK.view === "report") return $("mockRun").innerHTML = mockReportHtml(S.mocks[MK.reportId]);
  if (MK.view === "break") return mockBreakDraw();
  if (!QZ || QZ.mode !== "mock" || !S.mockRun.cur || QZ.list[0].id !== S.mockRun.cur.id) return mockShow();
  drawQ();
}

function renderMockHome() {
  const run = S.mockRun, M = MockEngine.MODES;
  const rules = `<ul class="note" style="margin:6px 0 0;padding-left:18px"><li>Questions come one at a time. <b>You can't go back</b> after <b>Next</b>, and <b>every question must be answered</b>.</li>
    <li>You see the question number and the time left, but never your score or whether you were right.</li>
    <li>Some questions are unscored practice items. You can't tell which.</li>
    <li>The exam can stop early once your level is clearly above or below the passing line (after the minimum), or when time or the maximum length runs out.</li>
    <li>The clock keeps running during a break. It stops while the app is closed, and your exam is saved.</li></ul>`;
  const card = (m, lines) => `<div class="item"><b>${m.name}</b><div class="note" style="margin:2px 0 8px">${lines}</div>
    <button class="btn small" ${run ? "disabled" : ""} onclick="mockConfirmStart('${m.id}')">Start ${m.name.toLowerCase()} ▶</button></div>`;
  let h = `<div class="tip"><b>Mock exam</b> · PRACTICE READINESS ESTIMATE, not an NCLEX prediction. It follows the official 2026 NCLEX-RN rules as closely as a study site can.${rules}</div>`;
  if (run) {
    const left = MockEngine.remaining(run), n = run.items.length;
    h += `<div class="item" style="border-color:var(--amber)"><b>Exam in progress</b><div class="note" style="margin:2px 0 8px">${M[run.mode].name} · ${n} question${n === 1 ? "" : "s"} answered · ${clockText(left)} left</div>
      <div class="row" style="margin-top:0"><button class="btn small" onclick="mockResume()">Continue ▶</button><button class="btn ghost small" onclick="mockQuit()">End this exam</button></div></div>`;
  }
  h += card(M.full, `${M.full.min} to ${M.full.max} questions, ${M.full.minutes / 60} hours. ${M.full.cases} case studies (${M.full.cases * 6} questions), ${M.full.pretest} unscored practice questions, about ${M.full.cj}% stand-alone clinical judgment. Breaks count toward the time.`) +
    card(M.mini, `${M.mini.max} questions, ${M.mini.minutes} minutes, for weekly use. ${M.mini.cases} case study (6 questions), ${M.mini.pretest} unscored practice questions, about ${M.mini.cj}% stand-alone clinical judgment. Too short for a firm estimate, but good for a weekly check.`);
  $("mockHome").innerHTML = h;
  const done = Object.values(S.mocks).sort((a, b) => b.at - a.at);
  $("mockHistory").innerHTML = done.length ? `<h3 style="margin-top:0">Your mocks</h3>` + done.slice(0, 20).map(m => {
    const quit = m.reason === "quit", d = new Date(m.at).toLocaleDateString(undefined, { day: "numeric", month: "short" });
    return `<div class="item"><div class="meta">${d} · ${M[m.mode] ? M[m.mode].name : m.mode} · ${m.n} questions</div>
      <div style="margin:4px 0 8px">${quit ? "Ended early (no result)" : `<b style="color:var(--${m.pass ? "teal" : "rose"})">${m.pass ? "Above" : "Below"} the practice passing line</b> · level ${m.th >= 0 ? "+" : ""}${m.th.toFixed(2)}`}</div>
      ${quit ? "" : `<button class="btn ghost small" onclick="mockOpenReport('${m.id}')">See the report</button>`}</div>`;
  }).join("") : `<p class="note">Your finished mocks will be listed here.</p>`;
  $("mockHistory").hidden = false;
}

function mockConfirmStart(modeId) {
  if (!needAllData()) return;
  if (S.mockRun) return toast("Finish or end your exam in progress first.");
  const m = MockEngine.MODES[modeId];
  if (!confirm(`Start the ${m.name.toLowerCase()}?\n\n${m.max === m.min ? m.max + " questions" : m.min + " to " + m.max + " questions"}, ${m.minutes >= 60 ? m.minutes / 60 + " hours" : m.minutes + " minutes"}. You can't go back or skip. Find a quiet place first.`)) return;
  mockStart(modeId);
}

function mockStart(modeId) {
  const seed = ((Math.random() * 4294967296) ^ Date.now()) >>> 0;
  const st = MockEngine.create(modeId, mockPool(), mockSeen(), seed, "mock-" + Date.now().toString(36));
  st.startedAt = Date.now();
  S.mockRun = st; markActive(); save();
  mockBegin();
}
function mockResume() { if (S.mockRun && needAllData()) mockBegin(); }

function mockBegin() {
  const st = S.mockRun;
  MK.pool = mockPool(); MK.seen = mockSeen(); MK.base = st.elapsed || 0; MK.t0 = Date.now(); MK.view = "exam"; MK.saveAt = Date.now();
  if (!MK.timer) MK.timer = setInterval(mockTick, 1000);
  $("quiz").hidden = true; $("quiz").innerHTML = ""; // an old question left in #quiz must not share its ids with the exam
  go("practice", "mock"); renderMock();
}

/* Show the question that is due now (the same one until it is answered, also after the app was closed). */
function mockShow() {
  const st = S.mockRun; if (!st) return;
  const cur = MockEngine.next(st, MK.pool, MK.seen);
  if (!cur) { MockEngine.timeUp(st); return mockFinish(); }
  if (!cur.shown) { cur.shown = 1; cur.t0 = mockElapsed(); }
  const q = qById(cur.id), prev = QZ && QZ.mode === "mock" && QZ.caseId === (cur.caseId || "") ? QZ.tab : "notes";
  QZ = { list: [q], i: 0, score: 0, sel: initSel(q), selFor: 0, sub: false, task: false, cat: "", mode: "mock", caseId: cur.caseId || "", topic: "", tab: prev || "notes", caseRes: [] };
  MK.view = "exam"; drawQ();
}

/* The screen for one question: no score, no feedback. Called by drawQ (js/qtypes.js). */
function mockDraw(z) {
  const st = S.mockRun, q = z.list[0], k = kindOf(q), cur = st.cur, cfg = st.cfg;
  const left = mockLeft(st);
  const counter = cfg.min === cfg.max ? `Question ${cur.pos} of ${cfg.max}` : `Question ${cur.pos}`;
  let h = `<div class="mockbar"><span class="mkclock${left < 600000 ? " low" : ""}" id="mkClock">⏱ ${clockText(left)}</span><b>${counter}</b><button class="btn ghost small" onclick="mockBreak()">☕ Break</button></div>`;
  if (q.case) h += `<div class="note" style="margin:8px 0 0">Case study · question ${q.case.n} of 6 · <b>${fmt(caseOf(q.case.id).client)}</b></div>`;
  h += `<div class="stem" style="margin-top:10px">${fmt(q.stem)}</div>`;
  if (q.case) h += `<div id="caseWrap">${caseTabsHtml(q, z)}</div>`;
  if (q.exhibit) h += exhibitHtml(q.exhibit);
  h += `<p class="qhint">${TYPE_HINT[k]}</p>${BODY[k](q, z)}`;
  h += `<div class="row"><button class="btn" id="qSubmit" ${isReady(q, z.sel) ? "" : "disabled"} onclick="mockNext()">Next →</button></div>
    <p class="note">You can't go back or skip a question. After <b>Next</b> the answer is final.</p>${reportBar("q", q.id)}`;
  $("mockRun").innerHTML = h;
}

function mockNext() {
  const z = QZ, st = S.mockRun;
  if (!z || z.mode !== "mock" || !st || !st.cur || MK.view !== "exam") return;
  const q = z.list[0];
  if (!isReady(q, z.sel)) return toast("Answer the question first. In the real exam you can't skip.");
  const pts = scoreQ(q, z.sel), cur = st.cur, now = mockElapsed();
  st.elapsed = now; MK.base = now; MK.t0 = Date.now(); // the clock is saved with every answer
  const secs = Math.max(0, (now - cur.t0 - (cur.brk || 0)) / 1000);
  const done = MockEngine.answer(st, MK.pool, pts.got, pts.max, secs);
  save();
  if (done) return mockFinish();
  mockShow(); window.scrollTo(0, 0);
}

/* ---------- breaks and the clock ---------- */
function mockBreak() {
  if (MK.view !== "exam" || !S.mockRun) return;
  MK.view = "break"; MK.breakAt = mockElapsed(); mockBreakDraw();
}
function mockBreakDraw() {
  const st = S.mockRun, left = mockLeft(st);
  $("mockRun").innerHTML = `<div class="mockbar"><span class="mkclock" id="mkClock">⏱ ${clockText(left)}</span><b>On a break</b><span></span></div>
    <div style="text-align:center;padding:28px 6px"><div style="font-size:3rem">☕</div><h3>Break time</h3>
    <p class="note">The exam clock keeps running: break time counts toward your ${st.cfg.minutes >= 60 ? st.cfg.minutes / 60 + " hours" : st.cfg.minutes + " minutes"}. The question is hidden until you come back.</p>
    <button class="btn" onclick="mockEndBreak()">Back to the exam</button></div>`;
}
function mockEndBreak() {
  const st = S.mockRun; if (!st || MK.view !== "break") return;
  const dur = mockElapsed() - MK.breakAt;
  if (st.cur) st.cur.brk = (st.cur.brk || 0) + dur;
  st.breakMs = (st.breakMs || 0) + dur;
  MK.view = "exam"; mockPersist(); renderMock();
}
function mockPersist() { const st = S.mockRun; if (!st) return; st.elapsed = mockElapsed(); MK.base = st.elapsed; MK.t0 = Date.now(); MK.saveAt = Date.now(); save(); }

function mockTick() {
  const st = S.mockRun;
  if (!st) { clearInterval(MK.timer); MK.timer = null; return; }
  const left = mockLeft(st);
  if (left <= 0) { MockEngine.timeUp(st); st.elapsed = st.cfg.minutes * 60000; toast("Time is up. The exam has ended.", 5000); return mockFinish(); }
  const c = $("mkClock"); if (c) { c.textContent = "⏱ " + clockText(left); c.classList.toggle("low", left < 600000); }
  if (Date.now() - MK.saveAt > 15000) { mockPersist(); }
}
// closing or hiding the app: save the clock now
const mockLeave = () => { if (S && S.mockRun && MK.t0) { S.mockRun.elapsed = mockElapsed(); MK.base = S.mockRun.elapsed; MK.t0 = Date.now(); save(); } };
window.addEventListener("pagehide", mockLeave);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") mockLeave(); });

function mockQuit() {
  const st = S.mockRun; if (!st) return;
  if (!confirm("End this exam now?\n\nYou will not get a result. The questions you answered are kept in My mistakes if you missed them.")) return;
  MockEngine.quit(st); st.elapsed = mockElapsed(); mockFinish();
}

/* ---------- finishing: save the mock, send wrong answers to My mistakes ---------- */
function mockFinish() {
  const st = S.mockRun; if (!st || !st.done) return;
  if (MK.view === "break") MK.view = "exam";
  const items = st.items, d = dayKey(), M = MockEngine.MODES[st.mode];
  const rec = { id: st.id, mode: st.mode, at: Date.now(), d, n: items.length, th: Math.round(st.th * 1000) / 1000, se: Math.round(st.se * 1000) / 1000, pass: !!st.done.pass, reason: st.done.reason,
    min: st.cfg.min, max: st.cfg.max, minutes: st.cfg.minutes, used: Math.round(Math.min(st.elapsed, st.cfg.minutes * 60000) / 1000), brk: Math.round((st.breakMs || 0) / 1000), items };
  let right = 0;
  items.forEach(x => {
    const q = qById(x.id), ok = x.g === x.m; if (ok) right++;
    if (!q) return;
    recordAnswer(q, ok);
    progRecord(q, { got: x.g, max: x.m }, d);
    const cid = catOf(q), s = S.stat[cid] || (S.stat[cid] = { n: 0, c: 0 }); s.n++; if (ok) s.c++;
  });
  if (items.length) S.sessions.push({ d, q: items.length, c: right, cat: M ? M.name : "Mock", cid: "mock" });
  S.mocks[st.id] = rec; S.mockRun = null;
  clearInterval(MK.timer); MK.timer = null; QZ = null;
  save();
  MK.reportId = st.id; MK.view = rec.reason === "quit" ? "home" : "report";
  if (location.hash.split("/")[1] !== "mock" || location.hash.split("/")[0] !== "#practice") go("practice", "mock");
  renderMock(); window.scrollTo(0, 0);
}
function mockOpenReport(id) { MK.reportId = id; MK.view = "report"; renderMock(); window.scrollTo(0, 0); }
function mockHome() { MK.view = "home"; renderMock(); window.scrollTo(0, 0); }

/* ---------- the results report ---------- */
const pctTxt = (got, n) => n ? Math.round(got / n * 100) + "%" : "–";
function mockChart(rec) {
  const items = rec.items, n = items.length, W = 320, H = 170, L = 30, R = 8, T = 8, B = 22, lo = -3, hi = 3;
  const x = i => L + (n <= 1 ? 0 : i / (n - 1) * (W - L - R)), yv = v => T + (hi - Math.max(lo, Math.min(hi, v))) / (hi - lo) * (H - T - B);
  const pts = items.map((it, i) => [x(i), it.th, it.se]);
  const up = pts.map(p => `${p[0].toFixed(1)},${yv(p[1] + 1.96 * p[2]).toFixed(1)}`), dn = pts.slice().reverse().map(p => `${p[0].toFixed(1)},${yv(p[1] - 1.96 * p[2]).toFixed(1)}`);
  const line = pts.map(p => `${p[0].toFixed(1)},${yv(p[1]).toFixed(1)}`).join(" ");
  const ticks = [-2, 0, 2].map(v => `<text x="${L - 4}" y="${yv(v) + 3}" text-anchor="end">${v > 0 ? "+" : ""}${v}</text>`).join("");
  const xt = [1, rec.min < n ? rec.min : null, n].filter((v, i, a) => v && a.indexOf(v) === i).map(v => `<text x="${x(v - 1)}" y="${H - 6}" text-anchor="middle">${v}</text>`).join("");
  const minLine = rec.min > 1 && rec.min < n ? `<line x1="${x(rec.min - 1)}" x2="${x(rec.min - 1)}" y1="${T}" y2="${H - B}" class="mkmin"/>` : "";
  return `<svg viewBox="0 0 ${W} ${H}" class="mkchart" role="img" aria-label="Estimated level after each question, with the passing line at 0">
    <polygon class="mkband" points="${up.concat(dn).join(" ")}"/>${minLine}
    <line x1="${L}" x2="${W - R}" y1="${yv(0)}" y2="${yv(0)}" class="mkpass"/><polyline class="mkline" points="${line}"/>
    <text x="${W - R}" y="${yv(0) - 4}" text-anchor="end" class="mklab">passing line</text>${ticks}${xt}</svg>`;
}
function mockTimeChart(rec) {
  const items = rec.items, W = 320, H = 70, n = items.length, cap = 240, bw = (W - 4) / n;
  const bars = items.map((it, i) => { const hgt = Math.max(1, Math.min(it.s, cap) / cap * (H - 14)); return `<rect x="${(2 + i * bw).toFixed(1)}" y="${(H - 12 - hgt).toFixed(1)}" width="${Math.max(1, bw - 1).toFixed(1)}" height="${hgt.toFixed(1)}" class="mkbar1"><title>Question ${i + 1}: ${it.s} s</title></rect>`; }).join("");
  return `<svg viewBox="0 0 ${W} ${H}" class="mkchart" role="img" aria-label="Seconds spent on each question">${bars}<line x1="2" x2="${W - 2}" y1="${H - 12}" y2="${H - 12}" class="mkaxis"/><text x="2" y="${H - 1}" class="mklab">question 1</text><text x="${W - 2}" y="${H - 1}" text-anchor="end" class="mklab">question ${n} (bars up to ${cap / 60} min)</text></svg>`;
}

function mockReportHtml(rec) {
  const scored = rec.items.filter(x => !x.pre), n = scored.length, M = MockEngine.MODES[rec.mode] || { name: "Mock" };
  const r = x => x.g / x.m, ci = [rec.th - 1.96 * rec.se, rec.th + 1.96 * rec.se], f2 = v => (v >= 0 ? "+" : "") + v.toFixed(2);
  const reasonTxt = {
    ci: `The exam stopped at question ${rec.n}: your 95% confidence range (${f2(ci[0])} to ${f2(ci[1])}) was completely ${rec.pass ? "above" : "below"} the passing line (0.00).`,
    max: `You reached the maximum length (${rec.max} questions), so your final estimate decided.`,
    time: `Time ran out after ${rec.n} questions (the minimum is ${rec.min}), so your final estimate decided.`,
    "time-min": `Time ran out before the minimum of ${rec.min} questions was answered, so this counts as below the line.`
  }[rec.reason] || "";
  let h = `<div class="mkbanner"><span class="qtype">PRACTICE READINESS ESTIMATE</span><b> Not an NCLEX prediction</b></div>
    <div style="text-align:center;padding:10px 4px 4px"><div style="font-size:2.6rem">${rec.pass ? "📈" : "📚"}</div>
    <h2 style="margin:4px 0">${rec.pass ? "Above" : "Below"} the practice passing line</h2>
    <p class="note" style="margin:0">${M.name} · ${rec.n} questions · level ${f2(rec.th)} (95% range ${f2(ci[0])} to ${f2(ci[1])})</p></div>
    <p class="note">${reasonTxt}</p>
    <p class="note"><b>How to read this.</b> The real NCLEX algorithm, its question difficulty values and its passing standard are not public. This estimate uses a simplified model: this site's own difficulty ratings (1 to 5) and a made-up passing line of 0.00. It cannot say whether you would pass the real exam. Use it to follow your own progress from one mock to the next.${rec.max <= 30 ? " A mini mock is too short for a firm estimate, so expect it to move a lot." : ""}</p>
    <h3>Estimated level over the exam</h3>${mockChart(rec)}
    <p class="note" style="margin-top:0">The line is your estimated level after each question and the shaded band is the 95% range. Above the dashed passing line is better.${rec.min < rec.n ? " The dotted line marks the earliest question where the exam could stop." : ""} The unscored practice questions do not move the line.</p>`;
  // categories
  const catRows = CATS.map(c => {
    const xs = scored.filter(x => x.c === c.id), got = xs.reduce((a, x) => a + r(x), 0), w = c.weightMid;
    return `<tr><th>${esc(c.short)}</th><td>${xs.length}</td><td>${pctTxt(xs.length, n)}</td><td>${w}%</td><td>${pctTxt(got, xs.length)}</td></tr>`;
  }).join("");
  h += `<h3>By category, compared with the exam weights</h3><div class="scroll"><table class="exh"><tr><th>Category</th><th>Qs</th><th>Share</th><th>Exam weight</th><th>Score</th></tr>${catRows}</table></div>
    <p class="note">Score is the share of the points you earned (partial credit counts). Only scored questions are counted. Case-study questions are included, so a category's share can differ a little from its weight.</p>`;
  // clinical judgment steps
  const stepRows = [...CJ_STEPS.map(s => s[0]), null].map(sid => {
    const xs = scored.filter(x => (x.j || null) === sid); if (!xs.length) return "";
    return `<tr><th>${sid ? MK_STEP[sid] : "Not linked to a step"}</th><td>${xs.length}</td><td>${pctTxt(xs.reduce((a, x) => a + r(x), 0), xs.length)}</td></tr>`;
  }).join("");
  h += `<h3>By clinical judgment step</h3><div class="scroll"><table class="exh"><tr><th>Step</th><th>Qs</th><th>Score</th></tr>${stepRows}</table></div>`;
  // question types, with the time
  const types = [...new Set(rec.items.map(x => x.t))].sort((a, b) => (MK_TYPE[a] || a).localeCompare(MK_TYPE[b] || b));
  const typeRows = types.map(t => {
    const xs = scored.filter(x => x.t === t), all = rec.items.filter(x => x.t === t), avg = Math.round(all.reduce((a, x) => a + x.s, 0) / all.length);
    return `<tr><th>${MK_TYPE[t] || t}</th><td>${xs.length}</td><td>${xs.length ? pctTxt(xs.reduce((a, x) => a + r(x), 0), xs.length) : "–"}</td><td>${avg} s</td></tr>`;
  }).join("");
  h += `<h3>By question type</h3><div class="scroll"><table class="exh"><tr><th>Type</th><th>Qs</th><th>Score</th><th>Time each</th></tr>${typeRows}</table></div>`;
  // time
  const secs = rec.items.map(x => x.s), avgAll = Math.round(secs.reduce((a, b) => a + b, 0) / Math.max(1, secs.length)), sorted = secs.slice().sort((a, b) => a - b), med = sorted[Math.floor(sorted.length / 2)] || 0;
  h += `<h3>Time</h3><p class="note" style="margin-top:0">Used ${minText(rec.used)} of ${minText(rec.minutes * 60)}${rec.brk ? ` (${minText(rec.brk)} on breaks)` : ""}. On average ${avgAll} seconds a question (middle value ${med} s). The real exam allows about 2 minutes a question on average over 150 questions.</p>${mockTimeChart(rec)}`;
  // missed questions
  const missed = rec.items.map((x, i) => ({ x, i })).filter(o => o.x.g < o.x.m);
  h += `<h3>Questions you missed (${missed.length})</h3><p class="note" style="margin-top:0">${missed.length ? "These are saved in My mistakes. The list includes the unscored practice questions, so you can learn from them too." : "No missed questions. Well done."}</p>` + missed.map(({ x, i }) => {
    const q = qById(x.id); if (!q) return "";
    const items = whyItems(q), c = q.case ? caseOf(q.case.id) : null;
    return `<details class="whyall"><summary>Question ${i + 1} · ${esc(CAT[catOf(q)].short)} · ${x.g}/${x.m} points</summary>
      ${c ? `<p class="note" style="margin:6px 0 0">Case study: ${fmt(c.title)}, question ${q.case.n} of 6</p>` : ""}
      <div class="stem" style="font-size:.95rem;margin:8px 0">${fmt(q.stem)}</div><div class="rat">${fmt(q.rationale)}</div>${items.join("")}${reviewEnd(q)}${reportBadge(q.id)}${reportBar("q", q.id)}</details>`;
  }).join("");
  h += `<div class="row"><button class="btn" onclick="mockHome()">Back to the mock list</button>${missed.length ? `<button class="btn ghost" onclick="go('practice','mistakes')">Open My mistakes</button>` : ""}</div>`;
  return h;
}
