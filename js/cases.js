/* Case studies (unfolding clinical judgment cases). Each case is one client with 6 questions, one per clinical judgment step, in order.
   The exhibit tabs (Nurses' notes, Vital signs, Lab results, Orders, History and physical) grow as she goes: an entry with from = n appears
   at question n. There is no going back to an earlier question. Results are saved by case id in S.cases[caseId]:
   {n: attempts, last: {at, got, max, steps: [{got, max} x6]}, best: {at, got, max}}. Wrong answers go to My mistakes like any other question. */

const CJ_STEPS = [["recognize-cues", "Recognize cues"], ["analyze-cues", "Analyze cues"], ["prioritize-hypotheses", "Prioritize hypotheses"],
  ["generate-solutions", "Generate solutions"], ["take-action", "Take action"], ["evaluate-outcomes", "Evaluate outcomes"]];
const caseOf = id => CASES.find(c => c.id === id);
const pctOf = (got, max) => max ? Math.round(got / max * 100) : 0;

/* ---------- the list of cases (Practice > Cases) ---------- */
function renderCases() {
  const running = QZ && QZ.mode === "case" && QZ.i < QZ.list.length ? QZ.caseId : "";
  $("caseList").innerHTML = CASES.map((c, i) => {
    const r = S.cases[c.id], best = r && r.best;
    const status = running === c.id ? `<b style="color:var(--amber)">In progress: question ${QZ.i + 1} of 6</b>`
      : best ? `Best score ${best.got}/${best.max} (${pctOf(best.got, best.max)}%) · tried ${r.n}×` : "Not tried yet";
    return `<div class="item"><div class="meta">Case ${i + 1} · ${esc(c.group)} · ${esc(c.setting)}</div>
      <div style="margin-top:4px"><b>${fmt(c.title)}</b></div><div class="note" style="margin:2px 0 8px">${fmt(c.summary)}</div>
      <div class="row" style="margin-top:0;justify-content:space-between"><span class="note">${status}</span>
      <button class="btn small" onclick="startCase('${c.id}')">${running === c.id ? "Continue ▶" : best ? "Try again ▶" : "Start ▶"}</button></div></div>`;
  }).join("") || `<p class="empty">${LOADED.ready ? "No case studies yet." : "The case studies are still downloading. They will appear in a moment."}</p>`;
}

function startCase(id) {
  const c = caseOf(id);
  if (!c) return;
  if (QZ && QZ.mode === "case" && QZ.caseId === id && QZ.i < QZ.list.length) { $("quiz").hidden = false; pendingScroll = $("quiz"); return go("practice", "drill"); }
  QZ = { list: c.qs, i: 0, score: 0, sel: [], sub: false, task: false, cat: "", mode: "case", caseId: id, topic: "", tab: "notes", caseRes: [] };
  $("quiz").hidden = false;
  drawQ();
  pendingScroll = $("quiz");
  go("practice", "drill");
}

/* ---------- the exhibit tabs ---------- */
const tabEntries = (t, n) => t.rows ? t.rows.filter(r => r.from <= n) : t.entries.filter(e => e.from <= n);
const tabIsNew = (t, n) => n > 1 && (t.rows ? t.rows : t.entries).some(e => e.from === n);

function tableHtml(columns, rows, fresh) { // rows: [cells] (or {cells, from})
  const wide = columns.length >= 5 ? "wide" : columns.length === 2 ? "two" : "";
  return `<div class="scroll"><table class="exh ${wide}"><tr>${columns.map(c => `<th>${fmt(c)}</th>`).join("")}</tr>${rows.map((r, ri) => {
    const cells = r.cells || r;
    return `<tr class="${fresh && fresh[ri] ? "cnew" : ""}">${cells.map((c, i) => i ? `<td>${fmt(c)}</td>` : `<th>${fmt(c)}</th>`).join("")}</tr>`;
  }).join("")}</table></div>`;
}

function caseBodyHtml(c, tabId, n) {
  const t = c.tabs.find(x => x.id === tabId) || c.tabs[0];
  if (t.rows) { // a table that grows by rows (vital signs)
    const rows = tabEntries(t, n);
    return `<div class="centry">${tableHtml(t.columns, rows, rows.map(r => n > 1 && r.from === n))}</div>`;
  }
  const list = tabEntries(t, n).slice().reverse(); // newest first
  return list.map(e => `<div class="centry ${n > 1 && e.from === n ? "cnew" : ""}"><b>${fmt(e.title)}</b>${n > 1 && e.from === n ? ` <span class="newtag">New</span>` : ""}` +
    (e.text ? `<p style="margin:6px 0 0">${fmt(e.text)}</p>` : "") + (e.columns ? tableHtml(e.columns, e.rows) : "") + `</div>`).join("") || `<p class="note">Nothing here yet.</p>`;
}

function caseTabsHtml(q, z) {
  const c = caseOf(q.case.id), n = q.case.n, cur = (z && z.tab) || "notes";
  return `<div class="casebox"><div class="note" style="margin-bottom:6px"><b>${fmt(c.client)}</b> · ${esc(c.setting)}${n > 1 ? " · tabs with a dot have new information" : ""}</div>
    <div class="ctabs">${c.tabs.map(t => `<button class="ctab ${t.id === cur ? "on" : ""}" onclick="caseTab('${t.id}')">${esc(t.label)}${tabIsNew(t, n) ? ` <i class="dot"></i>` : ""}</button>`).join("")}</div>
    <div class="cbody">${caseBodyHtml(c, cur, n)}</div></div>`;
}

function caseTab(id) {
  const z = QZ; if (!z) return;
  const q = z.list[z.i]; if (!q || !q.case) return;
  z.tab = id;
  const w = qRoot(z).querySelector("#caseWrap"); if (w) w.innerHTML = caseTabsHtml(q, z);
}

function caseMetaHtml(q, z) {
  const c = caseOf(q.case.id), step = CJ_STEPS[q.case.n - 1][1], pts = (z.caseRes || []).reduce((a, r) => a + (r ? r.got : 0), 0);
  return `<div class="qmeta"><span>Case study · question ${q.case.n} of 6 · ${pts} points so far</span><span><span class="qtype">${typeName(q)}</span></span></div>
    <div class="note" style="margin:2px 0 4px"><b>${fmt(c.title)}</b> · Step ${q.case.n}: <b>${step}</b></div>`;
}

/* ---------- the result of a case ---------- */
function finishCase() {
  const z = QZ, c = caseOf(z.caseId), res = z.caseRes, steps = res.map(r => ({ got: r.got, max: r.max }));
  const got = steps.reduce((a, s) => a + s.got, 0), max = steps.reduce((a, s) => a + s.max, 0), p = pctOf(got, max);
  const old = S.cases[c.id] || { n: 0 }, rec = { at: dayKey(), got, max };
  S.cases[c.id] = { n: old.n + 1, last: Object.assign({ steps }, rec), best: old.best && pctOf(old.best.got, old.best.max) > p ? old.best : rec };
  S.sessions.push({ d: dayKey(), q: 6, c: z.score, cat: "Case study", cid: "cases" });
  save(); renderCats();
  const rows = z.list.map((q, i) => `<tr><th>${i + 1}. ${CJ_STEPS[i][1]}</th><td style="text-align:center">${steps[i].got} / ${steps[i].max}</td><td style="text-align:center">${steps[i].got === steps[i].max ? "✔" : steps[i].got ? "◐" : "✘"}</td></tr>`).join("");
  const details = z.list.map((q, i) => {
    const items = whyItems(q), ok = steps[i].got === steps[i].max;
    return `<details class="whyall" ${ok ? "" : "open"}><summary>${i + 1}. ${CJ_STEPS[i][1]} · ${steps[i].got}/${steps[i].max} ${ok ? "✔" : steps[i].got ? "◐" : "✘"}</summary>
      <div class="stem" style="font-size:.95rem;margin:8px 0">${fmt(q.stem)}</div><div class="rat">${fmt(q.rationale)}</div>
      <p class="note">Scoring: ${esc(q.scoring)}</p>${items.join("")}${reviewEnd(q)}</details>`;
  }).join("");
  $("quiz").innerHTML = `<div style="text-align:center;padding:6px"><div style="font-size:3rem">${p >= 80 ? "🌟" : p >= 60 ? "💪" : "📚"}</div><h2>${got} / ${max} points (${p}%)</h2>
    <p class="note">${fmt(c.title)} · ${z.score} of 6 questions fully correct</p></div>
    <h3>Score for each clinical judgment step</h3><div class="scroll"><table class="exh"><tr><th>Step</th><th>Points</th><th></th></tr>${rows}</table></div>
    <h3 style="margin-top:14px">Rationales</h3>${details}
    <div class="row"><button class="btn" onclick="QZ=null;$('quiz').hidden=true;go('practice','cases')">Back to the case list</button><button class="btn ghost" onclick="startCase('${c.id}')">Try this case again</button></div>`;
  QZ = null; // finished: the case is no longer "in progress"
  $("quiz").scrollIntoView({ block: "start" });
}

/* ---------- Progress: accuracy at each of the 6 steps across all cases (latest try of each case) ---------- */
function renderCJAcc() {
  const el = $("cjAcc"); if (!el) return;
  const done = Object.values(S.cases).filter(r => r && r.last && r.last.steps);
  if (!done.length) { el.innerHTML = `<p class="note">Play a case study (Practice > Cases) to see how you do at each step of clinical judgment.</p>`; return; }
  el.innerHTML = CJ_STEPS.map(([id, name], i) => {
    const got = done.reduce((a, r) => a + r.last.steps[i].got, 0), max = done.reduce((a, r) => a + r.last.steps[i].max, 0), p = pctOf(got, max);
    return `<div class="catrow" title="${got} of ${max} points"><span>${i + 1}. ${name}</span><div class="bar" style="margin:0"><i style="width:${p}%;${p < 60 ? "background:var(--rose)" : ""}"></i></div><b style="text-align:right">${p}%</b></div>`;
  }).join("") + `<p class="note">From your latest try of each case (${done.length} case${done.length === 1 ? "" : "s"}).</p>`;
}
