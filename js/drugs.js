/* Drug cards (Learn > Drugs): one quick-reference card per drug CLASS, from data/drug-classes.json.
   The file is loaded when she first opens the screen or a lesson (not at start-up); the service worker keeps it for offline use.
   A card never types a dose, range or timing: lab numbers are read from data/reference.json (card.refTable, same mechanism as lessons) and
   an antidote is read from the matching highAlert entry (card.antidoteId). Nothing about the cards is saved, except her problem reports
   (S.reports, kind "drug card"). A card starts with needsReview: true; only tests/import-review.js adds reviewed: {verdict: "OK", date}. */

const DRUG_FILE = "drug-classes";
const DC = { state: "", cards: [], groups: [], byId: {}, waiting: [], q: "", group: "" };

/* fetch the card file once; cb runs when it is ready (or has failed: check DC.state) */
function loadDrugCards(cb) {
  if (DC.state === "ready") return cb && cb();
  if (cb) DC.waiting.push(cb);
  if (DC.state === "loading") return;
  DC.state = "loading";
  getJson(DRUG_FILE).then(j => {
    DC.cards = j.cards || []; DC.groups = j.groups || []; DC.byId = {};
    DC.cards.forEach(c => { DC.byId[c.id] = c; });
    DC.state = "ready";
  }, () => { DC.state = "error"; }).then(() => { const w = DC.waiting; DC.waiting = []; w.forEach(f => f()); });
}
const drugCard = id => DC.byId[id] || null;
const drugGroup = id => (DC.groups.find(g => g.id === id) || {}).name || "";
const drugSearchText = c => [c.name, c.examples.join(" "), c.uses, c.what, drugGroup(c.group)].join(" ").toLowerCase();
/* every word typed must be found (so "heart failure" works whichever way round the card says it) */
function drugMatches() {
  const words = DC.q.toLowerCase().split(/\s+/).filter(Boolean);
  return DC.cards.filter(c => (!DC.group || c.group === DC.group) && words.every(w => drugSearchText(c).includes(w)));
}

/* ---------- the screen ---------- */
function renderDrugCards() {
  const el = $("drugList"); if (!el) return;
  if (DC.state !== "ready") {
    el.innerHTML = `<p class="note">${DC.state === "error" ? "Couldn't load the drug cards. Check your internet connection and tap Drugs again." : "Loading the drug cards…"}</p>`;
    $("drugGroups").innerHTML = "";
    if (DC.state !== "loading") loadDrugCards(renderDrugCards);
    return;
  }
  $("drugGroups").innerHTML = [["", "All"]].concat(DC.groups.map(g => [g.id, g.name])).map(([id, name]) => `<button type="button" class="chip ${DC.group === id ? "on" : ""}" aria-pressed="${DC.group === id}" data-g="${id}">${esc(name)}</button>`).join("");
  $("drugGroups").querySelectorAll("button").forEach(b => b.onclick = () => { DC.group = b.dataset.g; renderDrugCards(); });
  paintDrugList();
}
function paintDrugList() {
  const list = drugMatches();
  $("drugList").innerHTML = `<p class="note" style="margin:0 0 4px" id="drugCount">${list.length} drug class${list.length === 1 ? "" : "es"}</p>` +
    (list.map(c => `<button type="button" class="dcrow" data-id="${c.id}" onclick="openDrugCard('${c.id}')"><b>${esc(c.name)}</b>${isReported(c.id) ? ` <span class="pill kn kn-ask">⚑ reported</span>` : ""}<small>${esc(c.examples.join(", "))}</small></button>`).join("") || `<p class="note">No card matches. Try a shorter word, or choose “All”.</p>`);
}
function drugSearch(v) { DC.q = v; if (DC.state === "ready") paintDrugList(); }

/* ---------- one card (bottom sheet) ---------- */
const drugBullets = (title, list) => `<h4 class="sub-h">${title}</h4><ul class="lkp">${list.map(t => `<li>${fmt(t)}</li>`).join("")}</ul>`;
const drugReview = c => reviewedOk(c) ? `<div class="revok" title="Checked by a reviewer${c.reviewed.date ? " on " + esc(c.reviewed.date) : ""}">Reviewed ✓</div>`
  : c.needsReview ? `<div class="qreview">⚠️ Waiting for a clinical check. Treat this card with care.</div>` : "";
/* the antidote is never typed in a card: it is the highAlert entry of the same drug in data/reference.json */
function drugAntidote(c) {
  const h = c.antidoteId && (REF.highAlert || []).find(x => x.id === c.antidoteId);
  return h ? `<div class="lmn dcanti"><b>Antidote</b> for ${esc(h.drug)}: ${esc(h.antidote)}. ${esc(h.watch)}</div>` : "";
}
function drugCardHtml(c) {
  const lessons = (c.lessonIds || []).map(id => id.slice(4)).filter(t => TOPIC[t] && hasLesson(t));
  return `<p class="note" style="margin-top:0">${esc(drugGroup(c.group))}</p>${drugReview(c)}${reportBadge(c.id)}
    <p class="lsum">${fmt(c.what)}</p>
    <p class="dcline"><b>Examples:</b> ${esc(c.examples.join(", "))}</p>
    <p class="dcline"><b>Used for:</b> ${fmt(c.uses)}</p>
    ${drugBullets("Before you give it", c.before)}${drugBullets("Watch for, and report", c.watch)}${drugBullets("Teach the client", c.teach)}
    <div class="lprio"><b>What comes first?</b> ${fmt(c.priorityRule)}</div>
    <div class="ltrap"><b>Common trap.</b> ${fmt(c.trap)}</div>
    ${drugAntidote(c)}
    ${lessonRefTables(c)}
    <p class="note">No doses here. Always check the order, your drug guide and your facility's policy.</p>
    ${lessons.length ? `<h4 class="sub-h">Related lessons</h4>${lessons.map(t => `<button type="button" class="btn ghost small dclesson" onclick="readLesson('${t}')">📖 ${esc(TOPIC[t].name)}</button>`).join("")}` : ""}
    ${reportBar("d", c.id)}`;
}
function drugSheet(id) {
  const c = drugCard(id); if (!c) return toast("Couldn't load that drug card. Check your internet connection and try again.");
  openSheet(sheetHead(esc(c.name)) + drugCardHtml(c));
}
/* from the list or from a lesson: close what is open first (a topic page saves her note as it closes) */
const openDrugCard = id => closeSheet(() => loadDrugCards(() => drugSheet(id)));

/* ---------- "See drug card" inside a lesson ---------- */
function fillLessonDrugs(lessonId) {
  loadDrugCards(() => {
    const el = document.querySelector(`.ldrugs[data-lesson="${lessonId}"]`); if (!el) return;
    const list = DC.cards.filter(c => (c.lessonIds || []).includes(lessonId));
    el.innerHTML = list.length ? `<details class="item ldet"><summary><b>💊 See drug card${list.length === 1 ? "" : "s"}</b></summary><div class="dcchips">${list.map(c => `<button type="button" class="chip" onclick="openDrugCard('${c.id}')">${esc(c.name)}</button>`).join("")}</div></details>` : "";
  });
}
