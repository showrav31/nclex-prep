/* Pregnancy and birth (3D): station and head position in the pelvis, the steps of the birth movements in order, and the top of the uterus
   after birth. Simplified shapes; a teaching model, not to scale. Screen left is the mother's right. */
(function () {
const E = window.VIZ.engine;
const curve = pts => E.spline(pts, 5);
const item = (p, m, extra) => Object.assign({ p }, m, extra);

function pelvis(items, a) {
  const bone = (p, m, o) => items.push(item(p, m, Object.assign({ c: "bone", a }, o)));
  // the brim of the pelvis
  const rim = [];
  for (let i = 0; i <= 24; i++) { const t = Math.PI * 2 * i / 24; rim.push([0.6 * Math.cos(t), -0.02 - 0.14 * Math.sin(t), 0.46 * Math.sin(t)]); }
  bone("pelvis", E.tube(rim, 0.075, { seg: 8 }));
  [-1, 1].forEach(k => {
    // hip blades flaring up and out
    const rows = [[-0.02, 0.58, -0.3, 0.3], [0.28, 0.74, -0.36, 0.2], [0.55, 0.86, -0.34, 0.02], [0.72, 0.72, -0.3, -0.14]];
    const v = [], f = [], n = 6;
    rows.forEach(([y, x, z0, z1]) => { for (let i = 0; i < n; i++) { const t = i / (n - 1); v.push([k * (x - 0.3 * t * t), y - 0.1 * t * t, z0 + (z1 - z0) * t]); } });
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) f.push([j * n + i, j * n + i + 1, (j + 1) * n + i + 1, (j + 1) * n + i]);
    bone("pelvis", { v, f });
    // side wall and seat bone down to the front
    bone("pelvis", E.tube(curve([[k * 0.56, -0.05, -0.05], [k * 0.5, -0.4, -0.02], [k * 0.34, -0.6, 0.1], [k * 0.14, -0.46, 0.36], [k * 0.05, -0.2, 0.46]]), 0.07, { seg: 7 }));
    // the ischial spines point inwards
    bone("spines", E.tube([[k * 0.54, -0.36, -0.06], [k * 0.44, -0.37, -0.03], [k * 0.34, -0.38, 0]], t => 0.07 - 0.055 * t, { seg: 7, cap: true }), { c: "site", a: 1, bias: 0.2 });
  });
  bone("sacrum", E.tube(curve([[0, 0.34, -0.5], [0, -0.05, -0.55], [0, -0.45, -0.46], [0, -0.66, -0.28]]), t => 0.19 - 0.14 * t, { seg: 8, cap: true }));
  bone("pubic", E.box([0, -0.19, 0.47], [0.13, 0.2, 0.1]), { bias: 0.1 });
}

/* the baby, head down. pose: y (head centre), turn (0 = faces the mother's back), tuck (chin on chest +, head back -), z (head forward) */
function baby(items, pose) {
  const { y, turn, tuck = 0, z = 0 } = pose; // turn 0 = back of the head towards the mother's front (towards the viewer)
  const rot = (p, ang) => [p[0] * Math.cos(ang) + p[2] * Math.sin(ang), p[1], -p[0] * Math.sin(ang) + p[2] * Math.cos(ang)];
  const headMap = p => { // head turns about its own centre; tucking tips it forwards or back
    let q = [p[0], p[1] * Math.cos(tuck) - p[2] * Math.sin(tuck), p[1] * Math.sin(tuck) + p[2] * Math.cos(tuck)];
    q = rot(q, turn);
    return [q[0], q[1] + y, q[2] + z];
  };
  items.push(item("head", E.moved(E.ball([0, 0, 0], [0.26, 0.3, 0.3], { nu: 16, nv: 10 }), headMap), { c: "baby", bias: 0.1 }));
  items.push(item("occiput", E.moved(E.ball([0, 0.02, 0.27], [0.1, 0.12, 0.06], { nu: 10, nv: 6 }), headMap), { c: "site", bias: 0.25 }));
  items.push(item("head", E.moved(E.ball([0, 0.04, -0.3], [0.035, 0.045, 0.04], { nu: 8, nv: 5 }), headMap), { c: "baby", bias: 0.2 })); // nose: shows which way it faces
  const bodyTurn = turn * 0.35, bodyMap = p => { const q = rot(p, bodyTurn); return [q[0], q[1] + y, q[2] + z * 0.5]; };
  items.push(item("body", E.moved(E.tube(curve([[0, 0.26, 0.04], [0, 0.55, 0.1], [0, 0.86, 0.06], [0, 1.02, -0.06]]), t => 0.17 + 0.09 * Math.sin(Math.PI * t), { cap: true, seg: 10 }), bodyMap), { c: "baby" }));
  [-1, 1].forEach(k => {
    items.push(item("body", E.moved(E.tube(curve([[k * 0.2, 0.42, 0], [k * 0.27, 0.6, -0.12], [k * 0.1, 0.44, -0.22]]), 0.06, { cap: true, seg: 6 }), bodyMap), { c: "baby" }));
    items.push(item("body", E.moved(E.tube(curve([[k * 0.14, 0.94, -0.04], [k * 0.24, 0.68, -0.26], [k * 0.1, 0.98, -0.3]]), 0.075, { cap: true, seg: 6 }), bodyMap), { c: "baby" }));
  });
  items.push({ p: "head", at: E.add(headMap([-0.26, 0, 0]), [0, 0, 0]) }, { p: "occiput", at: headMap([0, 0.02, 0.32]) }, { p: "body", at: bodyMap([0.18, 0.68, 0.1]) });
}

const STATIONS = [{ y: 0.3 }, { y: -0.02 }, { y: -0.36 }, { y: -0.36 }, { y: -0.36 }];
const SIDEWAYS = Math.PI / 2;
const MOVES = [ // the seven movements; turn 0 = back of the head to the front (the mother's front is towards the viewer)
  { y: 0.08, turn: SIDEWAYS, tuck: 0.1 }, { y: -0.14, turn: SIDEWAYS, tuck: 0.15 }, { y: -0.22, turn: SIDEWAYS, tuck: 0.6 },
  { y: -0.36, turn: 0, tuck: 0.55 }, { y: -0.68, turn: 0, tuck: -0.6, z: 0.36 }, { y: -0.74, turn: SIDEWAYS, tuck: 0, z: 0.42 }, { y: -1.12, turn: SIDEWAYS, tuck: 0, z: 0.6 }
];
function station(s) {
  const items = [], n = Math.max(0, s.n);
  const pose = Object.assign({ turn: s.n === 3 ? Math.PI : s.n === 4 ? 0 : SIDEWAYS, tuck: 0.3 }, STATIONS[n]); // turn 0 = back of the head towards her front
  if (s.n < 0) pose.y = -0.02;
  pelvis(items, 0.55);
  baby(items, pose);
  items.push({ p: "spines", line: [[-0.95, -0.38, 0.05], [0.95, -0.38, 0.05]], w: 2.5, dash: true, c: "site", bias: 1.2 });
  items.push({ p: "spines", at: [-0.42, -0.37, 0] }, { p: "pelvis", at: [0.8, 0.5, -0.1] }, { p: "sacrum", at: [0, -0.62, -0.3] }, { p: "pubic", at: [0.04, -0.24, 0.52] });
  return { items, cam: { yaw: 0, pitch: 0.14, zoom: 1.04 } };
}
function birth(s) {
  const items = [];
  pelvis(items, 0.5);
  baby(items, s.n < 0 ? { y: 0.2, turn: SIDEWAYS, tuck: 0.1 } : MOVES[s.n]);
  items.push({ p: "pelvis", at: [0.8, 0.5, -0.1] }, { p: "pubic", at: [0.04, -0.2, 0.52] }, { p: "sacrum", at: [-0.05, -0.5, -0.45] });
  return { items, cam: { yaw: -0.55, pitch: 0.12, zoom: 0.96 } };
}

/* after birth: the uterus seen through the tummy */
const TRUNK = [[0.95, 0.56, 0.34], [0.5, 0.5, 0.33], [0.1, 0.52, 0.36], [-0.3, 0.62, 0.38], [-0.7, 0.66, 0.36], [-0.95, 0.56, 0.3]];
function fundus(s) {
  // step: 0 firm and central, 1 lower, 2 soft, 3 pushed up and sideways by a full bladder, 4 firm but bleeding
  const n = s.n, top = n === 1 ? -0.28 : n === 2 ? 0.16 : n === 3 ? 0.28 : 0.02, shift = n === 3 ? -0.26 : 0, wide = n === 2 ? 1.28 : 1;
  const bottom = -0.82, h = top - bottom;
  const uterus = E.lathe([[0.01, 0], [0.12, 0.06 * h], [0.2, 0.3 * h], [0.31 * wide, 0.62 * h], [0.34 * wide, 0.8 * h], [0.29 * wide, 0.9 * h], [0.2 * wide, 0.96 * h], [0.09 * wide, 0.99 * h], [0.01, h]], [0, bottom, 0.04], { seg: 18, sz: 0.75 });
  const lean = p => [p[0] + shift * ((p[1] - bottom) / h), p[1], p[2]];
  const items = [item(null, E.loft(TRUNK, { seg: 20 }), { c: "skin", a: 0.15, bias: -0.7 })];
  items.push(item("fundus", E.moved(uterus, lean), { c: n === 2 ? "soft" : "muscle" }), { p: "fundus", at: [shift + 0.1, top - 0.04, 0.3] });
  items.push({ p: "navel", dot: [0, 0.04, 0.4], r: 7, bias: 0.8 }, { p: "navel", at: [0, 0.04, 0.4] });
  items.push({ p: "navel", line: [[-0.7, 0.04, 0.4], [0.7, 0.04, 0.4]], w: 1.5, dash: true, bias: 0.7 });
  const full = n === 3 ? 1.55 : 1;
  items.push(item("bladder", E.ball([0, -0.8, 0.26], [0.2 * full, 0.15 * full, 0.16], { nu: 12, nv: 8 }), { bias: 0.3 }), { p: "bladder", at: [0.16 * full, -0.8, 0.4] });
  items.push(item("pubic", E.tube(curve([[-0.44, -0.86, 0.2], [0, -1.0, 0.4], [0.44, -0.86, 0.2]]), 0.06, { cap: true }), { c: "bone", bias: 0.4 }), { p: "pubic", at: [-0.3, -0.95, 0.34] });
  const anim = n === 4 || n === 2 ? t => Array.from({ length: n === 2 ? 5 : 3 }, (_, i) => ({ p: null, dot: [0.08 * Math.sin(i * 2), -0.98 - ((t * 0.5 + i / (n === 2 ? 5 : 3)) % 1) * 0.32, 0.4], r: n === 2 ? 5 : 3.5, c: "blood", bias: 1 })) : null;
  return { items, cam: { yaw: 0, pitch: 0.05, zoom: 1.2 }, anim };
}

window.VIZ.add("vz-birth", {
  scene: s => s.view === "fundus" ? fundus(s) : s.view === "birth" ? birth(s) : station(s)
});
})();
