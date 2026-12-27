/* Isolation gear: what goes on and comes off, in order, and the set-up for each kind of precaution. The set-up words (examples, gear,
   room) come from the isolation table in data/reference.json; they are not typed here. */
(function () {
"use strict";
const ON = ["hands", "gown", "mask", "eyes", "gloves"], OFF = ["gloves", "eyes", "gown", "mask", "hands"];
const SETS = { airborne: ["hands", "mask", "room"], droplet: ["hands", "mask", "door"], contact: ["hands", "gown", "gloves"] };
const ROWS = { airborne: ["iso-airborne"], droplet: ["iso-droplet"], contact: ["iso-contact", "iso-contact-enteric"] };

/* small pictures for the shelf, drawn around (x, y) */
function icon(F, id, x, y) {
  if (id === "hands") return `<g fill="${F.c("skin")}"><path d="M${x - 14},${y + 16}v-18q0,-4 3,-4t3,4v8v-16q0,-4 3,-4t3,4v15v-18q0,-4 3,-4t3,4v18v-13q0,-4 3,-4t3,4v20q0,12 -12,12z"/></g><circle cx="${x + 18}" cy="${y - 8}" r="4" fill="${F.c("water")}"/>`;
  if (id === "gown") return `<path d="M${x - 9},${y - 18}h18l12,10l-6,10l-6,-5v23h-18v-23l-6,5l-6,-10z" fill="${F.c("fat")}" stroke="${F.c("caution")}" stroke-width="2"/>`;
  if (id === "mask") return `<path d="M${x - 16},${y - 8}q16,-8 32,0v14q-16,12 -32,0z" fill="${F.c("glass")}" stroke="${F.c("steel")}" stroke-width="2"/><path d="M${x - 16},${y - 6}l-8,-6M${x + 16},${y - 6}l8,-6" stroke="${F.c("steel")}" stroke-width="2" fill="none"/>`;
  if (id === "eyes") return `<g fill="${F.c("water")}" fill-opacity=".45" stroke="${F.c("steel")}" stroke-width="3"><rect x="${x - 20}" y="${y - 9}" width="17" height="17" rx="6"/><rect x="${x + 3}" y="${y - 9}" width="17" height="17" rx="6"/></g><path d="M${x - 3},${y}h6" stroke="${F.c("steel")}" stroke-width="3"/>`;
  return `<path d="M${x - 10},${y + 18}v-10l-8,-10q-2,-4 2,-5t8,7v-16q0,-3 3,-3t3,3v12v-15q0,-3 3,-3t3,3v15v-12q0,-3 3,-3t3,3v12v-7q0,-3 3,-3t3,3v18l-4,11z" fill="${F.c("blue")}"/>`;
}

function person(F, worn) {
  const skin = F.c("skin"), w = new Set(worn);
  let out = `<circle cx="236" cy="66" r="30" fill="${skin}"/><circle cx="226" cy="62" r="3" fill="${F.c("steel")}"/><circle cx="246" cy="62" r="3" fill="${F.c("steel")}"/>`;
  out += `<path d="M216,100h40l24,14l14,72l-14,4l-18,-50v72l-8,96h-16l-2,-72l-2,72h-16l-8,-96v-72l-18,50l-14,-4l14,-72z" fill="${F.c("grey")}" opacity=".55"/>`;
  out += `<circle cx="187" cy="196" r="8" fill="${skin}"/><circle cx="285" cy="196" r="8" fill="${skin}"/>`;
  if (w.has("gown")) out += `<path d="M214,98h44l26,16l12,70l-18,6l-16,-46l4,118h-60l4,-118l-16,46l-18,-6l12,-70z" fill="${F.c("fat")}" stroke="${F.c("caution")}" stroke-width="2"/>`;
  if (w.has("mask")) out += `<path d="M218,70q18,-8 36,0v14q-18,16 -36,0z" fill="${F.c("glass")}" stroke="${F.c("steel")}" stroke-width="2"/><path d="M218,72l-10,-8M254,72l10,-8" stroke="${F.c("steel")}" stroke-width="2"/>`;
  if (w.has("eyes")) out += `<rect x="212" y="52" width="48" height="18" rx="8" fill="${F.c("water")}" fill-opacity=".4" stroke="${F.c("steel")}" stroke-width="3"/>`;
  if (w.has("gloves")) out += `<circle cx="187" cy="194" r="12" fill="${F.c("blue")}"/><circle cx="285" cy="194" r="12" fill="${F.c("blue")}"/>`;
  if (w.has("hands")) out += `<circle cx="187" cy="196" r="14" fill="${F.c("water")}" opacity=".6"/><circle cx="285" cy="196" r="14" fill="${F.c("water")}" opacity=".6"/>`;
  return out;
}

window.VIZ.add("vz-isolation", {
  svg(s, F) {
    const view = s.view, set = SETS[view];
    let worn = [], ids = set || ON;
    if (set) worn = set.filter(x => x !== "hands");
    else if (!s.quiz && view === "on") worn = s.n < 0 ? [] : ON.slice(0, s.n + 1).filter(x => x !== "hands");
    else if (!s.quiz && view === "off") { const gone = new Set(s.n < 0 ? [] : OFF.slice(0, s.n + 1)); worn = ON.filter(x => x !== "hands" && !gone.has(x)); }
    if (s.n >= 0 && !set && (view === "on" ? ON : OFF)[s.n] === "hands") worn = worn.concat("hands");
    let out = person(F, worn);
    if (view === "airborne") out += F.part("room", `<path d="M312,30v280h22V30z" fill="${F.c("cartilage")}" stroke="${F.c("steel")}" stroke-width="2"/><path d="M306,150h-26m0,0l8,-7m-8,7l8,7M306,230h-26m0,0l8,-7m-8,7l8,7" stroke="${F.c("site")}" stroke-width="4" fill="none"/>`);
    if (view === "droplet") out += F.part("door", `<path d="M306,30v280h28V30z" fill="${F.c("cartilage")}" stroke="${F.c("steel")}" stroke-width="2"/><circle cx="312" cy="172" r="4" fill="${F.c("steel")}"/>`);
    ids.filter(id => id !== "room" && id !== "door").forEach((id, i) => {
      const x = 8, y = 6 + i * 66;
      out += F.part(id, `<rect x="${x}" y="${y}" width="112" height="62" rx="10" fill="${F.c("cartilage")}" fill-opacity=".35" stroke="${F.c("grey")}"/>` + icon(F, id, x + 56, y + 22));
      out += F.label(id, x + 56, y + 49, { wrap: 18 });
    });
    if (view === "airborne") out += F.label("room", 260, 322, { to: [322, 300] });
    if (view === "droplet") out += F.label("door", 260, 322, { to: [320, 300] });
    return F.svg(340, 338, out);
  },
  below(s) {
    const rows = (ROWS[s.view] || []).map(id => (REF.isolation || []).find(r => r.id === id)).filter(Boolean);
    if (!rows.length) return "";
    return rows.map(r => `<div class="vzfact"><p><b>${r.type}</b></p><p>Examples: ${r.examples}</p><p>Gear and room: ${r.ppe}</p></div>`).join("") + `<p class="note">From the isolation table in the app. Check your hospital's policy.</p>`;
  }
});
})();
