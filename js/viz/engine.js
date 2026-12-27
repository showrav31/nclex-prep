/* A very small 3D renderer for the Visuals screen: canvas 2D only, no libraries, no model files (every shape is built here in code).
   Loaded only when a 3D visual is opened (js/viz/screen.js).

   World: x to the viewer's right, y up, z towards the viewer; models use roughly -1.3..1.3.
   A scene is {items, cam: {yaw, pitch, zoom}, anim?: t => items}. Items:
     {p: partId, v: [[x,y,z]…], f: [[i,j,k…]…], c?: colour token, a?: opacity, bias?: draw nearer by this much}   a mesh
     {p, line: [[x,y,z]…], w: width in px, c?, a?, dash?, bias?}                                                     a line
     {p, dot: [x,y,z], r: radius in px, c?, a?, bias?}                                                               a round dot
     {p, at: [x,y,z], n?: [x,y,z]}                              where the label of part p points (with n: only while that side faces her)
   Colours are tokens: "red" means the CSS variable --vz-red (css/visuals.css), so dark mode just works. */
(function () {
"use strict";
const VIZ = window.VIZ, TAU = Math.PI * 2, DIST = 6;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/* ---------- shapes (each returns {v, f}) ---------- */
/* c centre, r [rx, ry, rz]; o.nu/o.nv detail, o.keep(centre of a face) drops faces (cut-aways) */
function ball(c, r, o = {}) {
  const nu = o.nu || 14, nv = o.nv || 9, v = [], f = [];
  for (let j = 0; j <= nv; j++) {
    const phi = -Math.PI / 2 + Math.PI * j / nv, cp = Math.cos(phi), sp = Math.sin(phi);
    for (let i = 0; i < nu; i++) { const th = TAU * i / nu; v.push([c[0] + r[0] * cp * Math.cos(th), c[1] + r[1] * sp, c[2] + r[2] * cp * Math.sin(th)]); }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * nu + i, b = j * nu + (i + 1) % nu, face = [a, b, b + nu, a + nu];
    if (!o.keep || o.keep(mul(face.reduce((s, k) => add(s, v[k]), [0, 0, 0]), 0.25))) f.push(face);
  }
  return { v, f };
}
/* smooth curve through the points (Catmull-Rom), n pieces per step */
function spline(pts, n = 5) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1, 2].map(d => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (3 * p1[d] - 3 * p2[d] + p3[d] - p0[d]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
/* a tube along a path; rad is a number or (0..1 along the path) => number; o.seg sides, o.cap closes the ends */
function tube(path, rad, o = {}) {
  const seg = o.seg || 8, v = [], f = [], R = typeof rad === "function" ? rad : () => rad, n = path.length;
  let u = null;
  path.forEach((p, i) => {
    const t = norm(sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
    if (!u) u = norm(cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    else u = norm(sub(u, mul(t, dot(u, t))));           // carry the frame along, so the tube does not twist
    const w = cross(t, u), r = R(i / (n - 1));
    for (let k = 0; k < seg; k++) { const a = TAU * k / seg; v.push(add(p, add(mul(u, Math.cos(a) * r), mul(w, Math.sin(a) * r)))); }
  });
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) {
    const a = i * seg + k, b = i * seg + (k + 1) % seg;
    f.push([a, b, b + seg, a + seg]);
  }
  if (o.cap) { f.push([...Array(seg).keys()]); f.push([...Array(seg).keys()].map(k => (n - 1) * seg + k)); }
  return { v, f };
}
/* turn a profile [[radius, y]…] around a vertical axis; o.sz squashes it front to back */
function lathe(profile, c, o = {}) {
  const seg = o.seg || 16, sz = o.sz === undefined ? 1 : o.sz, v = [], f = [];
  profile.forEach(([r, y]) => { for (let i = 0; i < seg; i++) { const a = TAU * i / seg; v.push([c[0] + r * Math.cos(a), c[1] + y, c[2] + r * Math.sin(a) * sz]); } });
  for (let j = 0; j < profile.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * seg + i, b = j * seg + (i + 1) % seg;
    f.push([a, b, b + seg, a + seg]);
  }
  return { v, f };
}
/* a body-like shape: rings [y, half width, half depth, centre x?, centre z?] joined from top to bottom */
function loft(rings, o = {}) {
  const seg = o.seg || 18, v = [], f = [];
  rings.forEach(([y, rx, rz, cx = 0, cz = 0]) => { for (let i = 0; i < seg; i++) { const a = TAU * i / seg; v.push([cx + rx * Math.cos(a), y, cz + rz * Math.sin(a)]); } });
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) {
    const a = j * seg + i, b = j * seg + (i + 1) % seg;
    f.push([a, b, b + seg, a + seg]);
  }
  return { v, f };
}
/* a flat outline [[x, y]…] given thickness from z0 to z1 */
function prism(pts, z0, z1) {
  const n = pts.length, v = pts.map(p => [p[0], p[1], z1]).concat(pts.map(p => [p[0], p[1], z0]));
  const f = [[...Array(n).keys()], [...Array(n).keys()].map(i => n + i)];
  for (let i = 0; i < n; i++) f.push([i, (i + 1) % n, n + (i + 1) % n, n + i]);
  return { v, f };
}
const box = (c, s) => { const x = s[0] / 2, y = s[1] / 2; return prism([[c[0] - x, c[1] - y], [c[0] + x, c[1] - y], [c[0] + x, c[1] + y], [c[0] - x, c[1] + y]], c[2] - s[2] / 2, c[2] + s[2] / 2); };
/* a ring (used for valves and openings): centre, the direction it faces, ring radius, thickness */
function ring(c, dir, r, thick, o = {}) {
  const t = norm(dir), u = norm(cross(t, Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), w = cross(t, u), path = [];
  for (let k = 0; k <= 14; k++) { const a = TAU * k / 14; path.push(add(c, add(mul(u, Math.cos(a) * r), mul(w, Math.sin(a) * r)))); }
  return tube(path, thick, { seg: o.seg || 5 });
}
/* move every point of a shape */
const moved = (m, fn) => ({ v: m.v.map(fn), f: m.f });
/* the point a fraction t (0..1) of the way along a path */
function along(path, t) {
  const lens = path.slice(1).map((p, i) => Math.hypot(...sub(p, path[i]))), total = lens.reduce((a, b) => a + b, 0);
  let d = Math.max(0, Math.min(1, t)) * total;
  for (let i = 0; i < lens.length; i++) {
    if (d <= lens[i]) return add(path[i], mul(sub(path[i + 1], path[i]), lens[i] ? d / lens[i] : 0));
    d -= lens[i];
  }
  return path[path.length - 1];
}
/* dots running along a path, for animations: item list at time t (seconds) */
function flow(path, t, o = {}) {
  const n = o.n || 4, speed = o.speed || 0.45;
  return Array.from({ length: n }, (_, i) => ({ p: o.p, dot: along(path, (t * speed + i / n) % 1), r: o.r || 4, c: o.c || "flow", bias: 3 }));
}

/* ---------- projection and drawing lists ---------- */
function projector(cam, W, H) {
  const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), s = Math.min(W, H) / 2.6 * cam.zoom;
  return p => {
    const x = p[0] * cy + p[2] * sy, z0 = -p[0] * sy + p[2] * cy, y = p[1] * cp - z0 * sp, z = p[1] * sp + z0 * cp, k = DIST / (DIST - z);
    return [W / 2 + (cam.px || 0) + x * k * s, H / 2 + (cam.py || 0) - y * k * s, z];
  };
}
const LIGHT = norm([-0.4, 0.55, 0.75]);
function palette() {
  const cs = getComputedStyle(document.documentElement), memo = {};
  return name => {
    if (!memo[name]) {
      const hex = (cs.getPropertyValue(name.startsWith("--") ? name : "--vz-" + name) || "#888888").trim().replace("#", "");
      const full = hex.length === 3 ? hex.replace(/./g, "$&$&") : hex;
      memo[name] = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) || 0);
    }
    return memo[name];
  };
}
const rgb = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const mix = (a, b, k) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * k);

/* items -> flat drawing list, far things first. look: {colors: partId->token, hl: Set|null, sel: partId, col: palette()} */
function compose(items, proj, look) {
  const ops = [], dimmed = p => p && look.hl && look.hl.size && !look.hl.has(p); // the body itself (no part) is never dimmed
  for (const it of items) {
    if (it.at) continue;
    const token = it.c || look.colors[it.p] || "grey";
    let base = look.col(token), a = it.a === undefined ? 1 : it.a;
    if (it.p && it.p === look.sel) base = mix(base, look.col("hl"), 0.55);
    else if (dimmed(it.p)) a *= 0.22;
    if (it.v) {
      const P = it.v.map(proj);
      for (const face of it.f) {
        const pts = face.map(i => P[i]);
        const v0 = pts[0], v1 = pts[1], v2 = pts[Math.min(2, pts.length - 1)], v3 = pts[pts.length - 1];
        // shade from the face's direction on screen (x, y in pixels; depth scaled to match)
        const k = look.depth, n = norm(cross([v2[0] - v0[0], v0[1] - v2[1], (v2[2] - v0[2]) * k], [v3[0] - v1[0], v1[1] - v3[1], (v3[2] - v1[2]) * k]));
        const light = 0.62 + 0.38 * Math.abs(dot(n, LIGHT));
        ops.push({ z: pts.reduce((s, q) => s + q[2], 0) / pts.length + (it.bias || 0), p: it.p, pts, a, fill: rgb(mul(base, light)) });
      }
    } else if (it.line) {
      const P = it.line.map(proj);
      for (let i = 0; i < P.length - 1; i++) ops.push({ z: (P[i][2] + P[i + 1][2]) / 2 + (it.bias || 0), p: it.p, seg: [P[i], P[i + 1]], a, w: it.w || 3, dash: it.dash, fill: rgb(base) });
    } else if (it.dot) {
      const q = proj(it.dot);
      ops.push({ z: q[2] + (it.bias || 0), p: it.p, dot: q, r: it.r || 5, a, fill: rgb(base) });
    }
  }
  return ops.sort((a, b) => a.z - b.z);
}

/* Label boxes in a left and a right column, never on top of each other. anchors: [{p, x, y}]; measure: text -> width */
function placeLabels(anchors, W, H, names, measure) {
  const max = Math.min(104, W * 0.31), LH = 14, sides = [[], []], tops = [];
  anchors.forEach(a => (a.top ? tops : sides[a.x < W / 2 ? 0 : 1]).push(a));
  const cap = Math.max(3, Math.floor(H / 34));
  [0, 1].forEach(s => { const other = sides[1 - s]; while (sides[s].length > cap && other.length < cap) { sides[s].sort((a, b) => Math.abs(a.x - W / 2) - Math.abs(b.x - W / 2)); other.push(sides[s].shift()); } });
  const out = [];
  const label = a => {
    const lines = [];
    (names[a.p] || "").split(" ").forEach(word => {
      const last = lines[lines.length - 1];
      if (last !== undefined && measure(last + " " + word) <= max - 10) lines[lines.length - 1] = last + " " + word;
      else lines.push(word);
    });
    return { p: a.p, ax: a.x, ay: a.y, lines, w: Math.min(max, Math.max(...lines.map(measure)) + 10), h: lines.length * LH + 6 };
  };
  // labels asked to sit along the top, left to right
  let edge = 2;
  tops.sort((a, b) => a.x - b.x).map(label).forEach((b, i, all) => {
    const rest = all.slice(i).reduce((n, q) => n + q.w + 3, 0);
    b.x = Math.max(edge, Math.min(b.ax - b.w / 2, W - rest)); b.y = 2; edge = b.x + b.w + 3; out.push(b);
  });
  sides.forEach((list, side) => {
    list.sort((a, b) => a.y - b.y);
    const boxes = list.map(label);
    boxes.forEach(b => { b.x = side ? W - b.w - 2 : 2; b.y = b.ay - b.h / 2; });
    let y = 2;
    boxes.forEach(b => { b.y = Math.max(b.y, y); y = b.y + b.h + 3; });
    let bottom = H - 2;
    for (let i = boxes.length - 1; i >= 0; i--) { const b = boxes[i]; if (b.y + b.h > bottom) b.y = Math.max(2, bottom - b.h); bottom = b.y - 3; }
    out.push(...boxes);
  });
  return out;
}
function anchorsOf(items, proj, look, W, H) {
  const seen = {}, list = [];
  items.forEach(it => {
    if (!it.at || seen[it.p] || !look.names[it.p]) return;
    if (look.only && !look.only.has(it.p)) return;
    if (it.n && proj(it.n)[2] - proj([0, 0, 0])[2] < -0.1) return; // that side is turned away
    const q = proj(it.at); seen[it.p] = 1;
    list.push({ p: it.p, x: Math.max(4, Math.min(W - 4, q[0])), y: Math.max(4, Math.min(H - 4, q[1])), top: it.top });
  });
  return list;
}
/* which labels to show: the highlighted and tapped parts while stepping, otherwise every part (if labels are on) */
const labelSet = look => !look.labels ? new Set(look.sel ? [look.sel] : []) : look.hl && look.hl.size ? new Set([...look.hl, look.sel]) : null;

const inPoly = (x, y, pts) => {
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
};
const segDist = (x, y, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
};
/* the part at a point of the picture: a label, then the front-most solid thing, then a see-through one, then a label dot close by */
function hitTest(x, y, ops, boxes) {
  const b = boxes.find(b => x >= b.x - 4 && x <= b.x + b.w + 4 && y >= b.y - 4 && y <= b.y + b.h + 4);
  if (b) return b.p;
  let soft = null;
  for (let i = ops.length - 1; i >= 0; i--) {
    const o = ops[i];
    if (!o.p) continue;
    const hit = o.pts ? inPoly(x, y, o.pts) : o.seg ? segDist(x, y, o.seg[0], o.seg[1]) < Math.max(10, o.w / 2 + 6) : Math.hypot(x - o.dot[0], y - o.dot[1]) < o.r + 9;
    if (!hit) continue;
    if (o.a >= 0.6) return o.p;
    soft = soft || o.p;
  }
  if (soft) return soft;
  const near = boxes.map(b => [Math.hypot(x - b.ax, y - b.ay), b.p]).sort((a, b) => a[0] - b[0])[0];
  return near && near[0] < 22 ? near[1] : null;
}

/* ---------- static fallback: the same picture as SVG (used when canvas is not available) ---------- */
function svg(scene, look, W = 328, H = 360) {
  const cam = Object.assign({ yaw: 0, pitch: 0, zoom: 1 }, scene.cam), proj = projector(cam, W, H);
  look = Object.assign({ col: palette(), depth: Math.min(W, H) / 2.6 * cam.zoom }, look);
  const n = x => x.toFixed(1), pt = q => n(q[0]) + "," + n(q[1]);
  let out = compose(scene.items, proj, look).map(o => o.pts ? `<polygon data-part="${o.p || ""}" points="${o.pts.map(pt).join(" ")}" fill="${o.fill}" stroke="${o.fill}" stroke-width=".6" opacity="${o.a}"/>`
    : o.seg ? `<path data-part="${o.p || ""}" d="M${pt(o.seg[0])}L${pt(o.seg[1])}" stroke="${o.fill}" stroke-width="${o.w}" stroke-linecap="round" opacity="${o.a}"/>`
    : `<circle data-part="${o.p || ""}" cx="${n(o.dot[0])}" cy="${n(o.dot[1])}" r="${o.r}" fill="${o.fill}" opacity="${o.a}"/>`).join("");
  const boxes = placeLabels(anchorsOf(scene.items, proj, Object.assign({ only: labelSet(look) }, look), W, H), W, H, look.names, t => t.length * 6.4);
  out += boxes.map(b => `<g data-part="${b.p}"><path d="M${b.y < 4 && b.ay > b.h + 4 ? n(b.x + b.w / 2) + "," + n(b.y + b.h) : n(b.x < W / 2 ? b.x + b.w : b.x) + "," + n(b.y + b.h / 2)}L${n(b.ax)},${n(b.ay)}" stroke="var(--muted)" fill="none"/><rect x="${n(b.x)}" y="${n(b.y)}" width="${n(b.w)}" height="${b.h}" rx="6" fill="var(--card)" stroke="var(--line)"/>${b.lines.map((l, i) => `<text x="${n(b.x + 5)}" y="${n(b.y + 14 + i * 14)}" font-size="12" fill="var(--ink)">${l}</text>`).join("")}</g>`).join("");
  return `<svg class="vzsvg" viewBox="0 0 ${W} ${H}" role="img">${out}</svg>`;
}

/* ---------- the interactive canvas ---------- */
/* opts: {onTap(partId), reduced}. Returns null when canvas 2D is not available. */
function view(canvas, opts = {}) {
  const ctx = canvas.getContext && canvas.getContext("2d");
  if (!ctx) return null;
  const base = document.createElement("canvas"), bctx = base.getContext("2d");
  let scene = null, look = { names: {}, colors: {}, hl: null, sel: null, labels: true }, cam = { yaw: 0, pitch: 0, zoom: 1, px: 0, py: 0 };
  let W = 0, H = 0, dpr = 1, ops = [], boxes = [], raf = 0, timer = 0, stale = true, dead = false, t0 = performance.now();

  function size() {
    const r = canvas.getBoundingClientRect();
    W = Math.max(200, r.width); H = Math.max(200, r.height); dpr = Math.min(2, window.devicePixelRatio || 1);
    [canvas, base].forEach(c => { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); });
    stale = true;
  }
  function paint(c, list) {
    for (const o of list) {
      c.globalAlpha = o.a; c.fillStyle = c.strokeStyle = o.fill;
      c.beginPath();
      if (o.pts) {
        o.pts.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]));
        c.closePath(); c.fill();
        if (o.a > 0.9) { c.lineWidth = 0.7; c.stroke(); } // hides the hairline gaps between faces
      } else if (o.seg) {
        c.lineWidth = o.w; c.lineCap = "round"; c.setLineDash(o.dash ? [6, 5] : []);
        c.moveTo(o.seg[0][0], o.seg[0][1]); c.lineTo(o.seg[1][0], o.seg[1][1]); c.stroke(); c.setLineDash([]);
      } else { c.arc(o.dot[0], o.dot[1], o.r, 0, TAU); c.fill(); }
    }
    c.globalAlpha = 1;
  }
  function labels(c, col) {
    c.font = "600 12px system-ui,-apple-system,Roboto,sans-serif"; c.textBaseline = "alphabetic";
    boxes.forEach(b => {
      const on = b.p === look.sel;
      c.strokeStyle = rgb(col("--muted")); c.lineWidth = 1;
      c.beginPath(); c.moveTo(b.y < 4 && b.ay > b.h + 4 ? b.x + b.w / 2 : b.x < W / 2 ? b.x + b.w : b.x, b.y < 4 && b.ay > b.h + 4 ? b.y + b.h : b.y + b.h / 2); c.lineTo(b.ax, b.ay); c.stroke();
      c.fillStyle = rgb(col("--ink")); c.beginPath(); c.arc(b.ax, b.ay, 2.5, 0, TAU); c.fill();
      c.fillStyle = rgb(col(on ? "--teal" : "--card")); c.strokeStyle = rgb(col("--line"));
      c.beginPath(); if (c.roundRect) c.roundRect(b.x, b.y, b.w, b.h, 6); else c.rect(b.x, b.y, b.w, b.h); c.fill(); c.stroke();
      c.fillStyle = on ? "#fff" : rgb(col("--ink"));
      b.lines.forEach((l, i) => c.fillText(l, b.x + 5, b.y + 14 + i * 14, b.w - 8));
    });
  }
  function build() {
    const col = palette(), proj = projector(cam, W, H);
    const lk = Object.assign({ col, depth: Math.min(W, H) / 2.6 * cam.zoom }, look);
    ops = compose(scene.items, proj, lk);
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0); bctx.clearRect(0, 0, W, H);
    paint(bctx, ops);
    bctx.font = "600 12px system-ui,-apple-system,Roboto,sans-serif";
    boxes = placeLabels(anchorsOf(scene.items, proj, Object.assign({ only: labelSet(look) }, lk), W, H), W, H, look.names, t => bctx.measureText(t).width);
    stale = false;
  }
  function frame(now) {
    raf = 0;
    if (dead || !scene) return;
    if (!canvas.isConnected) return api.destroy();      // the sheet was closed
    if (stale) build();
    const col = palette();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const moving = scene.anim && !opts.reduced;
    if (scene.anim) paint(ctx, compose(scene.anim(moving ? (now - t0) / 1000 : 0.3), projector(cam, W, H), Object.assign({ col, depth: 1 }, look, { hl: null, sel: null })));
    labels(ctx, col);
    if (moving && !document.hidden) timer = setTimeout(() => { timer = 0; request(); }, 40); // about 25 pictures a second
  }
  function request() { if (!raf && !dead) raf = requestAnimationFrame(frame); }
  const redraw = () => { stale = true; request(); };

  /* touch: one finger turns, two fingers zoom and move, a tap picks a part, a double tap resets */
  const pts = new Map();
  let start = null, lastTap = 0, pinch = 0;
  const xy = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const down = e => {
    try { canvas.setPointerCapture(e.pointerId); } catch (x) {}
    pts.set(e.pointerId, xy(e));
    start = pts.size === 1 ? { at: xy(e), t: performance.now(), moved: false } : null;
    pinch = 0;
  };
  const move = e => {
    const old = pts.get(e.pointerId); if (!old) return;
    const now = xy(e); pts.set(e.pointerId, now);
    if (pts.size === 1) {
      if (start && Math.hypot(now[0] - start.at[0], now[1] - start.at[1]) > 8) start.moved = true;
      if (!start || start.moved) { cam.yaw += (now[0] - old[0]) * 0.012; cam.pitch = Math.max(-1.25, Math.min(1.25, cam.pitch + (now[1] - old[1]) * 0.012)); redraw(); }
    } else {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) api.zoom(d / pinch);
      pinch = d; cam.px += (now[0] - old[0]) / 2; cam.py += (now[1] - old[1]) / 2; redraw();
    }
  };
  const up = e => {
    if (!pts.delete(e.pointerId)) return;
    pinch = 0;
    if (!start || start.moved || e.type !== "pointerup" || performance.now() - start.t > 600) return;
    const now = performance.now(), [x, y] = start.at;
    start = null;
    if (now - lastTap < 320) { lastTap = 0; return api.reset(); }
    lastTap = now;
    const p = hitTest(x, y, ops, boxes);
    if (p && opts.onTap) opts.onTap(p);
  };
  const wheel = e => { e.preventDefault(); api.zoom(e.deltaY < 0 ? 1.1 : 0.9); };
  canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("wheel", wheel, { passive: false });
  const vis = () => { if (!document.hidden) request(); };
  const resized = () => { if (canvas.isConnected) { size(); request(); } };
  document.addEventListener("visibilitychange", vis);
  window.addEventListener("resize", resized);

  const api = {
    /* show a scene. keepCam: don't move the view (e.g. the next step of the same picture) */
    set(s, l, keepCam) {
      scene = s; look = Object.assign(look, l);
      if (!keepCam) cam = Object.assign({ yaw: 0, pitch: 0, zoom: 1, px: 0, py: 0 }, s.cam);
      redraw();
    },
    look(l) { Object.assign(look, l); redraw(); },
    reset() { if (scene) { cam = Object.assign({ yaw: 0, pitch: 0, zoom: 1, px: 0, py: 0 }, scene.cam); redraw(); } },
    zoom(k) { cam.zoom = Math.max(0.6, Math.min(2.6, cam.zoom * k)); redraw(); },
    cam: () => Object.assign({}, cam),
    hit: (x, y) => hitTest(x, y, ops, boxes),
    boxes: () => { if (stale && scene) build(); return boxes; },
    /* where a part can be tapped right now (used by the tests) */
    pointOf(p) {
      if (stale && scene) build(); // the picture as it is about to be drawn
      const b = boxes.find(b => b.p === p);
      if (b) return [b.x + b.w / 2, b.y + b.h / 2];
      for (let i = ops.length - 1; i >= 0; i--) {
        const o = ops[i];
        if (o.p !== p) continue;
        const q = o.pts ? [o.pts.reduce((s, v) => s + v[0], 0) / o.pts.length, o.pts.reduce((s, v) => s + v[1], 0) / o.pts.length] : o.seg ? [(o.seg[0][0] + o.seg[1][0]) / 2, (o.seg[0][1] + o.seg[1][1]) / 2] : o.dot;
        if (hitTest(q[0], q[1], ops, boxes) === p) return [q[0], q[1]];
      }
      return null;
    },
    destroy() {
      dead = true; cancelAnimationFrame(raf); clearTimeout(timer);
      document.removeEventListener("visibilitychange", vis); window.removeEventListener("resize", resized);
    }
  };
  size();
  return api;
}

VIZ.engine = { view, svg, ball, tube, lathe, loft, prism, box, ring, spline, moved, along, flow, add, sub, mul, norm, compose, projector, placeLabels, hitTest };
})();
