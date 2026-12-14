/* The design simulator's workbench: a 3D view you can turn, pinch and tap, and the tools under it
   (add a piece, attach, drill, cut, copy, test, cut list). The engine is sim-engine.js.
   window.SimUI.mount(element) builds it; SimUI.open(design) loads a design (e.g. from the guide). */
(function () {
  'use strict';
  const S = window.SimEngine, G = S.geom;
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const r0 = Math.round, r1 = v => Math.round(v * 10) / 10;
  const KEY = 'lbm-sim';
  const SIDE_NAMES = { top: 'On top', bottom: 'Underneath', left: 'Left side', right: 'Right side', front: 'Front', back: 'Back' };
  const ALIGN = { start: 'Line up the start', centre: 'Centre', end: 'Line up the end', keep: 'Keep where it is' };
  const AXN = { x: 'Left–right', y: 'Up–down', z: 'Back–front' };
  const DIAS = [[3, 'Ø3 pilot hole'], [5, 'Ø5'], [6, 'Ø6'], [8, 'Ø8 dowel'], [10, 'Ø10'], [12, 'Ø12'], [20, 'Ø20'], [25, 'Ø25'], [35, 'Ø35 (Forstner)']];
  const VERDICT = { holds: 'ok', wobbles: 'warn', sags: 'warn', tippy: 'warn', breaks: 'bad', tips: 'bad', falls: 'bad', empty: 'warn' };

  let el, cv, ctx, d, sel = null, sheet = null, res = null, undo = [], redo = [], posStep = 10, picking = false, drawn = [], dark = false;
  let mode = 'move', together = false, drag = null, joinQ = [], sliderStart = null, frame = 0, bare = false, hl = new Set();
  const thumbs = {};
  const MODES = [['move', 'Move'], ['lift', 'Up / down'], ['tilt', 'Tilt'], ['spin', 'Spin']];
  let cam = { yaw: -35, pitch: 24, dist: 1600, target: [250, 150, 200], ortho: false };
  const att = { side: 'top', along: { x: 'centre', y: 'centre', z: 'centre' }, offset: { x: 0, y: 0, z: 0 }, fastener: 'screw', count: 2, size: 40, slope: true, target: null };
  const tst = { kg: 30, where: 'top', push: 0 };
  const drill = { face: 'face', u: 50, v: 20, d: 8, depth: 0 };
  const notch = { from: 'top', start: 0, len: 45, depth: 9 };
  const add = { name: 'Rail', stock: 'b70', material: 'teak', shape: 'board', rise: 40, L: 400, W: 70, T: 20, orient: 'edge', place: 'beside' };

  // ---------- state ----------
  function save() { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* storage full or off */ } notify(); }
  const listeners = [], selListeners = [];
  function notify() { for (const f of listeners) try { f(d); } catch (e) { /* a listener's problem */ } }
  // The chosen piece (tapped, or chosen by the page): the chat talks about it.
  function choose(id) {
    id = id && d && S.getP(d, id) ? id : null;
    const was = sel; sel = id; if (el) draw();
    if (was !== sel) for (const f of selListeners) try { f(sel && S.getP(d, sel)); } catch (e) { /* a listener's problem */ }
  }
  function change(fn) {
    undo.push(JSON.stringify(d)); if (undo.length > 60) undo.shift(); redo = [];
    try { fn(); } catch (e) { flash(e.message || String(e)); undo.pop(); return false; }
    if (res) res = S.test(d, testOpts());
    save(); draw(); panel(); return true;
  }
  const testOpts = () => ({ kg: tst.kg, push: tst.push, target: tst.where === 'piece' && sel ? sel : undefined });
  const P = () => sel && S.getP(d, sel);
  function flash(t) { const f = el.querySelector('.simflash'); if (!f) return; f.textContent = t; f.hidden = false; clearTimeout(flash.t); flash.t = setTimeout(() => { f.hidden = true; }, 5000); }

  // ---------- camera and drawing ----------
  function fitCam(design) {
    S.applyMotion(design);
    const b = G.designBox(design), size = Math.max(300, ...[0, 1, 2].map(i => b.max[i] - b.min[i]));
    return { target: design.pieces.length ? [0, 1, 2].map(i => (b.min[i] + b.max[i]) / 2) : [0, 0, 0], dist: size * 1.75 + 250 };
  }
  function fit() { Object.assign(cam, fitCam(d)); }
  /* Draw any design onto any canvas (thumbnails, the build animation, the guide's cards), without
     touching the workbench: o.cam, o.highlight (piece ids outlined), o.res (stress colours), o.dark. */
  function renderTo(canvas, design, o) {
    o = o || {};
    const keep = { cv, ctx, d, sel, res, cam, drag, bare, hl, dark, drawn };
    try {
      cv = canvas; ctx = canvas.getContext('2d'); d = design; sel = null; res = o.res || null; drag = null; bare = true; hl = new Set(o.highlight || []);
      cam = Object.assign({ yaw: -35, pitch: 24, ortho: false }, fitCam(design), o.cam || {});
      if (o.dark != null) dark = o.dark;
      draw();
    } finally { ({ cv, ctx, d, sel, res, cam, drag, bare, hl, dark, drawn } = keep); }
  }
  function view(kind) {
    if (kind === '3d') Object.assign(cam, { yaw: -35, pitch: 24, ortho: false });
    if (kind === 'front') Object.assign(cam, { yaw: 0, pitch: 0, ortho: true });
    if (kind === 'side') Object.assign(cam, { yaw: -90, pitch: 0, ortho: true });
    if (kind === 'top') Object.assign(cam, { yaw: 0, pitch: 89.9, ortho: true });
    fit(); draw();
  }
  function camPt(p) {
    const y = cam.yaw * Math.PI / 180, ph = cam.pitch * Math.PI / 180;
    const x0 = p[0] - cam.target[0], y0 = p[1] - cam.target[1], z0 = p[2] - cam.target[2];
    const x1 = x0 * Math.cos(y) + z0 * Math.sin(y), z1 = -x0 * Math.sin(y) + z0 * Math.cos(y);
    return [x1, y0 * Math.cos(ph) - z1 * Math.sin(ph), y0 * Math.sin(ph) + z1 * Math.cos(ph)];
  }
  function screen(c) {
    const W = cv.width, H = cv.height, f = Math.min(W, H) * 1.15;
    const depth = Math.max(cam.dist - c[2], 1), k = cam.ortho ? f / cam.dist : f / depth;
    return [W / 2 + c[0] * k, H / 2 - c[1] * k, depth];
  }
  const proj = p => screen(camPt(p));
  const light = (() => { const v = [0.35, 0.7, 0.62], l = Math.hypot(...v); return v.map(x => x / l); })();
  const rgb = (c, k, a) => `rgba(${r0(c[0] * k)},${r0(c[1] * k)},${r0(c[2] * k)},${a == null ? 1 : a})`;
  function stressColor(u) {
    const g = [96, 170, 105], y = [235, 180, 70], r = [215, 75, 60];
    if (u < 0.5) return g;
    const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
    return u < 1 ? mix(y, r, (u - 0.5) * 2 * 0.6) : r;
  }
  function circle(cx, cy, cz, rr, plane, n) {  // a circle in a local plane, as a polygon
    const out = [];
    n = n || 16;
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, s = Math.sin(a) * rr, c = Math.cos(a) * rr;
      out.push(plane === 'xz' ? [cx + c, cy, cz + s] : plane === 'xy' ? [cx + c, cy + s, cz] : [cx, cy + s, cz + c]);
    }
    return out;
  }
  /* The surfaces of a piece in its own frame, carved: a board is the boxes left once its slots are cut
     (G.cells), with angled ends; a rod is a 16-sided cylinder. Each surface: its corners, which face it is,
     a point inside the solid it bounds (to tell outside from inside), and any holes drilled into it. */
  const RODN = 16;
  function surfaces(p) {
    const out = [], { L, W, T } = p;
    if ((S.MATERIALS[p.material] || {}).mesh) {  // wire mesh: one see-through sheet, drawn from either side
      const mid = [L / 2, T / 2, W / 2];
      return [{ pts: [[0, T, 0], [L, T, 0], [L, T, W], [0, T, W]], f: 'top', inside: mid, mesh: true }, { pts: [[0, 0, 0], [L, 0, 0], [L, 0, W], [0, 0, W]], f: 'bottom', inside: mid, mesh: true }];
    }
    if (p.shape === 'rod') {
      // A cylinder, carved: within a slot its round outline is cut flat (clipped to what's left).
      const r = W / 2, ang = i => (i - 0.5) / RODN * Math.PI * 2 + Math.PI / 2, C = G.cells(p);
      const cl = (v, a, b) => Math.min(b, Math.max(a, v));
      const ring = (x, c) => Array.from({ length: RODN }, (_, i) => [x, cl(r + Math.sin(ang(i)) * r, c.y0, c.y1), cl(r + Math.cos(ang(i)) * r, c.z0, c.z1)]);
      const same = (a, b) => a && b && Math.abs(a.y0 - b.y0) < 0.01 && Math.abs(a.y1 - b.y1) < 0.01 && Math.abs(a.z0 - b.z0) < 0.01 && Math.abs(a.z1 - b.z1) < 0.01;
      const tops = [];
      C.forEach((c, k) => {
        const A = ring(c.x0, c), B = ring(c.x1, c), mid = [(c.x0 + c.x1) / 2, (cl(r, c.y0, c.y1) + (c.y0 + c.y1) / 2) / 2, (c.z0 + c.z1) / 2];
        tops.push(out.length);
        for (let i = 0; i < RODN; i++) out.push({ pts: [A[i], B[i], B[(i + 1) % RODN], A[(i + 1) % RODN]], f: 'side', i, inside: mid, round: true });
        if (k === 0 || !same(C[k - 1], c)) out.push({ pts: A, f: 'start', inside: mid, cap: true, k });
        if (k === C.length - 1 || !same(C[k + 1], c)) out.push({ pts: B, f: 'end', inside: mid, cap: true, k });
      });
      const capOf = f => out.find(x => x.cap && x.f === f && (f === 'start' ? x.k === 0 : x.k === C.length - 1));
      for (const o of p.ops) if (o.type === 'hole' && C.length) {
        const rr = o.d / 2, thru = !o.depth;
        if (o.face === 'start' || o.face === 'end') { const cap = capOf(o.face), x = o.face === 'start' ? 0 : L, dx = o.face === 'start' ? 1 : -1; if (cap) cap.holes = (cap.holes || []).concat([{ pts: circle(x, r, r, rr, 'yz'), far: circle(x + dx * (o.depth || L), r, r, rr, 'yz'), thru }]); }
        else { const k = Math.max(0, C.findIndex(c => o.u >= c.x0 - 0.01 && o.u <= c.x1 + 0.01)), q = out[tops[k]]; q.holes = (q.holes || []).concat([{ pts: circle(o.u, C[k].y1, r, rr, 'xz'), far: circle(o.u, thru ? C[k].y0 : C[k].y1 - o.depth, r, rr, 'xz'), thru }]); }
      }
      return out;
    }
    const C = G.cells(p), LV = G.localVerts(p);
    const s0 = LV[0][0], s1 = LV[3][0], e0 = L - LV[1][0], e1 = L - LV[2][0];
    const xs = (y, first, last, x0, x1) => [x0 + (first ? s0 + (s1 - s0) * y / T : 0), x1 - (last ? e0 + (e1 - e0) * y / T : 0)];
    const covers = (a, b) => a && a.y0 <= b.y0 + 0.01 && a.y1 >= b.y1 - 0.01 && a.z0 <= b.z0 + 0.01 && a.z1 >= b.z1 - 0.01;
    C.forEach((c, k) => {
      const first = k === 0, last = k === C.length - 1;
      const [a0, b0] = xs(c.y0, first, last, c.x0, c.x1), [a1, b1] = xs(c.y1, first, last, c.x0, c.x1);
      const V = [[a0, c.y0, c.z0], [b0, c.y0, c.z0], [b1, c.y1, c.z0], [a1, c.y1, c.z0], [a0, c.y0, c.z1], [b0, c.y0, c.z1], [b1, c.y1, c.z1], [a1, c.y1, c.z1]];
      const inside = [(c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, (c.z0 + c.z1) / 2];
      for (const F of G.FACES) {
        if (F.f === 'start' && !first && covers(C[k - 1], c)) continue;
        if (F.f === 'end' && !last && covers(C[k + 1], c)) continue;
        out.push({ pts: F.i.map(i => V[i]), f: F.f, k, inside, cell: c, outer: F.f === 'start' ? first : F.f === 'end' ? last : true });
      }
    });
    // Holes go on the surface of the cell they're drilled into, with their far end (or the way through).
    const on = (k, f) => out.find(x => x.k === k && x.f === f);
    const cellAt = u => Math.max(0, C.findIndex(c => u >= c.x0 - 0.01 && u <= c.x1 + 0.01));
    const put = (srf, h) => { if (srf) srf.holes = (srf.holes || []).concat([h]); };
    for (const o of p.ops) if (o.type === 'hole' && C.length) {
      const rr = o.d / 2, thru = !o.depth;
      if (o.face === 'face') { const k = cellAt(o.u), c = C[k]; put(on(k, 'top'), { pts: circle(o.u, c.y1, o.v, rr, 'xz'), far: circle(o.u, thru ? c.y0 : Math.max(c.y0, c.y1 - o.depth), o.v, rr, 'xz'), thru }); if (thru) put(on(k, 'bottom'), { pts: circle(o.u, c.y0, o.v, rr, 'xz'), far: circle(o.u, c.y1, o.v, rr, 'xz'), thru }); }
      else if (o.face === 'edge') { const k = cellAt(o.u), c = C[k]; put(on(k, 'front'), { pts: circle(o.u, o.v, c.z1, rr, 'xy'), far: circle(o.u, o.v, thru ? c.z0 : Math.max(c.z0, c.z1 - o.depth), rr, 'xy'), thru }); if (thru) put(on(k, 'back'), { pts: circle(o.u, o.v, c.z0, rr, 'xy'), far: circle(o.u, o.v, c.z1, rr, 'xy'), thru }); }
      else if (o.face === 'start') put(on(0, 'start'), { pts: circle(s0 + (s1 - s0) * o.v / T, o.v, o.u, rr, 'yz'), far: circle(Math.min(L, o.depth || L), o.v, o.u, rr, 'yz'), thru });
      else put(on(C.length - 1, 'end'), { pts: circle(L - e0 - (e1 - e0) * o.v / T, o.v, o.u, rr, 'yz'), far: circle(Math.max(0, L - (o.depth || L)), o.v, o.u, rr, 'yz'), thru });
    }
    return out;
  }
  const poly = (pts, close) => { ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); if (close !== false) ctx.closePath(); };
  function arrow(a, b, color, px) {  // a world arrow from a to b
    const A = proj(a), B = proj(b), ang = Math.atan2(B[1] - A[1], B[0] - A[0]), h = 9 * px;
    ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = 2.5 * px;
    ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(B[0], B[1]); ctx.lineTo(B[0] - h * Math.cos(ang - 0.45), B[1] - h * Math.sin(ang - 0.45)); ctx.lineTo(B[0] - h * Math.cos(ang + 0.45), B[1] - h * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill();
  }
  function gizmo(px) {  // handles showing what a drag on the chosen piece does
    const ids = moveIds(), ps = ids.map(id => S.getP(d, id)).filter(Boolean);
    if (!ps.length) return;
    const bs = ps.map(G.aabb), lo = [0, 1, 2].map(i => Math.min(...bs.map(b => b.min[i]))), hi = [0, 1, 2].map(i => Math.max(...bs.map(b => b.max[i])));
    const c = [0, 1, 2].map(i => (lo[i] + hi[i]) / 2), r = Math.max(70, Math.min(260, Math.max(hi[0] - lo[0], hi[2] - lo[2]) * 0.4));
    const X = dark ? '#ff8a80' : '#c62828', Y = dark ? '#8be39a' : '#2e7d32', Z = dark ? '#8ab4ff' : '#1e5aa8';
    ctx.save(); ctx.globalAlpha = drag ? 0.5 : 0.95;
    if (mode === 'move') { const y = lo[1]; for (const s2 of [1, -1]) { arrow([c[0], y, c[2]], [c[0] + s2 * (hi[0] - lo[0]) / 2 + s2 * 60, y, c[2]], X, px); arrow([c[0], y, c[2]], [c[0], y, c[2] + s2 * (hi[2] - lo[2]) / 2 + s2 * 60], Z, px); } }
    if (mode === 'lift') { arrow(c, [c[0], hi[1] + 90, c[2]], Y, px); arrow(c, [c[0], Math.max(0, lo[1] - 90), c[2]], Y, px); }
    if (mode === 'spin' || mode === 'tilt') {
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const a = (i / 40) * Math.PI * 1.6 - 0.8;
        pts.push(proj(mode === 'spin' ? [c[0] + Math.cos(a) * r, lo[1] + 2, c[2] + Math.sin(a) * r] : tiltAxisX() ? [c[0], c[1] + Math.cos(a) * r, c[2] + Math.sin(a) * r] : [c[0] + Math.sin(a) * r, c[1] + Math.cos(a) * r, c[2]]));
      }
      ctx.strokeStyle = mode === 'spin' ? Y : X; ctx.lineWidth = 2.5 * px; poly(pts, false); ctx.stroke();
      const e = pts[pts.length - 1], f = pts[pts.length - 3], ang = Math.atan2(e[1] - f[1], e[0] - f[0]), h = 9 * px;
      ctx.fillStyle = ctx.strokeStyle; ctx.beginPath(); ctx.moveTo(e[0], e[1]); ctx.lineTo(e[0] - h * Math.cos(ang - 0.45), e[1] - h * Math.sin(ang - 0.45)); ctx.lineTo(e[0] - h * Math.cos(ang + 0.45), e[1] - h * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  function draw() {
    if (!cv || !cv.width) return;
    S.applyMotion(d);
    const W = cv.width, H = cv.height, px = cv.clientWidth ? cv.width / cv.clientWidth : Math.max(1, Math.min(W, H) / 300);
    ctx.clearRect(0, 0, W, H);
    const bg = dark ? [20, 28, 38] : [251, 248, 241];
    ctx.fillStyle = rgb(bg, 1); ctx.fillRect(0, 0, W, H);
    // Floor grid, every 100 mm.
    const b = G.designBox(d), pad = 300;
    const gx0 = Math.floor((b.min[0] - pad) / 100) * 100, gx1 = Math.ceil((b.max[0] + pad) / 100) * 100;
    const gz0 = Math.floor((b.min[2] - pad) / 100) * 100, gz1 = Math.ceil((b.max[2] + pad) / 100) * 100;
    ctx.lineWidth = 1 * px; ctx.strokeStyle = dark ? 'rgba(140,180,230,.13)' : 'rgba(30,90,168,.10)';
    ctx.beginPath();
    for (let x = gx0; x <= gx1; x += 100) { const a = proj([x, 0, gz0]), c = proj([x, 0, gz1]); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); }
    for (let z = gz0; z <= gz1; z += 100) { const a = proj([gx0, 0, z]), c = proj([gx1, 0, z]); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); }
    ctx.stroke();
    // Shadows on the floor.
    ctx.fillStyle = dark ? 'rgba(0,0,0,.35)' : 'rgba(60,40,20,.10)';
    for (const p of d.pieces) {
      if ((S.MATERIALS[p.material] || {}).mesh) continue;  // light passes through mesh
      const hull = hull2(G.verts(p).map(v => proj([v[0], 0, v[2]])).map(q => [q[0], q[1]]));
      if (hull.length > 2) { poly(hull); ctx.fill(); }
    }
    // Faces, far to near.
    const faces = [], mv = new Set(drag ? drag.ids : []);
    for (const p of d.pieces) {
      const R = G.rot(p), m = S.MATERIALS[p.material], u = res && res.pieces[p.id];
      const base = u != null ? stressColor(u) : m.color, smooth = p.shape !== 'board';
      for (const sf of surfaces(p)) {
        const q = sf.pts.map(v => camPt(G.toWorld(p, R, v))), inC = camPt(G.toWorld(p, R, sf.inside));
        const n0 = sf.pts.length;
        let n = crossv(subv(q[1], q[0]), subv(q[n0 - 1], q[0]));
        if (Math.hypot(...n) < 1e-9) n = crossv(subv(q[2], q[1]), subv(q[0], q[1]));
        const fc = q.reduce((s2, v) => [s2[0] + v[0] / n0, s2[1] + v[1] / n0, s2[2] + v[2] / n0], [0, 0, 0]);
        if (dotv(n, subv(fc, inC)) < 0) n = n.map(x => -x);
        const nl = Math.hypot(...n) || 1; n = n.map(x => x / nl);
        const toCam = cam.ortho ? [0, 0, 1] : subv([0, 0, cam.dist], fc);
        if (dotv(n, toCam) <= 0) continue;
        const shade = 0.55 + 0.45 * Math.max(0, dotv(n, light)), endGrain = sf.f === 'start' || sf.f === 'end';
        faces.push({ p, sf, depth: -fc[2], pts: q.map(screen), color: rgb(base, shade * (endGrain ? 0.84 : 1)), R, grain: !endGrain && u == null && !sf.round && !sf.mesh && sf.f !== 'side', smooth, moving: mv.has(p.id) });
      }
    }
    faces.sort((a, b2) => b2.depth - a.depth);
    drawn = [];
    const selC = dark ? '#ffb45e' : '#c25e00', snapC = dark ? '#8ab4ff' : '#1e5aa8';
    for (const f of faces) {
      poly(f.pts);
      if (f.sf.mesh) {  // a faint sheet, and the wires across it
        ctx.save(); ctx.globalAlpha = 0.16; ctx.fillStyle = f.color; ctx.fill(); ctx.restore();
        const m = S.MATERIALS[f.p.material], y = f.sf.pts[0][1], P2 = v => proj(G.toWorld(f.p, f.R, v));
        const sx = Math.max(m.hole, f.p.L / 48), sz = Math.max(m.hole, f.p.W / 48);
        ctx.strokeStyle = dark ? 'rgba(200,210,220,.55)' : 'rgba(80,90,100,.6)'; ctx.lineWidth = 0.8 * px; ctx.beginPath();
        for (let x = sx; x < f.p.L - 1; x += sx) { const a = P2([x, y, 0]), b2 = P2([x, y, f.p.W]); ctx.moveTo(a[0], a[1]); ctx.lineTo(b2[0], b2[1]); }
        for (let z = sz; z < f.p.W - 1; z += sz) { const a = P2([0, y, z]), b2 = P2([f.p.L, y, z]); ctx.moveTo(a[0], a[1]); ctx.lineTo(b2[0], b2[1]); }
        ctx.stroke();
      } else { ctx.fillStyle = f.color; ctx.fill(); }
      if (f.grain) {  // a few grain lines along the length
        ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(90,55,25,.13)'; ctx.lineWidth = 1 * px;
        const [a, b2, c, e] = f.pts;
        for (let t = 0.2; t < 1; t += 0.2) {
          const s0 = [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t], s1 = [b2[0] + (c[0] - b2[0]) * t, b2[1] + (c[1] - b2[1]) * t];
          ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(s1[0], s1[1]); ctx.stroke();
        }
        ctx.restore();
      }
      const isSel = f.p.id === sel || hl.has(f.p.id) || (f.moving && f.p.id !== sel), isSnap = drag && drag.snap === f.p.id;
      ctx.strokeStyle = isSnap ? snapC : isSel ? selC : f.smooth ? f.color : (dark ? 'rgba(255,240,220,.28)' : 'rgba(60,35,15,.45)');
      ctx.lineWidth = (isSnap ? 2.6 : isSel ? (f.smooth ? 1.2 : 2.4) : 1) * px;
      poly(f.pts); ctx.stroke();
      for (const h of f.sf.holes || []) {  // a real hole: its mouth, the bore, and the way through
        const mouth = h.pts.map(v => proj(G.toWorld(f.p, f.R, v))), far = h.far.map(v => proj(G.toWorld(f.p, f.R, v)));
        ctx.save(); poly(mouth); ctx.fillStyle = 'rgba(40,24,10,.92)'; ctx.fill(); ctx.clip();
        poly(far); ctx.fillStyle = h.thru ? rgb(bg, 0.92) : 'rgba(12,6,2,.95)'; ctx.fill();
        ctx.restore();
        poly(mouth); ctx.strokeStyle = 'rgba(30,15,5,.8)'; ctx.lineWidth = 1 * px; ctx.stroke();
      }
      drawn.push({ id: f.p.id, pts: f.pts });
    }
    // The test load, as arrows on the loaded pieces.
    if (res && res.loaded && res.kg > 0) {
      ctx.strokeStyle = ctx.fillStyle = dark ? '#ff9a8f' : '#b3261e'; ctx.lineWidth = 2 * px; ctx.font = `${12 * px}px Inter,system-ui,sans-serif`;
      for (const id of res.loaded) {
        const p = S.getP(d, id); if (!p) continue;
        const bb = G.aabb(p), c = [(bb.min[0] + bb.max[0]) / 2, bb.max[1], (bb.min[2] + bb.max[2]) / 2];
        const a = proj([c[0], c[1] + 120, c[2]]), e = proj(c);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(e[0], e[1]); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(e[0], e[1]); ctx.lineTo(e[0] - 5 * px, e[1] - 9 * px); ctx.lineTo(e[0] + 5 * px, e[1] - 9 * px); ctx.fill();
      }
      const first = S.getP(d, res.loaded[0]);
      if (first) { const bb = G.aabb(first), a = proj([(bb.min[0] + bb.max[0]) / 2, bb.max[1] + 130, (bb.min[2] + bb.max[2]) / 2]); ctx.fillText(`${res.kg} kg`, a[0] + 6 * px, a[1]); }
    }
    if (bare) return;
    if (sel && S.getP(d, sel)) { if (simple) nameTag(px); else gizmo(px); }
    const dims = el.querySelector('.simdims');
    if (dims) dims.textContent = d.pieces.length ? `${r0(b.max[0] - b.min[0])} W × ${r0(b.max[2] - b.min[2])} D × ${r0(b.max[1] - b.min[1])} H mm` : simple ? 'Pick a design or say what to build' : 'Add a piece to start';
    const live = el.querySelector('.simlive');
    if (live) {
      const read = drag && drag.moved && drag.read;
      live.hidden = !(res || read) || !!joinQ.length;
      live.textContent = [read, res && res.headline].filter(Boolean).join(' · ');
      live.className = `simlive ${res ? VERDICT[res.verdict] || 'warn' : ''}`;
    }
  }
  // The chosen piece's name and size on a label above it (the simple workbench, where tapping only chooses).
  function nameTag(px) {
    const p = S.getP(d, sel), bb = G.aabb(p);
    const top = proj([(bb.min[0] + bb.max[0]) / 2, bb.max[1], (bb.min[2] + bb.max[2]) / 2]);
    const size = p.shape === 'rod' ? `${r0(p.L)} long, Ø${r0(p.W)}` : `${r0(p.L)} × ${r0(p.W)} × ${r0(p.T)}`;
    const name = p.name.length > 28 ? p.name.slice(0, 27) + '…' : p.name;
    ctx.save(); ctx.font = `600 ${13 * px}px Inter,system-ui,sans-serif`;
    const w1 = ctx.measureText(name).width; ctx.font = `${11 * px}px Inter,system-ui,sans-serif`;
    const w2 = ctx.measureText(size + ' mm').width, w = Math.max(w1, w2) + 16 * px, h = 38 * px;
    const x = Math.max(4 * px, Math.min(cv.width - w - 4 * px, top[0] - w / 2)), y = Math.max(4 * px, top[1] - h - 12 * px);
    ctx.fillStyle = dark ? 'rgba(30,26,22,.94)' : 'rgba(255,255,255,.96)'; ctx.strokeStyle = dark ? '#ffb45e' : '#c25e00'; ctx.lineWidth = 1.5 * px;
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, 8 * px); else ctx.rect(x, y, w, h); ctx.fill(); ctx.stroke();
    const ax = Math.max(x + 10 * px, Math.min(x + w - 10 * px, top[0]));  // a little pointer down to the piece
    ctx.beginPath(); ctx.moveTo(ax - 6 * px, y + h); ctx.lineTo(ax, y + h + 7 * px); ctx.lineTo(ax + 6 * px, y + h); ctx.fill();
    ctx.fillStyle = dark ? '#f4ece2' : '#2a1d12'; ctx.textBaseline = 'top';
    ctx.font = `600 ${13 * px}px Inter,system-ui,sans-serif`; ctx.fillText(name, x + 8 * px, y + 5 * px);
    ctx.fillStyle = dark ? '#c9bcae' : '#6b5a4a'; ctx.font = `${11 * px}px Inter,system-ui,sans-serif`; ctx.fillText(size + ' mm', x + 8 * px, y + 22 * px);
    ctx.restore();
  }
  const subv = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dotv = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const crossv = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function hull2(P) {
    P = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (P.length < 3) return P;
    const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = [];
    for (const p of P) { while (lo.length >= 2 && c(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of P.reverse()) { while (hi.length >= 2 && c(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
    return lo.slice(0, -1).concat(hi.slice(0, -1));
  }
  function pick(x, y) {
    for (let i = drawn.length - 1; i >= 0; i--) {
      const P2 = drawn[i].pts;
      let inside = false;
      for (let a = 0, b = P2.length - 1; a < P2.length; b = a++) {
        if (((P2[a][1] > y) !== (P2[b][1] > y)) && (x < (P2[b][0] - P2[a][0]) * (y - P2[a][1]) / (P2[b][1] - P2[a][1]) + P2[a][0])) inside = !inside;
      }
      if (inside) return drawn[i].id;
    }
    return null;
  }
  function size() {
    if (!cv) return;
    const w = cv.clientWidth, h = cv.clientHeight, k = window.devicePixelRatio || 1;
    if (!w || !h) return;
    if (cv.width !== r0(w * k) || cv.height !== r0(h * k)) { cv.width = r0(w * k); cv.height = r0(h * k); }
    draw();
  }

  // ---------- moving pieces by hand ----------
  // The pieces a drag moves: the chosen one, or everything joined to it.
  function groupOf(id) {
    const seen = new Set([id]), q = [id];
    while (q.length) { const x = q.shift(); for (const j of d.joints) if (j.a === x || j.b === x) { const o = j.a === x ? j.b : j.a; if (!seen.has(o)) { seen.add(o); q.push(o); } } }
    return [...seen];
  }
  const moveIds = () => (!sel ? [] : together ? groupOf(sel) : [sel]);
  const camFwd = () => rotInv([0, 0, -1]);
  const tiltAxisX = () => { const f = camFwd(); return Math.abs(f[0]) > Math.abs(f[2]); };  // looking from the side
  function rotInv(c) {
    const y = cam.yaw * Math.PI / 180, ph = cam.pitch * Math.PI / 180;
    const y0 = c[1] * Math.cos(ph) + c[2] * Math.sin(ph), z1 = -c[1] * Math.sin(ph) + c[2] * Math.cos(ph);
    return [c[0] * Math.cos(y) - z1 * Math.sin(y), y0, c[0] * Math.sin(y) + z1 * Math.cos(y)];
  }
  function ray(sx, sy) {  // the line from the eye through a canvas pixel, in the world
    const W = cv.width, H = cv.height, k0 = Math.min(W, H) * 1.15 / cam.dist;
    const cx = (sx - W / 2) / k0, cy = -(sy - H / 2) / k0;
    const o = cam.ortho ? [cx, cy, cam.dist] : [0, 0, cam.dist], dir = cam.ortho ? [0, 0, -1] : [cx, cy, -cam.dist];
    const ow = rotInv(o);
    return { o: [ow[0] + cam.target[0], ow[1] + cam.target[1], ow[2] + cam.target[2]], d: rotInv(dir) };
  }
  function hitPlane(r, pt, n) {
    const den = dotv(r.d, n);
    if (Math.abs(den) < 1e-6) return null;
    const t = dotv(subv(pt, r.o), n) / den;
    return t > 0 ? [r.o[0] + r.d[0] * t, r.o[1] + r.d[1] * t, r.o[2] + r.d[2] * t] : null;
  }
  const boxOf = ps => { const bs = ps.map(G.aabb); return { min: [0, 1, 2].map(i => Math.min(...bs.map(b => b.min[i]))), max: [0, 1, 2].map(i => Math.max(...bs.map(b => b.max[i]))) }; };
  const mmPerPx = c => { const W = cv.width, H = cv.height, f = Math.min(W, H) * 1.15, k = cam.ortho ? f / cam.dist : f / Math.max(cam.dist - camPt(c)[2], 1); return (window.devicePixelRatio || 1) / k; };
  const snapTo = (v, st) => Math.round(v / st) * st;

  function startDrag(x, y, ids) {
    const ps = ids.map(id => S.getP(d, id)), box = boxOf(ps), c = [0, 1, 2].map(i => (box.min[i] + box.max[i]) / 2);
    const f = camFwd(), n = [f[0], 0, f[2]], nl = Math.hypot(n[0], n[2]) || 1;
    drag = {
      ids, start: JSON.stringify(d), x, y, box, c, moved: false, snap: null, read: '',
      // Move slides on the floor's plane; seen from the front or side, on the upright plane facing you.
      plane: mode === 'lift' || Math.abs(f[1]) < 0.35 ? { pt: c, n: [n[0] / nl, 0, n[2] / nl] } : { pt: c, n: [0, 1, 0] },
      others: d.pieces.filter(p => !ids.includes(p.id)).map(p => ({ id: p.id, b: G.aabb(p) })),
      thr: 14 * mmPerPx(c), p0: S.getP(d, sel),
    };
    drag.hit0 = hitPlane(ray(x, y), drag.plane.pt, drag.plane.n);
  }
  function dragTo(x, y) {
    const D = drag;
    if (!D.moved && Math.hypot(x - D.x, y - D.y) < 4 * (window.devicePixelRatio || 1)) return;
    D.moved = true;
    d = S.load(JSON.parse(D.start));  // start from where it was, then apply the whole move
    const st = posStep, thr = D.thr, M = D.box;
    D.snap = null;
    if (mode === 'move' || mode === 'lift') {
      let h = hitPlane(ray(x, y), D.plane.pt, D.plane.n), h0 = D.hit0;
      if (!h || !h0) { const k = mmPerPx(D.c) / (window.devicePixelRatio || 1); h0 = [0, 0, 0]; h = [0, -(y - D.y) * k, 0]; }  // looking straight down: up/down follows the finger
      const dv = [0, 0, 0];
      const axes = mode === 'move' ? [0, 2] : [1];
      for (const i of axes) dv[i] = Math.abs(h[i] - h0[i]) < 0.5 ? 0 : snapTo(D.p0.pos[i] + h[i] - h0[i], st) - D.p0.pos[i];
      if (mode === 'lift') dv[1] = Math.max(dv[1], -M.min[1]);
      // Magnets: faces that come close snap together (touching), or line up (flush).
      const ov = (a0, a1, b0, b1, m) => a0 < b1 + m && a1 > b0 - m;
      // A magnet that would push it into some other piece is ignored.
      const inside = (v, B) => [0, 1, 2].every(k => M.min[k] + v[k] < B.max[k] - 1 && M.max[k] + v[k] > B.min[k] + 1);
      for (const i of axes) {
        let best = null;
        const lo = M.min[i] + dv[i], hi = M.max[i] + dv[i];
        const free = D.others.filter(o => !inside(dv, o.b));
        const cand = (adj, id, touch) => {
          if (!(Math.abs(adj) < thr && (!best || Math.abs(adj) < Math.abs(best.adj) - 0.01 || (touch && !best.touch && Math.abs(adj) <= Math.abs(best.adj) + 0.01)))) return;
          const v = dv.slice(); v[i] += adj;
          if (free.some(o => inside(v, o.b))) return;
          best = { adj, id, touch };
        };
        if (i === 1) cand(-lo, null, true);  // the floor
        for (const o of D.others) {
          const B = o.b, js = [0, 1, 2].filter(k => k !== i);
          const near = js.every(k => ov(M.min[k] + dv[k], M.max[k] + dv[k], B.min[k], B.max[k], -1));
          const close = (i === 1 ? [0, 2] : [2 - i]).every(k => ov(M.min[k] + dv[k], M.max[k] + dv[k], B.min[k], B.max[k], thr));
          if (near) { cand(B.max[i] - lo, o.id, true); cand(B.min[i] - hi, o.id, true); }
          if (close && !near) { cand(B.min[i] - lo, o.id, false); cand(B.max[i] - hi, o.id, false); }  // lining up edges, never into each other
        }
        if (best) { dv[i] += best.adj; if (best.id) D.snap = best.id; }
      }
      S.moveBy(d, D.ids, dv);
      D.read = mode === 'move' ? `Moved ${r0(dv[0])} left–right, ${r0(dv[2])} back–front (mm)` : `${r0(M.min[1] + dv[1])} mm off the floor`;
    } else if (mode === 'spin') {
      let deg = (x - D.x) / (window.devicePixelRatio || 1) * 0.6;
      deg = Math.abs(deg - snapTo(deg, 90)) < 5 ? snapTo(deg, 90) : snapTo(deg, 5);
      S.spinBy(d, D.ids, deg);
      D.read = `Spun ${r0(deg)}°`;
    } else if (mode === 'tilt') {
      const k = (window.devicePixelRatio || 1), dx = (x - D.x) / k * 0.35, dy = (y - D.y) / k * 0.35, f = camFwd(), p0 = D.p0;
      const side = tiltAxisX();
      let tx = p0.tiltX + (side ? -dx * Math.sign(f[0]) : dy), tz = p0.tiltZ + (side ? dy : -dx * Math.sign(-f[2] || 1));
      const snapA = a => (Math.abs(a) < 2 ? 0 : Math.round(a));
      tx = Math.max(-89, Math.min(89, snapA(tx))); tz = Math.max(-89, Math.min(89, snapA(tz)));
      S.turnPiece(d, sel, { tiltX: tx, tiltZ: tz });
      D.read = `Tilt ${tx}° front–back, ${tz}° left–right`;
    }
    schedule();
  }
  function endDrag() {
    const D = drag;
    drag = null;
    if (!D || !D.moved) { draw(); return; }
    undo.push(D.start); if (undo.length > 60) undo.shift(); redo = [];
    // Joints that came apart are undone; with doors and drawers shut, so a hinge isn't counted as apart.
    const shut = S.load(JSON.parse(JSON.stringify(d)));
    for (const j of shut.joints) if (j.motion) j.motion.open = 0;
    S.applyMotion(shut);
    const gone = d.joints.filter(j => (D.ids.includes(j.a) !== D.ids.includes(j.b)) && G.gap(S.getP(shut, j.a), S.getP(shut, j.b)) > 1.5);
    if (gone.length) { d.joints = d.joints.filter(j => !gone.includes(j)); flash(`It came away from ${[...new Set(gone.map(j => pname(D.ids.includes(j.a) ? j.b : j.a)))].join(', ')}. Undo puts it back.`); }
    // New contacts: offer to fix them together.
    S.applyMotion(d);
    joinQ = [];
    for (const id of D.ids) for (const o of d.pieces) {
      if (D.ids.includes(o.id) || d.joints.some(j => (j.a === id && j.b === o.id) || (j.a === o.id && j.b === id))) continue;
      if (joinQ.some(q => q.b === o.id)) continue;
      if (G.touching(S.getP(d, id), o)) joinQ.push({ a: id, b: o.id });
    }
    if (res) res = S.test(d, testOpts());
    save(); draw(); panel(); prompt();
  }
  function schedule() {
    if (frame) return;
    frame = requestAnimationFrame(() => { frame = 0; if (res) res = S.test(d, testOpts()); draw(); });
  }
  function prompt() {  // "Now touching X. Fix it with…"
    const box = el.querySelector('.simjoin');
    if (!box) return;
    const q = joinQ[0];
    box.hidden = !q;
    if (!q) return;
    const kinds = ['screw', 'nail', 'dowel', 'bolt', 'glue', 'housing', 'mortise', 'hinge', 'slide'];
    box.innerHTML = `<p><b>${esc(pname(q.a))}</b> now touches <b>${esc(pname(q.b))}</b>. Fix them together with:</p>
      <div class="simseg">${kinds.map(k => `<button type="button" class="chip" data-jp="${k}">${esc(S.FASTENERS[k].n.replace(' (cut a slot)', '').replace(' (pairs)', ''))}</button>`).join('')}<button type="button" class="chip" data-jp="">Leave it loose</button></div>`;
  }
  function animateOpen(j, to) {
    undo.push(JSON.stringify(d)); redo = [];
    const from = j.motion.open, t0 = performance.now(), id = j.id;
    const step = now => {
      const k = Math.min(1, (now - t0) / 380), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      S.setOpen(d, id, from + (to - from) * e);
      if (res) res = S.test(d, testOpts());
      draw();
      if (k < 1) requestAnimationFrame(step); else { save(); panel(); }
    };
    requestAnimationFrame(step);
  }

  // ---------- touch and mouse on the 3D view ----------
  function bindStage() {
    const pts = new Map();
    let moved = false, last = null, pinch = null;
    const xy = e => { const rect = cv.getBoundingClientRect(), k = cv.width / rect.width; return [(e.clientX - rect.left) * k, (e.clientY - rect.top) * k]; };
    cv.addEventListener('pointerdown', e => {
      try { cv.setPointerCapture(e.pointerId); } catch (er) { /* synthetic pointer */ } pts.set(e.pointerId, [e.clientX, e.clientY]); moved = false; last = [e.clientX, e.clientY]; pinch = null;
      if (pts.size === 1 && sel && !picking && !simple) {
        const [x, y] = xy(e), id = pick(x, y), ids = moveIds();
        if (id && ids.includes(id)) startDrag(x, y, ids);
      }
      if (pts.size > 1 && drag) { d = S.load(JSON.parse(drag.start)); drag = null; draw(); }
    });
    cv.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) {  // hovering with a mouse: show that the chosen piece can be dragged
        if (e.pointerType === 'mouse' && sel && !simple) { const [x, y] = xy(e), id = pick(x, y); cv.style.cursor = id && moveIds().includes(id) ? 'move' : 'grab'; }
        return;
      }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (drag && pts.size === 1) { const [x, y] = xy(e); dragTo(x, y); moved = drag.moved; return; }
      if (pts.size === 1) {
        const dx = e.clientX - last[0], dy = e.clientY - last[1];
        if (Math.abs(dx) + Math.abs(dy) > 2 || moved) {
          moved = true; cam.yaw += dx * 0.45; cam.pitch = Math.max(-15, Math.min(89.9, cam.pitch + dy * 0.35));
          if (cam.ortho) cam.ortho = false;
          last = [e.clientX, e.clientY]; draw();
        }
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()], dist = Math.hypot(a[0] - b[0], a[1] - b[1]), mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (pinch) {
          cam.dist = Math.max(150, Math.min(20000, cam.dist * pinch.dist / dist));
          const k = cam.dist / (Math.min(cv.clientWidth, cv.clientHeight) * 1.15);
          const y = cam.yaw * Math.PI / 180, dx = (mid[0] - pinch.mid[0]) * k, dy = (mid[1] - pinch.mid[1]) * k;
          cam.target = [cam.target[0] - dx * Math.cos(y), cam.target[1] + dy, cam.target[2] - dx * Math.sin(y)];
          draw();
        }
        pinch = { dist, mid }; moved = true;
      }
    });
    const up = e => {
      const was = pts.has(e.pointerId);
      pts.delete(e.pointerId);
      if (drag) { if (!pts.size) endDrag(); return; }
      if (!was || moved || pts.size) return;
      const [x, y] = xy(e), id = pick(x, y);
      if (simple) { choose(id); return; }
      if (picking) { if (id && id !== sel) { att.target = id; picking = false; panel(); draw(); } return; }
      sel = id; joinQ = []; prompt();
      if (sheet && sheet !== 'add' && sheet !== 'test' && sheet !== 'list') sheet = sel ? sheet : null;
      panel(); draw();
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', e => { pts.delete(e.pointerId); if (drag && !pts.size) { d = S.load(JSON.parse(drag.start)); drag = null; draw(); } });
    cv.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(150, Math.min(20000, cam.dist * Math.exp(e.deltaY * 0.0015))); draw(); }, { passive: false });
    // Keys: arrows move the chosen piece (by the step), Page Up/Down lift it.
    window.addEventListener('keydown', e => {
      if (simple || !sel || !el.offsetParent || /INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) return;
      const k = { ArrowLeft: [-1, 0, 0], ArrowRight: [1, 0, 0], ArrowUp: [0, 0, -1], ArrowDown: [0, 0, 1], PageUp: [0, 1, 0], PageDown: [0, -1, 0] }[e.key];
      if (!k) return;
      e.preventDefault();
      change(() => S.moveBy(d, moveIds(), k.map(v => v * posStep)));
    });
  }

  // ---------- the panel under the view ----------
  const num = (k, v, step, unit, extra) => `<div class="sst"><button type="button" class="chip" data-k="${k}" data-d="${-step}" aria-label="Less">−</button><input class="t" type="number" inputmode="decimal" data-k="${k}" value="${esc(v)}"${extra || ''}><button type="button" class="chip" data-k="${k}" data-d="${step}" aria-label="More">+</button><span class="small">${unit || 'mm'}</span></div>`;
  const field = (label, html, hint) => `<label class="f simf"><span>${label}${hint ? ` <span class="small">${hint}</span>` : ''}</span>${html}</label>`;
  const opts = (list, v) => list.map(([k, n]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(n)}</option>`).join('');
  const inch = v => `≈ ${r1(v / 25.4)}″`;
  const MATS = () => Object.entries(S.MATERIALS).map(([k, m]) => [k, m.n]);
  const pname = id => { const p = S.getP(d, id); return p ? p.name : '?'; };

  function panel() {
    const box = el.querySelector('.simpanel'), p = P();
    el.querySelectorAll('[data-tool]').forEach(b => {
      const t = b.dataset.tool;
      b.disabled = ['attach', 'drill', 'cut', 'copy', 'delete'].includes(t) && !p;
      b.setAttribute('aria-pressed', String(sheet === t));
    });
    el.querySelector('[data-act=undo]').disabled = !undo.length;
    el.querySelector('[data-act=redo]').disabled = !redo.length;
    modebar();
    let h = '';
    if (sheet === 'presets') {
      h = `<h3>Start from a design</h3><p class="small">Pick one to change into your own, or start empty. Your design now is kept: Undo brings it back.</p>
      <div class="simgal">${Object.entries(S.TEMPLATES).map(([k, n]) => `<button type="button" class="simcard" data-preset="${k}"><canvas data-thumb="${k}" width="320" height="220" aria-hidden="true"></canvas><span>${esc(n)}</span></button>`).join('')}</div>
      ${window.BuildPack ? `<h3>Open a design code</h3><p class="small">Got a build kit pack from a family? Paste its design code (it starts with LBM1.) to open the exact design.</p>
      <textarea class="t simcode" rows="2" aria-label="Design code" placeholder="LBM1.…"></textarea><p class="err simcodeerr" role="alert"></p>
      <div class="cbtns"><button type="button" class="btn sm" data-act="opencode">Open it</button></div>` : ''}
      <div class="cbtns"><button type="button" class="btn ghost" data-act="close">Keep my design</button></div>`;
    } else if (sheet === 'add') {
      h = `<h3>Add a piece</h3>
      ${field('Name', `<input class="t" data-a="name" value="${esc(add.name)}" maxlength="40">`)}
      ${field('Shape', `<div class="simseg">${Object.entries(S.SHAPES).map(([k, n]) => `<button type="button" class="chip" data-a="shape" data-v="${k}" aria-pressed="${add.shape === k}">${esc(n)}</button>`).join('')}</div>`)}
      ${field('Timber', `<select class="t" data-a="stock">${opts(S.STOCK.filter(x => (x.shape === 'rod') === (add.shape === 'rod')).map(x => [x.id, x.n]).concat([['custom', 'Custom size']]), add.stock)}</select>`)}
      ${field('Material', `<select class="t" data-a="material">${opts(MATS(), add.material)}</select>`)}
      ${add.shape === 'rod' ? `<div class="simrow2">${field('Length', `<input class="t" type="number" inputmode="decimal" data-a="L" value="${add.L}">`, 'mm')}${field('Diameter', `<input class="t" type="number" inputmode="decimal" data-a="W" value="${add.W}">`, 'mm')}</div>`
        : `<div class="simrow3">${field('Length', `<input class="t" type="number" inputmode="decimal" data-a="L" value="${add.L}">`, 'mm')}${field('Width', `<input class="t" type="number" inputmode="decimal" data-a="W" value="${add.W}">`, 'mm')}${field('Thickness', `<input class="t" type="number" inputmode="decimal" data-a="T" value="${add.T}">`, 'mm')}</div>`}
      ${add.shape === 'curve' ? field('Curve', `<input class="t" type="number" inputmode="decimal" data-a="rise" value="${add.rise}">`, 'mm the middle sits off a straight line (minus curves the other way)') : ''}
      ${field('How it lies', `<div class="simseg">${[['flat', 'Flat'], ['edge', 'On edge'], ['upright', 'Upright']].map(([k, n]) => `<button type="button" class="chip" data-a="orient" data-v="${k}" aria-pressed="${add.orient === k}">${n}</button>`).join('')}</div>`)}
      ${field('Where', `<select class="t" data-a="place">${opts([['beside', 'Beside the design'], ...(p ? [['ontop', `On top of ${p.name}`]] : []), ['origin', 'At the corner (0, 0, 0)']], add.place)}</select>`)}
      <div class="cbtns"><button type="button" class="btn" data-act="add">Add the piece</button><button type="button" class="btn ghost" data-act="close">Cancel</button></div>`;
    } else if (sheet === 'attach' && p) {
      const others = d.pieces.filter(q => q.id !== p.id);
      const tgt = att.target && S.getP(d, att.target) ? att.target : null;
      const axes = ['x', 'y', 'z'].filter(k => ({ top: 'y', bottom: 'y', left: 'x', right: 'x', front: 'z', back: 'z' })[att.side] !== k);
      const F = S.FASTENERS[att.fastener];
      h = `<h3>Attach ${esc(p.name)} to…</h3>
      ${field('The other piece', `<div class="simrow2"><select class="t" data-t="target"><option value="">Choose…</option>${opts(others.map(q => [q.id, q.name]), tgt || '')}</select><button type="button" class="chip" data-act="pick" aria-pressed="${picking}">${picking ? 'Tap it above…' : 'Tap it'}</button></div>`)}
      ${field('Which side of it', `<div class="simseg six">${S.SIDES.map(s => `<button type="button" class="chip" data-t="side" data-v="${s}" aria-pressed="${att.side === s}">${SIDE_NAMES[s]}</button>`).join('')}</div>`)}
      ${axes.map(k => field(AXN[k], `<div class="simrow2"><select class="t" data-t="along.${k}">${opts(Object.entries(ALIGN), att.along[k])}</select>${num('off.' + k, att.offset[k], 10, 'mm offset')}</div>`)).join('')}
      ${field('Fix it with', `<select class="t" data-t="fastener">${opts(Object.entries(S.FASTENERS).map(([k, f]) => [k, f.n]), att.fastener)}</select>`)}
      ${F.count > 1 || att.fastener === 'screw' || att.fastener === 'nail' || att.fastener === 'dowel' || att.fastener === 'bolt' ? `<div class="simrow2">${field('How many', `<input class="t" type="number" inputmode="numeric" min="1" max="12" data-t="count" value="${att.count}">`)}${F.unit ? field(F.unit.replace('mm ', 'Size, mm '), `<input class="t" type="number" inputmode="numeric" data-t="size" value="${att.size}">`) : ''}</div>` : ''}
      ${tgt && (S.getP(d, tgt).tiltX || S.getP(d, tgt).tiltZ) ? `<label class="simchk"><input type="checkbox" data-t="slope"${att.slope ? ' checked' : ''}> Follow its slope</label>` : ''}
      <p class="small">${att.fastener === 'hinge' ? `${esc(p.name)} swings open on the line where it meets the other piece, with everything fixed to it.` : att.fastener === 'slide' ? `${esc(p.name)} slides out toward you on runners, with everything fixed to it (a drawer box).` : att.fastener === 'housing' ? `The other piece gets a slot exactly as wide as ${esc(p.name)}: it gives up just what this piece brings in.` : att.fastener === 'screw' ? 'Pilot holes are drilled for you.' : att.fastener === 'dowel' || att.fastener === 'bolt' ? 'Matching holes are drilled in both pieces.' : ''}</p>
      <div class="cbtns"><button type="button" class="btn" data-act="attach"${tgt ? '' : ' disabled'}>Attach</button><button type="button" class="btn ghost" data-act="joinonly"${tgt ? '' : ' disabled'}>Join where it is</button><button type="button" class="btn ghost" data-act="close">Cancel</button></div>`;
    } else if (sheet === 'drill' && p) {
      const along = drill.face === 'start' || drill.face === 'end' ? 'From the back edge' : 'Along the length';
      const across = drill.face === 'face' ? 'In from the back edge' : 'Up from the bottom';
      h = `<h3>Drill ${esc(p.name)}</h3>
      ${field('Where', `<div class="simseg">${[['face', 'Through the face'], ['edge', 'Into the edge'], ['start', 'Into the start end'], ['end', 'Into the far end']].map(([k, n]) => `<button type="button" class="chip" data-r="face" data-v="${k}" aria-pressed="${drill.face === k}">${n}</button>`).join('')}</div>`)}
      <div class="simrow2">${field(along, `<input class="t" type="number" inputmode="decimal" data-r="u" value="${drill.u}">`, 'mm')}${field(across, `<input class="t" type="number" inputmode="decimal" data-r="v" value="${drill.v}">`, 'mm')}</div>
      <div class="simrow2">${field('Drill bit', `<select class="t" data-r="d">${opts(DIAS, drill.d)}</select>`)}${field('Depth', `<input class="t" type="number" inputmode="decimal" data-r="depth" value="${drill.depth}">`, '0 = through')}</div>
      <p class="small">The piece is ${p.L} long, ${p.W} wide and ${p.T} thick. An adult drills; the child marks the centre with an awl.</p>
      <div class="cbtns"><button type="button" class="btn" data-act="drill">Drill the hole</button><button type="button" class="btn ghost" data-act="close">Done</button></div>`;
    } else if (sheet === 'cut' && p) {
      const ang = e => { const o = p.ops.find(x => x.type === 'angle' && x.end === e); return o ? o.deg : 0; };
      h = `<h3>Cut ${esc(p.name)}</h3>
      <p class="small"><b>A slot or notch</b>, for a joint or a shelf to sit in.</p>
      ${field('Cut from', `<div class="simseg">${[['top', 'The face'], ['bottom', 'The other face'], ['front', 'Front edge'], ['back', 'Back edge']].map(([k, n]) => `<button type="button" class="chip" data-n="from" data-v="${k}" aria-pressed="${notch.from === k}">${n}</button>`).join('')}</div>`)}
      <div class="simrow3">${field('Starts at', `<input class="t" type="number" inputmode="decimal" data-n="start" value="${notch.start}">`, 'mm')}${field('Width', `<input class="t" type="number" inputmode="decimal" data-n="len" value="${notch.len}">`, 'mm')}${field('Depth', `<input class="t" type="number" inputmode="decimal" data-n="depth" value="${notch.depth}">`, 'mm')}</div>
      <div class="cbtns"><button type="button" class="btn" data-act="notch">Cut the slot</button></div>
      <p class="small"><b>An angled end</b>, so a slope sits flat or a leg sits plumb.</p>
      <div class="simrow2">${field('Start end', num('ang.start', ang('start'), 1, '°'))}${field('Far end', num('ang.end', ang('end'), 1, '°'))}</div>
      <div class="cbtns"><button type="button" class="btn ghost" data-act="close">Done</button></div>`;
    } else if (sheet === 'test') {
      h = `<h3>Stress test</h3>
      ${field('Load', `<div class="simrow2"><input type="range" min="0" max="200" step="5" data-s="kg" value="${tst.kg}"><span class="simkg">${tst.kg} kg</span></div>`, '(a child is 20–40 kg)')}
      ${field('Where', `<select class="t" data-s="where">${opts([['top', 'Spread over the top'], ...(p ? [['piece', `All on ${p.name}`]] : [])], tst.where)}</select>`)}
      ${field('Sideways push at the top', `<div class="simrow2"><input type="range" min="0" max="30" step="1" data-s="push" value="${tst.push}"><span class="simkg">${tst.push} kg</span></div>`)}
      <div class="cbtns"><button type="button" class="btn" data-act="run">Run the test</button>${res ? '<button type="button" class="btn ghost" data-act="clear">Clear colours</button>' : ''}</div>
      ${res ? result() : ''}`;
    } else if (sheet === 'list') {
      const c = S.cutList(d);
      h = `<h3>Cut list</h3><p class="small">Overall ${c.size[0]} wide × ${c.size[2]} deep × ${c.size[1]} high (mm), about ${c.weightKg} kg.</p>
      <ol class="simlist">${c.groups.map(g => `<li><b>${esc(g.names[0])}${g.qty > 1 ? ` ×${g.qty}` : ''}</b>: ${esc(g.material)}, ${esc(g.size)}${g.work.length ? `<ul>${g.work.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ol>
      ${Object.keys(c.hardware).length ? `<p class="small"><b>Hardware:</b> ${Object.entries(c.hardware).map(([k, n]) => `${esc(k)} ×${n}`).join(' · ')}</p>` : ''}
      <p class="small">Take this to a carpenter near you first: they're your makers. Or ask us to make the build kit.</p>
      <div class="cbtns"><button type="button" class="btn" data-act="share">Share or copy</button><a class="btn ghost" href="#makers">Find makers near you</a><a class="btn ghost" href="#contact">Ask us for this build kit</a></div>
      <textarea class="t simcopy" hidden readonly rows="8" aria-label="Cut list as text"></textarea>`;
    } else if (p) {
      const js = d.joints.filter(j => j.a === p.id || j.b === p.id);
      h = `<div class="simhead"><input class="t simname" data-k="name" value="${esc(p.name)}" maxlength="40" aria-label="Piece name"><button type="button" class="chip" data-act="deselect">All pieces</button></div>
      <div class="simrow2">${field('Material', `<select class="t" data-k="material">${opts(MATS(), p.material)}</select>`)}${field('Timber', `<select class="t" data-k="stock"><option value="">Pick a size…</option>${opts(S.STOCK.map(s => [s.id, s.n]), '')}</select>`)}</div>
      ${field('Shape', `<div class="simseg">${Object.entries(S.SHAPES).map(([k, n]) => `<button type="button" class="chip" data-k="shape" data-v="${k}" aria-pressed="${p.shape === k}">${esc(n)}</button>`).join('')}</div>`)}
      ${field('Length', num('L', p.L, 10), inch(p.L))}${p.shape === 'rod' ? field('Diameter', num('W', p.W, 1), inch(p.W)) : field('Width', num('W', p.W, 5), inch(p.W)) + field('Thickness', num('T', p.T, 1), inch(p.T))}
      ${p.shape === 'curve' ? field('Curve', num('rise', p.rise, 5), `the middle sits this far off a straight line · arc radius ${r0(G.arcR(p))} mm`) + field('How it is made', `<div class="simseg"><button type="button" class="chip" data-k="bent" data-v="0" aria-pressed="${!p.bent}">Cut from a wide board</button><button type="button" class="chip" data-k="bent" data-v="1" aria-pressed="${!!p.bent}">Steam-bent</button></div>`) : ''}
      ${motionField(p)}
      ${field('How it lies', `<div class="simseg">${[['flat', 'Flat'], ['edge', 'On edge'], ['upright', 'Upright']].map(([k, n]) => `<button type="button" class="chip" data-k="orient" data-v="${k}" aria-pressed="${p.orient === k}">${n}</button>`).join('')}<button type="button" class="chip" data-k="turn" data-v="${p.turn ? 0 : 1}" aria-pressed="${!!p.turn}">Turned 90°</button></div>`)}
      <div class="simrow3">${field('Tilt front–back', num('tiltX', p.tiltX, 1, '°'))}${field('Tilt left–right', num('tiltZ', p.tiltZ, 1, '°'))}${field('Spin', num('yaw', p.yaw, 5, '°'))}</div>
      <p class="simsub">Position of its corner <span class="small">step <select data-act="step" class="simstep">${opts([[1, '1 mm'], [10, '10 mm'], [50, '50 mm']], posStep)}</select></span></p>
      ${field('Left–right (x)', num('x', p.pos[0], posStep))}${field('Up from the floor (y)', num('y', p.pos[1], posStep))}${field('Back–front (z)', num('z', p.pos[2], posStep))}
      <p class="simsub">Work on it</p>
      ${p.ops.length ? `<ul class="simops">${p.ops.map((o, i) => `<li><span>${esc(S.describeOp(p, o))}</span><button type="button" class="lnk" data-op="${i}" aria-label="Remove">Remove</button></li>`).join('')}</ul>` : '<p class="small">No holes or cuts yet.</p>'}
      <p class="simsub">Joined to</p>
      ${js.length ? `<ul class="simops">${js.map(j => `<li><span>${esc(pname(j.a === p.id ? j.b : j.a))}: ${esc(S.FASTENERS[j.type].n.toLowerCase())}${j.motion ? (j.motion.kind === 'hinge' ? ' (swings open)' : ' (slides out)') : ''}${j.count > 1 && j.type !== 'glue' ? ` ×${j.count}` : ''}${j.size ? `, ${j.size} mm` : ''}${res && res.joints[j.id] != null ? ` · ${r0(res.joints[j.id] * 100)}% loaded` : ''}</span><button type="button" class="lnk" data-unjoin="${esc(j.id)}">Undo</button></li>`).join('')}</ul>` : '<p class="small">Not joined to anything yet. Use Attach.</p>'}
      <p class="small">Weighs about ${r1(G.mass(p))} kg${res && res.pieces[p.id] != null ? ` · ${r0(res.pieces[p.id] * 100)}% of its safe limit in the last test` : ''}.</p>`;
    } else {
      h = `<h3>${d.pieces.length ? 'Pieces' : 'Start building'}</h3>
      ${d.pieces.length ? `<ul class="simparts">${d.pieces.map(q => `<li><button type="button" data-sel="${esc(q.id)}"><b>${esc(q.name)}</b><span class="small">${q.L} × ${q.W} × ${q.T} mm · ${esc(S.MATERIALS[q.material].n)}</span></button></li>`).join('')}</ul>
      <p class="small">Tap a piece to choose it, then drag it to move it. The buttons in the view switch the drag to lift, tilt or spin it. When it touches another piece, you choose how to fix them together. Drag the background to turn the view, pinch to zoom.</p>
      <div class="cbtns"><button type="button" class="btn ghost" data-act="list">Cut list</button></div>`
        : `<p class="small">Pick a starting point above, or add your first piece. A standing line comes first: a leg, or a side.</p>`}`;
    }
    box.innerHTML = h;
    box.querySelectorAll('canvas[data-thumb]').forEach(c => {
      const k = c.dataset.thumb;
      if (!thumbs[k]) { const t = document.createElement('canvas'); t.width = 320; t.height = 220; if (k !== 'blank') renderTo(t, S.template(k)); else { renderTo(t, S.newDesign()); } thumbs[k] = t; }
      c.getContext('2d').drawImage(thumbs[k], 0, 0);
    });
  }

  function motionField(p) {
    const j = S.motionOf(d, p.id);
    if (!j) return '';
    const m = j.motion, unit = m.kind === 'hinge' ? '°' : ' mm';
    return field(m.kind === 'hinge' ? 'Open the hinge' : 'Pull the drawer out', `<div class="simrow2"><input type="range" min="0" max="${m.max}" step="1" data-open="${esc(j.id)}" value="${m.open}"><span class="simkg">${r0(m.open)}${unit}</span></div>`, m.kind === 'hinge' ? `up to ${m.max}°` : `up to ${m.max} mm`);
  }
  function modebar() {
    const bar = el.querySelector('.simmodes'), p = P();
    bar.hidden = !p || simple;  // the simple workbench changes pieces by talking
    if (!p || simple) return;
    const j = S.motionOf(d, p.id);
    bar.innerHTML = MODES.map(([k, n]) => `<button type="button" class="chip" data-mode="${k}" aria-pressed="${mode === k}">${n}</button>`).join('')
      + `<button type="button" class="chip" data-act="together" aria-pressed="${together}" title="Move it with everything joined to it">With joined pieces</button>`
      + `<button type="button" class="chip" data-act="drop" title="Let it fall until it rests on something">Drop ↓</button>`
      + (j ? `<button type="button" class="chip" data-act="openclose" data-j="${esc(j.id)}">${j.motion.open > 0 ? 'Close' : j.motion.kind === 'hinge' ? 'Open the door' : 'Pull it out'}</button>` : '');
  }

  function result() {
    const r = res, cls = VERDICT[r.verdict] || 'warn';
    return `<div class="simres ${cls}" role="status"><b>${esc(r.headline)}</b>
    ${r.maxKg !== null && r.verdict !== 'falls' ? `<p class="small">It can take about <b>${r.maxKg} kg</b> before ${esc(r.limit)} gives way.</p>` : ''}
    <p class="small">Weighs ${r.weightKg} kg. A push of about ${r.pushKg} kg at the top would tip it.</p>
    ${r.issues.length ? `<ul class="simissues">${r.issues.map(i => `<li class="${i.level}"><button type="button" class="lnk" ${i.piece ? `data-sel="${esc(i.piece)}"` : 'disabled'}>${i.level === 'fail' ? '✗' : i.level === 'warn' ? '!' : 'i'} ${esc(i.text)}</button></li>`).join('')}</ul>` : ''}
    <p class="small simkey"><span class="ksw kok"></span>easy<span class="ksw kwarn"></span>working hard<span class="ksw kbad"></span>over its limit</p></div>`;
  }

  // ---------- actions ----------
  function patchPiece(k, v) {
    const p = P(); if (!p) return;
    const n = Number(v);
    change(() => {
      if (k === 'name') S.updatePiece(d, p.id, { name: v });
      else if (k === 'material') S.updatePiece(d, p.id, { material: v });
      else if (k === 'stock') { const s = S.STOCK.find(x => x.id === v); if (s) S.updatePiece(d, p.id, { W: s.w, T: s.t, ...(s.m ? { material: s.m } : {}) }); }
      else if (k === 'orient') S.updatePiece(d, p.id, { orient: v });
      else if (k === 'turn') S.updatePiece(d, p.id, { turn: Number(v) });
      else if (k === 'bent') S.updatePiece(d, p.id, { bent: Number(v) });
      else if (k === 'shape') S.updatePiece(d, p.id, v === 'rod' ? { shape: v, W: Math.min(p.W, 32), T: Math.min(p.W, 32) } : { shape: v, rise: v === 'curve' ? Math.round(p.L / 10) : 0 });
      else if (['tiltX', 'tiltZ', 'yaw'].includes(k) && Number.isFinite(n)) S.turnPiece(d, p.id, { [k]: n });
      else if (['L', 'W', 'T', 'rise'].includes(k) && Number.isFinite(n)) S.updatePiece(d, p.id, p.shape === 'rod' && k === 'W' ? { W: n, T: n } : { [k]: n });
      else if (['x', 'y', 'z'].includes(k) && Number.isFinite(n)) { const pos = p.pos.slice(); pos['xyz'.indexOf(k)] = n; S.updatePiece(d, p.id, { pos }); }
      else if (k.startsWith('ang.') && Number.isFinite(n)) S.setAngle(d, p.id, k.slice(4), n);
    });
  }
  function placeNew() {
    const s = S.STOCK.find(x => x.id === add.stock);
    const o = { name: add.name || 'Piece', material: add.material, shape: add.shape, rise: add.rise, L: add.L, W: add.W, T: add.shape === 'rod' ? add.W : add.T, orient: add.orient };
    if (s && add.stock !== 'custom' && add.stock !== 's18') { o.W = s.w; o.T = s.t; }
    change(() => {
      const b = G.designBox(d), id = S.addPiece(d, Object.assign(o, { pos: [d.pieces.length && add.place === 'beside' ? b.max[0] + 60 : 0, 0, 0] }));
      if (add.place === 'ontop' && sel) S.attach(d, id, sel, { side: 'top', fastener: null });
      sel = id; sheet = null;
    });
    if (d.pieces.length === 1) fit();
    draw(); panel();
  }
  function usePreset(k) {
    const had = d.pieces.length;
    change(() => { const nd = S.template(k); d.pieces = nd.pieces; d.joints = nd.joints; d.next = nd.next; d.name = nd.name; d.brief = nd.brief; sel = null; sheet = null; });
    el.querySelector('.simtitle').value = d.name; res = null; fit(); draw(); panel();
    if (had) flash('Started again. Undo (↶) brings your last design back.');
    notify();
  }
  function share(btn, text, ta) {
    (async () => {
      try { if (navigator.share) { await navigator.share({ title: d.name, text }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; return; } catch (e) { /* fall through */ }
      ta.hidden = false; ta.value = text; ta.focus(); ta.select(); btn.textContent = 'Copy the text below';
    })();
  }

  function bindPanel() {
    el.addEventListener('click', e => {
      const t = e.target.closest('button,[data-sel]');
      if (!t || t.disabled) return;
      const ds = t.dataset;
      if (ds.view) { view(ds.view); return; }
      if (ds.mode) { mode = ds.mode; panel(); draw(); return; }
      if (ds.preset) { usePreset(ds.preset); return; }
      if (ds.jp != null) {
        const q = joinQ.shift();
        if (q && ds.jp) { const ok = change(() => S.join(d, q.a, q.b, { type: ds.jp })); if (ok) flash(`${pname(q.a)} fixed to ${pname(q.b)} with ${S.FASTENERS[ds.jp].n.toLowerCase()}.`); }
        prompt(); draw(); return;
      }
      if (ds.tool) {
        const tool = ds.tool;
        if (tool === 'copy') { change(() => { sel = S.duplicatePiece(d, sel); }); return; }
        if (tool === 'delete') { const n = P() && P().name; change(() => { S.removePiece(d, sel); sel = null; sheet = null; }); flash(`${n} removed. Undo brings it back.`); return; }
        sheet = sheet === tool ? null : tool; picking = false;
        if (tool === 'attach') { att.target = null; picking = true; }
        if (tool === 'drill' && P()) { drill.u = r0(P().L / 2); drill.v = r0((drill.face === 'face' ? P().W : P().T) / 2); }
        if (tool === 'cut' && P()) notch.depth = r1(P().T / 3);
        if (tool === 'test' && !res) res = S.test(d, testOpts());
        panel(); draw(); return;
      }
      if (ds.sel) { sel = ds.sel; sheet = null; panel(); draw(); return; }
      if (ds.k && ds.d) { const p = P(), k = ds.k, inp = t.parentNode.querySelector('input'); const v = Number(inp.value) + Number(ds.d); if (k.startsWith('off.')) { att.offset[k.slice(4)] = v; panel(); } else if (p) patchPiece(k, v); return; }
      if (ds.k && ds.v != null) { patchPiece(ds.k, ds.v); return; }
      if (ds.a && ds.v) {
        add[ds.a] = ds.v;
        if (ds.a === 'shape') { const s = S.STOCK.find(x => (x.shape === 'rod') === (ds.v === 'rod')); if (ds.v === 'rod') { add.stock = 'r25'; add.W = add.T = 25; add.orient = 'flat'; add.name = 'Rod'; } else if (add.stock.startsWith('r')) { add.stock = s.id; add.W = s.w; add.T = s.t; } if (ds.v === 'curve') { add.name = 'Curved runner'; add.stock = 's18'; add.W = 60; add.T = 22; add.orient = 'edge'; add.rise = -Math.round(add.L / 12); } }
        panel(); return;
      }
      if (ds.t && ds.v) { att[ds.t] = ds.v; panel(); return; }
      if (ds.r && ds.v) { drill[ds.r] = ds.v; const p = P(); if (p) drill.v = r0((ds.v === 'face' ? p.W : p.T) / 2); panel(); return; }
      if (ds.n && ds.v) { notch[ds.n] = ds.v; panel(); return; }
      if (ds.op != null) { const i = Number(ds.op); change(() => S.removeOp(d, sel, i)); return; }
      if (ds.unjoin) { change(() => S.unjoin(d, ds.unjoin)); return; }
      const act = ds.act;
      if (!act) return;
      if ((act === 'undo' || act === 'redo') && joinQ.length) { joinQ = []; prompt(); }
      if (act === 'undo' && undo.length) { redo.push(JSON.stringify(d)); d = S.load(JSON.parse(undo.pop())); if (sel && !S.getP(d, sel)) sel = null; if (res) res = S.test(d, testOpts()); save(); draw(); panel(); }
      else if (act === 'redo' && redo.length) { undo.push(JSON.stringify(d)); d = S.load(JSON.parse(redo.pop())); if (sel && !S.getP(d, sel)) sel = null; if (res) res = S.test(d, testOpts()); save(); draw(); panel(); }
      else if (act === 'close') { sheet = null; picking = false; panel(); draw(); }
      else if (act === 'deselect') { sel = null; panel(); draw(); }
      else if (act === 'list') { sheet = 'list'; panel(); }
      else if (act === 'add') placeNew();
      else if (act === 'pick') { picking = !picking; panel(); }
      else if (act === 'opencode') {
        const ta = el.querySelector('.simcode'), er = el.querySelector('.simcodeerr');
        window.BuildPack.readDesignCode(ta.value).then(nd => {
          change(() => { d.pieces = nd.pieces; d.joints = nd.joints; d.next = nd.next; d.name = nd.name; d.brief = nd.brief; sel = null; sheet = null; });
          el.querySelector('.simtitle').value = d.name; res = null; fit(); draw(); panel(); notify(); flash(`Opened ${d.name}. Undo (↶) brings your last design back.`);
        }).catch(x => { er.textContent = x.message && /design code|open design/.test(x.message) ? x.message : 'That code didn\'t open. Check it was copied whole.'; });
      }
      else if (act === 'presets') { sheet = sheet === 'presets' ? null : 'presets'; sel = null; panel(); draw(); }
      else if (act === 'together') { together = !together; panel(); draw(); }
      else if (act === 'drop') { let mm = 0; change(() => { mm = S.drop(d, moveIds()); }); flash(mm > 0.5 ? `It dropped ${r0(mm)} mm and rests there now.` : 'It is already resting on something.'); }
      else if (act === 'openclose') { const j = d.joints.find(x => x.id === ds.j); if (j) animateOpen(j, j.motion.open > 0 ? 0 : j.motion.kind === 'hinge' ? 90 : j.motion.max); }
      else if (act === 'attach' || act === 'joinonly') {
        const f = { type: att.fastener, count: att.count, size: att.size };
        const ok = change(() => {
          if (act === 'attach') S.attach(d, sel, att.target, { side: att.side, along: att.along, offset: att.offset, slope: att.slope, fastener: f });
          else S.join(d, sel, att.target, f);
        });
        if (ok) { flash(`${pname(sel)} joined to ${pname(att.target)}.`); sheet = null; panel(); }
      }
      else if (act === 'drill') { change(() => S.addHole(d, sel, { face: drill.face, u: Number(drill.u), v: Number(drill.v), d: Number(drill.d), depth: Number(drill.depth), why: 'drilled' })); }
      else if (act === 'notch') { change(() => S.addNotch(d, sel, { from: notch.from, start: Number(notch.start), len: Number(notch.len), depth: Number(notch.depth) })); }
      else if (act === 'run') { res = S.test(d, testOpts()); panel(); draw(); }
      else if (act === 'clear') { res = null; panel(); draw(); }
      else if (act === 'share') share(t, S.cutText(d, res || S.test(d, { kg: tst.kg })), el.querySelector('.simcopy'));
    });
    el.addEventListener('change', e => {
      const t = e.target, ds = t.dataset;
      if (ds.k && !ds.d) { patchPiece(ds.k, t.value); return; }
      if (ds.open) { if (sliderStart) { undo.push(sliderStart); redo = []; sliderStart = null; } save(); panel(); return; }
      if (ds.a) {
        add[ds.a] = ['L', 'W', 'T', 'rise'].includes(ds.a) ? Number(t.value) : t.value;
        if (ds.a === 'stock') { const s = S.STOCK.find(x => x.id === t.value); if (s) { add.W = s.w; add.T = s.t; if (s.m) add.material = s.m; add.orient = s.shape === 'rod' ? 'flat' : s.w === s.t ? 'upright' : s.w <= 100 ? 'edge' : 'flat'; } }
        panel(); return;
      }
      if (ds.t) {
        if (ds.t === 'target') { att.target = t.value || null; picking = false; }
        else if (ds.t.startsWith('along.')) att.along[ds.t.slice(6)] = t.value;
        else if (ds.t === 'slope') att.slope = t.checked;
        else if (ds.t === 'fastener') { att.fastener = t.value; const F = S.FASTENERS[t.value]; att.count = F.count; att.size = F.size; }
        else att[ds.t] = Number(t.value);
        panel(); draw(); return;
      }
      if (ds.r) { drill[ds.r] = Number(t.value); return; }
      if (ds.n) { notch[ds.n] = Number(t.value); return; }
      if (ds.s) { tst[ds.s] = ds.s === 'where' ? t.value : Number(t.value); if (ds.s === 'where') panel(); return; }
      if (ds.act === 'step') { posStep = Number(t.value); panel(); return; }
      if (t.classList.contains('simtpl')) { if (t.value) { const k = t.value; t.value = ''; usePreset(k); } }
      if (t.classList.contains('simtitle')) { d.name = t.value.slice(0, 60) || 'My design'; save(); }
    });
    el.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.open) {
        if (!sliderStart) sliderStart = JSON.stringify(d);
        S.setOpen(d, t.dataset.open, Number(t.value));
        const j = d.joints.find(x => x.id === t.dataset.open);
        t.parentNode.querySelector('.simkg').textContent = `${t.value}${j && j.motion.kind === 'hinge' ? '°' : ' mm'}`;
        schedule(); return;
      }
      if (t.dataset.s && t.type === 'range') { tst[t.dataset.s] = Number(t.value); t.parentNode.querySelector('.simkg').textContent = `${t.value} kg`; }
      if (t.dataset.k && t.dataset.k.startsWith('off.')) att.offset[t.dataset.k.slice(4)] = Number(t.value);
    });
  }

  let simple = false;  // simple: look only (turn, zoom, views, undo); the design is changed by talking
  function mount(root, opts) {
    el = root; simple = !!(opts && opts.simple);
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* ignore */ }
    d = saved ? S.load(saved) : S.template('desk');
    if (!saved && !simple) sheet = 'presets';
    el.innerHTML = `<div class="sim${simple ? ' simple' : ''}">
      <div class="simbar"><input class="t simtitle" value="${esc(d.name)}" maxlength="60" aria-label="Design name">
        <button type="button" class="chip" data-act="presets">Presets</button>
        <button type="button" class="chip" data-act="undo" aria-label="Undo">↶</button><button type="button" class="chip" data-act="redo" aria-label="Redo">↷</button></div>
      <div class="simstage"><canvas aria-label="3D view of the design. Tap a piece to choose it, then drag it to move it. Drag the background to turn the view, pinch to zoom. Arrow keys move the chosen piece."></canvas>
        <div class="simviews">${[['3d', '3D'], ['front', 'Front'], ['side', 'Side'], ['top', 'Top']].map(([k, n]) => `<button type="button" class="chip" data-view="${k}">${n}</button>`).join('')}</div>
        <div class="simdims small"></div><div class="simflash" role="status" hidden></div>
        <div class="simlive small" role="status" hidden></div><div class="simjoin" hidden></div><div class="simmodes" hidden></div></div>
      <a class="btn simspec" href="#spec">${simple ? 'Make the spec →' : 'Make the maker spec'}</a>
      <div class="simtools">${[['add', '+ Piece'], ['attach', 'Attach'], ['drill', 'Drill'], ['cut', 'Cut'], ['copy', 'Copy'], ['delete', 'Delete'], ['test', 'Stress test'], ['list', 'Cut list']].map(([k, n]) => `<button type="button" class="chip" data-tool="${k}">${n}</button>`).join('')}</div>
      <div class="simpanel"></div></div>`;
    cv = el.querySelector('canvas'); ctx = cv.getContext('2d');
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    dark = mq.matches; mq.addEventListener('change', e => { dark = e.matches; draw(); });
    bindStage(); bindPanel(); fit(); panel();
    if (window.ResizeObserver) new ResizeObserver(size).observe(cv); else window.addEventListener('resize', size);
    size();
    if (pending) { const p = pending; pending = null; open(p); }
  }
  let pending = null;
  function open(design) {
    if (!el) { pending = design; return; }
    undo.push(JSON.stringify(d)); redo = [];
    d = S.load(design); sel = null; sheet = null; res = S.test(d, { kg: tst.kg }); sheet = 'test';
    el.querySelector('.simtitle').value = d.name; save(); fit(); size(); panel();
  }
  // The shared design: the guide reads and changes it, the maker spec page builds from it.
  function current() { if (!d) { let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* ignore */ } d = saved ? S.load(saved) : S.template('desk'); } return d; }
  function setDesign(nd, o) {
    o = o || {};
    current();
    undo.push(JSON.stringify(d)); if (undo.length > 60) undo.shift(); redo = [];
    const was = d.pieces.length, was0 = sel;
    d = S.load(JSON.parse(JSON.stringify(nd)));
    const keep = 'select' in o ? o.select : sel;  // the chosen piece stays chosen while it's there
    sel = keep && S.getP(d, keep) ? keep : null;
    if (sel !== was0) for (const f of selListeners) try { f(sel && S.getP(d, sel)); } catch (e) { /* a listener's problem */ }
    if (el) { if (res || o.test) res = S.test(d, testOpts()); el.querySelector('.simtitle').value = d.name; if (!was || o.fit) fit(); sheet = sheet === 'presets' ? null : sheet; draw(); panel(); }
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* ignore */ }
    notify();
  }
  window.SimUI = { mount, open, refresh: size, renderTo, fitCam, current, setDesign, onChange: f => listeners.push(f),
    selected: () => (sel && d && S.getP(d, sel)) || null, select: choose, onSelect: f => selListeners.push(f) };
})();
