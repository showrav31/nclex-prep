/* The installable, offline-first app (PWA): service worker registration and updates, the offline download status, the "Install the app" card,
   the "You're offline" pill and persistent storage. sw.js has the caching rules.

   First visit: the page loads the small files first (js/app.js), the service worker installs in the background and keeps the app files, then
   this file asks for every data file once through the worker, which keeps them for offline use ("Downloading for offline use: X of Y").
   Updates: a new worker waits; a bar says "Update available, tap to refresh" and only shows when no quiz or mock exam is in progress.
   Nothing here ever blocks the app: if anything fails, the app simply works online. */

const OFF = { reg: null, dl: { done: 0, total: DATA_CRIT.length + DATA_LATER.length + Object.keys(LESSON_FILES).length + 2, state: "idle" }, viz: { done: 0, total: 0 }, prompt: null, updateReady: false, updating: false, persisted: null, quota: null, ver: "", lastCheck: 0 };
const DATA_PATHS = () => DATA_CRIT.concat(DATA_LATER, Object.values(LESSON_FILES), DRUG_FILE, "visuals").map(f => "data/" + f + ".json");
const isStandalone = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;

/* ---------- talking to the service worker ---------- */
function swAsk(msg, timeout = 4000) {
  return new Promise(res => {
    const w = navigator.serviceWorker && (navigator.serviceWorker.controller || (OFF.reg && OFF.reg.active));
    if (!w) return res(null);
    const ch = new MessageChannel(), t = setTimeout(() => res(null), timeout);
    ch.port1.onmessage = e => { clearTimeout(t); res(e.data); };
    w.postMessage(msg, [ch.port2]);
  });
}

/* ---------- registration, updates ---------- */
function offlineInit() {
  if (!("serviceWorker" in navigator)) { OFF.dl.state = "unsupported"; renderOffline(); return; }
  navigator.serviceWorker.register("./sw.js", { scope: "./" }).then(reg => {
    OFF.reg = reg;
    if (reg.waiting && navigator.serviceWorker.controller) { OFF.updateReady = true; renderUpdate(); }
    reg.addEventListener("updatefound", () => {
      const w = reg.installing; if (!w) return;
      w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) { OFF.updateReady = true; renderUpdate(); } });
    });
    navigator.serviceWorker.ready.then(offlineCache);
  }).catch(() => { OFF.dl.state = "unsupported"; renderOffline(); });
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (OFF.updating) location.reload(); });
  // a phone app can stay open for days: look for a new version when she comes back to it (at most every 30 minutes)
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && OFF.reg && Date.now() - OFF.lastCheck > 30 * 60000) { OFF.lastCheck = Date.now(); OFF.reg.update().catch(() => {}); }
    if (document.visibilityState === "visible") renderUpdate();
  });
  setInterval(renderUpdate, 5000); // shows the bar as soon as she is not in a quiz or exam
}
/* something she should not be interrupted in: a quiz question, a case study, a mock exam, an open sheet */
const busyNow = () => !!((QZ && QZ.list && QZ.i < QZ.list.length) || (S.mockRun && (MK.view === "exam" || MK.view === "break")) || sheetOpen);
function renderUpdate() {
  const el = $("updBar"); if (!el) return;
  el.hidden = !(OFF.updateReady && !busyNow() && !$("app").hidden);
}
function applyUpdate() {
  const w = OFF.reg && OFF.reg.waiting;
  if (!w) return location.reload();
  OFF.updating = true; w.postMessage({ type: "skip" });
  setTimeout(() => { if (OFF.updating) location.reload(); }, 4000); // the worker did not answer: reload anyway
}

/* ---------- keeping every data file for offline use ---------- */
/* One file at a time through the service worker (which keeps what it serves). A file that fails is tried again (a connection that has just come
   back can fail the first request); after 3 rounds the status says so, and it starts again when the phone is back online. */
async function offlineCache() {
  if (OFF.running) return;
  OFF.running = true;
  try {
    OFF.dl.state = "downloading"; renderOffline();
    // the page that was loaded before the worker existed is not controlled yet: wait for the worker to take over
    if (!navigator.serviceWorker.controller) await new Promise(r => { navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }); setTimeout(r, 4000); });
    let st = await swAsk({ type: "status" });
    if (!st) { OFF.dl.state = "unsupported"; return renderOffline(); }
    OFF.ver = st.version; OFF.dl.total = st.dataTotal; OFF.dl.done = st.dataHave; renderOffline();
    for (let round = 0; round < 3 && st.dataHave < st.dataTotal; round++) {
      if (round) await new Promise(r => setTimeout(r, round * 1500));
      const todo = DATA_PATHS(); // three at a time; each file is only revalidated if the page has already downloaded it
      await Promise.all([0, 1, 2].map(async () => {
        while (todo.length) { const p = todo.shift(); try { const r = await fetch(p); if (!r.ok) throw 0; await r.arrayBuffer(); } catch (e) { /* tried again in the next round */ } }
      }));
      st = await swAsk({ type: "status" }) || st; OFF.dl.done = st.dataHave; renderOffline();
    }
    OFF.dl.done = st.dataHave; OFF.dl.total = st.dataTotal;
    OFF.dl.state = st.dataHave === st.dataTotal && st.shellHave === st.shellTotal ? "ready" : "error";
    renderOffline();
    if (OFF.dl.state === "ready") { await keepViz(); swAsk({ type: "cleanup" }, 8000); } // older copies are no longer needed
  } finally { OFF.running = false; if (OFF.again) { OFF.again = false; if (OFF.dl.state !== "ready") setTimeout(offlineCache, 800); } }
}
/* last of all, the pictures of Learn > Visuals, one at a time so that they never get in the way; one that fails is fetched when she opens it */
async function keepViz() {
  let st = await swAsk({ type: "status" });
  if (!st || !st.vizFiles) return;
  OFF.viz = { done: st.vizHave, total: st.vizTotal }; renderOffline();
  if (st.vizHave < st.vizTotal) {
    for (const f of st.vizFiles) { try { const r = await fetch(f); if (r.ok) await r.arrayBuffer(); } catch (e) {} }
    st = await swAsk({ type: "status" }) || st;
    OFF.viz = { done: st.vizHave, total: st.vizTotal }; renderOffline();
  }
}
const vizLine = () => !OFF.viz.total ? "" : OFF.viz.done === OFF.viz.total ? "Visuals saved ✓" : `Saving the visuals: ${OFF.viz.done} of ${OFF.viz.total}`;
window.addEventListener("online", () => { updateOnline(); if (OFF.dl.state === "error" || OFF.running) { OFF.again = true; if (!OFF.running) { OFF.again = false; offlineCache(); } } });
window.addEventListener("offline", updateOnline);
function updateOnline() { const el = $("offlinePill"); if (el) el.hidden = navigator.onLine !== false; }

const offlineLine = () => ({
  idle: "Getting ready for offline use…",
  downloading: `Downloading for offline use: <b>${OFF.dl.done} of ${OFF.dl.total}</b>`,
  ready: "Ready for offline ✓ <span class=\"note\">(the whole app and every question are saved on this phone)</span>",
  error: "Couldn't finish saving for offline use. It will try again when you are online.",
  unsupported: "Offline use isn't available in this browser."
}[OFF.dl.state]);
function renderOffline() {
  const strip = $("hDl");
  if (strip) { const show = OFF.dl.state === "downloading" || OFF.dl.state === "error" || (OFF.dl.state === "ready" && OFF.justReady); strip.hidden = !show; strip.innerHTML = show ? `<span>${offlineLine()}</span>` : ""; }
  if (OFF.dl.state === "ready" && !OFF.shownReady) { OFF.shownReady = true; OFF.justReady = true; setTimeout(() => { OFF.justReady = false; renderOffline(); }, 6000); }
  const c = $("offlineCard");
  if (c) c.innerHTML = `<h3>📶 Offline and protection</h3>
    <p style="margin:0 0 6px">${offlineLine()}</p>
    ${vizLine() ? `<p class="note" style="margin:0 0 6px" id="vizSaved">${vizLine()}</p>` : ""}
    ${OFF.dl.state === "downloading" ? `<div class="bar" style="margin:4px 0 8px"><i style="width:${OFF.dl.total ? OFF.dl.done / OFF.dl.total * 100 : 0}%"></i></div>` : ""}
    <p style="margin:0 0 6px">${storageLine()}</p>
    <p class="note lastbk" style="margin:0"></p>${OFF.ver ? `<p class="note" style="margin:6px 0 0">App version ${esc(OFF.ver)}</p>` : ""}`;
  renderLastBackup();
}

/* ---------- persistent storage ---------- */
async function persistInit() {
  try {
    if (navigator.storage && navigator.storage.persisted) {
      OFF.persisted = await navigator.storage.persisted();
      if (!OFF.persisted && navigator.storage.persist) OFF.persisted = await navigator.storage.persist();
    }
    if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); OFF.quota = e; }
  } catch (e) { OFF.persisted = null; }
  renderOffline();
}
function storageLine() {
  if (OFF.persisted === true) return `🔒 Your data is protected from automatic cleanup.${OFF.quota && OFF.quota.usage ? ` <span class="note">(${Math.max(1, Math.round(OFF.quota.usage / 1048576))} MB used)</span>` : ""}`;
  if (OFF.persisted === false) return `⚠️ <b>Your data is not protected yet.</b> If the phone runs low on space, the browser may clear this app's saved progress. Install the app (below), and download a backup often.`;
  return `Your browser doesn't say whether your data is protected from cleanup. Download a backup now and then.`;
}

/* ---------- the "Install the app" card (Home until dismissed or installed, and More) ---------- */
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); OFF.prompt = e; renderInstall(); });
window.addEventListener("appinstalled", () => { OFF.prompt = null; OFF.installed = true; renderInstall(); });
function installSteps() {
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod/.test(ua)) return "In Safari, tap the <b>Share</b> button, then <b>Add to Home Screen</b>.";
  if (/Android/.test(ua)) return "In Chrome, tap the <b>menu (⋮)</b>, then <b>Add to Home screen</b> (or <b>Install app</b>).";
  return "In your browser's menu, choose <b>Install app</b> or <b>Add to Home screen</b>.";
}
function installBody(home) {
  return `<p class="note" style="margin-top:0">Put the app on your phone's home screen: it opens like any app, full screen, and works without internet.</p>
    ${OFF.prompt ? `<div class="row"><button class="btn" onclick="installApp()">Install the app</button>${home ? `<button class="btn ghost" onclick="installLater()">Not now</button>` : ""}</div>`
      : `<p style="margin:0 0 8px">${installSteps()}</p>${home ? `<button class="btn ghost small" onclick="installLater()">Got it</button>` : ""}`}`;
}
function renderInstall() {
  const done = isStandalone() || OFF.installed, h = $("hInstall"), m = $("mInstall");
  if (h) { h.hidden = done || S.prog.installDismiss; h.innerHTML = h.hidden ? "" : `<h3>📲 Install the app</h3>${installBody(true)}`; }
  if (m) m.innerHTML = `<h3>📲 Install the app</h3>${done ? `<p style="margin:0">✔ The app is installed on this phone.</p>` : installBody(false)}`;
}
async function installApp() {
  if (!OFF.prompt) return;
  OFF.prompt.prompt();
  try { const r = await OFF.prompt.userChoice; if (r && r.outcome === "accepted") OFF.installed = true; } catch (e) {}
  OFF.prompt = null; renderInstall();
}
function installLater() { S.prog.installDismiss = true; save(); renderInstall(); }

parsed.then(() => { offlineInit(); updateOnline(); persistInit(); }); // after every script has run (renderLastBackup is in settings.js)
