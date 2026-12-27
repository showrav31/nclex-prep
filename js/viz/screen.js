/* The Visuals screen (Learn > Visuals): the list, one visual in the bottom sheet (picture, labels, steps, "Quiz me", parts list, report a
   problem, related lessons and topics) and the "See it" links. Loaded only when she opens it (loadViz() in js/app.js).

   The words (titles, parts, steps, quiz) are in data/visuals.json. The picture of the visual "vz-<name>" is drawn by js/viz/<name>.js, which
   calls VIZ.add(its id, module), where module.scene(state) returns a 3D scene for js/viz/engine.js, or module.svg(state) returns a flat drawing.
   state = {view, step (the step object or null), n (its number, -1 = none), hl (Set), sel, quiz, reduced}. module.below(state) may add
   something under the picture. Nothing is saved, except her problem reports (S.reports, kind "visual"). */
(function () {
"use strict";
const VIZ = window.VIZ = window.VIZ || {};
const mods = {};
VIZ.add = (id, mod) => { mods[id] = mod; };

const VZ = { state: "", list: [], groups: [], byId: {}, waiting: [], cur: null };
const reducedMotion = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

/* the stylesheet and the word file, once; cb runs when they are ready (or have failed: check VZ.state) */
function load(cb) {
  if (VZ.state === "ready") return cb && cb();
  if (cb) VZ.waiting.push(cb);
  if (VZ.state === "loading") return;
  VZ.state = "loading";
  const css = new Promise(res => {
    if (document.getElementById("vzCss")) return res();
    const l = document.createElement("link");
    l.id = "vzCss"; l.rel = "stylesheet"; l.href = "css/visuals.css";
    l.onload = res; l.onerror = () => { l.remove(); res(); };
    document.head.appendChild(l);
  });
  Promise.all([getJson("visuals"), css]).then(([j]) => {
    VZ.list = j.visuals || []; VZ.groups = j.groups || []; VZ.byId = {};
    VZ.list.forEach(v => { VZ.byId[v.id] = v; });
    VZ.state = "ready";
  }, () => { VZ.state = "error"; }).then(() => { const w = VZ.waiting; VZ.waiting = []; w.forEach(f => f()); });
}
const scripts = {};
const script = src => scripts[src] || (scripts[src] = loadScript(src).catch(e => { delete scripts[src]; throw e; }));
const moduleFile = id => "js/viz/" + id.slice(3) + ".js";
const loadModule = v => script(v.kind === "3d" ? "js/viz/engine.js" : "js/viz/flat.js").then(() => script(moduleFile(v.id))).then(() => { if (!mods[v.id]) throw new Error(v.id); });

/* ---------- the list: search, group chips, a small icon for each kind ---------- */
const VF = { q: "", group: "" };
const KIND_LABEL = { "3d": "3D model", diagram: "Diagram", animation: "Animation" }, KIND_ICON = { "3d": "🧊", diagram: "🗺️", animation: "🎞️" };
function renderList() {
  const el = document.getElementById("vizList"); if (!el) return;
  const box = document.getElementById("vizSearch"), chips = document.getElementById("vizGroups");
  box.oninput = () => { VF.q = box.value; if (VZ.state === "ready") paintList(); };
  VF.q = box.value;
  if (VZ.state !== "ready") {
    el.innerHTML = `<p class="note">${VZ.state === "error" ? "Couldn't load the visuals. Check your internet connection and tap Visuals again." : "Loading the visuals…"}</p>`;
    chips.innerHTML = "";
    if (VZ.state !== "loading") load(renderList);
    return;
  }
  chips.innerHTML = [["", "All"]].concat(VZ.groups.map(g => [g.id, g.name])).map(([id, name]) => `<button type="button" class="chip ${VF.group === id ? "on" : ""}" aria-pressed="${VF.group === id}" data-g="${id}">${esc(name)}</button>`).join("");
  chips.querySelectorAll("button").forEach(b => b.onclick = () => { VF.group = b.dataset.g; renderList(); });
  paintList();
}
const searchText = v => v.searchText || (v.searchText = [v.title, v.summary, KIND_LABEL[v.kind]].concat(v.parts.map(p => p.label), (v.views || []).map(x => x.label), v.topicIds.map(t => TOPIC[t] ? TOPIC[t].name : "")).join(" ").toLowerCase());
function paintList() {
  const el = document.getElementById("vizList"); if (!el) return;
  const words = VF.q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = VZ.list.filter(v => (!VF.group || v.group === VF.group) && words.every(w => searchText(v).includes(w)));
  el.innerHTML = `<p class="note" style="margin:0" id="vizCount">${found.length} visual${found.length === 1 ? "" : "s"}</p>` + (VZ.groups.map(g => {
    const list = found.filter(v => v.group === g.id);
    return list.length ? `<h4 class="sub-h">${esc(g.name)}</h4>${list.map(row).join("")}` : "";
  }).join("") || `<p class="note">Nothing matches. Try a shorter word, or choose “All”.</p>`);
}
const row = v => `<button type="button" class="vzrow" data-id="${v.id}" onclick="openVisual('${v.id}')"><span class="vzicon" aria-hidden="true">${KIND_ICON[v.kind]}</span><span><b>${esc(v.title)}</b>${isReported(v.id) ? ` <span class="pill kn kn-ask">⚑ reported</span>` : ""}<small>${esc(KIND_LABEL[v.kind])} · ${esc(v.summary)}</small></span></button>`;

/* the Home card "Try a visual": any one, but not the same twice in a row */
let lastPick = "";
function openRandom() {
  load(() => {
    const list = VZ.list.filter(v => v.id !== lastPick);
    if (!list.length) return toast("Couldn't load the visuals. Check your internet connection and try again.");
    lastPick = list[Math.floor(Math.random() * list.length)].id;
    openVisual(lastPick);
  });
}

/* ---------- one visual ---------- */
/* the view chips: from the word file, unless the drawing makes them itself (names read from data/reference.json) */
const viewsOf = v => (mods[v.id] && mods[v.id].views ? mods[v.id].views() : v.views) || [];
const stepsIn = c => (c.v.steps || []).filter(s => !s.view || s.view === c.view);
const partsIn = c => c.v.parts.filter(p => !p.views || p.views.includes(c.view));
const partOf = (v, id) => v.parts.find(p => p.id === id);
const stateOf = c => {
  const step = c.n >= 0 ? stepsIn(c)[c.n] : null;
  return { view: c.view, viewData: viewsOf(c.v).find(x => x.id === c.view), step, n: c.n, hl: new Set(step && !c.quiz ? step.highlight : []), sel: c.sel, quiz: !!c.quiz, reduced: c.reduced, labels: c.labels && !c.quiz };
};
const lookOf = c => {
  const s = stateOf(c);
  return { names: Object.fromEntries(partsIn(c).map(p => [p.id, p.label])), colors: Object.fromEntries(c.v.parts.map(p => [p.id, p.color])), hl: s.hl, sel: s.sel, labels: s.labels };
};

function openVisual(id, opts = {}) {
  closeSheet(() => load(() => {
    const v = VZ.byId[id];
    if (!v) return toast("Couldn't load that visual. Check your internet connection and try again.");
    if (VZ.cur && VZ.cur.engine) VZ.cur.engine.destroy();
    const c = { v, view: opts.view || (viewsOf(v)[0] || {}).id || "", n: -1, sel: null, labels: true, quiz: null, reduced: reducedMotion(), engine: null, ready: false };
    VZ.cur = c;
    openSheet(sheetHead(esc(v.title)) + shell(v), () => { if (c.engine) c.engine.destroy(); c.engine = null; if (c.stop) c.stop(); if (VZ.cur === c) VZ.cur = null; });
    loadModule(v).then(() => {
      if (VZ.cur !== c) return;
      const views = viewsOf(v);
      if (views.length && !views.some(x => x.id === c.view)) c.view = views[0].id;
      c.ready = true; mount(c);
    }, () => {
      if (VZ.cur !== c) return;
      document.getElementById("vzStage").innerHTML = `<p class="note vzwait">Couldn't load this picture. Check your internet connection, close this and try again. The parts are listed below.</p>`;
    });
    paint(c, true);
  }));
}
function shell(v) {
  const lessons = (v.lessonIds || []).map(l => l.slice(4)).filter(t => TOPIC[t] && hasLesson(t));
  const topics = (v.topicIds || []).filter(t => TOPIC[t]);
  return `<div class="vz" id="vz" data-id="${v.id}">
    <p class="vzsum">${esc(v.summary)}</p>${reviewedOk(v) ? `<div class="revok">Reviewed ✓</div>` : `<div class="qreview">⚠️ Waiting for a clinical check. Treat this picture with care.</div>`}${reportBadge(v.id)}
    <div class="chips vzviews" id="vzViews"></div>
    <div id="vzQuiz"></div>
    <div class="vzstage" id="vzStage"><p class="note vzwait">Loading the picture…</p></div>
    <div class="vzbar" id="vzBar"></div>
    <div id="vzBelow"></div>
    <div class="vzstep" id="vzStep"></div>
    <div class="vzinfo" id="vzInfo" aria-live="polite"></div>
    <div id="vzQuizStart"></div>
    <div id="vzOrder"></div>
    <div id="vzParts"></div>
    <div id="vzRef"></div>
    ${lessons.length ? `<h4 class="sub-h">Related lessons</h4>${lessons.map(t => `<button type="button" class="btn ghost small vzlink" onclick="readLesson('${t}')">📖 ${esc(TOPIC[t].name)}</button>`).join("")}` : ""}
    ${topics.length ? `<h4 class="sub-h">Related topics</h4>${topics.map(t => `<button type="button" class="btn ghost small vzlink" onclick="closeSheet(() => openTopic('${t}'))">${esc(TOPIC[t].name)}</button>`).join("")}` : ""}
    ${reportBar("v", v.id)}</div>`;
}

/* put the picture on the page: a canvas for 3D (an SVG picture if canvas is not available), an SVG for flat drawings */
function mount(c) {
  const stage = document.getElementById("vzStage"), mod = mods[c.v.id];
  if (!stage) return;
  stage.innerHTML = "";
  if (mod.scene) {
    const canvas = document.createElement("canvas");
    canvas.className = "vzcanvas"; canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", c.v.title + ". " + c.v.summary + " The parts are listed below.");
    stage.appendChild(canvas);
    c.engine = VIZ.engine.view(canvas, { reduced: c.reduced, onTap: p => tap(c, p) });
    if (!c.engine) { canvas.remove(); stage.classList.add("vzfallback"); }
  } else stage.classList.add("vzflatstage");
  if (!c.engine) stage.onclick = e => { const g = e.target.closest("[data-part]"); if (g && g.dataset.part && !e.target.closest("button")) tap(c, g.dataset.part); };
  draw(c, false);
  paint(c, true);
}
/* draw the picture for the current state. keepCam: keep the way she has turned it */
function draw(c, keepCam) {
  if (!c.ready) return;
  const mod = mods[c.v.id], s = stateOf(c), stage = document.getElementById("vzStage");
  if (mod.scene) {
    const scene = mod.scene(s);
    if (c.engine) c.engine.set(scene, lookOf(c), keepCam);
    else stage.innerHTML = VIZ.engine.svg(scene, lookOf(c));
  } else if (VIZ.flat) {
    c.stop = VIZ.flat.show(stage, mod, s, lookOf(c), c.stop);
    const pic = stage.querySelector("svg");
    if (pic) { pic.setAttribute("role", "img"); pic.setAttribute("aria-label", c.v.title + ". " + c.v.summary + " The parts are listed below."); }
  }
  const ref = document.getElementById("vzRef"), rt = (s.viewData && s.viewData.refTable) || c.v.refTable;
  if (ref && ref.dataset.view !== "v" + c.view) { ref.dataset.view = "v" + c.view; ref.innerHTML = rt ? lessonRefTables({ refTable: rt }) : ""; } // kept while stepping, so an open table stays open
  const below = document.getElementById("vzBelow");
  if (below) below.innerHTML = mod.below ? mod.below(s) : "";
}

/* everything around the picture */
function paint(c, all) {
  const $v = id => document.getElementById(id);
  if (!$v("vz") || VZ.cur !== c) return;
  const views = viewsOf(c.v), steps = stepsIn(c), step = c.n >= 0 ? steps[c.n] : null, part = c.sel && partOf(c.v, c.sel);
  if (all) {
    $v("vzViews").innerHTML = views.length > 1 ? views.map(x => `<button type="button" class="chip ${x.id === c.view ? "on" : ""}" aria-pressed="${x.id === c.view}" data-view="${x.id}">${esc(x.label)}</button>`).join("") : "";
    $v("vzViews").querySelectorAll("button").forEach(b => b.onclick = () => setView(c, b.dataset.view));
  }
  $v("vzBar").innerHTML = `<button type="button" class="chip" id="vzLabels" aria-pressed="${c.labels}" ${c.quiz ? "disabled" : ""}>${c.labels ? "Hide labels" : "Show labels"}</button>` +
    (c.engine ? `<button type="button" class="chip" id="vzOut" aria-label="Zoom out">−</button><button type="button" class="chip" id="vzIn" aria-label="Zoom in">+</button><button type="button" class="chip" id="vzReset">Reset view</button>` : "");
  $v("vzLabels").onclick = () => { c.labels = !c.labels; redraw(c); paint(c); };
  if (c.engine) { $v("vzOut").onclick = () => c.engine.zoom(0.83); $v("vzIn").onclick = () => c.engine.zoom(1.2); $v("vzReset").onclick = () => c.engine.reset(); }
  $v("vzStep").innerHTML = !steps.length || c.quiz ? "" : `<div class="vzsteptext" aria-live="polite">${step ? `<span class="note">Step ${c.n + 1} of ${steps.length}</span><b>${esc(step.title)}</b><p>${esc(step.text)}</p>` : `<span class="note">${steps.length} steps. Press Next to start.</span>`}</div>
    <div class="vzstepnav"><button type="button" class="btn ghost" id="vzPrev" ${c.n < 0 ? "disabled" : ""}>◀ Previous</button><button type="button" class="btn" id="vzNext" ${c.n >= steps.length - 1 ? "disabled" : ""}>Next ▶</button></div>`;
  if ($v("vzPrev")) { $v("vzPrev").onclick = () => setStep(c, c.n - 1); $v("vzNext").onclick = () => setStep(c, c.n + 1); }
  $v("vzInfo").innerHTML = c.quiz ? "" : part ? `<b>${esc(part.label)}</b><p>${esc(part.why)}</p>` : `<p class="note">${c.engine ? "Drag to turn. Pinch or use + and − to zoom. Tap a part to learn why it matters." : "Tap a part to learn why it matters."}</p>`;
  paintQuiz(c);
  paintOrder(c);
  $v("vzParts").innerHTML = c.quiz ? "" : `<details class="item vzparts"><summary><b>All parts (${partsIn(c).length})</b></summary><ul>${partsIn(c).map(p => `<li><button type="button" class="vzpart ${p.id === c.sel ? "on" : ""}" data-p="${p.id}"><b>${esc(p.label)}</b><span>${esc(p.why)}</span></button></li>`).join("")}</ul></details>` +
    (steps.length ? `<details class="item vzparts"><summary><b>All steps in words</b></summary><ol>${steps.map(s => `<li><b>${esc(s.title)}</b><br>${esc(s.text)}</li>`).join("")}</ol></details>` : "");
  const open = c.partsOpen, d = $v("vzParts").querySelector("details");
  if (d) { d.open = !!open; d.ontoggle = () => { c.partsOpen = d.open; }; }
  $v("vzParts").querySelectorAll(".vzpart").forEach(b => b.onclick = () => tap(c, b.dataset.p));
}
function redraw(c) {
  if (c.engine) c.engine.look(lookOf(c));
  else draw(c, true);
}
function setView(c, view) { c.view = view; c.n = -1; c.sel = null; draw(c, false); paint(c, true); }
function setStep(c, n) {
  const steps = stepsIn(c);
  c.n = Math.max(-1, Math.min(steps.length - 1, n)); c.sel = null;
  draw(c, !(c.n >= 0 && steps[c.n].turn));       // a step may turn the model to show its part
  paint(c);
}

/* ---------- tapping and "Quiz me" (the score is only shown on screen, never saved) ---------- */
function tap(c, id) {
  const p = partOf(c.v, id); if (!p) return;
  const q = c.quiz;
  if (q) {
    if (q.done || q.i >= q.list.length) return;
    const want = q.list[q.i].partId;
    q.done = true;
    q.last = id === want ? "right" : "wrong";
    if (id === want) q.score++;
    c.sel = want;
    redraw(c); paint(c); showQuiz();
    return;
  }
  c.sel = c.sel === id ? null : id;
  redraw(c); paint(c);
}
const showQuiz = () => { const el = document.getElementById("vzQuiz"); if (el) el.scrollIntoView({ block: "start" }); };
const quizList = c => (c.v.quiz || []).filter(q => partOf(c.v, q.partId));
function startQuiz(c) {
  const list = c.v.quizOrdered ? quizList(c) // "what comes next" keeps its order
    : quizList(c).map(q => [Math.random(), q]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  c.quiz = { list, i: 0, score: 0, done: false, last: "" };
  askQuiz(c);
  showQuiz();
}
function askQuiz(c) {
  const q = c.quiz; q.done = false; q.last = ""; c.sel = null; c.n = -1;
  const item = q.list[q.i];
  const want = item && (item.view || (partOf(c.v, item.partId).views || [])[0]);
  const moveTo = want && want !== c.view && !(partOf(c.v, item.partId).views || []).includes(c.view) ? want : item && item.view && item.view !== c.view ? item.view : "";
  if (moveTo) c.view = moveTo;
  draw(c, !moveTo); paint(c, true);
}
function paintQuiz(c) {
  const el = document.getElementById("vzQuiz"), start = document.getElementById("vzQuizStart"), q = c.quiz; if (!el || !start) return;
  document.getElementById("vz").classList.toggle("quizzing", !!q);       // the question sits above the picture, so both are in view
  start.innerHTML = !q && quizList(c).length && c.ready ? `<button type="button" class="btn block ghost" id="vzStart">❓ Quiz me</button>` : "";
  if (!q) {
    el.innerHTML = "";
    const b = document.getElementById("vzStart"); if (b) b.onclick = () => startQuiz(c);
    return;
  }
  const item = q.list[q.i];
  if (!item) {
    el.innerHTML = `<div class="vzquiz"><p><b>You found ${q.score} of ${q.list.length}.</b></p><p class="note">This score is not saved.</p><div class="row"><button type="button" class="btn" id="vzAgain">Try again</button><button type="button" class="btn ghost" id="vzEnd">Finish</button></div></div>`;
  } else {
    el.innerHTML = `<div class="vzquiz"><span class="note">Question ${q.i + 1} of ${q.list.length} · score ${q.score}</span><p><b>${esc(item.prompt)}</b></p>
      ${q.done ? `<p class="vzres ${q.last}" role="status">${q.last === "right" ? "✔ Correct" : "✘ Not that one"}: ${esc(partOf(c.v, item.partId).label)}</p><p>${esc(partOf(c.v, item.partId).why)}</p><button type="button" class="btn block" id="vzNextQ">${q.i + 1 < q.list.length ? "Next question ▶" : "See my score ▶"}</button>` : `<p class="note">Tap it on the picture. Turn it if you need to.</p>`}
      <button type="button" class="linkbtn vzstop" id="vzEnd">Stop the quiz</button></div>`;
  }
  const on = (id, f) => { const b = document.getElementById(id); if (b) b.onclick = f; };
  on("vzNextQ", () => { q.i++; if (q.i < q.list.length) askQuiz(c); else { c.sel = null; redraw(c); paint(c); } showQuiz(); });
  on("vzAgain", () => startQuiz(c));
  on("vzEnd", () => { c.quiz = null; c.sel = null; draw(c, true); paint(c, true); });
}

/* ---------- "Put it in order": the same tap-in-order look as the ordering questions, but nothing is saved ---------- */
function startOrder(c, i) {
  const n = c.v.order[i].items.length;
  let mix;
  do { mix = [...Array(n).keys()].map(k => [Math.random(), k]).sort((a, b) => a[0] - b[0]).map(x => x[1]); } while (mix.every((k, pos) => k === pos));
  c.order = { i, mix, picked: [], checked: false };
  paintOrder(c);
  const el = document.getElementById("vzOrder"); if (el) el.scrollIntoView({ block: "start" });
}
function paintOrder(c) {
  const el = document.getElementById("vzOrder"); if (!el) return;
  const all = c.v.order || [], o = c.order;
  if (c.quiz) { el.innerHTML = ""; return; }
  if (!o) {
    el.innerHTML = all.map((x, i) => `<button type="button" class="btn block ghost vzordstart" data-i="${i}">↕ Put in order: ${esc(x.title)}</button>`).join("");
    el.querySelectorAll("button").forEach(b => b.onclick = () => startOrder(c, +b.dataset.i));
    return;
  }
  const x = all[o.i], right = pos => x.items[o.picked[pos]].text === x.items[pos].text; // two equal steps may swap
  const left = o.mix.filter(k => !o.picked.includes(k));
  let h = `<div class="vzquiz"><p><b>${esc(x.title)}</b></p>`;
  h += o.picked.length ? `<ol class="ord">${o.picked.map((k, pos) => `<li class="${o.checked ? (right(pos) ? "right" : "wrong") : ""}">${esc(x.items[k].text)}</li>`).join("")}</ol>` : `<p class="note">Tap the steps in the order you would do them.</p>`;
  if (!o.checked) {
    h += left.map(k => `<button type="button" class="opt vzordopt" data-k="${k}"><span class="k">＋</span><span>${esc(x.items[k].text)}</span></button>`).join("");
    h += `<div class="row">${left.length ? "" : `<button type="button" class="btn" id="vzCheck">Check</button>`}${o.picked.length ? `<button type="button" class="chip" id="vzUndo">↺ Start over</button>` : ""}</div>`;
  } else {
    const got = o.picked.filter((_, pos) => right(pos)).length;
    h += `<p class="vzres ${got === x.items.length ? "right" : "wrong"}" role="status">${got} of ${x.items.length} in the right place. Not saved.</p><h4 class="sub-h">The right order, and why</h4><ol>${x.items.map(it => `<li><b>${esc(it.text)}</b><br>${esc(it.why)}</li>`).join("")}</ol><button type="button" class="btn ghost" id="vzAgainOrder">Try again</button>`;
  }
  el.innerHTML = h + `<button type="button" class="linkbtn vzstop" id="vzEndOrder">Close</button></div>`;
  const on = (id, f) => { const b = document.getElementById(id); if (b) b.onclick = f; };
  el.querySelectorAll(".vzordopt").forEach(b => b.onclick = () => { o.picked.push(+b.dataset.k); paintOrder(c); });
  on("vzCheck", () => { o.checked = true; paintOrder(c); });
  on("vzUndo", () => { o.picked = []; paintOrder(c); });
  on("vzAgainOrder", () => startOrder(c, o.i));
  on("vzEndOrder", () => { c.order = null; paintOrder(c); });
}

/* ---------- "See it" links (topic page, lesson, wrong answer) ---------- */
const forTopic = tid => VZ.list.filter(v => (v.topicIds || []).includes(tid));
const forLesson = lid => VZ.list.filter(v => (v.lessonIds || []).includes(lid));
function fillSlots() {
  load(() => {
    document.querySelectorAll(".seeit").forEach(el => {
      if (el.dataset.done) return;
      el.dataset.done = "1";
      const list = el.dataset.lesson ? forLesson(el.dataset.lesson) : forTopic(el.dataset.topic);
      el.innerHTML = list.slice(0, +el.dataset.max || list.length).map(v => `<button type="button" class="btn ghost small seeitbtn" onclick="openVisual('${v.id}')">👁 See it: ${esc(v.title)}</button>`).join("");
    });
  });
}

Object.assign(VIZ, { load, renderList, openRandom, fillSlots, forTopic, forLesson, data: VZ, modules: mods, current: () => VZ.cur });
window.openVisual = openVisual;
window.vizById = id => VZ.byId[id] || null;
window.vizGroupName = id => (VZ.groups.find(g => g.id === id) || {}).name || "";
})();
