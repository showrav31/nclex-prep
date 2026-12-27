/* A cut through the skin for each pressure injury stage. The stage names and their descriptions are not typed here or in
   data/visuals.json: they are read from the key number "pressure-injury-stages" in data/reference.json and shown with its sources. */
(function () {
"use strict";
/* "Stage …: words. Stage …: words." → [{name, words}] */
function stages() {
  const item = knItem("pressure-injury-stages");
  if (!item) return [];
  return item.value.replace(/\.$/, "").split(/\.\s+(?=[A-Z])/).map(t => { const i = t.indexOf(": "); return { name: t.slice(0, i), words: t.slice(i + 2) + "." }; });
}
const kindOf = name => /^Unstage/.test(name) ? "u" : /^Deep/.test(name) ? "d" : name.slice(-1);
const LAYERS = [["epidermis", 72, 18, "epidermis"], ["dermis", 90, 50, "dermis"], ["fat", 140, 66, "fat"], ["fascia", 206, 8, "cartilage"], ["muscle", 214, 62, "muscle"], ["bone", 276, 46, "bone"]];
const crater = (depth, w) => `M${96 - w},72C${110 - w},${72 + depth * 0.95} ${118 - w},${72 + depth} 146,${72 + depth}S${200 + w},${72 + depth * 0.8} ${204 + w},72z`;

window.VIZ.add("vz-pressure", {
  views: () => stages().map((x, i) => ({ id: "k" + i, label: x.name })),
  svg(s, F) {
    const all = stages(), cur = all[+s.view.slice(1)] || all[0], k = cur ? kindOf(cur.name) : "1";
    let out = LAYERS.map(([id, y, h, col]) => F.part(id, `<rect x="6" y="${y}" width="244" height="${h}" fill="${F.c(col)}"/>`)).join("");
    const dark = F.c("steel"), red = F.c("blood");
    let wound = "";
    if (k === "1") wound = `<rect x="104" y="72" width="92" height="12" rx="6" fill="${red}" opacity=".85"/>`;
    else if (k === "2") wound = `<path d="${crater(42, 0)}" fill="${F.c("pink")}" stroke="${red}" stroke-width="3"/>`;
    else if (k === "3") wound = `<path d="${crater(118, 6)}" fill="${F.c("rose")}" stroke="${red}" stroke-width="3"/>`;
    else if (k === "4") wound = `<path d="${crater(208, 14)}" fill="${F.c("blood")}" opacity=".9" stroke="${red}" stroke-width="3"/><ellipse cx="150" cy="276" rx="30" ry="5" fill="${F.c("bone")}"/>`;
    else if (k === "u") wound = `<path d="${crater(112, 8)}" fill="${F.c("fat")}" stroke="${red}" stroke-width="3"/><path d="M118,72c6,30 20,40 36,34c20,8 26,-12 30,-34z" fill="${dark}"/>`;
    else wound = `<path d="M150,276c-60,0 -52,-60 -36,-88c8,-30 -4,-88 -14,-104c20,-18 80,-18 100,0c-12,20 -20,70 -12,104c18,34 22,88 -38,88z" fill="${F.c("violet")}" opacity=".85"/>`;
    out += F.part("wound", wound);
    const Y = { epidermis: 62, dermis: 114, fat: 172, fascia: 210, muscle: 246, bone: 300 };
    LAYERS.forEach(([id, y, h]) => { out += F.label(id, 298, Y[id], { to: [240, y + h / 2] }); });
    out += F.label("wound", 62, 34, { to: [126, 76] });
    return F.svg(340, 330, out);
  },
  below(s) {
    const all = stages(), cur = all[+s.view.slice(1)] || all[0], item = knItem("pressure-injury-stages");
    if (!cur || !item) return "";
    return `<div class="vzfact"><p><b>${esc(cur.name)}:</b> ${esc(cur.words)}</p>${knMeta(item)}<p class="note knnet">The source links need internet.</p></div>`;
  }
});
})();
