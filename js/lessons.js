/* Quick lessons: a short, plain-English lesson for each topic (data/lessons/<categoryId>.json, one lesson per topic).
   Pilot: management-of-care only. A category is listed in LESSON_FILES once its lesson file exists (a test checks that every topic of such a
   category has a lesson). The file is loaded when she opens a lesson (not at start-up), and the service worker keeps it for offline use.

   Her saved data (S.lessons, schema v13): read[topicId] = the day she first opened that topic's lesson.
   Reports on lessons use the same system as questions (reportTarget kind "l", id "les-<topicId>", js/reports.js).
   A lesson starts with needsReview: true; only tests/import-review.js adds reviewed: {verdict: "OK", date}. */

const LESSON_FILES = { "management-of-care": "lessons/management-of-care", "pharmacological-parenteral": "lessons/pharmacological-parenteral", "physiological-adaptation": "lessons/physiological-adaptation", "safety-infection-control": "lessons/safety-infection-control", "reduction-risk-potential": "lessons/reduction-risk-potential", "basic-care-comfort": "lessons/basic-care-comfort", "psychosocial-integrity": "lessons/psychosocial-integrity", "health-promotion": "lessons/health-promotion" };
const LES = {};  // categoryId -> {state: "loading" | "ready" | "error", byTopic: {topicId: lesson}, byId: {lessonId: lesson}}

const lessonCatOf = tid => TOPIC[tid] && LESSON_FILES[TOPIC[tid].cat] ? TOPIC[tid].cat : "";
const hasLesson = tid => !!lessonCatOf(tid);
const lessonRead = tid => !!(S.lessons && S.lessons.read[tid]);
/* "Lessons read: x of N" for one category (N = its topics, because every topic of a category with a lesson file has a lesson) */
const lessonCount = cid => { const c = CAT[cid]; return c && LESSON_FILES[cid] ? { n: c.topics.length, read: c.topics.filter(t => lessonRead(t.id)).length } : null; };
const lessonTotals = () => Object.keys(LESSON_FILES).reduce((a, cid) => { const k = lessonCount(cid); if (k) { a.n += k.n; a.read += k.read; } return a; }, { n: 0, read: 0 });

/* fetch the lesson file of a category once; cb runs when it is ready (or has failed: check LES[cid].state) */
function loadLessons(cid, cb) {
  const e = LES[cid] || (LES[cid] = { state: "loading", byTopic: {}, byId: {}, waiting: [] });
  if (e.state === "ready") return cb && cb();
  if (cb) e.waiting.push(cb);
  if (e.fetching) return;
  e.state = "loading"; e.fetching = true;
  getJson(LESSON_FILES[cid]).then(j => {
    (j.lessons || []).forEach(l => { e.byTopic[l.topicId] = l; e.byId[l.id] = l; });
    e.state = "ready";
  }, () => { e.state = "error"; }).then(() => {
    e.fetching = false;
    const w = e.waiting; e.waiting = []; w.forEach(f => f());
  });
}
const lessonOf = tid => { const cid = lessonCatOf(tid); return cid && LES[cid] && LES[cid].byTopic[tid] || null; };
const lessonById = id => { for (const cid in LES) if (LES[cid].byId[id]) return LES[cid].byId[id]; return null; };

/* a lesson is either one list of key points, or (sections) one short block per body system: each section has its own summary, key points, priorityRule, trap and optional table.
   A lesson may also keep its list and add one or two short "side" sections (only a title and key points), e.g. irrigation in Elimination. */
const lessonTabText = t => t ? [t.title].concat(t.columns, ...t.rows) : [];
const lessonWords = l => [l.summary].concat((l.keyPoints || []).map(k => k.text), l.priorityRule || "", l.traps || [], l.mnemonic ? [l.mnemonic.name, l.mnemonic.text] : [], l.canadaNote ? [l.canadaNote.text] : [], lessonTabText(l.compareTable),
  ...(l.sections || []).map(x => [x.title, x.summary].concat(x.keyPoints.map(k => k.text), x.priorityRule || "", x.trap || "", lessonTabText(x.compareTable)))).join(" ").split(/\s+/).filter(Boolean).length;
const lessonMinutes = l => Math.max(1, Math.round(lessonWords(l) / 180));

/* Reviewed label and notes: the same logic as questions (see reviewTop in js/qtypes.js), with wording for lessons */
const lessonRegional = `<div class="qnote">ℹ️ NCLEX model: provincial rules may differ. See the Canada note.</div>`;
const lessonTop = l => reviewedOk(l) ? `<div class="revok" title="Checked by a reviewer${l.reviewed.date ? " on " + esc(l.reviewed.date) : ""}">Reviewed ✓</div>` + (l.needsReview && l.reviewKind === "regional" ? lessonRegional : "")
  : !l.needsReview ? "" : l.reviewKind === "regional" ? lessonRegional
  : `<div class="qreview">⚠️ Waiting for a clinical check. Treat this lesson with care.</div>`;
const lessonEnd = l => !reviewedOk(l) && l.needsReview && l.reviewKind !== "regional" ? `<p class="note">⚠️ This lesson is waiting for a clinical check.</p>` : "";

/* a part of a lesson that differs by province, territory or country (keyPoints[].regional, compareTable.regional) */
const regionalPill = ` <span class="pill reg" title="This part differs by province, territory or country">regional</span>`;
const lessonTable = tab => `<details class="item ldet"><summary><b>${esc(tab.title)}</b>${tab.regional ? regionalPill : ""}</summary><div class="ltabwrap"><table class="ltab"><thead><tr>${tab.columns.map(c => `<th>${fmt(c)}</th>`).join("")}</tr></thead><tbody>${tab.rows.map(r => `<tr>${r.map(c => `<td>${fmt(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details>`;
/* a table read live from data/reference.json (lesson.refTable = {title, source: "labs" | "vitals" | "keyNumbers", ids?, under?, layout?: "schedule" | "list" | "ranges", note?}): the numbers are never typed in a lesson.
   lesson.refTable may be one such object or a list of them. */
function refTableRows(rt) {
  if (rt.source === "labs") return { cols: ["Test", "Normal range"], rows: (REF.labs || []).filter(l => !rt.ids || rt.ids.includes(l.id)).map(l => [l.name, l.range]) };
  if (rt.source === "vitals") return { cols: ["Age", "Heart rate and breathing rate"], rows: (REF.vitals || []).map(v => [v.age, `HR ${v.hr} · RR ${v.rr}${v.more ? ` · ${v.more}` : ""}`]) };
  return null;
}
/* key numbers (data/reference.json "keyNumbers"): each value is shown with how sure we are, where it applies, and links to its sources */
const KN_LABEL = { "verified": ["verified", "ok"], "verified-with-variation": ["verified, ranges vary, instructor to confirm", "var"], "verified-with-discrepancy": ["instructor to confirm", "ask"], "secondary": ["instructor to confirm", "ask"], "partly-verified": ["partly verified, instructor to confirm", "ask"] };
const knItem = id => ((REF.keyNumbers || {}).items || []).find(x => x.id === id);
const knSource = id => ((REF.keyNumbers || {}).sources || []).find(x => x.id === id);
const knHttps = u => /^https:\/\//.test(u || "");
const knLinks = it => (it.sourceIds || []).map(knSource).filter(x => x && knHttps(x.url)).map(x => `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a>`);
const knMeta = it => { const c = KN_LABEL[it.confidence] || ["instructor to confirm", "ask"], links = knLinks(it);
  return `<div class="knm"><span class="pill kn kn-${c[1]}">${c[0]}</span> <span class="knr">${esc(it.region || "")}</span>${it.studentNote ? `<div class="knn">${esc(it.studentNote)}</div>` : ""}${links.length ? `<div class="kns">Sources: ${links.join(" · ")}</div>` : ""}</div>`; };
const knAlberta = it => /^Alberta/.test(it.region || "") ? ` <span class="pill reg" title="This part differs by province, territory or country">regional: Alberta</span>` : "";
/* a long value, one sentence per line, with a leading "Name:" in bold (the words are not changed) */
const knLines = value => value.split(/(?<=\.)\s+(?=[A-Z])/).map(t => { const i = t.indexOf(": "); return `<div class="knl">${i > 0 && i < 50 ? `<b>${esc(t.slice(0, i + 1))}</b> ${esc(t.slice(i + 2))}` : esc(t)}</div>`; }).join(" ");
const knBlock = it => `<div class="knb"><p class="knh"><b>${esc(it.label)}</b></p>${knLines(it.value)}${knMeta(it)}</div>`;
/* ranges written as "What is measured: group low-high; group low-high." become one small table for each sentence (the words are not changed) */
const knRanges = value => value.replace(/\.$/, "").split(/\.\s+(?=[A-Z])/).map(t => { const i = t.indexOf(": "); if (i < 0) return `<div class="knl">${esc(t)}.</div>`;
  const rows = t.slice(i + 2).split("; ").map(x => { const m = x.match(/^(.*?)\s(\d+-\d+(?: \/ \d+-\d+)?)$/); return m ? `<tr><td>${esc(m[1])}</td><td>${esc(m[2])}</td></tr>` : `<tr><td colspan="2">${esc(x)}</td></tr>`; });
  return `<div class="ltabwrap"><table class="ltab kn knr2"><thead><tr><th>Age</th><th>${esc(t.slice(0, i))}</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`; }).join("");
/* a schedule written as "age: vaccines. age: vaccines." becomes rows; a sentence without a colon fills a whole row */
function knScheduleRows(value) {
  return value.replace(/\.$/, "").split(/\.\s+(?=[A-Z0-9])/).map(t => { const i = t.indexOf(": "); return i > 0 ? `<tr><td><b>${esc(t.slice(0, i))}</b></td><td>${esc(t.slice(i + 2))}</td></tr>` : `<tr><td colspan="2">${esc(t)}</td></tr>`; }).join("");
}
function lessonKeyNumbers(rt) {
  const items = (rt.ids || []).map(knItem).filter(Boolean), under = (rt.under || []).map(knItem).filter(Boolean);
  if (!items.length) return "";
  const net = `<p class="note knnet">The source links need internet. The numbers on this page work offline.</p>`;
  if (rt.layout === "schedule") {
    const it = items[0], src = knSource((it.sourceIds || [])[0]), host = src && knHttps(src.url) ? new URL(src.url).hostname.replace(/^www\./, "") : "";
    return `<details class="item ldet knd"><summary><b>${esc(rt.title)}</b>${knAlberta(it)}</summary><div class="ltabwrap"><p class="knh"><b>${esc(it.label)}</b></p><table class="ltab kn"><thead><tr><th>Age</th><th>Vaccines</th></tr></thead><tbody>${knScheduleRows(it.value)}</tbody></table>${knMeta(it)}</div>${src && host ? `<p class="note">Schedules change. Check the current one on <a href="${esc(src.url)}" target="_blank" rel="noopener noreferrer">${esc(host)}</a>.</p>` : ""}${net}</details>`;
  }
  const badge = items.some(knAlberta) ? knAlberta(items.find(knAlberta)) : "";
  const plainNote = rt.note ? `<p class="note knx">${esc(rt.note)}</p>` : ""; // one plain line written in the lesson file, e.g. that exam rules may differ
  if (rt.layout === "list") return `<details class="item ldet knd"><summary><b>${esc(rt.title)}</b>${badge}</summary>${plainNote}${items.map(knBlock).join("")}${net}</details>`;
  if (rt.layout === "ranges") return `<details class="item ldet knd"><summary><b>${esc(rt.title)}</b>${badge}</summary>${plainNote}${items.map(it => `<div class="knb"><p class="knh"><b>${esc(it.label)}</b></p>${knRanges(it.value)}${knMeta(it)}</div>`).join("")}${net}</details>`;
  return `<details class="item ldet knd"><summary><b>${esc(rt.title)}</b>${items.some(knAlberta) ? knAlberta(items.find(knAlberta)) : ""}</summary><div class="ltabwrap"><table class="ltab kn"><thead><tr><th>What</th><th>Number</th></tr></thead><tbody>${items.map(it => `<tr><td><b>${esc(it.label)}</b></td><td>${esc(it.value)}${knMeta(it)}</td></tr>`).join("")}</tbody></table></div>${under.map(knBlock).join("")}${net}</details>`;
}
const lessonRefTable = rt => {
  if (rt.source === "keyNumbers") return lessonKeyNumbers(rt);
  const t = refTableRows(rt); return t && t.rows.length ? lessonTable({ title: rt.title, columns: t.cols, rows: t.rows }).replace("</table></div>", `</table></div><p class="note" style="margin:6px 0 0">Read from the reference data. Ranges differ a little between labs, books and countries.</p>`) : "";
};
const lessonRefTables = l => [].concat(l.refTable || []).map(lessonRefTable).join("");
const lessonBullets = kps => `<ul class="lkp">${kps.map(k => `<li>${fmt(k.text)}${k.regional ? regionalPill : ""}</li>`).join("")}</ul>`;
/* one collapsed section of a sectioned lesson */
const lessonSection = x => `<details class="item ldet lsec"><summary><b>${esc(x.title)}</b></summary><div class="lsecbody">${x.summary ? `<p class="lsum">${fmt(x.summary)}</p>` : ""}${lessonBullets(x.keyPoints)}${x.priorityRule ? `<div class="lprio"><b>What comes first?</b> ${fmt(x.priorityRule)}</div>` : ""}${x.trap ? `<div class="ltrap"><b>Common trap.</b> ${fmt(x.trap)}</div>` : ""}${x.compareTable ? lessonTable(x.compareTable) : ""}</div></details>`;
function lessonHtml(l) {
  const secs = l.sections || [];
  return `${lessonTop(l)}${reportBadge(l.id)}
    <p class="lsum">${fmt(l.summary)}</p>
    ${l.keyPoints ? `<h5 class="lh">Key points</h5>${lessonBullets(l.keyPoints)}${secs.map(lessonSection).join("")}` : `<h5 class="lh">${secs.length} short sections. Tap one to open it.</h5>${secs.map(lessonSection).join("")}`}
    ${l.priorityRule ? `<div class="lprio"><b>What comes first?</b> ${fmt(l.priorityRule)}</div>` : ""}
    ${l.mnemonic ? `<div class="lmn"><b>${esc(l.mnemonic.name)}</b> ${fmt(l.mnemonic.text)}</div>` : ""}
    ${(l.traps || []).length ? `<details class="item ldet"><summary><b>Common traps (${l.traps.length})</b></summary><ul class="lkp">${l.traps.map(t => `<li>${fmt(t)}</li>`).join("")}</ul></details>` : ""}
    ${l.compareTable ? lessonTable(l.compareTable) : ""}
    ${lessonRefTables(l)}
    <div class="ldrugs" data-lesson="${esc(l.id)}"></div>
    ${l.canadaNote ? `<div class="lcan"><span class="pill">regional</span> <b>Canada note.</b> ${fmt(l.canadaNote.text)}</div>` : ""}
    ${lessonEnd(l)}
    <div class="repbar"><button type="button" class="linkbtn" onclick="reportLesson('${esc(l.id)}')">⚑ ${isReported(l.id) ? "Report another problem" : "Report a problem with this lesson"}</button></div>`;
}

/* the report sheet replaces the topic sheet, so close the topic page first (it saves her note) */
const reportLesson = id => closeSheet(() => openReport("l", id));

/* ---------- the card at the top of a topic page ---------- */
let lessonOpenFor = null;
function lessonCard(tid) {
  if (!hasLesson(tid)) return "";
  return `<div class="lesson" id="tpLesson"><button type="button" class="lessonhead" id="lessonHead" aria-expanded="false" onclick="toggleLesson('${tid}')"><span class="lt">📖 Quick lesson<small id="lessonMeta"></small></span><span class="lgo" id="lessonGo"></span></button><div class="lessonbody" id="lessonBody" hidden></div></div>`;
}
function paintLessonHead(tid, open) {
  const head = $("lessonHead"); if (!head || sheetTopic !== tid) return;
  const l = lessonOf(tid), done = lessonRead(tid);
  $("lessonMeta").textContent = !l ? "" : !l.keyPoints && l.sections ? ` · ${l.sections.length} short sections` : ` · about ${lessonMinutes(l)} min`;
  $("lessonGo").textContent = open ? "Hide ▴" : done ? "Read ✓" : "Read ▾";
  $("lessonGo").className = "lgo" + (done ? " done" : "");
  head.setAttribute("aria-expanded", open ? "true" : "false");
}
function toggleLesson(tid, forceOpen) {
  const body = $("lessonBody"); if (!body || sheetTopic !== tid) return;
  if (!body.hidden && !forceOpen) { body.hidden = true; return paintLessonHead(tid, false); }
  body.hidden = false;
  const cid = lessonCatOf(tid), l = lessonOf(tid);
  if (l) return showLesson(tid, l);
  body.innerHTML = `<p class="note">Loading the lesson…</p>`;
  paintLessonHead(tid, true);
  loadLessons(cid, () => {
    if (sheetTopic !== tid || !$("lessonBody") || $("lessonBody").hidden) return;
    const ll = lessonOf(tid);
    if (ll) showLesson(tid, ll);
    else $("lessonBody").innerHTML = `<p class="note">Couldn't load this lesson. Check your internet connection, then tap “Hide” and “Read” to try again.</p>`;
  });
}
function showLesson(tid, l) {
  $("lessonBody").innerHTML = lessonHtml(l) + seeItSlot("lesson", l.id);
  fillLessonDrugs(l.id); // js/drugs.js
  if (!lessonRead(tid)) { S.lessons.read[tid] = dayKey(); markActive(); save(); }
  paintLessonHead(tid, true);
}
/* open the topic page with its lesson already showing ("Read the lesson" after a wrong answer, and from lists) */
function readLesson(tid) {
  if (!hasLesson(tid)) return;
  openTopic(tid, false, true);
}
/* called by openTopic: preload the file in the background so the lesson opens at once, and open the card if asked */
function lessonOnOpen(tid, autoOpen) {
  if (!hasLesson(tid)) return;
  paintLessonHead(tid, false);
  const cid = lessonCatOf(tid);
  if (autoOpen) toggleLesson(tid, true); else loadLessons(cid, () => paintLessonHead(tid, !$("lessonBody") || !$("lessonBody").hidden));
}

/* the button under a wrong answer */
const lessonButton = q => q && q.topic && hasLesson(q.topic) ? `<button type="button" class="btn ghost small lessonbtn" onclick="readLesson('${q.topic}')">📖 Read the lesson${lessonRead(q.topic) ? " again" : ""}</button>` : "";

/* ---------- Progress screen ---------- */
function renderLessonsCard() {
  const el = $("pLessons"); if (!el) return;
  const t = lessonTotals();
  if (!t.n) { el.innerHTML = ""; el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<h3>📖 Quick lessons</h3>` + barRow("Lessons read", pctOfN(t.read, t.n), `${t.read}/${t.n}`) +
    Object.keys(LESSON_FILES).map(cid => { const k = lessonCount(cid); return k ? `<div class="note" style="display:flex;justify-content:space-between;margin:2px 0"><span>${esc(CAT[cid].short)}</span><span>${k.read} of ${k.n} lessons</span></div>` : ""; }).join("") +
    `<p class="note" style="margin:6px 0 0">Open a topic in <a href="#learn/syllabus">Learn</a> to read its lesson. More categories are coming.</p>`;
}
