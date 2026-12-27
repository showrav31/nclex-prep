/* The flat drawings of the Visuals: a few SVG helpers for the modules, labels that fit the screen, highlight and selection, and
   gentle movement. A module gives svg(state, F) and, when something must move, anim(svg, t, state).
   Movement only runs while the drawing is on screen and the app is visible, and never when the phone asks for reduced motion. */
(function () {
"use strict";
const VIZ = window.VIZ = window.VIZ || {};
const c = n => `var(--vz-${n})`;
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

let look = { names: {}, hl: new Set(), sel: null, labels: true };
/* a tappable part: shapes drawn inside it belong to the part */
const part = (id, inner, cls = "") => look.names[id] === undefined ? `<g class="vzp ${cls}">${inner}</g>` :
  `<g class="vzp ${cls}${look.hl.size && !look.hl.has(id) ? " dim" : ""}${look.sel === id ? " sel" : ""}" data-part="${id}">${inner}</g>`;
function wrap(text, max) {
  const out = [];
  String(text).split(" ").forEach(w => { const last = out[out.length - 1]; if (last !== undefined && (last + " " + w).length <= max) out[out.length - 1] = last + " " + w; else out.push(w); });
  return out;
}
/* the name of a part in a small box. (x, y) is the middle of the first line; o: {anchor: "start" | "middle" | "end", to: [x, y], wrap, text} */
function label(id, x, y, o = {}) {
  const name = o.text !== undefined ? o.text : look.names[id];
  if (name === undefined || (!look.labels && look.sel !== id)) return "";
  const lines = wrap(name, o.wrap || 14);
  return `<g class="vzlab${look.sel === id ? " sel" : ""}${look.hl.size && !look.hl.has(id) ? " dim" : ""}" data-part="${id}"${o.to ? ` data-to="${o.to.join(",")}"` : ""}>` +
    `<path class="vzlead"></path><g class="vzbox"><rect rx="6"></rect><text text-anchor="${o.anchor || "middle"}">${lines.map((l, i) => `<tspan x="${x}" y="${y + 4 + i * 13}">${esc(l)}</tspan>`).join("")}</text></g></g>`;
}
/* plain words on the drawing (not a part) */
const text = (x, y, s, o = {}) => `<text class="vzt ${o.cls || ""}" x="${x}" y="${y}" text-anchor="${o.anchor || "middle"}"${o.size ? ` style="font-size:${o.size}px"` : ""}>${esc(s)}</text>`;
/* dots that travel along a path (drawn still when motion is reduced) */
const flow = (d, n = 4, o = {}) => `<path class="vzpath" d="${d}" data-dots="${n}" data-speed="${o.speed || 0.22}" data-r="${o.r || 3.5}" data-c="${o.c || "flow"}" fill="none"></path>`;
const svg = (w, h, body) => `<svg class="vzflat" viewBox="0 0 ${w} ${h}">${body}</svg>`;

/* give every label its box, keep it inside the picture, and draw its line */
function fit(el) {
  const vb = el.viewBox.baseVal;
  el.querySelectorAll(".vzlab").forEach(g => {
    const box = g.querySelector(".vzbox"), t = box.querySelector("text"), r = box.querySelector("rect"), b = t.getBBox();
    if (!b.width) return;
    const x = b.x - 5, y = b.y - 2, w = b.width + 10, h = b.height + 4;
    const dx = Math.max(2 - x, Math.min(0, vb.width - 2 - (x + w))), dy = Math.max(2 - y, Math.min(0, vb.height - 2 - (y + h)));
    r.setAttribute("x", x); r.setAttribute("y", y); r.setAttribute("width", w); r.setAttribute("height", h);
    box.setAttribute("transform", `translate(${dx} ${dy})`);
    if (g.dataset.to) {
      const [ax, ay] = g.dataset.to.split(",").map(Number), px = Math.max(x + dx, Math.min(x + dx + w, ax)), py = Math.max(y + dy, Math.min(y + dy + h, ay));
      g.querySelector(".vzlead").setAttribute("d", `M${px},${py}L${ax},${ay}`);
    }
  });
}

/* put the module's drawing in the stage; returns a function that stops its movement */
function show(stage, mod, state, lk, stopOld) {
  if (stopOld) stopOld();
  look = lk;
  stage.innerHTML = mod.svg(state, VIZ.flat);
  const el = stage.querySelector("svg");
  if (!el) return null;
  fit(el);
  const paths = [...el.querySelectorAll(".vzpath")].map(p => {
    const n = +p.dataset.dots, dots = [];
    for (let i = 0; i < n; i++) {
      const d = document.createElementNS(el.namespaceURI, "circle");
      d.setAttribute("r", p.dataset.r); d.setAttribute("class", "vzdot"); d.style.fill = c(p.dataset.c);
      p.parentNode.appendChild(d); dots.push(d);
    }
    return { p, dots, len: p.getTotalLength(), speed: +p.dataset.speed };
  });
  const place = t => paths.forEach(q => q.dots.forEach((d, i) => {
    const pt = q.p.getPointAtLength(((i / q.dots.length + t * q.speed) % 1) * q.len);
    d.setAttribute("cx", pt.x.toFixed(1)); d.setAttribute("cy", pt.y.toFixed(1));
  }));
  place(0);
  if (mod.anim) mod.anim(el, state.reduced ? null : 0, state);
  if (state.reduced || (!paths.length && !mod.anim)) return null;
  let id = 0, start = null, last = 0;
  const tick = now => {
    if (!el.isConnected) return;
    id = requestAnimationFrame(tick);
    if (start === null) start = now;
    if (now - last < 40) return;
    last = now;
    const t = (now - start) / 1000;
    place(t);
    if (mod.anim) mod.anim(el, t, state);
  };
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}

VIZ.flat = { show, svg, part, label, text, flow, c, wrap };
})();
