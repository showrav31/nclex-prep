/* Injection sites and angles (3D): intramuscular sites and subcutaneous areas on a body; a cut block of skin with the needle path for each route.
   Angles are drawn, never labelled with numbers. */
(function () {
const E = window.VIZ.engine;
const curve = pts => E.spline(pts, 5);
const skinPart = m => Object.assign({ p: null }, m, { c: "skin" });

const TORSO = [[1.06, 0.15, 0.15], [0.94, 0.44, 0.22], [0.78, 0.6, 0.26], [0.45, 0.5, 0.29], [0.05, 0.43, 0.26], [-0.3, 0.42, 0.26], [-0.62, 0.52, 0.3], [-0.9, 0.5, 0.29], [-1.02, 0.3, 0.22]];
function body() {
  const items = [skinPart(E.loft(TORSO, { seg: 20 })), skinPart(E.ball([0, 1.34, 0], [0.22, 0.27, 0.22]))];
  [-1, 1].forEach(k => {
    items.push(skinPart(E.tube(curve([[k * 0.56, 0.82, 0], [k * 0.72, 0.45, 0], [k * 0.82, 0.02, 0], [k * 0.9, -0.55, 0.06]]), t => 0.16 - 0.09 * t, { cap: true, seg: 10 })));
    items.push(skinPart(E.tube(curve([[k * 0.26, -0.86, 0], [k * 0.3, -1.3, 0], [k * 0.29, -1.75, 0], [k * 0.28, -2.15, 0]]), t => 0.25 - 0.15 * t, { cap: true, seg: 10 })));
  });
  return items;
}
/* a patch on the body: a flat oval of dots, facing n */
function site(items, p, at, n, r, color) {
  items.push({ p, dot: E.add(at, E.mul(n, 0.02)), r, c: color, a: 0.95, bias: 0.3 }, { p, at, n });
}

/* the block of skin: layers from the surface down, needles drawn on its front face */
const LAYERS = [["epidermis", 0.36, 0.26], ["dermis", 0.26, 0.02], ["fat", 0.02, -0.44], ["muscle", -0.44, -1.02]];
const NEEDLES = [["needle-im", [-0.95, 0.36], [-0.95, -0.72]], ["needle-sq", [-0.4, 0.36], [0.06, -0.16]], ["needle-id", [0.18, 0.36], [0.68, 0.2]]];
function block(s) {
  const items = [];
  LAYERS.forEach(([p, top, bottom]) => {
    items.push(Object.assign({ p }, E.box([0, (top + bottom) / 2, -0.04], [2.3, top - bottom, 0.56])), { p, at: [1.02, (top + bottom) / 2, 0.3] });
  });
  NEEDLES.forEach(([p, entry, tip]) => {
    const d = E.norm([tip[0] - entry[0], tip[1] - entry[1], 0]), back = k => [entry[0] - d[0] * k, entry[1] - d[1] * k, 0.34];
    const point = [tip[0], tip[1], 0.34];
    items.push({ p, line: [back(0.16), back(0), point], w: 3.5, c: "steel", bias: 0.55 });
    items.push({ p, line: [back(0.16), back(0.4)], w: 12, c: "glass", a: 0.9, bias: 0.55 }, { p, line: [back(0.4), back(0.52)], w: 4, c: "steel", bias: 0.55 });
    items.push({ p, dot: point, r: 4, c: "medicine", bias: 0.6 }, { p, at: back(0.5), top: true });
  });
  items.push(Object.assign({ p: "needle-id" }, E.ball([0.7, 0.39, 0.2], [0.13, 0.07, 0.1], { nu: 10, nv: 6 }), { c: "medicine", a: 0.85, bias: 0.2 }));
  const spread = s.n >= 0 && s.n < 3 ? NEEDLES[s.n][2] : null;
  const anim = spread ? t => [{ p: null, dot: [spread[0], spread[1], 0.36], r: 5 + 9 * ((t * 0.6) % 1), c: "medicine", a: 0.55 * (1 - (t * 0.6) % 1), bias: 1 }] : null;
  return { items, cam: { yaw: -0.16, pitch: 0.16, zoom: 1.0, px: -8, py: 30 }, anim };
}

window.VIZ.add("vz-injections", {
  scene(s) {
    if (s.view === "angles") return block(s);
    const items = body(), front = [0, 0, 1], side = [1, 0, 0], behind = [0, 0, -1];
    if (s.view === "sites") {
      site(items, "deltoid", [0.73, 0.62, 0.05], E.norm([1, 0.2, 0.5]), 9, "site");
      site(items, "ventrogluteal", [0.52, -0.68, 0.06], E.norm([1, 0, 0.55]), 10, "site");
      site(items, "vastus", [0.47, -1.36, 0.14], E.norm([0.7, 0, 0.7]), 10, "site");
      site(items, "dorsogluteal", [0.3, -0.7, -0.29], behind, 9, "caution");
      return { items, cam: { yaw: -0.55, pitch: 0.02, zoom: 0.73, py: -24 } };
    }
    items.push({ p: null, dot: [0, -0.18, 0.28], r: 4, c: "navel", bias: 0.3 });
    [[-0.22, -0.14], [0.22, -0.14], [-0.2, -0.36], [0.2, -0.36]].forEach(([x, y]) => site(items, "sq-abdomen", [x, y, 0.25], front, 8, "site"));
    site(items, "sq-arm", [0.72, 0.42, -0.15], E.norm([0.2, 0, -1]), 9, "site");
    site(items, "sq-thigh", [0.32, -1.32, 0.22], front, 10, "site");
    site(items, "sq-back", [-0.28, -0.6, -0.3], behind, 9, "site");
    return { items, cam: { yaw: -0.4, pitch: 0.02, zoom: 0.73, py: -24 } };
  }
});
})();
