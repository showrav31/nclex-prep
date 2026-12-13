/* "My progress" and the adaptive daily plan. The rules live in js/adapt.js (pure, tested); this file keeps the saved numbers up to date
   and draws: Focus next, Today's plan (Home), the placement quiz, the weekly review, and the Progress cards.

   Saved in S (schema v9), all by fixed ids:
     topicStat {topicId: {n, c, last}}   questions answered / fully right per topic
     typeStat {type: {n, c}}, stepStat {cjStepId: {n, c}}
     seen {questionId: "YYYY-MM-DD"}      when she last answered each question
     daily {"YYYY-MM-DD": {n, c, g, cats: {catId: [n, c]}}}   per day (the last 120 days); g = missed questions that finished their reviews
     review {questionId: {s, due}}        spaced review of missed questions: back after 1, 3, 7 and 14 days (Adapt.nextReview)
     prog {placed, placedHist, placeSkip, recent, bf, wkSeen}
   S.task (today's plan) = {d, topic, why, done, T, ph, ans: {questionId: 1}}: today's topic and question target; the lists are worked out again
   each time from her latest numbers, so they change as she answers. A missed day leaves nothing behind: each day starts a fresh plan. */

const pad2p = n => String(n).padStart(2, "0");
const pctOfN = (c, n) => n ? Math.round(c / n * 100) : 0;
const lpTotal = () => CATS.reduce((a, c) => a + c.topics.reduce((b, t) => b + t.learningPoints.length, 0), 0);

/* ---------- recording answers ---------- */
function progRecord(q, pts, d = dayKey()) {
  const ok = pts.got === pts.max, cat = catOf(q);
  const ts = S.topicStat[q.topic] || (S.topicStat[q.topic] = { n: 0, c: 0 }); ts.n++; if (ok) ts.c++; ts.last = d;
  const tp = S.typeStat[q.type] || (S.typeStat[q.type] = { n: 0, c: 0 }); tp.n++; if (ok) tp.c++;
  if (q.cjStep) { const sp = S.stepStat[q.cjStep] || (S.stepStat[q.cjStep] = { n: 0, c: 0 }); sp.n++; if (ok) sp.c++; }
  if (!q.drill) S.seen[q.id] = d; // generated drill questions are new every time: nothing to remember about "seen"
  let day = S.daily[d];
  if (!day) { day = S.daily[d] = { n: 0, c: 0, g: 0, cats: {} }; const old = Adapt.addDays(d, -120); Object.keys(S.daily).forEach(k => { if (k < old) delete S.daily[k]; }); }
  day.n++; if (ok) day.c++;
  const dc = day.cats[cat] || (day.cats[cat] = [0, 0]); dc[0]++; if (ok) dc[1]++;
  const before = S.review[q.id] || null, after = Adapt.nextReview(before, ok, d);
  if (after) S.review[q.id] = after; else if (before) { delete S.review[q.id]; day.g++; }
}

/* Old data (before schema v9) has no per-topic numbers: fill them in once from the mocks and the sessions she already saved. Nothing is removed. */
function progBackfill() {
  if (S.prog.bf) return;
  Object.values(S.mocks).forEach(m => (m.items || []).forEach(x => {
    const q = qById(x.id); if (!q) return;
    const ok = x.g === x.m, ts = S.topicStat[q.topic] || (S.topicStat[q.topic] = { n: 0, c: 0 }); ts.n++; if (ok) ts.c++; ts.last = m.d || ts.last;
    const tp = S.typeStat[q.type] || (S.typeStat[q.type] = { n: 0, c: 0 }); tp.n++; if (ok) tp.c++;
    if (q.cjStep) { const sp = S.stepStat[q.cjStep] || (S.stepStat[q.cjStep] = { n: 0, c: 0 }); sp.n++; if (ok) sp.c++; }
    if (m.d && (!S.seen[q.id] || S.seen[q.id] < m.d)) S.seen[q.id] = m.d;
  }));
  Object.entries(S.cases).forEach(([id, r]) => { const c = caseOf(id); if (!c || !r.last || !r.last.steps) return; r.last.steps.forEach((s, i) => { const sid = c.qs[i] && c.qs[i].cjStep; if (!sid) return; const sp = S.stepStat[sid] || (S.stepStat[sid] = { n: 0, c: 0 }); sp.n++; if (s.got === s.max) sp.c++; }); });
  if (!Object.keys(S.daily).length) S.sessions.forEach(s => {
    if (!s.d || !s.q) return;
    const day = S.daily[s.d] || (S.daily[s.d] = { n: 0, c: 0, g: 0, cats: {} }); day.n += s.q; day.c += s.c;
    if (CAT[s.cid]) { const t = day.cats[s.cid] || (day.cats[s.cid] = [0, 0]); t[0] += s.q; t[1] += s.c; }
  });
  S.prog.bf = 1; save();
}

/* ---------- ranking ---------- */
function weaknessCtx() {
  const unresolved = {};
  Object.values(S.mistakes).forEach(m => { if (!m.fixed && m.topic) unresolved[m.topic] = (unresolved[m.topic] || 0) + 1; });
  return { cats: CATS.map(c => ({ id: c.id, weight: c.weightMid, topics: c.topics.map(t => t.id) })), stat: S.stat, topicStat: S.topicStat, lv: S.lv, unresolved };
}
const rankNow = () => Adapt.rank(weaknessCtx());

function focusHtml(n = 5) {
  const top = rankNow().slice(0, n);
  return top.map((r, i) => `<div class="focusrow"><div class="fnum">${i + 1}</div><div class="fmain"><b>${esc(TOPIC[r.topic].name)}</b><span class="note">${esc(CAT[r.cat].short)} · ${esc(Adapt.reason(r))}</span>
    <div class="row" style="margin:6px 0 0"><button class="btn ghost small" onclick="openTopic('${r.topic}')">Study</button><button class="btn small" onclick="startTopicQuiz('${r.topic}')">Practise</button></div></div></div>`).join("");
}
function renderFocus() {
  const el = $("hFocus"); if (el) el.innerHTML = `<h3>🎯 Focus next</h3>${focusHtml(5)}<p class="note" style="margin-bottom:0">Ranked by weakness score. <a href="#progress">How it works</a></p>`;
}

/* ---------- Today's plan (Home) ---------- */
const phaseNow = () => { const i = Adapt.phaseIndex(dayKey(), PHASES); return { i, p: PHASES[i] }; };

function todayTask() {
  const d = dayKey();
  let t = S.task;
  if (t && t.d === d && TOPIC[t.topic]) {
    if (t.T === undefined || t.m !== S.minutes) { const ph = phaseNow(); t.T = Adapt.target(ph.p, ph.i, S.minutes); t.ph = ph.i; t.m = S.minutes; t.ans = t.ans || {}; persist(); } // also when she changes her daily study time
    return t;
  }
  const ranked = rankNow(), recent = S.prog.recent || [];
  const pick = ranked.find(r => !recent.includes(r.topic)) || ranked[0], ph = phaseNow();
  S.task = { d, topic: pick.topic, why: "focus", done: false, T: Adapt.target(ph.p, ph.i, S.minutes), ph: ph.i, m: S.minutes, ans: {} };
  S.prog.recent = [pick.topic].concat(recent).slice(0, 3);
  persist();
  return S.task;
}

const allPlanQs = () => Q.map(q => ({ id: q.id, topic: q.topic })).concat(CASEQ.map(q => ({ id: q.id, topic: null })), Object.keys(S.drills.keep).filter(id => Drills.isDrillId(id)).map(id => ({ id, topic: null }))); // drill questions she missed can be due for review; they come from their saved numbers
/* the questions still to do today, from her latest numbers */
function planList() {
  const t = todayTask(), d = dayKey(), done = new Set(Object.keys(t.ans || {}));
  const R = Math.max(0, t.T - done.size), qs = allPlanQs(), have = new Set(qs.map(q => q.id));
  const due = Adapt.dueIds(S.review, d).filter(id => have.has(id) && !done.has(id)), phase = PHASES[t.ph] || PHASES[0];
  const counts = Adapt.split(R, due.length, Object.keys(S.seen).length > 0, !!(phase && Adapt.WEAK_ONLY[phase.id]));
  const picks = Adapt.pickQuestions(qs, rankNow(), S.seen, due, counts, done);
  return { t, R, due, counts, picks, phase };
}

function renderTask() {
  const pl = planList(), t = pl.t, topic = TOPIC[t.topic], cat = CAT[topic.cat], m = S.minutes || 30, left = pl.picks.ids.length;
  const total = t.T, answered = Object.keys(t.ans || {}).length, estMin = Math.round(total * 1.2 + 8);
  const r = rankNow().find(x => x.topic === t.topic), v = S.lv[t.topic] || 0, cards = dueCount();
  const ph = pl.phase, wp = pl.picks, nWeak = wp.weak.length, nRev = wp.review.length, nDue = wp.due.length;
  let h = `<h3><span>📌 Today's plan</span><span class="pill ${t.done ? "done" : ""}">${t.done ? "Done ✔" : "~" + estMin + " min"}</span></h3>
  <div class="note" style="margin-top:0">${esc(ph ? ph.name : "")} · about ${total} question${total === 1 ? "" : "s"} today${estMin > m * 1.25 ? ` (more than your ${m} min: do what you can, the most important come first)` : ""}</div>
  <div class="topicname">${esc(topic.name)}</div><div class="note">${esc(cat.name)} · ${esc(r ? Adapt.reason(r) : "")}</div>`;
  if (t.done) {
    h += `<p style="margin:12px 0 4px">🎉 <b>Done for today!</b> Come back tomorrow to keep your streak going.</p>
    <div class="row"><button class="btn ghost" onclick="startQuiz('${cat.id}')">Practise more</button><button class="btn ghost" onclick="taskDone(false)">Undo</button></div>`;
  } else {
    const parts = [nWeak ? `${nWeak} from weak topics` : "", nRev ? `${nRev} review of stronger topics` : "", nDue ? `${nDue} missed question${nDue === 1 ? "" : "s"} to revisit` : ""].filter(Boolean).join(" · ");
    h += `<ol>
    <li>📖 <b>Study this topic</b> for about ${Math.max(5, m - Math.round(Math.min(left, 15) * 1.2))} min. <a href="#" onclick="event.preventDefault();openTopic('${t.topic}')">Open the topic: learning points</a></li>
    ${left ? `<li>✍️ <b>Answer ${left} question${left === 1 ? "" : "s"}</b>${answered ? ` (${answered} of ${total} done)` : ""}.<br><span class="note">${parts}</span><br><button class="btn" style="margin-top:6px" onclick="startPlan()">Start practice ▶</button></li>` : `<li>✍️ <b>Questions:</b> all ${answered ? answered + " " : ""}done for today ✔</li>`}
    ${cards ? `<li>🃏 <b>${cards} flashcard${cards === 1 ? " is" : "s are"} due.</b> <a href="#practice/cards" onclick="go('practice','cards');return false">Review them</a></li>` : ""}
    <li>📝 <a href="#" onclick="event.preventDefault();editTopicNote('${t.topic}')">${S.notes[t.topic] && S.notes[t.topic].text ? "Open my notes" : "Write notes"} on this topic</a> · ⏱️ <a href="#" onclick="event.preventDefault();openTimer('${t.topic}')">Start the study timer</a></li>
    <li>⭐ <b>How do you feel about it now?</b><div class="lvl" style="margin-top:6px">${["Weak", "OK", "Confident"].map((l, i) => `<button class="s${i + 1} ${v == i + 1 ? "on" : ""}" onclick="rateTask(${i + 1})">${l}</button>`).join("")}</div></li>
    </ol><button class="btn block" onclick="taskDone(true)">✔ I've done today's plan</button>`;
  }
  $("hTask").className = "card task" + (t.done ? " done" : "");
  $("hTask").innerHTML = h;
}
function startPlan() {
  const pl = planList(), list = pl.picks.ids.map(qById).filter(Boolean);
  if (!list.length) return toast("Nothing left in today's plan. Well done!");
  runQuiz(list, { task: true, mode: "plan" });
}
function rateTask(v) { setLv(todayTask().topic, v, true); renderHome(); }
function taskDone(done) { const t = todayTask(); t.done = done; if (done) markActive(); save(); renderHome(); }

/* ---------- placement quiz ---------- */
function renderPlaceCard() { // Home (first use) and More
  const p = S.prog.placed, home = $("hPlace");
  if (home) {
    home.hidden = !!(p || S.prog.placeSkip);
    home.innerHTML = p || S.prog.placeSkip ? "" : `<h3>🧭 Start here: the placement quiz</h3><p class="note" style="margin-top:0">40 questions across all 8 categories, mixed difficulty, <b>no time limit</b>. It is <b>a starting point, not a score</b>: it only helps your plan begin with the right topics.</p>
      <div class="row"><button class="btn" onclick="startPlacement()">Start the placement quiz ▶</button><button class="btn ghost" onclick="skipPlacement()">Not now</button></div>`;
  }
  const m = $("placeCard");
  if (m) m.innerHTML = `<h3>🧭 My starting point</h3><p class="note">${p ? `Placement quiz taken on ${esc(p.at)}: ${p.c} of ${p.n} right. It is <b>a starting point, not a score</b>.` : "You haven't taken the placement quiz yet."} It is 40 questions across all 8 categories with no time limit, and it helps your Focus next list and Today's plan start with the right topics. Your saved progress is not changed: the answers are added to it.</p>
    <button class="btn ghost" onclick="startPlacement()">${p ? "Take the placement quiz again" : "Take the placement quiz"}</button>`;
}
function skipPlacement() { S.prog.placeSkip = true; save(); renderPlaceCard(); }
function startPlacement() {
  if (!needAllData()) return;
  const qs = Q.map(q => ({ id: q.id, cat: catOf(q), topic: q.topic, d: q.difficulty })), cats = CATS.map(c => ({ id: c.id, weight: c.weightMid }));
  const ids = Adapt.placement(cats, qs, 40, ((Math.random() * 4294967296) ^ Date.now()) >>> 0);
  runQuiz(ids.map(qById), { mode: "place", place: [] });
}
function finishPlacement() {
  const z = QZ, cats = {};
  z.place.forEach(a => { const t = cats[a.cat] || (cats[a.cat] = [0, 0]); t[0]++; if (a.ok) t[1]++; });
  const n = z.place.length, c = z.place.filter(a => a.ok).length, rec = { at: dayKey(), n, c, cats };
  if (S.prog.placed) S.prog.placedHist = [S.prog.placed].concat(S.prog.placedHist || []).slice(0, 4);
  S.prog.placed = rec; S.sessions.push({ d: dayKey(), q: n, c, cat: "Placement", cid: "placement" });
  save();
  const rows = CATS.map(cat => { const v = cats[cat.id] || [0, 0], p = pctOfN(v[1], v[0]); return `<div class="catrow"><span>${esc(cat.short)} <span class="note">(${v[1]}/${v[0]})</span></span><div class="bar" style="margin:0"><i style="width:${p}%;${p < 50 ? "background:var(--rose)" : ""}"></i></div><b style="text-align:right">${v[0] ? p + "%" : "–"}</b></div>`; }).join("");
  $("quiz").innerHTML = `<div style="text-align:center;padding:6px"><div style="font-size:3rem">🧭</div><h2>Your starting point</h2><p class="note"><b>A starting point, not a score.</b> ${c} of ${n} right. With only a few questions in each category, these numbers are rough.</p></div>
    <div>${rows}</div><p class="note">Your Focus next list and Today's plan now begin from these answers. They sharpen as you practise.</p>
    <div class="row"><button class="btn" onclick="QZ=null;$('quiz').hidden=true;go('home')">See Today's plan</button><button class="btn ghost" onclick="QZ=null;$('quiz').hidden=true;go('progress')">See my progress</button></div>`;
  QZ = null; $("quiz").scrollIntoView({ block: "start" });
}

/* ---------- weekly review: on the first visit of each new week (weeks run Monday to Sunday) ---------- */
function minutesByDay() { const m = {}; Object.keys(S.study).forEach(d => { m[d] = Object.values(S.study[d]).reduce((a, b) => a + b, 0); }); return m; }
let wkTimer = null;
function renderWeekly() {
  const el = $("hWeekly"); if (!el) return;
  const d = dayKey(), ws = Adapt.weekStart(d), end = Adapt.lastWeekEnd(d);
  if ((S.prog.wkLast || "") >= ws) { el.hidden = true; el.innerHTML = ""; return; } // she has seen this week's review
  const w = Adapt.weekly(S.daily, end, minutesByDay()), N = w.now, P = w.prev;
  if (!N.n && !P.n) { el.hidden = true; el.innerHTML = ""; return; } // nothing to look back on (a new user, or a long break)
  const line = r => `${esc(CAT[r.cat].short)}: ${r.prev}% → ${r.now}%`, dm = x => new Date(x + "T12:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const top3 = rankNow().slice(0, 3).map(r => `<li><b>${esc(TOPIC[r.topic].name)}</b> <span class="note">${esc(CAT[r.cat].short)}</span></li>`).join("");
  el.hidden = false;
  el.innerHTML = `<h3>📅 Your week <span class="note">${dm(Adapt.addDays(end, -6))} – ${dm(end)}</span></h3>
    ${N.n ? `<p style="margin:0 0 6px"><b>${N.n}</b> questions on <b>${N.days}</b> day${N.days === 1 ? "" : "s"} · <b>${pctOfN(N.c, N.n)}%</b> right${P.n ? ` (the week before: ${pctOfN(P.c, P.n)}%)` : ""} · ${Math.round(N.min / 60 * 10) / 10} h of study timer${N.g ? ` · ${N.g} missed question${N.g === 1 ? "" : "s"} finished their reviews 🎉` : ""}.</p>`
      : `<p style="margin:0 0 6px">You didn't answer any questions last week. That's OK: a fresh start today. Today's plan is already sized for one day.</p>`}
    ${w.improved.length ? `<p style="margin:0 0 4px">📈 <b>Improved:</b> ${w.improved.map(line).join("; ")}</p>` : ""}
    ${w.slipped.length ? `<p style="margin:0 0 4px">📉 <b>Needs attention:</b> ${w.slipped.map(line).join("; ")}</p>` : ""}
    ${!w.improved.length && !w.slipped.length && N.n ? `<p class="note" style="margin:0 0 4px">Not enough questions in each category in both weeks to compare them yet.</p>` : ""}
    <p style="margin:8px 0 2px"><b>This week's focus</b></p><ol style="margin:0 0 8px;padding-left:20px">${top3}</ol>
    <button class="btn ghost small" onclick="weeklySeen()">Got it</button>`;
  clearTimeout(wkTimer); wkTimer = setTimeout(() => { if (!el.hidden && document.visibilityState === "visible") { S.prog.wkLast = ws; save(); } }, 4000); // seen: it will not come back this week
}
function weeklySeen() { S.prog.wkLast = Adapt.weekStart(dayKey()); save(); renderWeekly(); }

/* ---------- Progress screen ---------- */
const barRow = (label, p, text, low) => `<div class="catrow"><span>${label}</span><div class="bar" style="margin:0"><i style="width:${p}%;${low ? "background:var(--rose)" : ""}"></i></div><b style="text-align:right">${text}</b></div>`;

function renderReadiness() {
  const maxW = Math.max(...CATS.map(c => c.weightMid));
  $("pReady").innerHTML = CATS.map(c => {
    const st = S.stat[c.id] || { n: 0, c: 0 }, r = Math.round(Adapt.catAccuracy(st) * 100);
    return `<div class="rdrow"><div class="rdhead"><span>${esc(c.short)}</span><b>${st.n >= 5 ? r + "%" : "–"}</b></div>
      <div class="bar" style="margin:3px 0 0"><i style="width:${st.n >= 5 ? r : 0}%;${st.n >= 5 && r < 60 ? "background:var(--rose)" : ""}"></i></div>
      <div class="bar wbar" style="margin:3px 0 0" title="Exam weight ${c.weightMid}%"><i style="width:${c.weightMid / maxW * 100}%"></i></div>
      <div class="note rdnote">${st.n >= 5 ? `${st.n} answers${st.n < 20 ? " (rough)" : ""}` : "Not enough answers yet"} · exam weight ${c.weightMid}%</div></div>`;
  }).join("");
}
function renderAccuracy() {
  const stepName = Object.fromEntries(CJ_STEPS), typeName2 = { mcq: "Multiple choice", sata: "Select all that apply", matrix: "Matrix", trend: "Trend", dropdown: "Drop-down", highlight: "Highlight", dragdrop: "Drag and drop", bowtie: "Bow-tie", numeric: "Calculation" };
  const rows = (map, names, order) => order.map(k => { const s = map[k]; return s && s.n ? barRow(`${names[k]} <span class="note">(${s.n})</span>`, pctOfN(s.c, s.n), pctOfN(s.c, s.n) + "%", pctOfN(s.c, s.n) < 60) : ""; }).join("") || `<p class="note">Answer some questions to see this.</p>`;
  $("pStep").innerHTML = rows(S.stepStat, stepName, CJ_STEPS.map(s => s[0]));
  $("pType").innerHTML = rows(S.typeStat, typeName2, Object.keys(typeName2));
}
function renderTrend() {
  const d = dayKey(), days = []; for (let i = 29; i >= 0; i--) days.push(Adapt.addDays(d, -i));
  const cols = days.map(k => { const x = S.daily[k]; if (!x || !x.n) return `<div class="e" title="${k}: no questions"></div>`; const a = pctOfN(x.c, x.n); return `<div class="${a < 60 ? "low" : ""}" style="height:${Math.max(a, 4)}%" title="${k}: ${a}% of ${x.n}"></div>`; }).join("");
  const sum = (from, to) => { let n = 0, c = 0; for (let i = from; i <= to; i++) { const x = S.daily[Adapt.addDays(d, -i)]; if (x) { n += x.n; c += x.c; } } return { n, c }; };
  const a = sum(0, 6), b = sum(7, 13), tot = sum(0, 29);
  $("pTrend").innerHTML = `<div class="trend30">${cols}</div><p class="note">Each bar is one day (the last 30 days): the share of questions you got right. Red is below 60%. Empty = no questions.</p>
    <p class="note" style="margin-top:0">${tot.n ? `Last 7 days: <b>${a.n ? pctOfN(a.c, a.n) + "%" : "–"}</b> of ${a.n} questions${b.n ? ` · the 7 days before: <b>${pctOfN(b.c, b.n)}%</b> of ${b.n}${a.n ? (pctOfN(a.c, a.n) > pctOfN(b.c, b.n) ? " 📈" : pctOfN(a.c, a.n) < pctOfN(b.c, b.n) ? " 📉" : "") : ""}` : ""}.` : "No questions in the last 30 days yet."}</p>`;
}
function renderCoverage() {
  const topics = CATS.flatMap(c => c.topics), hit = topics.filter(t => (S.topicStat[t.id] || {}).n >= 5).length;
  const lp = Object.keys(S.points).filter(k => S.points[k]).length, lpAll = lpTotal();
  $("pCover").innerHTML = barRow("Topics with 5+ questions answered", pctOfN(hit, topics.length), `${hit}/${topics.length}`) +
    barRow("Learning points ticked", pctOfN(lp, lpAll), `${lp}/${lpAll}`) +
    CATS.map(c => { const h = c.topics.filter(t => (S.topicStat[t.id] || {}).n >= 5).length; return `<div class="note" style="display:flex;justify-content:space-between;margin:2px 0"><span>${esc(c.short)}</span><span>${h} of ${c.topics.length} topics</span></div>`; }).join("");
}
function renderHist2() {
  const mocks = Object.values(S.mocks).filter(m => m.reason !== "quit").sort((a, b) => b.at - a.at).slice(0, 5);
  const cases = CASES.map(c => ({ c, r: S.cases[c.id] })).filter(x => x.r && x.r.best);
  $("pHist2").innerHTML = `<p style="margin:0 0 4px"><b>Mock exams</b> <span class="note">(${Object.values(S.mocks).filter(m => m.reason !== "quit").length} finished)</span></p>` +
    (mocks.length ? mocks.map(m => `<div class="catrow" style="grid-template-columns:1fr auto"><span>${new Date(m.at).toLocaleDateString(undefined, { day: "numeric", month: "short" })} · ${m.mode === "mini" ? "Mini" : "Full"} · ${m.n} questions</span><b style="color:var(--${m.pass ? "teal" : "rose"})">${m.pass ? "above" : "below"} the line</b></div>`).join("") + `<p class="note" style="margin:4px 0 0"><a href="#practice/mock">Open the mock exams</a> · practice readiness estimates, not predictions</p>` : `<p class="note" style="margin:0">None yet. <a href="#practice/mock">Try a mini mock</a>.</p>`) +
    `<p style="margin:12px 0 4px"><b>Case studies</b> <span class="note">(${cases.length} of ${CASES.length} tried)</span></p>` +
    (cases.length ? cases.map(x => `<div class="catrow" style="grid-template-columns:1fr auto"><span>${esc(x.c.title)}</span><b>${pctOfN(x.r.best.got, x.r.best.max)}% <span class="note">×${x.r.n}</span></b></div>`).join("") + `<p class="note" style="margin:4px 0 0"><a href="#practice/cases">Open the case studies</a></p>` : `<p class="note" style="margin:0">None yet. <a href="#practice/cases">Try a case study</a>.</p>`);
}
function renderTime() {
  const d = dayKey(), by = minutesByDay(), weeks = [];
  for (let w = 7; w >= 0; w--) { let m = 0; for (let i = 0; i < 7; i++) m += by[Adapt.addDays(d, -(w * 7 + i))] || 0; weeks.push(m); }
  const max = Math.max(60, ...weeks), best = (() => { const ks = Object.keys(S.days).filter(k => S.days[k]).sort(); let b = 0, run = 0, prev = ""; ks.forEach(k => { run = prev && Adapt.daysBetween(prev, k) === 1 ? run + 1 : 1; b = Math.max(b, run); prev = k; }); return b; })();
  $("pTime").innerHTML = `<div class="trend30 wk8">${weeks.map((m, i) => `<div class="${i === 7 ? "now" : ""}" style="height:${Math.max(m / max * 100, m ? 4 : 0)}%" title="${m} min"><span>${m ? Math.round(m / 6) / 10 + "h" : ""}</span></div>`).join("")}</div>
    <p class="note">Study timer per week, the last 8 weeks (this week on the right).</p><p class="note" style="margin-top:0">🔥 Streak: <b>${streak()}</b> day${streak() === 1 ? "" : "s"} · best: <b>${best}</b></p>`;
}
function renderExplain() {
  $("pFocus").innerHTML = focusHtml(5);
  $("pExplain").innerHTML = `<details><summary>How the weakness score works</summary><p class="note">For each topic: <b>(1 − smoothed accuracy) × category weight × uncertainty</b>.</p>
    <p class="note">Smoothed accuracy starts from your category accuracy, nudged by your Weak / OK / Confident rating (±15 points) and by missed questions you haven't fixed (−3 points each), and then your real answers take over as you practise. Uncertainty is 2× with no answers and shrinks as you answer more, so topics you haven't tested rank high. The category weight makes topics in bigger parts of the exam count more.</p></details>`;
}
function renderMyProgress() { renderExplain(); renderReadiness(); renderAccuracy(); renderTrend(); renderCoverage(); renderLessonsCard(); renderHist2(); renderTime(); }
