/* Practice drills (Practice > Drills): questions made fresh by the app (js/drillgen.js has the logic and the tests).
   Three drills: dosage calculations, blood gases (ABG), lab values. A drill session is an ordinary quiz (QZ.mode = "drills"), so answering goes through
   submitQ like every other question: My mistakes, spaced review, the weakness score and Report a problem all work without special cases.

   Saved in S (so Backup / Restore covers it): S.drills = {units, stats, kinds, keep}
     units  "si" (Canadian: mmol/L, g/L …) or "us" (conventional: mg/dL, g/dL …) for the lab drills
     stats  per drill group: {n, c, streak, best, last}: answered, right, right in a row now, best streak, last day
     kinds  per drill kind: {n, c}
     keep   question id -> the generated numbers of a question she missed or reported. A generated question is not stored, because its id (kind + seed)
            gives the same question again; "keep" only makes sure a missed or reported question stays exactly as she saw it, even after an app update. */

const DR = { cache: {}, pick: { dosage: "all" }, n: 10 };

/* A generated question by id (cached while the app is open). Used by qById / findQ so mistakes, review and reports can open it. */
function drillQ(id) {
  if (!Drills.isDrillId(id)) return null;
  return DR.cache[id] || (DR.cache[id] = Drills.fromId(id, S.drills.keep, { units: S.drills.units }));
}
const drillGroup = id => Drills.GROUPS.find(g => g.id === id);
const drillStat = gid => S.drills.stats[gid] || { n: 0, c: 0, streak: 0, best: 0, last: "" };

/* ---------- recording (called from submitQ for every drill question, in any mode) ---------- */
function drillRecord(q, ok) {
  const gid = q.drill.group, st = S.drills.stats[gid] || (S.drills.stats[gid] = { n: 0, c: 0, streak: 0, best: 0, last: "" });
  st.n++; if (ok) { st.c++; st.streak++; if (st.streak > st.best) st.best = st.streak; } else st.streak = 0;
  st.last = dayKey();
  const k = S.drills.kinds[q.drill.kind] || (S.drills.kinds[q.drill.kind] = { n: 0, c: 0 });
  k.n++; if (ok) k.c++;
  if (!ok) S.drills.keep[q.id] = q.drill.params;
  else if (S.drills.keep[q.id] && !S.review[q.id] && !isReported(q.id) && S.mistakes[q.id] && S.mistakes[q.id].fixed) delete S.drills.keep[q.id]; // fixed and retired: nothing more to hold on to
}

/* ---------- the Drills screen ---------- */
function renderDrills() {
  const el = $("drillList"); if (!el) return;
  const running = QZ && QZ.mode === "drills" && QZ.i < QZ.list.length;
  let h = `<div class="card"><p class="note" style="margin:0">Practice questions that the app makes up, with <b>different numbers every time</b>. The answer is worked out by the app, and after each question you see the worked solution. Doses and ranges are teaching numbers: always check the drug reference and your hospital's rules.</p></div>`;
  if (running) h += `<div class="card" style="border-color:var(--teal)"><b>A drill is in progress</b> (question ${QZ.i + 1} of ${QZ.list.length}).<div class="row" style="margin-top:8px"><button class="btn" onclick="drillContinue()">Continue ▶</button></div></div>`;
  h += Drills.GROUPS.map(g => {
    const st = drillStat(g.id), pct = st.n ? Math.round(st.c / st.n * 100) : 0;
    let ctl = "";
    if (g.id === "dosage") ctl = `<label class="field" style="margin:8px 0">Type of question <select id="drillKind" style="width:100%;margin-top:6px" onchange="DR.pick.dosage=this.value">${[["all", "A mix of all types"]].concat(g.kinds.map(k => [k, Drills.KIND_NAME[k]])).map(([v, l]) => `<option value="${v}" ${DR.pick.dosage === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
    if (g.id === "labs") ctl = `<div class="note" style="margin:8px 0 4px">Units</div><div class="chips" id="drillUnits">${unitChips()}</div>`;
    return `<div class="card drillcard"><h3 style="margin:0 0 4px">${esc(g.name)}</h3><p class="note" style="margin:0 0 6px">${esc(g.about)}</p>${ctl}
      <p class="drillstat">${st.n ? `Score <b>${st.c}/${st.n}</b> (${pct}%) · Streak <b>${st.streak}</b> · Best <b>${st.best}</b>` : "Not tried yet"}</p>
      <div class="row"><button class="btn" onclick="startDrill('${g.id}')">Start ${DR.n} questions ▶</button></div></div>`;
  }).join("");
  h += `<p class="note">Wrong answers go into <b>My mistakes</b> and come back for review after 1, 3, 7 and 14 days, and every answer counts toward the weakness score and My progress. Use <b>⚑ Report a problem</b> on any question: the generated numbers are saved with your report.</p>`;
  el.innerHTML = h;
}
const unitChips = () => [["si", "Canadian (SI)"], ["us", "US (conventional)"]].map(([v, l]) => `<button type="button" class="chip ${S.drills.units === v ? "on" : ""}" onclick="drillUnits('${v}')">${l}</button>`).join("");

function drillContinue() { $("quiz").hidden = false; pendingScroll = $("quiz"); go("practice", "drill"); }

function startDrill(gid, kind, n) {
  const g = drillGroup(gid); if (!g) return;
  kind = kind || (gid === "dosage" ? DR.pick.dosage : "all"); n = n || DR.n;
  const kinds = kind && kind !== "all" && g.kinds.includes(kind) ? [kind] : g.kinds, units = S.drills.units, list = [], used = new Set();
  let order = [];
  for (let i = 0; list.length < n && i < 400; i++) {
    if (!order.length) order = shuffle(kinds); // every type comes up before one repeats
    const k = order.pop();
    let q; try { q = Drills.make(k, Drills.newSeed(), { units }); } catch (e) { continue; }
    const sig = q.stem + "|" + (q.options || []).join("|");
    if (used.has(sig)) continue; // never the same question twice in one session
    used.add(sig); DR.cache[q.id] = q; list.push(q);
  }
  if (!list.length) return toast("Sorry, the drill could not start. Please try again.");
  runQuiz(list, { mode: "drills", drill: gid, cat: "", topic: "" });
}

/* shown above each question of a drill session */
function drillMetaHtml(q, z) {
  const g = drillGroup(q.drill.group), st = drillStat(g.id);
  let h = `<div class="qmeta"><span>${esc(g.name)} · question ${z.i + 1} of ${z.list.length} · Score ${z.score}</span><span><span class="qtype">${typeName(q)}</span> · Streak <b>${st.streak}</b></span></div>`;
  h += `<div class="note" style="margin:2px 0 4px"><b>${esc(Drills.KIND_NAME[q.drill.kind])}</b> · ${esc(TOPIC[q.topic].name)}</div>`;
  if (q.drill.group === "labs") h += `<div class="chips" id="drillUnits" style="margin:4px 0 6px">${unitChips()}</div>`;
  return h;
}

/* the lab drills: switch between Canadian (SI) and US units. Both come from one source value; the answer never changes. */
function drillUnits(u) {
  S.drills.units = u === "us" ? "us" : "si"; save();
  const z = QZ;
  if (z && z.mode === "drills") {
    for (let i = z.sub ? z.i + 1 : z.i; i < z.list.length; i++) { const q = z.list[i]; if (q.drill) { const nq = Drills.rebuild(q, { units: S.drills.units }); z.list[i] = nq; DR.cache[nq.id] = nq; } }
    drawQ();
  }
  const c = $("drillUnits"); if (c && !(z && z.mode === "drills")) c.innerHTML = unitChips();
  renderDrills();
}

/* the end of a drill session */
function finishDrill() {
  const z = QZ, g = drillGroup(z.drill), st = drillStat(g.id), p = Math.round(z.score / z.list.length * 100), missed = z.list.length - z.score;
  S.sessions.push({ d: dayKey(), q: z.list.length, c: z.score, cat: "Drills: " + g.name, cid: "drills" });
  save(); renderCats();
  $("quiz").innerHTML = `<div style="text-align:center;padding:10px"><div style="font-size:3rem">${p >= 80 ? "🌟" : p >= 60 ? "💪" : "📚"}</div><h2>${z.score} / ${z.list.length} (${p}%)</h2>
    <p class="note">${esc(g.name)} · all-time score ${st.c}/${st.n} · streak ${st.streak} · best ${st.best}</p>
    <p class="note">${missed ? `The ${missed} you missed are in <b>My mistakes</b> and will come back for review. Open each worked solution there and try again.` : "No mistakes. Well done!"}</p>
    <div class="row" style="justify-content:center"><button class="btn" onclick="startDrill('${g.id}')">Another ${DR.n}</button><button class="btn ghost" onclick="$('quiz').hidden=true;QZ=null;go('practice','drillhub')">Back to drills</button>${missed ? `<button class="btn ghost" onclick="go('practice','mistakes')">My mistakes</button>` : ""}</div></div>`;
}

/* the worked solution and the notes, shown after the answer (called by reviewHtml in js/qtypes.js) */
function workedHtml(q) {
  const lines = q.worked.filter((l, i) => !(q.type === "numeric" && i === q.worked.length - 1));
  return `<div class="worked"><b>Worked solution</b><ol>${lines.map(l => `<li>${esc(l)}</li>`).join("")}</ol></div>` +
    (q.notes || []).map(n => `<div class="worked drnote"><b>${esc(n.title)}</b><p>${esc(n.text)}</p><p class="note" style="margin:6px 0 0">Waiting for a clinical check.</p></div>`).join("");
}
