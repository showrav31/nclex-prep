/* Lungs and airway (3D): trachea, bronchi, lobes and pleura; air or fluid in the pleural space; a chest drainage unit step by step.
   Seen from the front: the left of the screen is the client's right. A teaching model, not to scale; drainage units differ between makers. */
(function () {
const E = window.VIZ.engine;
const curve = pts => E.spline(pts, 5);

/* one lung: a blunt cone shape, flat on the inner side; lobes are the same surface cut along the fissures */
function lung(side) { // side -1 = client's right (screen left), +1 = client's left
  const m = E.ball([0, 0, 0], [0.43, 0.82, 0.36], { nu: 22, nv: 18 });
  return E.moved(m, p => {
    const t = (p[1] + 0.82) / 1.64, wide = 1.12 - 0.62 * t * t;
    let x = p[0] * wide, y = p[1];
    if (x * side < 0) x *= 0.7;                                    // flatter towards the heart
    if (y < -0.45) y = -0.45 + (y + 0.45) * 0.55 + 0.1 * Math.abs(x); // hollow base on the diaphragm
    if (side > 0 && x < 0 && y < 0.0 && y > -0.55 && p[2] > 0) x += 0.14 * (1 - Math.abs(y + 0.28) / 0.28); // notch for the heart
    return [side * 0.56 + x, y - 0.08, p[2] * (1.05 - 0.45 * t * t)];
  });
}
const faces = (m, keep) => ({ v: m.v, f: m.f.filter(f => keep(f.reduce((s, i) => E.add(s, m.v[i]), [0, 0, 0]).map(x => x / f.length))) });
const lowerLobe = c => c[1] < -0.12 - 1.15 * c[2];
function lobes(items, side, map, opts = {}) {
  const m = E.moved(lung(side), map || (p => p));
  const add = (p, keep) => items.push(Object.assign({ p }, faces(m, keep), opts));
  if (side < 0) { add("r-lower", lowerLobe); add("r-middle", c => !lowerLobe(c) && c[1] < 0.04); add("r-upper", c => !lowerLobe(c) && c[1] >= 0.04); }
  else { add("l-lower", lowerLobe); add("l-upper", c => !lowerLobe(c)); }
}
const shell = side => E.moved(lung(side), p => [side * 0.56 + (p[0] - side * 0.56) * 1.1, -0.08 + (p[1] + 0.08) * 1.06, p[2] * 1.14]);

function airway(items) {
  items.push(Object.assign({ p: "trachea" }, E.tube(curve([[0, 1.22, 0.18], [0, 0.85, 0.2], [0, 0.45, 0.24]]), 0.085, { cap: true }), { bias: 0.5 }));
  [1.14, 1.0, 0.86, 0.72, 0.58].forEach(y => items.push(Object.assign({ p: "trachea" }, E.ring([0, y, 0.19 + (1.2 - y) * 0.07], [0, 1, 0], 0.09, 0.012), { c: "cartilage", bias: 0.55 })));
  const br = (p, pts, r) => items.push(Object.assign({ p }, E.tube(curve(pts), t => r - 0.02 * t, { cap: true }), { bias: 0.6 }));
  br("right-bronchus", [[0, 0.47, 0.24], [-0.16, 0.24, 0.3], [-0.3, 0.02, 0.34]], 0.075);
  br("left-bronchus", [[0, 0.47, 0.24], [0.22, 0.31, 0.3], [0.46, 0.2, 0.34]], 0.062);
  [[[-0.16, 0.24, 0.3], [-0.42, 0.36, 0.34]], [[-0.3, 0.02, 0.34], [-0.55, -0.1, 0.38]], [[-0.3, 0.02, 0.34], [-0.42, -0.34, 0.34]]].forEach(b => br("right-bronchus", b, 0.042));
  [[[0.3, 0.27, 0.32], [0.55, 0.4, 0.34]], [[0.46, 0.2, 0.34], [0.58, -0.2, 0.36]]].forEach(b => br("left-bronchus", b, 0.042));
}
const diaphragm = items => items.push(Object.assign({ p: "diaphragm" }, E.lathe([[1.05, -0.02], [0.92, 0.12], [0.62, 0.22], [0.3, 0.26], [0.01, 0.27]], [0, -1.04, 0], { seg: 22, sz: 0.42 }), { bias: -0.3 }));

/* ---------- the chest drainage unit ---------- */
const CH = { collection: 0.55, seal: -0.05, suction: -0.6 };
const water = (x, top, w) => E.box([x, (top - 0.82) / 2, 0], [w, top + 0.82, 0.3]);
function drain(s) {
  const items = [], glass = (p, x, w) => items.push(Object.assign({ p }, E.box([x, -0.28, 0], [w, 1.16, 0.36]), { c: "glass", a: 0.28, bias: 0.2 }));
  glass("collection", CH.collection, 0.56); glass("seal", CH.seal, 0.5); glass("suction", CH.suction, 0.46);
  items.push(Object.assign({ p: "collection" }, water(CH.collection, -0.5, 0.48), { c: "drainage" }));
  items.push(Object.assign({ p: "suction" }, water(CH.suction, 0.02, 0.38), { c: "water" }));
  const step = s.n;
  if (step !== 3) items.push(Object.assign({ p: "seal" }, water(CH.seal, -0.42, 0.42), { c: "water" }));
  items.push({ p: "patient-tube", line: curve([[0.95, 1.05, 0.05], [1.1, 0.75, 0.05], [0.95, 0.45, 0.05], [0.65, 0.5, 0.05], [0.58, 0.3, 0.05]]), w: 7, bias: 0.4 });
  items.push({ p: "suction-tube", line: curve([[-0.6, 0.3, 0.05], [-0.65, 0.62, 0.05], [-0.95, 0.72, 0.05], [-1.15, 0.95, 0.05]]), w: 6, bias: 0.4 });
  items.push({ p: "seal", line: curve([[0.4, 0.3, 0.18], [0.25, 0.46, 0.18], [0.05, 0.4, 0.18], [0.02, -0.25, 0.18], [0.02, -0.68, 0.18]]), w: 4, bias: 0.4 });
  items.push(Object.assign({ p: "chest-site" }, E.ball([0.95, 1.07, -0.05], [0.24, 0.2, 0.12], { nu: 12, nv: 8 }), { c: "skin" }));
  items.push({ p: "chest-site", dot: [0.95, 1.05, 0.12], r: 5, c: "grey", bias: 0.3 });
  [["collection", [CH.collection + 0.18, -0.62, 0.18]], ["seal", [CH.seal - 0.14, -0.6, 0.18]], ["suction", [CH.suction - 0.12, -0.3, 0.18]],
    ["patient-tube", [1.08, 0.66, 0.05]], ["suction-tube", [-0.95, 0.72, 0.05]], ["chest-site", [0.95, 1.14, 0.1]]].forEach(([p, at]) => items.push({ p, at }));
  const bubbles = (x, t, n, lo, hi) => Array.from({ length: n }, (_, i) => ({ p: null, dot: [x + 0.09 * Math.sin(i * 2.4), lo + ((t * 0.5 + i / n) % 1) * (hi - lo), 0.2], r: 3 + (i % 3), c: "bubble", bias: 1 }));
  const anim = step === 3 ? t => [Object.assign({ p: "seal" }, water(CH.seal, -0.42 + 0.12 * Math.sin(t * 2), 0.42), { c: "water" })]
    : step === 4 ? t => (t % 3) < 1.1 ? bubbles(CH.seal + 0.02, t, 4, -0.66, -0.42) : []
    : step === 5 ? t => bubbles(CH.seal + 0.02, t, 8, -0.66, -0.4)
    : step === 6 ? t => bubbles(CH.suction, t, 6, -0.7, 0.0) : null;
  return { items, cam: { yaw: -0.12, pitch: 0.12, zoom: 1.02 }, anim };
}

window.VIZ.add("vz-lungs", {
  scene(s) {
    if (s.view === "drain") return drain(s);
    const items = [], air = s.view === "air", wet = s.view === "fluid";
    // a squashed lung is drawn towards its root
    const map = air ? p => [-0.26 + (p[0] + 0.26) * 0.56, 0.02 + (p[1] - 0.02) * 0.56, p[2] * 0.6]
      : wet ? p => [p[0], p[1] < 0.2 ? 0.2 + (p[1] - 0.2) * 0.55 : p[1], p[2]] : null;
    lobes(items, -1, map);
    lobes(items, 1);
    airway(items);
    diaphragm(items);
    items.push(Object.assign({ p: "pleura" }, shell(1), { c: "pleura", a: 0.16, bias: 0.1 }));
    if (air) items.push(Object.assign({ p: "air" }, shell(-1), { a: 0.3, bias: 0.15 }), { p: "air", at: [-0.72, 0.5, 0.25] });
    else if (wet) {
      const sh = shell(-1);
      items.push(Object.assign({ p: "pleura" }, sh, { c: "pleura", a: 0.16, bias: 0.1 }));
      items.push(Object.assign({ p: "fluid" }, faces(sh, c => c[1] < -0.34), { a: 0.85, bias: 0.3 }), { p: "fluid", at: [-0.75, -0.6, 0.3] });
    } else items.push(Object.assign({ p: "pleura" }, shell(-1), { c: "pleura", a: 0.16, bias: 0.1 }));
    [["trachea", [0, 0.98, 0.3]], ["right-bronchus", [-0.2, 0.18, 0.4]], ["left-bronchus", [0.26, 0.3, 0.4]], ["pleura", [0.98, -0.3, 0.2]], ["diaphragm", [0.15, -0.8, 0.42]],
      ["r-upper", air ? [-0.4, 0.2, 0.25] : [-0.6, 0.42, 0.32]], ["r-middle", air ? [-0.46, -0.04, 0.25] : [-0.72, wet ? -0.02 : -0.1, 0.36]],
      ["r-lower", air ? [-0.48, -0.28, 0.2] : [-0.82, wet ? -0.22 : -0.5, 0.2]], ["l-upper", [0.66, 0.38, 0.32]], ["l-lower", [0.8, -0.52, 0.2]]].forEach(([p, at]) => items.push({ p, at }));
    return { items, cam: { yaw: 0, pitch: 0.05, zoom: 1.02 } };
  }
});
})();
