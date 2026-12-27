/* Offline support (PWA). Paths are relative: the site lives under /nclex-prep/.

   THREE caches, so that a small code update never makes her download the question banks again:
     nclex-shell-<VERSION>  the app: index.html, manifest, icons, css, js. Downloaded with the install of this worker (all-or-nothing, a
                            half-downloaded update never replaces a working copy). BUMP VERSION whenever any app file changes.
     nclex-data-<DATA_VERSION>  every data/*.json file. Filled by the page in the background after the first screen is shown (js/offline.js),
                            so the first visit stays fast on slow internet. BUMP DATA_VERSION whenever any data file changes
                            (tests/check-data.js checks the hashes below; `node tests/stamp-sw.js` bumps the versions and updates the hashes).
     nclex-viz-<VIZ_VERSION>  the pictures of Learn > Visuals (js/viz/*.js and css/visuals.css). Not part of the install and not needed for the
                            first screen: the page saves them after every data file, and a picture she opens before that is kept as it arrives.
   A new worker waits until she taps "Update available" (the page never reloads under a quiz or mock exam). Old caches are removed once the
   new data is complete. While a new data version is still downloading, the old copy keeps answering, so offline use never breaks. */
const VERSION = "v37";
const DATA_VERSION = "d29";
const VIZ_VERSION = "z6";
const SHELL_HASH = "7543dc34114442c3"; // hash of the app files in SHELL (tests/stamp-sw.js keeps VERSION and this line in step)
const DATA_HASH = "ac164b12c28dcec4";  // hash of the data files in DATA (the same for DATA_VERSION)
const VIZ_HASH = "74fa1b943a14d0db";  // hash of the files in VIZ (the same for VIZ_VERSION)
const SHELL_CACHE = "nclex-shell-" + VERSION;
const DATA_CACHE = "nclex-data-" + DATA_VERSION;
const VIZ_CACHE = "nclex-viz-" + VIZ_VERSION;
const SHELL = [
  "./",
  "index.html",
  "manifest.json",
  "css/style.css",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png",
  "js/adapt.js",
  "js/drillgen.js",
  "js/store.js",
  "js/app.js",
  "js/offline.js",
  "js/syllabus.js",
  "js/qtypes.js",
  "js/cases.js",
  "js/mockengine.js",
  "js/mock.js",
  "js/progress.js",
  "js/reports.js",
  "js/lessons.js",
  "js/drugs.js",
  "js/drills.js",
  "js/ecg.js",
  "js/flashcards.js",
  "js/notes.js",
  "js/mistakes.js",
  "js/timer.js",
  "js/badges.js",
  "js/settings.js"
];
const DATA = [
  "data/syllabus.json",
  "data/plan.json",
  "data/canada.json",
  "data/reference.json",
  "data/exam-guide.json",
  "data/questions.json",
  "data/questions/management-of-care.json",
  "data/questions/pharmacological-parenteral.json",
  "data/questions/physiological-adaptation.json",
  "data/questions/safety-infection-control.json",
  "data/questions/reduction-risk-potential.json",
  "data/questions/health-promotion.json",
  "data/questions/psychosocial-integrity.json",
  "data/questions/basic-care-comfort.json",
  "data/casestudies.json",
  "data/lessons/management-of-care.json",
  "data/lessons/pharmacological-parenteral.json",
  "data/lessons/physiological-adaptation.json",
  "data/lessons/safety-infection-control.json",
  "data/lessons/reduction-risk-potential.json",
  "data/lessons/basic-care-comfort.json", "data/lessons/psychosocial-integrity.json", "data/lessons/health-promotion.json",
  "data/drug-classes.json",
  "data/visuals.json"
];
const VIZ = [
  "css/visuals.css",
  "js/viz/screen.js",
  "js/viz/engine.js",
  "js/viz/heart.js",
  "js/viz/lungs.js",
  "js/viz/listen.js",
  "js/viz/injections.js",
  "js/viz/lines.js",
  "js/viz/birth.js", "js/viz/flat.js", "js/viz/acidbase.js", "js/viz/electrolytes.js", "js/viz/fluids.js", "js/viz/kidney.js", "js/viz/glucose.js", "js/viz/stroke.js", "js/viz/pressure.js", "js/viz/cycle.js",
  "js/viz/isolation.js", "js/viz/sterile.js", "js/viz/cpr.js", "js/viz/positions.js", "js/viz/abdomen.js", "js/viz/tubes.js", "js/viz/maps.js", "js/viz/meds.js", "js/viz/burns.js", "js/viz/talk.js"
];
const BASE = new URL("./", self.location).pathname; // e.g. /nclex-prep/
const rel = url => url.pathname.startsWith(BASE) ? url.pathname.slice(BASE.length) : null;
const isData = r => r !== null && r.startsWith("data/");
const isViz = r => r !== null && VIZ.includes(r);

self.addEventListener("install", e => {
  // "no-cache" = revalidate with the server: a file the page has just downloaded is not downloaded twice, and an update still gets the new file
  e.waitUntil(caches.open(SHELL_CACHE).then(c => c.addAll(SHELL.map(f => new Request(f, { cache: "no-cache" })))));
  // no skipWaiting here: the page asks for it when she taps "Update available"
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("nclex-shell-") && k !== SHELL_CACHE).map(k => caches.delete(k)))) // the new shell is complete
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url), r = url.origin === location.origin ? rel(url) : null;

  if (r !== null) {
    e.respondWith(isData(r) ? keptResponse(DATA_CACHE, req) : isViz(r) ? keptResponse(VIZ_CACHE, req) : shellResponse(req));
    return;
  }
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    // fonts: keep a copy once downloaded; the app falls back to system fonts if missing
    e.respondWith(caches.open("nclex-fonts").then(c => c.match(req).then(hit => hit ||
      fetch(req).then(res => { if (res.ok || res.type === "opaque") c.put(req, res.clone()); return res; }))));
  }
});

/* app files: cache first (fast on slow internet), network as a fallback */
function shellResponse(req) {
  return caches.open(SHELL_CACHE).then(c => c.match(req, { ignoreSearch: true })).then(hit => hit ||
    fetch(req).catch(() => req.mode === "navigate" ? caches.open(SHELL_CACHE).then(c => c.match("index.html")) : Response.error()));
}
/* data files and visuals: this version's cache first; otherwise the network (and keep it); with no network, any older copy still works */
function keptResponse(name, req) {
  return caches.open(name).then(c => c.match(req, { ignoreSearch: true }).then(hit => hit ||
    fetch(req, { cache: "no-cache" }).then(res => { if (res.ok) c.put(req.url, res.clone()); return res; })
      .catch(() => caches.match(req, { ignoreSearch: true }).then(old => old || Response.error()))));
}

/* the page's messages */
async function keptHave(name, list) {
  const c = await caches.open(name), keys = await c.keys(), have = new Set(keys.map(k => rel(new URL(k.url))));
  return list.filter(f => have.has(f));
}
const dataHave = () => keptHave(DATA_CACHE, DATA);
async function shellHave() {
  const c = await caches.open(SHELL_CACHE), keys = await c.keys(), have = new Set(keys.map(k => rel(new URL(k.url))));
  return SHELL.filter(f => f === "./" ? have.has("") : have.has(f));
}
self.addEventListener("message", e => {
  const d = e.data || {}, port = e.ports && e.ports[0], reply = m => port ? port.postMessage(m) : e.source && e.source.postMessage(m);
  if (d.type === "skip") { self.skipWaiting(); return; }
  if (d.type === "status") {
    e.waitUntil(Promise.all([dataHave(), shellHave(), keptHave(VIZ_CACHE, VIZ)]).then(([dh, sh, vh]) => reply({ version: VERSION, dataVersion: DATA_VERSION, shellHave: sh.length, shellTotal: SHELL.length, dataHave: dh.length, dataTotal: DATA.length, dataFiles: DATA, vizHave: vh.length, vizTotal: VIZ.length, vizFiles: VIZ })));
  }
  if (d.type === "cleanup") { // once the current data is complete, drop the older data caches (and the single cache of the very first version)
    e.waitUntil(dataHave().then(async dh => {
      let removed = 0;
      if (dh.length === DATA.length) {
        const keys = await caches.keys();
        await Promise.all(keys.filter(k => (k.startsWith("nclex-data-") && k !== DATA_CACHE) || /^nclex-v\d+$/.test(k)).map(k => { removed++; return caches.delete(k); }));
      }
      if ((await keptHave(VIZ_CACHE, VIZ)).length === VIZ.length) {
        const keys = await caches.keys();
        await Promise.all(keys.filter(k => k.startsWith("nclex-viz-") && k !== VIZ_CACHE).map(k => { removed++; return caches.delete(k); }));
      }
      reply({ type: "cleaned", complete: dh.length === DATA.length, removed });
    }));
  }
});
