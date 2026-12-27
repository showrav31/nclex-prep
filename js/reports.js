/* "Report a problem": on every question, case-study question and flashcard she can say what looks wrong. Reports are saved in her progress
   (S.reports, so Backup / Restore covers them) and listed in More > My reports, where she can copy or download them to send to the developer or
   her instructor.

   S.reports[id] = {kind: "question" | "case question" | "drill question" | "lesson" | "drug card" | "visual" | "flashcard", items: [{reason, note, at, d, cat, topic, stem}]}
   id is the question id or the flashcard id. Each report keeps a copy of the category, topic and stem (or the card text) as they were when she
   reported, so the list stays readable even if the content is changed later. */

const REPORT_REASONS = [["wrong", "Wrong answer"], ["unclear", "Unclear wording"], ["typo", "Typo"], ["outdated", "Out of date"], ["other", "Other"]];
const REPORT_LABEL = Object.fromEntries(REPORT_REASONS);
const plainText = s => String(s == null ? "" : s).replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
let REP = null; // the report being written: {kind: "q" (question) | "l" (lesson) | "d" (drug card) | "v" (visual) | "c" (flashcard), id, reason}

const reportsOf = id => (S.reports[id] && S.reports[id].items) || [];
const isReported = id => reportsOf(id).length > 0;
const reportCount = () => Object.values(S.reports).reduce((n, r) => n + r.items.length, 0);

/* what the report is about: kind, category, topic, text */
function reportTarget(kind, id) {
  if (kind === "q") {
    const q = qById(id); if (!q) return null;
    return { kind: q.case ? "case question" : q.drill ? "drill question" : "question", cat: CAT[catOf(q)].name, topic: TOPIC[q.topic].name, stem: plainText(q.stem), gen: q.drill ? { kind: q.drill.kind, seed: q.drill.seed, params: q.drill.params } : null };
  }
  if (kind === "l") { // a quick lesson (js/lessons.js), id "les-<topicId>"
    const l = lessonById(id), t = l && TOPIC[l.topicId]; if (!l || !t) return null;
    return { kind: "lesson", cat: CAT[t.cat].name, topic: t.name, stem: plainText(l.summary) };
  }
  if (kind === "d") { // a drug card (js/drugs.js), id "dc-..."
    const c = drugCard(id); if (!c) return null;
    return { kind: "drug card", cat: "Drug cards", topic: drugGroup(c.group), stem: plainText(c.name + ": " + c.what) };
  }
  if (kind === "v") { // a picture in Learn > Visuals (js/viz/screen.js), id "vz-..."
    const v = typeof vizById === "function" && vizById(id); if (!v) return null;
    return { kind: "visual", cat: "Visuals", topic: vizGroupName(v.group), stem: plainText(v.title + ": " + v.summary) };
  }
  for (const d of allDecks()) { const c = d.cards.find(x => x.id === id); if (c) return { kind: "flashcard", cat: d.name, topic: "", stem: plainText(c.front) + " → " + plainText(c.back) }; }
  return null;
}

/* ---------- the small bits shown on questions and cards ---------- */
const reportBadge = id => isReported(id) ? `<div class="repbadge" title="You reported this">⚑ Reported by you</div>` : "";
const reportBar = (kind, id) => `<div class="repbar"><button type="button" class="linkbtn" onclick="openReport('${kind}','${esc(id)}')">⚑ ${isReported(id) ? "Report another problem" : "Report a problem"}</button></div>`;

/* ---------- writing a report ---------- */
function openReport(kind, id) {
  const t = reportTarget(kind, id); if (!t) return toast("Sorry, that item can't be reported right now.");
  REP = { kind, id, reason: "" };
  const prev = reportsOf(id);
  openSheet(sheetHead("Report a problem") + `<p class="note" style="margin-top:0">${esc(t.cat)}${t.topic ? " › " + esc(t.topic) : ""}</p>
    <p class="repstem">${esc(t.stem.length > 160 ? t.stem.slice(0, 157) + "…" : t.stem)}</p>
    ${prev.length ? `<p class="note">You have reported this ${prev.length === 1 ? "once" : prev.length + " times"} already. A new report is added to the list.</p>` : ""}
    <p style="margin:10px 0 6px"><b>What is the problem?</b></p>
    <div class="chips repreasons" id="repReasons">${REPORT_REASONS.map(([k, l]) => `<button type="button" class="chip" data-r="${k}" onclick="pickReason('${k}')">${l}</button>`).join("")}</div>
    <label class="field" style="margin-top:12px">Add a note (optional)<textarea id="repNote" maxlength="500" rows="3" placeholder="For example: which option you think is right, or what looks wrong"></textarea></label>
    <button class="btn block" onclick="saveReport()">Save my report</button>
    <p class="note">Reports are saved on this phone. You can send them from More › My reports.</p>`);
}
function pickReason(r) {
  if (!REP) return;
  REP.reason = r;
  document.querySelectorAll("#repReasons .chip").forEach(b => b.classList.toggle("on", b.dataset.r === r));
}
function saveReport() {
  if (!REP) return;
  if (!REP.reason) return toast("Choose what the problem is first.");
  const t = reportTarget(REP.kind, REP.id), note = ($("repNote").value || "").trim().slice(0, 500);
  if (!t) return;
  const rec = S.reports[REP.id] || (S.reports[REP.id] = { kind: t.kind, items: [] });
  const item = { reason: REP.reason, note, at: new Date().toISOString(), d: dayKey(), cat: t.cat, topic: t.topic, stem: t.stem.slice(0, 400) };
  if (t.gen) { item.gen = t.gen; S.drills.keep[REP.id] = t.gen.params; } // a generated question: keep the numbers with the report, and keep the question itself as she saw it
  rec.items.push(item);
  if (rec.items.length > 20) rec.items.shift();
  save(); REP = null;
  closeSheet(refreshReportUI);
  toast("Thank you. Your report is saved in More › My reports.", 4000);
}
/* redraw what shows the "Reported" badge, without touching the answer she has chosen */
function refreshReportUI() {
  if (QZ && QZ.list && QZ.i < QZ.list.length && (QZ.mode !== "mock" || MK.view === "exam")) drawQ();
  if (typeof FC !== "undefined" && FC) drawCard();
  if (typeof MK !== "undefined" && MK.view === "report") renderMock();
  renderReportsCard();
  if (location.hash === "#learn/drugcards") renderDrugCards();
  if (location.hash === "#learn/visuals") renderVisuals();
}

/* ---------- More > My reports ---------- */
function renderReportsCard() {
  const el = $("reportsCard"); if (!el) return;
  const n = reportCount();
  el.innerHTML = `<h3>⚑ My reports ${n ? `<span class="note">(${n})</span>` : ""}</h3><p class="note" style="margin-top:0">${n ? "Everything you have reported as a problem. Send it to the developer or your instructor." : "When a question or card looks wrong, tap “Report a problem” on it. Your reports are listed here."}</p>
    <button class="btn ghost" onclick="openReports()" ${n ? "" : "disabled"}>Open my reports</button>`;
}
/* a flat list of every report, newest first */
function reportRows() {
  const out = [];
  Object.entries(S.reports).forEach(([id, r]) => r.items.forEach((it, i) => out.push({ id, i, kind: r.kind, cat: it.cat || "", topic: it.topic || "", stem: it.stem || "", numbers: it.gen ? genText(it.gen) : "", reason: it.reason, label: REPORT_LABEL[it.reason] || it.reason, note: it.note || "", at: it.at || "", d: it.d || "" })));
  return out.sort((a, b) => (b.at > a.at ? 1 : b.at < a.at ? -1 : a.id < b.id ? -1 : 1));
}
function openReports() {
  const rows = reportRows();
  openSheet(sheetHead(`My reports (${rows.length})`) + (rows.length ? rows.map(r => `<div class="item reprow"><div class="meta">${esc(r.d)} · <b>${esc(r.label)}</b> · ${esc(r.kind)}</div>
      <div class="note" style="margin:2px 0">${esc(r.id)} · ${esc(r.cat)}${r.topic ? " › " + esc(r.topic) : ""}</div>
      <div class="repstem">${esc(r.stem.length > 140 ? r.stem.slice(0, 137) + "…" : r.stem)}</div>
      ${r.note ? `<div style="margin-top:4px">“${esc(r.note)}”</div>` : ""}
      <button class="btn ghost small" style="margin-top:6px" onclick="removeReport('${esc(r.id)}',${r.i})">Remove</button></div>`).join("") +
    `<div class="row"><button class="btn" onclick="copyReports()">Copy as text</button><button class="btn ghost" onclick="downloadReports('txt')">Download text</button><button class="btn ghost" onclick="downloadReports('csv')">Download CSV</button></div>` : `<p class="note">Nothing reported yet.</p>`));
}
function removeReport(id, i) {
  const r = S.reports[id]; if (!r) return;
  r.items.splice(i, 1); if (!r.items.length) delete S.reports[id];
  save(); renderReportsCard(); refreshReportUI(); if (reportCount()) openReports(); else closeSheet();
}

/* the generated numbers of a drill question: "dose-flow seed 123456: {...}" (the id plus these numbers rebuild the question exactly) */
const genText = g => `${g.kind} seed ${g.seed}: ${JSON.stringify(g.params)}`;

/* ---------- export: text and CSV (the same fields: date, question id, kind, category, topic, stem, reason, note) ---------- */
function reportsText() {
  const rows = reportRows();
  return `NCLEX Journey: problem reports (${rows.length})\nExported ${dayKey()}\n\n` + rows.map((r, n) => `${n + 1}. ${r.id} (${r.kind})\n   Date: ${r.d}\n   Category: ${r.cat}${r.topic ? "\n   Topic: " + r.topic : ""}\n   Problem: ${r.label}\n   Text: ${r.stem}${r.numbers ? "\n   Numbers: " + r.numbers : ""}${r.note ? "\n   Note: " + r.note : ""}`).join("\n\n") + "\n";
}
function reportsCsv() {
  const cell = s => '"' + String(s == null ? "" : s).replace(/"/g, '""') + '"';
  const head = ["date", "id", "kind", "category", "topic", "reason", "note", "stem", "numbers"];
  return "﻿" + [head.map(cell).join(",")].concat(reportRows().map(r => [r.d, r.id, r.kind, r.cat, r.topic, r.label, r.note, r.stem, r.numbers].map(cell).join(","))).join("\r\n") + "\r\n";
}
async function copyText(text, okMsg) {
  try { await navigator.clipboard.writeText(text); toast(okMsg, 4000); }
  catch (e) { // clipboard blocked: show the text so she can copy it by hand
    openSheet(sheetHead("Copy this text") + `<p class="note" style="margin-top:0">Select all of this text, copy it, and paste it into a message or email.</p><textarea id="cpText" rows="8" readonly>${esc(text)}</textarea>`);
    const ta = $("cpText"); ta.focus(); ta.select();
  }
}
const copyReports = () => copyText(reportsText(), "Reports copied ✔ Paste them into a message or email.");
function downloadReports(fmt) {
  try {
    const a = document.createElement("a"), csv = fmt === "csv";
    a.href = URL.createObjectURL(new Blob([csv ? reportsCsv() : reportsText()], { type: csv ? "text/csv" : "text/plain" }));
    a.download = `nclex-reports-${dayKey()}.${csv ? "csv" : "txt"}`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    toast("Saved to Downloads ✔ If nothing appeared, use Copy as text.", 5000);
  } catch (e) { copyReports(); }
}
