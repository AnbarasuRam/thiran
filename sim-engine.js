/* The design simulator's engine: real wooden pieces in millimetres, drilled, cut, joined and load-tested.

   World axes: x left → right, y up from the floor, z back → front (toward you). All sizes in mm.

   A piece is a board L × W × T (length, width, thickness) of a material. In its own (local) frame it
   fills 0..L along x, 0..T along y and 0..W along z. Its orientation says where those go in the world:
     flat     lying down, like a shelf or a top plank
     edge     standing on its long edge, like a rail or an apron
     upright  standing up on its end, like a leg or a side panel
   then turn (0 or 90°, swaps x and z), then tilt about z and x in degrees (for slopes and braces), then
   spin (yaw) about the upright axis. World point = pos + R · local point.

   Shapes: a board (the default), a round rod (diameter W = T), or a curve: a board cut to an arc, its
   middle sitting `rise` mm off the straight line between its ends (in its local z, the width direction).

   Moving parts: a hinge or a drawer runner is a joint that can open. Opening it moves the hinged piece and
   everything fixed to it (a door and its knob, a drawer box) about the hinge line, or along the runner.
   applyMotion(d) works out where they are now; the geometry and the test use that.

   Work on a piece (drilling, notches, angled ends) is kept in its local frame, so it moves with it.
   Joints join two pieces with a fastener (screws, nails, dowels, bolts, glue) or a cut joint (housing,
   mortise). The test passes every load down to the floor, piece by piece, and checks bending, sag,
   crushing, buckling, the joints, tipping and wobble, with real wood properties.

   Pure functions, no DOM: used by sim-ui.js (window.SimEngine) and by tests (require). */
(function (root) {
  'use strict';

  // Wood properties: density kg/m³, bending strength (MOR) MPa, stiffness E GPa, crushing MPa.
  // Typical air-dry values; the test uses only a quarter of the bending strength, because children lean hard.
  const MATERIALS = {
    teak: { n: 'Teak', density: 650, mor: 95, e: 12, comp: 55, color: [176, 122, 66], poorbend: 1 },
    sal: { n: 'Sal', density: 850, mor: 110, e: 14, comp: 60, color: [150, 98, 58], poorbend: 1 },
    rubber: { n: 'Rubberwood', density: 600, mor: 70, e: 9, comp: 35, color: [222, 190, 140] },
    mango: { n: 'Mango wood', density: 650, mor: 70, e: 9, comp: 35, color: [205, 160, 105] },
    pine: { n: 'Pine', density: 500, mor: 70, e: 9, comp: 35, color: [232, 200, 150] },
    ply: { n: 'Plywood (BWR)', density: 650, mor: 40, e: 6, comp: 25, color: [214, 178, 128], nobend: 1 },
    mdf: { n: 'MDF', density: 750, mor: 25, e: 2.5, comp: 15, color: [180, 150, 115], nobend: 1 },
    // Wire mesh: a thin panel stapled to a frame. It keeps animals in (and out) but carries no load,
    // so the test skips it. Its density is for a 2 mm panel: about 0.6 kg/m² welded, 0.3 kg/m² chicken wire.
    mesh: { n: 'Welded wire mesh (galvanised, 25 mm squares)', density: 300, mor: 0, e: 0, comp: 0, color: [150, 160, 170], mesh: 1, hole: 25, nobend: 1 },
    chicken: { n: 'Chicken wire (hexagonal, 25 mm)', density: 150, mor: 0, e: 0, comp: 0, color: [165, 172, 178], mesh: 1, hole: 25, nobend: 1 },
  };
  const isMesh = p => !!(MATERIALS[p.material] || {}).mesh;
  const SAFETY = 4;

  // Stock sizes from a timber shop: width × thickness.
  const STOCK = [
    { id: 'b45', n: 'Batten 2″×2″ (45 × 45)', w: 45, t: 45 },
    { id: 'b70', n: 'Rail 1″×3″ (70 × 20)', w: 70, t: 20 },
    { id: 'b95', n: 'Rail 1″×4″ (95 × 20)', w: 95, t: 20 },
    { id: 'p18', n: 'Plank 5″ × 18 mm (127 × 18)', w: 127, t: 18 },
    { id: 's18', n: 'Board 18 mm (any width)', w: 200, t: 18 },
    { id: 'ply12', n: 'Plywood 12 mm', w: 300, t: 12, m: 'ply' },
    { id: 'ply6', n: 'Plywood 6 mm (backs)', w: 300, t: 6, m: 'ply' },
    { id: 'r12', n: 'Round rod Ø12', w: 12, t: 12, shape: 'rod' },
    { id: 'r18', n: 'Round rod Ø18', w: 18, t: 18, shape: 'rod' },
    { id: 'r25', n: 'Round rod Ø25 (a rung)', w: 25, t: 25, shape: 'rod' },
    { id: 'r32', n: 'Round rod Ø32 (a rail or handle)', w: 32, t: 32, shape: 'rod' },
    { id: 'mesh', n: 'Wire mesh panel (welded, 25 mm)', w: 600, t: 2, m: 'mesh' },
    { id: 'chick', n: 'Chicken wire panel (25 mm)', w: 600, t: 2, m: 'chicken' },
  ];
  const SHAPES = { board: 'Board', rod: 'Round rod', curve: 'Curved (cut to an arc)' };

  const FASTENERS = {
    screw: { n: 'Screws', count: 2, size: 40, unit: 'mm long', each: 700 },
    nail: { n: 'Nails', count: 3, size: 40, unit: 'mm long', each: 250 },
    dowel: { n: 'Dowels', count: 2, size: 8, unit: 'mm thick', each: 900 },
    bolt: { n: 'Bolts', count: 1, size: 8, unit: 'mm thick', each: 3000 },
    glue: { n: 'Glue', count: 1, size: 0, unit: '', each: 0 },
    housing: { n: 'Housing joint (cut a slot)', count: 1, size: 0, unit: '', each: 4000 },
    mortise: { n: 'Mortise and tenon', count: 1, size: 0, unit: '', each: 3500 },
    hinge: { n: 'Hinges', count: 2, size: 50, unit: 'mm long', each: 450, moves: true },
    slide: { n: 'Drawer runners (pairs)', count: 1, size: 300, unit: 'mm long', each: 400, moves: true },
    staple: { n: 'Fencing staples (for wire mesh)', count: 8, size: 20, unit: 'mm long', each: 80 },
  };

  const SIDES = ['top', 'bottom', 'left', 'right', 'front', 'back'];
  const TOL = 1.5;      // mm: closer than this, two pieces touch
  const G = 9.81;
  const r0 = Math.round, r1 = v => Math.round(v * 10) / 10;
  const clone = o => JSON.parse(JSON.stringify(o));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const fin = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  const wrap = a => { a = ((a + 180) % 360 + 360) % 360 - 180; return a === -180 ? 180 : a; };

  // ---------- vectors and matrices ----------
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mm = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
  const mv = (M, v) => [dot(M[0], v), dot(M[1], v), dot(M[2], v)];
  const tr = M => [0, 1, 2].map(i => [M[0][i], M[1][i], M[2][i]]);
  const rad = d => d * Math.PI / 180;
  const Rz = d => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
  const Rx = d => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
  const BASE = {
    flat: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
    edge: [[1, 0, 0], [0, 0, 1], [0, 1, 0]],
    upright: [[0, 1, 0], [1, 0, 0], [0, 0, 1]],
  };
  const TURN = [[0, 0, 1], [0, 1, 0], [1, 0, 0]];
  const Ry = d => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
  const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const tiltM = p => mm(Ry(p.yaw || 0), mm(Rx(p.tiltX || 0), Rz(p.tiltZ || 0)));
  function baseRot(p) {
    let M = BASE[p.orient] || BASE.flat;
    if (p.turn) M = mm(TURN, M);
    return mm(tiltM(p), M);
  }
  // Where a piece is now: a moving part (an open door, a pulled-out drawer) carries an extra move in p._m.
  const rot = p => (p._m ? mm(p._m.R, baseRot(p)) : baseRot(p));
  const org = p => (p._m ? add(mv(p._m.R, p.pos), p._m.t) : p.pos);
  function axisAngle(k, deg) {  // rotation by deg about the unit axis k (Rodrigues)
    const t = rad(deg), c = Math.cos(t), s = Math.sin(t), v = 1 - c, [x, y, z] = k;
    return [[c + x * x * v, x * y * v - z * s, x * z * v + y * s], [y * x * v + z * s, c + y * y * v, y * z * v - x * s], [z * x * v - y * s, z * y * v + x * s, c + z * z * v]];
  }
  const col = (M, i) => [M[0][i], M[1][i], M[2][i]];

  // ---------- pieces ----------
  let seq = 0;
  function newDesign(name) { return { v: 1, name: name || 'My design', brief: {}, pieces: [], joints: [], next: 1 }; }

  function cleanPiece(p) {
    const q = {
      id: String(p.id), name: String(p.name || 'Piece').slice(0, 40),
      material: MATERIALS[p.material] ? p.material : 'teak',
      L: clamp(r0(fin(p.L, 400)), 10, 2440), W: clamp(r0(fin(p.W, 70)), 4, 1220), T: clamp(r1(fin(p.T, 18)), 3, 200),
      pos: [0, 1, 2].map(i => r1(clamp(fin((p.pos || [])[i], 0), -5000, 5000))),
      orient: BASE[p.orient] ? p.orient : 'flat', turn: p.turn ? 1 : 0,
      tiltZ: r1(clamp(fin(p.tiltZ, 0), -89, 89)), tiltX: r1(clamp(fin(p.tiltX, 0), -89, 89)),
      yaw: r1(wrap(fin(p.yaw, 0))), shape: SHAPES[p.shape] ? p.shape : 'board', rise: 0,
      ops: [],
    };
    if (MATERIALS[q.material].mesh) { q.shape = 'board'; q.T = clamp(r1(fin(p.T, 2)), 1, 3); q.W = Math.max(q.W, 50); q.L = Math.max(q.L, 50); }
    if (q.shape === 'rod') q.T = q.W = clamp(q.W, 4, 200);
    if (q.shape === 'curve') { q.rise = r0(clamp(fin(p.rise, 40), -q.L * 0.45, q.L * 0.45)) || 1; q.bent = p.bent ? 1 : 0; }
    for (const o of p.ops || []) {
      if (o.type === 'hole') q.ops.push({ type: 'hole', face: ['face', 'edge', 'start', 'end'].includes(o.face) ? o.face : 'face', u: r1(fin(o.u, 0)), v: r1(fin(o.v, 0)), d: clamp(r1(fin(o.d, 8)), 1, 100), depth: clamp(r1(fin(o.depth, 0)), 0, 2440), why: o.why ? String(o.why).slice(0, 60) : undefined });
      else if (o.type === 'notch') q.ops.push({ type: 'notch', from: ['top', 'bottom', 'front', 'back'].includes(o.from) ? o.from : 'top', start: r1(fin(o.start, 0)), len: clamp(r1(fin(o.len, 20)), 1, 2440), depth: clamp(r1(fin(o.depth, 5)), 0.5, 1220), why: o.why ? String(o.why).slice(0, 60) : undefined });
      else if (o.type === 'angle') q.ops.push({ type: 'angle', end: o.end === 'start' ? 'start' : 'end', deg: clamp(r1(fin(o.deg, 0)), -60, 60) });
    }
    if (MATERIALS[q.material].mesh) q.ops = [];  // mesh is cut with snips, never drilled or slotted
    return q;
  }

  function addPiece(d, p) {
    const id = 'p' + (d.next++);
    const piece = cleanPiece(Object.assign({ name: 'Piece ' + (d.pieces.length + 1) }, p, { id }));
    d.pieces.push(piece);
    return id;
  }
  const getP = (d, id) => d.pieces.find(p => p.id === id);
  function updatePiece(d, id, patch) {
    const i = d.pieces.findIndex(p => p.id === id);
    if (i < 0) return;
    d.pieces[i] = cleanPiece(Object.assign({}, d.pieces[i], patch, { id }));
  }
  function removePiece(d, id) {
    d.pieces = d.pieces.filter(p => p.id !== id);
    d.joints = d.joints.filter(j => j.a !== id && j.b !== id);
  }
  function duplicatePiece(d, id) {
    const p = getP(d, id);
    if (!p) return null;
    const c = clone(p);
    delete c.id;
    c.name = p.name + ' copy';
    const bb = aabb(p);
    c.pos = add(p.pos, [bb.max[0] - bb.min[0] + 20, 0, 0]);
    return addPiece(d, c);
  }

  // ---------- geometry ----------
  function localVerts(p) {  // 8 corners; angled ends move the top (or bottom) corners at that end
    const { L, T, W } = p;
    let s0 = 0, s1 = 0, e0 = 0, e1 = 0;  // x shift at the start/end, for bottom (0) and top (1)
    for (const o of p.ops) if (o.type === 'angle' && o.deg) {
      const k = clamp(T * Math.tan(rad(Math.abs(o.deg))), 0, L * 0.45);
      if (o.end === 'start') { if (o.deg > 0) s1 = k; else s0 = k; } else { if (o.deg > 0) e1 = k; else e0 = k; }
    }
    return [[s0, 0, 0], [L - e0, 0, 0], [L - e1, T, 0], [s1, T, 0], [s0, 0, W], [L - e0, 0, W], [L - e1, T, W], [s1, T, W]];
  }
  const FACES = [  // corner indexes, and which local face it is
    { i: [0, 1, 2, 3], f: 'back' }, { i: [4, 5, 6, 7], f: 'front' }, { i: [0, 1, 5, 4], f: 'bottom' },
    { i: [3, 2, 6, 7], f: 'top' }, { i: [0, 3, 7, 4], f: 'start' }, { i: [1, 2, 6, 5], f: 'end' },
  ];
  // A curve: the arc through both ends and a middle `rise` off the line between them.
  const arcR = p => { const s = Math.abs(p.rise), c = p.L; return (c * c / 4 + s * s) / (2 * s); };
  function bendZ(p, x) {
    if (p.shape !== 'curve' || !p.rise) return 0;
    const s = Math.abs(p.rise), R = arcR(p), dx = clamp(x, 0, p.L) - p.L / 2;
    return Math.sign(p.rise) * (Math.sqrt(Math.max(0, R * R - dx * dx)) - (R - s));
  }
  const arcLen = p => (p.shape === 'curve' && p.rise ? arcR(p) * 2 * Math.asin(clamp(p.L / (2 * arcR(p)), -1, 1)) : p.L);
  const bend = (p, v) => (p.shape === 'curve' && p.rise ? [v[0], v[1], v[2] + bendZ(p, v[0])] : v);
  const toWorld = (p, R, v) => add(org(p), mv(R, bend(p, v)));
  const toLocal = (p, w) => { const l = mv(tr(rot(p)), sub(w, org(p))); if (p.shape === 'curve') l[2] -= bendZ(p, l[0]); return l; };
  const SEG = 12;
  /* The solid parts of a piece, for touching and resting: one box for a board or rod (a rod is boxed by
     its square), SEG short boxes along a curve. Each part: its 8 corners and its 3 edge directions. */
  function parts(p) {
    const R = rot(p), ey = col(R, 1), ez = col(R, 2);
    const Wd = v => toWorld(p, R, v);
    if (p.shape === 'curve' && p.rise) {
      const out = [];
      for (let i = 0; i < SEG; i++) {
        const x0 = p.L * i / SEG, x1 = p.L * (i + 1) / SEG;
        const V = [[x0, 0, 0], [x1, 0, 0], [x1, p.T, 0], [x0, p.T, 0], [x0, 0, p.W], [x1, 0, p.W], [x1, p.T, p.W], [x0, p.T, p.W]].map(Wd);
        out.push({ V, E: [norm(sub(V[1], V[0])), ey, ez] });
      }
      return out;
    }
    return [{ V: localVerts(p).map(Wd), E: [col(R, 0), ey, ez] }];
  }
  function verts(p) { return [].concat(...parts(p).map(x => x.V)); }
  function aabb(p) {
    const V = verts(p);
    return { min: [0, 1, 2].map(i => Math.min(...V.map(v => v[i]))), max: [0, 1, 2].map(i => Math.max(...V.map(v => v[i]))) };
  }
  const centre = p => { const b = aabb(p); return mul(add(b.min, b.max), 0.5); };
  function designBox(d) {
    if (!d.pieces.length) return { min: [0, 0, 0], max: [0, 0, 0] };
    const bs = d.pieces.map(aabb);
    return { min: [0, 1, 2].map(i => Math.min(...bs.map(b => b.min[i]))), max: [0, 1, 2].map(i => Math.max(...bs.map(b => b.max[i]))) };
  }
  /* Real carving: the solid that is left once the slots and notches are cut, as boxes along the length.
     Each slot runs right across the piece, so between cut lines the piece is one box, made thinner by any
     slot there. Curves are split into SEG boxes too, so they bend. */
  function cells(p) {
    const xs = new Set([0, p.L]);
    if (p.shape === 'curve' && p.rise) for (let i = 1; i < SEG; i++) xs.add(p.L * i / SEG);
    const N = p.ops.filter(o => o.type === 'notch');
    for (const o of N) { xs.add(clamp(o.start, 0, p.L)); xs.add(clamp(o.start + o.len, 0, p.L)); }
    const X = [...xs].sort((a, b) => a - b), out = [];
    for (let i = 0; i + 1 < X.length; i++) {
      const x0 = X[i], x1 = X[i + 1], m = (x0 + x1) / 2;
      if (x1 - x0 < 0.05) continue;
      let y0 = 0, y1 = p.T, z0 = 0, z1 = p.W;
      for (const o of N) if (m > o.start && m < o.start + o.len) {
        if (o.from === 'top') y1 = Math.min(y1, p.T - o.depth); else if (o.from === 'bottom') y0 = Math.max(y0, o.depth);
        else if (o.from === 'front') z1 = Math.min(z1, p.W - o.depth); else z0 = Math.max(z0, o.depth);
      }
      if (y1 - y0 > 0.2 && z1 - z0 > 0.2) out.push({ x0, x1, y0, y1, z0, z1 });
    }
    return out;
  }
  function volume(p) {
    let v;
    if (p.shape === 'rod') v = Math.PI * p.W * p.W / 4 * p.L;
    else {
      v = arcLen(p) * p.W * p.T;
      for (const o of p.ops) if (o.type === 'angle') v -= 0.5 * p.T * Math.min(p.T * Math.tan(rad(Math.abs(o.deg))), p.L * 0.45) * p.W;
    }
    for (const o of p.ops) {
      if (o.type === 'notch') v -= Math.min(o.len, p.L) * Math.min(o.depth, o.from === 'top' || o.from === 'bottom' ? p.T : p.W) * (o.from === 'top' || o.from === 'bottom' ? p.W : p.T);
      if (o.type === 'hole') v -= Math.PI * o.d * o.d / 4 * (o.depth || (o.face === 'face' ? p.T : o.face === 'edge' ? p.W : p.L));
    }
    return Math.max(v, 1);
  }
  const mass = p => volume(p) * MATERIALS[p.material].density * 1e-9;  // kg

  // Separation between two parts along the separating axes (faces and edge pairs). ≤ 0: touching or overlapping.
  function satGap(A, B) {
    const fn = E => [cross(E[1], E[2]), cross(E[2], E[0]), cross(E[0], E[1])], axes = [];
    for (const v of fn(A.E).concat(fn(B.E))) if (len(v) > 1e-6) axes.push(norm(v));
    for (const x of A.E) for (const y of B.E) { const c = cross(x, y); if (len(c) > 1e-6) axes.push(norm(c)); }
    let best = -Infinity;
    for (const ax of axes) {
      const pa = A.V.map(v => dot(v, ax)), pb = B.V.map(v => dot(v, ax));
      const g = Math.max(Math.min(...pb) - Math.max(...pa), Math.min(...pa) - Math.max(...pb));
      if (g > best) best = g;
    }
    return best;
  }
  function gap(a, b) {
    const A = aabb(a), B = aabb(b);
    const far = Math.max(...[0, 1, 2].map(i => Math.max(B.min[i] - A.max[i], A.min[i] - B.max[i])));
    if (far > TOL + 1) return far;  // clearly apart
    let best = Infinity;
    for (const x of parts(a)) for (const y of parts(b)) best = Math.min(best, satGap(x, y));
    return best;
  }
  const touching = (a, b) => gap(a, b) <= TOL;
  function contact(a, b) {  // where two pieces meet: centre and size of their overlap, a little enlarged
    const A = aabb(a), B = aabb(b);
    const lo = [0, 1, 2].map(i => Math.max(A.min[i], B.min[i]) - TOL), hi = [0, 1, 2].map(i => Math.min(A.max[i], B.max[i]) + TOL);
    const size = [0, 1, 2].map(i => Math.max(0, hi[i] - lo[i]));
    return { c: mul(add(lo, hi), 0.5), size };
  }

  // ---------- moving parts ----------
  // What moves with the hinged (or sliding) piece a: everything fixed to it, unless that reaches b.
  function movingGroup(d, j) {
    const seen = new Set([j.a]), q = [j.a];
    while (q.length) {
      const id = q.shift();
      for (const k of d.joints) if (k !== j && (k.a === id || k.b === id)) {
        const o = k.a === id ? k.b : k.a;
        if (o === j.b) return [getP(d, j.a)].filter(Boolean);
        if (!seen.has(o)) { seen.add(o); q.push(o); }
      }
    }
    return [...seen].map(id => getP(d, id)).filter(Boolean);
  }
  const setM = (p, m) => Object.defineProperty(p, '_m', { value: m, configurable: true, enumerable: false, writable: true });
  function applyMotion(d) {
    for (const p of d.pieces) if (p._m) delete p._m;
    for (const j of d.joints) {
      const m = j.motion, a = getP(d, j.a), b = getP(d, j.b);
      if (!m || !m.open || !a || !b) continue;
      const Rb = rot(b);
      let M = I3, t;
      if (m.kind === 'hinge') { const piv = toWorld(b, Rb, m.pivot); M = axisAngle(norm(mv(Rb, m.axis)), m.sign * m.open); t = sub(piv, mv(M, piv)); }
      else t = mul(norm(mv(Rb, m.dir)), m.open);
      for (const p of movingGroup(d, j)) { const pr = p._m || { R: I3, t: [0, 0, 0] }; setM(p, { R: mm(M, pr.R), t: add(mv(M, pr.t), t) }); }
    }
    return d;
  }
  function setOpen(d, jid, v) {
    const j = d.joints.find(x => x.id === jid);
    if (!j || !j.motion) return 0;
    j.motion.open = r1(clamp(fin(v, 0), 0, j.motion.max));
    applyMotion(d);
    return j.motion.open;
  }
  const motionOf = (d, id) => d.joints.find(j => j.motion && (j.a === id || movingGroup(d, j).some(p => p.id === id)));

  // ---------- work on a piece ----------
  function addHole(d, id, h) { const p = getP(d, id); if (p) { p.ops.push({ type: 'hole', face: 'face', u: p.L / 2, v: p.W / 2, d: 8, depth: 0, ...h }); updatePiece(d, id, p); } }
  function addNotch(d, id, n) { const p = getP(d, id); if (p) { p.ops.push({ type: 'notch', from: 'top', start: 0, len: 45, depth: p.T / 2, ...n }); updatePiece(d, id, p); } }
  function setAngle(d, id, end, deg) {
    const p = getP(d, id);
    if (!p) return;
    p.ops = p.ops.filter(o => !(o.type === 'angle' && o.end === end));
    if (deg) p.ops.push({ type: 'angle', end, deg });
    updatePiece(d, id, p);
  }
  function removeOp(d, id, i) { const p = getP(d, id); if (p) { p.ops.splice(i, 1); updatePiece(d, id, p); } }


  // ---------- attaching ----------
  /* Move piece a so it sits against a side of piece b, lined up as asked, and join them.
     opts: side (top|bottom|left|right|front|back), along: {x|y|z: 'start'|'centre'|'end'|'keep'}, offset: {x,y,z} mm,
     slope: follow b's tilt (default when b is tilted), fastener: {type, count, size}. */
  function attach(d, aId, bId, opts) {
    const a = getP(d, aId), b = getP(d, bId);
    if (!a || !b || a === b) throw new Error('Choose two different pieces.');
    opts = opts || {};
    const side = SIDES.includes(opts.side) ? opts.side : 'top';
    const follow = opts.slope !== false && (b.tiltX || b.tiltZ || b.yaw);
    if (follow) { a.tiltX = b.tiltX; a.tiltZ = b.tiltZ; a.yaw = b.yaw; }
    // Snap in a frame where b's tilt is undone (if a follows it), so faces line up even on a slope.
    const T = follow ? tiltM(b) : [[1, 0, 0], [0, 1, 0], [0, 0, 1]], Ti = tr(T), O = b.pos;
    const untilt = p => { const q = clone(p); if (follow) { q.tiltX = 0; q.tiltZ = 0; q.yaw = 0; q.pos = mv(Ti, sub(p.pos, O)); } return q; };
    const A = untilt(a), B = untilt(b), ba = aabb(A), bb = aabb(B), delta = [0, 0, 0];
    const axis = { left: 0, right: 0, bottom: 1, top: 1, back: 2, front: 2 }[side];
    if (side === 'top') delta[1] = bb.max[1] - ba.min[1];
    if (side === 'bottom') delta[1] = bb.min[1] - ba.max[1];
    if (side === 'right') delta[0] = bb.max[0] - ba.min[0];
    if (side === 'left') delta[0] = bb.min[0] - ba.max[0];
    if (side === 'front') delta[2] = bb.max[2] - ba.min[2];
    if (side === 'back') delta[2] = bb.min[2] - ba.max[2];
    const along = opts.along || {}, off = opts.offset || {};
    ['x', 'y', 'z'].forEach((k, i) => {
      if (i === axis) return;
      const how = along[k] || 'centre';
      if (how === 'start') delta[i] = bb.min[i] - ba.min[i];
      else if (how === 'end') delta[i] = bb.max[i] - ba.max[i];
      else if (how === 'centre') delta[i] = (bb.min[i] + bb.max[i]) / 2 - (ba.min[i] + ba.max[i]) / 2;
      delta[i] += fin(off[k], 0);
    });
    A.pos = add(A.pos, delta);
    a.pos = follow ? add(O, mv(T, A.pos)) : A.pos;
    updatePiece(d, aId, a);
    return opts.fastener === null ? null : join(d, aId, bId, opts.fastener || { type: 'screw' });
  }

  /* Join two touching pieces without moving them. Adds the holes and cuts the joint needs:
     pilot holes for screws, holes in both pieces for dowels and bolts, and for a housing joint the slot
     in b that takes a exactly (the fit rule: b gives up exactly what a brings in). */
  function join(d, aId, bId, f) {
    applyMotion(d);
    const a = getP(d, aId), b = getP(d, bId);
    if (!a || !b || a === b) throw new Error('Choose two different pieces.');
    const g = gap(a, b);
    if (g > TOL) throw new Error(`${a.name} and ${b.name} don't touch (${r0(g)} mm apart). Attach one to the other first.`);
    const type = FASTENERS[(f || {}).type] ? f.type : 'screw', def = FASTENERS[type];
    const j = { id: 'j' + (d.next++), a: aId, b: bId, type, count: clamp(r0(fin(f.count, def.count)), 1, 12), size: clamp(r0(fin(f.size, def.size)), 0, 600) };
    d.joints = d.joints.filter(x => !((x.a === aId && x.b === bId) || (x.a === bId && x.b === aId)));
    d.joints.push(j);
    if (def.moves) {
      // A hinge turns a about the line where it meets b, on a's outer corner; a runner slides it out, toward you.
      const ct = contact(a, b), A = aabb(a), Rb = rot(b), ca = centre(a), cb = centre(b);
      if (type === 'hinge') {
        const ax = [0, 1, 2].reduce((m, i) => (ct.size[i] > ct.size[m] ? i : m), 0), axis = [0, 0, 0];
        axis[ax] = 1;
        const piv = [0, 1, 2].map(i => (i === ax ? ct.c[i] : Math.abs(A.min[i] - ct.c[i]) <= Math.abs(A.max[i] - ct.c[i]) ? A.min[i] : A.max[i]));
        const away = sg => len(sub(add(piv, mv(axisAngle(axis, sg * 45), sub(ca, piv))), cb));
        j.motion = { kind: 'hinge', pivot: toLocal(b, piv).map(r1), axis: mv(tr(Rb), axis), sign: away(1) >= away(-1) ? 1 : -1, max: 110, open: 0 };
      } else {
        const thin = [0, 1, 2].reduce((m, i) => (ct.size[i] < ct.size[m] ? i : m), 0), ax = thin === 2 ? 0 : 2, dir = [0, 0, 0];
        dir[ax] = ax === 2 || ca[0] >= cb[0] ? 1 : -1;
        j.motion = { kind: 'slide', dir: mv(tr(Rb), dir), max: r0((A.max[ax] - A.min[ax]) * 0.75), open: 0 };
      }
    }
    const c = contact(a, b).c;
    const la = toLocal(a, c), lb = toLocal(b, c);
    const spread = (p, l) => {  // spots for the fasteners along a piece, around the contact point
      const n = j.count, pts = [];
      const across = p.W > p.T * 1.5 ? 'z' : 'x';
      for (let i = 0; i < n; i++) {
        const t = n === 1 ? 0.5 : (i + 0.5) / n;
        pts.push(across === 'z' ? [clamp(l[0], p.T / 2, p.L - p.T / 2), clamp(t * p.W, 6, p.W - 6)] : [clamp(l[0] + (t - 0.5) * Math.min(p.L * 0.5, 60), 6, p.L - 6), clamp(l[2], 6, p.W - 6)]);
      }
      return pts;
    };
    // Which local face of a piece faces the other: the one whose normal points at it.
    const faceTo = (p, other) => {
      const R = rot(p), dir = sub(centre(other), centre(p));
      const ys = dot(col(R, 1), dir), zs = dot(col(R, 2), dir), xs = dot(col(R, 0), dir);
      const ay = Math.abs(ys) / p.T, az = Math.abs(zs) / p.W, ax = Math.abs(xs) / p.L;
      if (ax >= ay && ax >= az) return xs > 0 ? 'end' : 'start';
      return ay >= az ? 'face' : 'edge';
    };
    if (type === 'hinge') {  // two small pilot holes in each leaf's piece
      for (const [p, l] of [[a, toLocal(a, c)], [b, toLocal(b, c)]]) if (p.shape !== 'rod') p.ops.push({ type: 'hole', face: 'face', u: clamp(l[0], 8, p.L - 8), v: clamp(l[2], 8, p.W - 8), d: 3, depth: 12, why: 'hinge screw' });
    }
    if (type === 'screw' || type === 'nail' || type === 'dowel' || type === 'bolt') {
      const dia = type === 'screw' ? 3 : type === 'nail' ? 0 : j.size;
      if (dia) {
        const fa = faceTo(a, b), why = { screw: 'pilot hole', dowel: 'dowel hole', bolt: 'bolt hole' }[type];
        for (const [u, v] of spread(a, la)) a.ops.push(fa === 'face' ? { type: 'hole', face: 'face', u, v, d: dia, depth: type === 'dowel' ? Math.min(25, a.T * 0.6) : 0, why }
          : fa === 'edge' ? { type: 'hole', face: 'edge', u, v: a.T / 2, d: dia, depth: type === 'dowel' ? 25 : 0, why }
            : { type: 'hole', face: fa, u: clamp(la[2], 6, a.W - 6), v: a.T / 2, d: dia, depth: 25, why });
        if (type !== 'screw') {
          const fb = faceTo(b, a);
          for (const [u, v] of spread(b, lb)) b.ops.push(fb === 'face' ? { type: 'hole', face: 'face', u, v, d: dia, depth: type === 'dowel' ? Math.min(25, b.T * 0.6) : 0, why }
            : fb === 'edge' ? { type: 'hole', face: 'edge', u, v: b.T / 2, d: dia, depth: type === 'dowel' ? 25 : 0, why }
              : { type: 'hole', face: fb, u: clamp(lb[2], 6, b.W - 6), v: b.T / 2, d: dia, depth: 25, why });
        }
      }
    }
    if ((type === 'housing' || type === 'mortise') && a.shape === 'rod') {
      // A round rod goes into a round hole, as wide as the rod: the fit rule, for a circle.
      const fb = faceTo(b, a), thick = fb === 'face' ? b.T : fb === 'edge' ? b.W : b.L;
      const depth = r1(Math.min(thick * (type === 'mortise' ? 0.6 : 0.34), 40)), why = `round hole for ${a.name}`;
      b.ops.push(fb === 'face' ? { type: 'hole', face: 'face', u: clamp(lb[0], a.W / 2, b.L - a.W / 2), v: clamp(lb[2], a.W / 2, b.W - a.W / 2), d: a.W, depth, why }
        : fb === 'edge' ? { type: 'hole', face: 'edge', u: clamp(lb[0], a.W / 2, b.L - a.W / 2), v: clamp(lb[1], a.W / 2, b.T - a.W / 2), d: a.W, depth, why }
          : { type: 'hole', face: fb, u: clamp(lb[2], a.W / 2, b.W - a.W / 2), v: clamp(lb[1], a.W / 2, b.T - a.W / 2), d: a.W, depth, why });
    } else if (type === 'housing' || type === 'mortise') {
      // b gives up exactly what a brings in: a slot as wide as a's section where it meets b.
      const sz = contact(a, b).size, Rb = rot(b);
      const along = Math.abs(dot(col(Rb, 0), [1, 0, 0])) > 0.7 ? 0 : Math.abs(dot(col(Rb, 0), [0, 1, 0])) > 0.7 ? 1 : 2;
      const w = clamp(sz[along] - 2 * TOL, 4, b.L);  // as wide as a is where it meets b
      const from = faceTo(b, a) === 'edge' ? (dot(col(Rb, 2), sub(centre(a), centre(b))) > 0 ? 'front' : 'back') : (dot(col(Rb, 1), sub(centre(a), centre(b))) > 0 ? 'top' : 'bottom');
      const depth = from === 'front' || from === 'back' ? (type === 'mortise' ? b.W * 0.6 : b.W / 3) : (type === 'mortise' ? b.T * 0.6 : b.T / 3);
      b.ops.push({ type: 'notch', from, start: clamp(lb[0] - w / 2, 0, b.L - w), len: w, depth: r1(depth), why: `${type === 'mortise' ? 'mortise' : 'slot'} for ${a.name}` });
    }
    updatePiece(d, aId, a);
    updatePiece(d, bId, b);
    return j.id;
  }
  function unjoin(d, jid) { d.joints = d.joints.filter(j => j.id !== jid); applyMotion(d); }

  // ---------- moving pieces by hand ----------
  function moveBy(d, ids, dv) { for (const id of ids) { const p = getP(d, id); if (p) updatePiece(d, id, { pos: add(p.pos, dv) }); } }
  // Spin pieces about the upright line through their middle (a whole group turns together).
  function spinBy(d, ids, deg) {
    const ps = ids.map(id => getP(d, id)).filter(Boolean);
    if (!ps.length || !deg) return;
    const bs = ps.map(aabb), c = [0, 2].map(i => (Math.min(...bs.map(b => b.min[i])) + Math.max(...bs.map(b => b.max[i]))) / 2);
    const M = Ry(deg), C = [c[0], 0, c[1]];
    for (const p of ps) updatePiece(d, p.id, { pos: add(C, mv(M, sub(p.pos, C))), yaw: wrap((p.yaw || 0) + deg) });
  }
  // Change a piece's tilt or spin, keeping its middle where it was.
  function turnPiece(d, id, patch) {
    const p = getP(d, id);
    if (!p) return;
    const c0 = centre(p);
    updatePiece(d, id, patch);
    const q = getP(d, id), c1 = centre(q);
    updatePiece(d, id, { pos: add(q.pos, sub(c0, c1)) });
  }
  // Let pieces fall straight down until they rest on something, or on the floor. Returns how far (mm).
  function drop(d, ids) {
    applyMotion(d);
    const set = new Set(ids), mov = d.pieces.filter(p => set.has(p.id)), rest = d.pieces.filter(p => !set.has(p.id));
    if (!mov.length) return 0;
    const already = new Set();
    for (const m of mov) for (const o of rest) if (gap(m, o) < -0.5) already.add(o.id);
    const others = rest.filter(o => !already.has(o.id));
    const hits = () => mov.some(m => others.some(o => gap(m, o) < -0.3));
    const shift = dy => { for (const p of mov) p.pos = [p.pos[0], p.pos[1] + dy, p.pos[2]]; };
    const floor = Math.min(...mov.map(p => aabb(p).min[1]));
    let moved = 0;
    while (moved < floor - 1e-6) {
      const st = Math.min(5, floor - moved);
      shift(-st);
      if (hits()) {
        shift(st);
        let lo = 0, hi = st;
        for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; shift(-mid); const h = hits(); shift(mid); if (h) hi = mid; else lo = mid; }
        shift(-lo); moved += lo; break;
      }
      moved += st;
    }
    for (const p of mov) updatePiece(d, p.id, { pos: [p.pos[0], Math.round(p.pos[1] * 10) / 10, p.pos[2]] });
    applyMotion(d);
    return r1(moved);
  }

  // ---------- the stress test ----------
  const isColumn = p => Math.abs(col(rot(p), 0)[1]) > 0.7;
  function section(p) {  // bending section: the vertical size h and the other size b, and the span axis choices
    const R = rot(p), dims = [p.L, p.T, p.W], up = [0, 1, 2].map(i => Math.abs(col(R, i)[1]));
    const v = up.indexOf(Math.max(...up)), others = [0, 1, 2].filter(i => i !== v);
    return { h: dims[v], v, others, dims, R };
  }
  const capacity = (j, a, b) => {
    const f = FASTENERS[j.type];
    if (j.type === 'glue') { const s = contact(a, b).size.sort((x, y) => y - x); return clamp(s[0] * s[1] * 0.5, 150, 4000); }
    if (j.type === 'dowel') return j.count * f.each * Math.max(0.5, j.size / 8);
    if (j.type === 'screw') return j.count * f.each * (j.size >= 30 ? 1 : 0.6);
    return j.count * f.each;
  };

  function compute(d, kg, opts) {
    const P = d.pieces, byId = id => P.find(p => p.id === id), items = [], issues = [];
    const C = {}, BB = {};
    for (const p of P) { C[p.id] = centre(p); BB[p.id] = aabb(p); }
    // Connections: joints, and pieces resting on top of others (they pass weight down but aren't fixed).
    const links = [];
    for (const j of d.joints) { const a = byId(j.a), b = byId(j.b); if (a && b) links.push({ a, b, j, fixed: true }); }
    for (let i = 0; i < P.length; i++) for (let k = i + 1; k < P.length; k++) {
      const a = P[i], b = P[k];
      if (links.some(l => (l.a === a && l.b === b) || (l.a === b && l.b === a))) continue;
      if (!touching(a, b)) continue;
      const ct = contact(a, b);
      const flatish = ct.size[1] <= Math.min(ct.size[0], ct.size[2]) + 2 * TOL && ct.size[0] > 2 * TOL + 4 && ct.size[2] > 2 * TOL + 4;
      if (flatish) links.push({ a, b, j: null, fixed: false });
    }
    const nb = p => links.filter(l => l.a === p || l.b === p).map(l => ({ q: l.a === p ? l.b : l.a, l }));
    const grounded = p => BB[p.id].min[1] <= TOL;

    // Weights: each piece's own weight, plus the test load.
    const own = {}, pointLoads = {}, spread = {};
    for (const p of P) { own[p.id] = mass(p) * G; pointLoads[p.id] = []; spread[p.id] = own[p.id]; }
    const top = Math.max(...P.map(p => BB[p.id].max[1]));
    let loaded = [];
    if (opts.target && byId(opts.target)) loaded = [byId(opts.target)];
    else loaded = P.filter(p => !isColumn(p) && !isMesh(p) && BB[p.id].max[1] >= top - 20);
    if (!loaded.length) loaded = P.filter(p => !isMesh(p) && BB[p.id].max[1] >= top - 20);
    if (!loaded.length) loaded = P.filter(p => BB[p.id].max[1] >= top - 20);
    const areaOf = p => { const b = BB[p.id]; return Math.max(1, (b.max[0] - b.min[0]) * (b.max[2] - b.min[2])); };
    const totalArea = loaded.reduce((s, p) => s + areaOf(p), 0);
    let loadCentre = [0, 0, 0];
    for (const p of loaded) {
      const F = kg * G * areaOf(p) / totalArea;
      if (opts.target) pointLoads[p.id].push({ F, at: C[p.id] }); else spread[p.id] += F;
      loadCentre = add(loadCentre, mul(C[p.id], areaOf(p) / totalArea));
    }

    // Steps from the floor: pieces on the floor are 0, pieces joined to them 1, and so on.
    const level = {};
    for (const p of P) if (grounded(p)) level[p.id] = 0;
    const q0 = Object.keys(level);
    while (q0.length) { const id = q0.shift(); for (const x of nb(byId(id))) if (level[x.q.id] === undefined) { level[x.q.id] = level[id] + 1; q0.push(x.q.id); } }
    // Pass loads toward the floor: a piece hands its load to neighbours fewer steps from the floor, or as
    // many steps but lower down. Pieces on the floor hand it to the floor.
    const lv = p => (level[p.id] === undefined ? 1e9 : level[p.id]);
    const order = P.slice().sort((a, b) => (lv(b) - lv(a)) || (C[b.id][1] - C[a.id][1]));
    const total = {}, through = {}, supportsOf = {};
    for (const p of P) total[p.id] = 0;
    for (const p of order) {
      const Q = spread[p.id] + pointLoads[p.id].reduce((s, x) => s + x.F, 0);
      total[p.id] = Q;
      const ground = grounded(p);
      const sups = ground ? [] : nb(p).filter(x => lv(x.q) < lv(p) || (lv(x.q) === lv(p) && C[x.q.id][1] < C[p.id][1] - 1));
      const n = sups.length + (ground ? 1 : 0);
      supportsOf[p.id] = sups.map(x => ({ q: x.q, at: contact(p, x.q).c, l: x.l })).concat(ground ? [{ q: null, at: [C[p.id][0], BB[p.id].min[1], C[p.id][2]] }] : []);
      if (!n) continue;
      for (const s of sups) {
        const F = Q / n;
        pointLoads[s.q.id].push({ F, at: contact(p, s.q).c });
        if (s.l.j) through[s.l.j.id] = (through[s.l.j.id] || 0) + F;
      }
    }

    // Connected to the floor?
    const reached = new Set(P.filter(grounded).map(p => p.id)), queue = [...reached];
    while (queue.length) { const id = queue.shift(); for (const x of nb(byId(id))) if (!reached.has(x.q.id)) { reached.add(x.q.id); queue.push(x.q.id); } }
    for (const p of P) if (!reached.has(p.id)) issues.push({ level: 'fail', kind: 'falls', piece: p.id, text: `${p.name} isn't connected to anything that reaches the floor. It would fall.` });
    if (!P.some(grounded)) issues.push({ level: 'fail', kind: 'falls', text: 'Nothing touches the floor.' });

    // Each piece: bending (and sag) for beams, crushing and buckling for columns.
    for (const p of P) {
      const m = MATERIALS[p.material], E = m.e * 1000;
      if (m.mesh) continue;  // mesh only encloses: it carries no load
      if (isColumn(p)) {
        // The thinnest place decides: a slot cut into a leg leaves less wood to carry the load.
        let k = 1;
        for (const o of p.ops) if (o.type === 'notch') k = Math.min(k, 1 - o.depth / (o.from === 'top' || o.from === 'bottom' ? p.T : p.W));
        k = Math.max(k, 0.15);
        const rod = p.shape === 'rod', Q = total[p.id];
        const A = (rod ? Math.PI * p.W * p.W / 4 : p.W * p.T) * k, Imin = (rod ? Math.PI * Math.pow(p.W, 4) / 64 : Math.max(p.W, p.T) * Math.pow(Math.min(p.W, p.T), 3) / 12) * k;
        const Pcr = Math.PI * Math.PI * E * Imin / (p.L * p.L);
        const crush = (Q / A) / (m.comp / 3), buckle = Q / (Pcr / 3);
        items.push({ id: p.id, what: 'piece', name: p.name, u: Math.max(crush, buckle), why: buckle > crush ? 'buckle' : 'crush', Q });
        continue;
      }
      const sec = section(p), sups = supportsOf[p.id] || [];
      if (!sups.length) continue;
      // Span along the horizontal axis where the supports are furthest apart.
      let best = null;
      for (const ax of sec.others) {
        const dir = col(sec.R, ax), ps = sups.map(s => dot(sub(s.at, org(p)), dir)).sort((x, y) => x - y);
        const sp = ps[ps.length - 1] - ps[0];
        if (!best || sp > best.span) best = { ax, dir, ps, span: sp };
      }
      const Lax = sec.dims[best.ax], b0 = sec.dims[sec.others.find(i => i !== best.ax)];
      // Holes drilled down through the middle of the span weaken it.
      let b = b0;
      for (const o of p.ops) if (o.type === 'hole' && ((o.face === 'face' && sec.v === 1) || (o.face === 'edge' && sec.v === 2))) {
        const posAlong = best.ax === 0 ? o.u : o.v;
        const s1 = best.ps[0], s2 = best.ps[best.ps.length - 1];
        if (posAlong > s1 + (s2 - s1) / 3 && posAlong < s2 - (s2 - s1) / 3) b -= o.d;
      }
      b = Math.max(b, b0 * 0.3);
      const s1 = best.ps[0], s2 = best.ps[best.ps.length - 1], span = s2 - s1;
      // A slot cut in the middle of the span, into the top or bottom, leaves less depth to resist bending.
      let h = sec.h;
      if (best.ax === 0 && span >= 20) for (const o of p.ops) if (o.type === 'notch') {
        const mid = o.start + o.len / 2, intoDepth = (sec.v === 1 && (o.from === 'top' || o.from === 'bottom')) || (sec.v === 2 && (o.from === 'front' || o.from === 'back'));
        if (intoDepth && mid > s1 + span / 4 && mid < s2 - span / 4) h = Math.max(sec.h * 0.25, Math.min(h, sec.h - o.depth));
      }
      let S = b * h * h / 6, I = b * h * h * h / 12;
      if (p.shape === 'rod') { S = Math.PI * Math.pow(p.W, 3) / 32 * (b / b0); I = Math.PI * Math.pow(p.W, 4) / 64 * (b / b0); }
      let M = 0, defl = 0;
      const Qd = spread[p.id], pts = pointLoads[p.id];
      if (span < 20) {  // one support: it sticks out (cantilever)
        const arm = Math.max(s1, Lax - s2);
        M = Qd * arm / 2 + pts.reduce((s, x) => s + x.F * Math.abs(dot(sub(x.at, org(p)), best.dir) - s1), 0);
        defl = (Qd * Math.pow(arm, 3) / 8) / (E * I);
      } else {
        M = Qd * span / 8;
        defl = 5 * Qd * Math.pow(span, 3) / 384 / (E * I);
        for (const x of pts) {
          const t = dot(sub(x.at, org(p)), best.dir);
          if (t < s1 || t > s2) M += x.F * Math.min(Math.abs(t - s1), Math.abs(t - s2));
          else { M += x.F * (t - s1) * (s2 - t) / span; defl += x.F * Math.pow(span, 3) / 48 / (E * I); }
        }
        const over = Math.max(s1, Lax - s2);
        if (over > 0) M = Math.max(M, (Qd * over / Lax) * over / 2);
      }
      // A curve cut from a straight board has short grain across the bend, so it is weaker; a steam-bent one isn't.
      const grain = p.shape === 'curve' && !p.bent ? Math.max(0.5, 1 - 2 * Math.abs(p.rise) / p.L) : 1;
      const u = (M / S) / (m.mor * grain / SAFETY);
      const sagLimit = Math.max(span / 200, 1);
      items.push({ id: p.id, what: 'piece', name: p.name, u, why: 'bend', sag: defl, sagLimit, span });
    }

    // Joints: the load each passes, against what its fasteners can hold.
    for (const l of links) if (l.j) {
      const F = through[l.j.id] || 0, cap = capacity(l.j, l.a, l.b);
      items.push({ id: l.j.id, what: 'joint', name: `${l.a.name} → ${l.b.name} (${FASTENERS[l.j.type].n.toLowerCase()})`, u: F / cap, F, cap, a: l.a.id, b: l.b.id });
    }

    // Tipping, for each group of pieces that hang together: its weight must sit over its own feet.
    const loadOn = {};
    for (const p of loaded) loadOn[p.id] = kg * G * areaOf(p) / totalArea;
    const seen = new Set();
    let tip = null;
    for (const start of P) {
      if (seen.has(start.id)) continue;
      const group = [], stack = [start];
      seen.add(start.id);
      while (stack.length) { const p = stack.pop(); group.push(p); for (const x of nb(p)) if (!seen.has(x.q.id)) { seen.add(x.q.id); stack.push(x.q); } }
      if (!group.some(grounded)) continue;  // falls: reported above
      let W = 0, cx = 0, cz = 0, cy = 0;
      for (const p of group) { const w = own[p.id] + (loadOn[p.id] || 0); W += w; cx += w * C[p.id][0]; cz += w * C[p.id][2]; cy += w * (loadOn[p.id] ? BB[p.id].max[1] : C[p.id][1]); }
      const com = [cx / W, cz / W], comY = cy / W, feet = [];
      for (const p of group.filter(grounded)) for (const v of verts(p)) if (v[1] <= TOL) feet.push([v[0], v[2]]);
      const hull = convexHull(feet), H = Math.max(...group.map(p => BB[p.id].max[1]), 1);
      const rockers = group.filter(p => grounded(p) && p.shape === 'curve' && p.rise);
      let t;
      if (rockers.length) {
        // Curved runners rock. It settles back if its weight sits below the middle of the curve (its radius);
        // across the runners, it tips like anything else.
        const R = Math.min(...rockers.map(arcR));
        let span = 0, ends = null;
        for (const a of feet) for (const b of feet) { const l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (l > span) { span = l; ends = [a, b]; } }
        let m = 0;
        if (span > 50) { const u = [(ends[1][0] - ends[0][0]) / span, (ends[1][1] - ends[0][1]) / span], tt = (com[0] - ends[0][0]) * u[0] + (com[1] - ends[0][1]) * u[1]; m = Math.min(tt, span - tt); }
        t = { inside: comY < R && m > 0, margin: r0(m), pushKg: r1(Math.max(0, W * m / H / G)), ratio: m / H, rocks: true, settles: comY < R, R: r0(R), comY: r0(comY) };
      } else if (hull.length < 3 || polyArea(hull) < 400) t = { inside: false, margin: 0, pushKg: 0 };
      else {
        let minD = Infinity;
        for (let i = 0; i < hull.length; i++) {
          const A = hull[i], B = hull[(i + 1) % hull.length];
          const ex = B[0] - A[0], ez = B[1] - A[1], L = Math.hypot(ex, ez) || 1;
          minD = Math.min(minD, ((com[0] - A[0]) * ez - (com[1] - A[1]) * ex) / L);  // distance inside the edge (clockwise hull)
        }
        t = { inside: minD > 0, margin: r0(minD), pushKg: r1(Math.max(0, W * minD / H / G)), ratio: minD / H };
      }
      t.group = group.map(p => p.name);
      t.alone = group.length < P.length;
      if (!tip || t.pushKg < tip.pushKg || (tip.inside && !t.inside)) tip = t;
    }
    return { items, issues, tip, links, weightKg: r1(P.reduce((s, p) => s + mass(p), 0)), loaded: loaded.map(p => p.id), top };
  }

  function convexHull(pts) {
    const P = pts.map(p => [r1(p[0]), r1(p[1])]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (P.length < 3) return P;
    const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], hi = [];
    for (const p of P) { while (lo.length >= 2 && c(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of P.slice().reverse()) { while (hi.length >= 2 && c(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); }
    return lo.slice(0, -1).concat(hi.slice(0, -1)).reverse();  // clockwise
  }
  const polyArea = h => Math.abs(h.reduce((s, p, i) => { const q = h[(i + 1) % h.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

  // Wobble: a frame needs bracing (a panel, a slanting brace, or firm cut joints) in each direction it could lean.
  function racking(d, links) {
    const P = d.pieces, out = {};
    const cols = P.filter(p => isColumn(p) && aabb(p).min[1] <= TOL);
    for (const [k, i] of [['left-right', 0], ['front-back', 2]]) {
      if (cols.length < 2) { out[k] = 'n/a'; continue; }
      const cs = cols.map(p => centre(p)[i]);
      if (Math.max(...cs) - Math.min(...cs) < 100) { out[k] = 'n/a'; continue; }
      const fixedJ = p => links.filter(l => l.j && (l.a === p || l.b === p)).length;
      const panel = P.some(p => {
        if (isMesh(p)) return false;  // mesh is too floppy to keep a frame square
        const R = rot(p), tAx = col(R, 1);
        const vert = Math.abs(tAx[1]) < 0.3 && Math.abs(tAx[i]) < 0.3;  // panel stands in the plane of this direction
        return vert && Math.min(p.L, p.W) >= 150 && fixedJ(p) >= 2;
      });
      const brace = P.some(p => { if (isMesh(p)) return false; const dir = col(rot(p), 0); return Math.abs(dir[1]) >= 0.3 && Math.abs(dir[1]) <= 0.95 && Math.abs(dir[i]) >= 0.3 && fixedJ(p) >= 2; });
      let firm = 0, some = 0;
      for (const l of links) if (l.j) {
        const c = isColumn(l.a) ? l.a : isColumn(l.b) ? l.b : null, beam = c === l.a ? l.b : l.a;
        if (!c || isColumn(beam)) continue;
        const R = rot(beam), runs = [0, 2].some(ax => Math.abs(col(R, ax)[i]) > 0.7 && Math.abs(col(R, ax)[1]) < 0.3 && [beam.L, beam.T, beam.W][ax] > 100);
        if (!runs) continue;
        if (l.j.type === 'housing' || l.j.type === 'mortise') firm++;
        else if ((l.j.type === 'screw' || l.j.type === 'dowel' || l.j.type === 'bolt') && l.j.count >= 2) some++;
      }
      out[k] = panel || brace || firm >= 2 ? 'firm' : some >= 2 ? 'slight' : 'wobbles';
    }
    return out;
  }

  /* Test the design with a load in kg: spread over the top, or on one piece (opts.target).
     opts.push: a sideways push at the top, in kg, to check tipping. */
  function test(d, opts) {
    opts = opts || {};
    const kg = clamp(fin(opts.kg, 30), 0, 1000);
    if (!d.pieces.length) return { verdict: 'empty', headline: 'Add some pieces first.', issues: [], pieces: {}, joints: {} };
    applyMotion(d);
    const r = compute(d, kg, opts), r0k = compute(d, 0, opts);
    const issues = r.issues.slice(), pieces = {}, joints = {};
    let worst = { u: 0 };
    for (const it of r.items) {
      (it.what === 'joint' ? joints : pieces)[it.id] = r1(it.u * 100) / 100;
      if (it.u > worst.u) worst = it;
      if (it.what === 'piece' && it.u >= 1) issues.push({ level: 'fail', kind: 'breaks', piece: it.id, text: it.why === 'buckle' ? `${it.name} would buckle (bow sideways and snap) under the load. Make it thicker.` : it.why === 'crush' ? `${it.name} would be crushed. Make it thicker.` : `${it.name} would break: it bends too much over ${r0(it.span)} mm. Make it thicker, turn it on its edge, or support it in the middle.` });
      else if (it.what === 'joint' && it.u >= 1) issues.push({ level: 'fail', kind: 'joint', piece: it.a, text: `The joint ${it.name} would give way: it carries about ${r0(it.F / G)} kg but holds about ${r0(it.cap / G)} kg. Use more fasteners or a cut joint.` });
      else if (it.what === 'piece' && it.sag > it.sagLimit) issues.push({ level: 'warn', kind: 'sags', piece: it.id, text: `${it.name} would sag about ${r1(it.sag)} mm in the middle. A thicker piece, or one on its edge, stays flatter.` });
      else if (it.u >= 0.7) issues.push({ level: 'warn', kind: 'hard', piece: it.what === 'joint' ? it.a : it.id, text: `${it.name} is working hard (${r0(it.u * 100)}% of its safe limit).` });
    }
    // How much it could take: every stress grows in line with the load.
    let maxKg = null, limit = null;
    if (kg > 0) for (const it of r.items) {
      const before = r0k.items.find(x => x.id === it.id), u0 = before ? before.u : 0, slope = (it.u - u0) / kg;
      if (slope > 1e-9) { const m = (1 - u0) / slope; if (maxKg === null || m < maxKg) { maxKg = m; limit = it.name; } }
    }
    const tip = r.tip;
    const part = tip && tip.alone ? `${tip.group[0]}${tip.group.length > 1 ? ` and the ${tip.group.length - 1} piece${tip.group.length > 2 ? 's' : ''} joined to it` : ''} ${tip.group.length > 1 ? 'stand' : 'stands'} apart from the rest, so ` : '';
    if (tip && tip.rocks) issues.push(tip.settles ? { level: 'info', kind: 'rocks', text: `It rocks on its curved runners and settles back: its weight sits ${tip.comY} mm up, below the curve's middle (${tip.R} mm up).` } : { level: 'fail', kind: 'tips', text: `It would rock right over: its weight sits ${tip.comY} mm up, above the middle of the curve (${tip.R} mm). Make the curve flatter or the seat lower.` });
    if (tip && tip.rocks && !tip.settles) { /* reported */ } else if (tip && !tip.inside) issues.push({ level: 'fail', kind: 'tips', text: part ? `${part}${tip.group.length > 1 ? 'they fall' : 'it falls'} over on ${tip.group.length > 1 ? 'their' : 'its'} own. Join ${tip.group.length > 1 ? 'them' : 'it'} to the rest with a sleeping line (a rail or a stretcher).` : tip.margin === 0 ? 'It has no proper base to stand on: it needs at least three feet apart.' : `It tips over: the weight sits ${-tip.margin} mm outside its feet.` });
    else if (tip && opts.push && opts.push > tip.pushKg) issues.push({ level: 'fail', kind: 'tips', text: `A ${opts.push} kg push at the top tips it over (it takes about ${tip.pushKg} kg).` });
    else if (tip && tip.ratio < 0.1) issues.push({ level: 'warn', kind: 'tippy', text: part ? `${part}a light push (about ${tip.pushKg} kg) tips ${tip.group.length > 1 ? 'them' : 'it'} over. Join ${tip.group.length > 1 ? 'them' : 'it'} to the rest with a sleeping line (a rail or a stretcher).` : `A light push at the top (about ${tip.pushKg} kg) would tip it. Spread its feet wider or make it lower.` });
    const rack = racking(d, r.links);
    for (const k in rack) if (rack[k] === 'wobbles') issues.push({ level: 'warn', kind: 'wobbles', text: `It would wobble ${k}: its joints alone can't keep it square. Add a brace, a back panel, or cut joints (housing or mortise) at the legs.` });
    else if (rack[k] === 'slight') issues.push({ level: 'info', kind: 'wobbles', text: `A slight wobble ${k} is possible; glue in the joints or a brace makes it firm.` });
    // Steam-bending: wood bends only so tight, and some woods hardly at all.
    for (const p of d.pieces) if (p.shape === 'curve' && p.bent) {
      const R = arcR(p), need = 25 * p.T, m = MATERIALS[p.material];
      if (m.nobend) issues.push({ level: 'warn', kind: 'bend', piece: p.id, text: `${m.n} can't be steam-bent. Cut ${p.name} from a wide board instead, or glue thin strips of solid wood over a curved former.` });
      else if (R < need) issues.push({ level: 'warn', kind: 'bend', piece: p.id, text: `${p.name} curves too tightly to steam-bend ${p.T} mm wood (radius ${r0(R)} mm; it needs about ${r0(need)} mm). Glue thinner strips over a former instead, or make the curve gentler.` });
      else if (m.poorbend) issues.push({ level: 'info', kind: 'bend', piece: p.id, text: `${m.n} bends with difficulty; rubberwood or mango bend better, or glue thin strips over a former.` });
    }
    // Pieces passing through each other (often after moving one by hand, or opening a door into something).
    const joinedPair = (a, b) => d.joints.some(j => (j.a === a.id && j.b === b.id) || (j.a === b.id && j.b === a.id));
    let clashes = 0;
    for (let i = 0; i < d.pieces.length; i++) for (let k = i + 1; k < d.pieces.length; k++) {
      const a = d.pieces[i], b = d.pieces[k];
      if (joinedPair(a, b)) continue;
      const g = gap(a, b);
      if (g < -2 && clashes++ < 3) issues.push({ level: 'warn', kind: 'clash', piece: a.id, text: `${a.name} and ${b.name} pass through each other (by about ${r0(-g)} mm). Move one so they only touch.` });
    }
    const rests = r.links.filter(l => !l.j).map(l => (centre(l.a)[1] >= centre(l.b)[1] ? [l.a, l.b] : [l.b, l.a]));
    if (rests.length) issues.push({ level: 'info', kind: 'rests', piece: rests[0][0].id, text: rests.length === 1 ? `${rests[0][0].name} just rests on ${rests[0][1].name}; join them so it can't slide.` : `${rests.length} places where one piece just rests on another (like ${rests[0][0].name} on ${rests[0][1].name}). That carries weight, but join them so nothing slides.` });

    const has = k => issues.some(i => i.level === 'fail' && i.kind === k);
    let verdict = 'holds', headline;
    if (has('falls')) { verdict = 'falls'; headline = 'Some pieces would fall: they have no path to the floor.'; }
    else if (has('tips')) { verdict = 'tips'; headline = 'It would tip over.'; }
    else if (has('breaks') || has('joint')) { verdict = 'breaks'; headline = `It breaks with ${kg} kg.`; }
    else if (issues.some(i => i.kind === 'tippy')) { verdict = 'tippy'; headline = 'It stands, but a light push tips it over.'; }
    else if (issues.some(i => i.kind === 'sags')) { verdict = 'sags'; headline = `It holds ${kg} kg but sags.`; }
    else if (issues.some(i => i.kind === 'wobbles' && i.level === 'warn')) { verdict = 'wobbles'; headline = `It holds ${kg} kg but wobbles.`; }
    else headline = `It holds ${kg} kg` + (worst.u > 0 ? `, ${r1(1 / worst.u)}× within its safe limit.` : '.');
    const order = { fail: 0, warn: 1, info: 2 };
    issues.sort((a, b) => order[a.level] - order[b.level]);
    return {
      verdict, headline, kg, issues, pieces, joints, maxKg: maxKg === null ? null : Math.max(0, r0(maxKg)), limit,
      pushKg: tip ? tip.pushKg : 0, weightKg: r.weightKg, rack, loaded: r.loaded,
    };
  }

  // ---------- cut list ----------
  function describeOp(p, o) {
    if (o.type === 'hole') {
      const where = { face: `through the ${p.T} mm face`, edge: 'into the edge', start: 'into the start end', end: 'into the far end' }[o.face];
      const pos = o.face === 'face' ? `${r0(o.u)} mm along, ${r0(o.v)} mm in from the back edge` : o.face === 'edge' ? `${r0(o.u)} mm along, centred` : `${r0(o.u)} mm from the back edge, centred`;
      return `Drill Ø${o.d} mm ${where}, ${pos}, ${o.depth ? o.depth + ' mm deep' : 'all the way through'}${o.why ? ` (${o.why})` : ''}`;
    }
    if (o.type === 'notch') return `Cut a slot ${{ top: 'across the face', bottom: 'across the other face', front: 'into the front edge', back: 'into the back edge' }[o.from]}: ${r0(o.len)} mm wide, ${r1(o.depth)} mm deep, starting ${r0(o.start)} mm along${o.why ? ` (${o.why})` : ''}`;
    if (o.type === 'angle') return `Cut the ${o.end === 'start' ? 'start' : 'far'} end at ${Math.abs(o.deg)}° (${o.deg > 0 ? 'top' : 'bottom'} corner off)`;
    return '';
  }
  const sizeText = p => (p.shape === 'rod' ? `round rod Ø${p.W} × ${p.L} mm long` : isMesh(p) ? `${p.L} × ${p.W} mm panel, cut from a roll` : `${p.L} × ${p.W} × ${p.T} mm`);
  function shapeWork(p) {
    if (p.shape !== 'curve' || !p.rise) return [];
    if (p.bent) return [`Steam-bend it: an adult steams a ${p.W} × ${p.T} mm strip, about ${r0(arcLen(p) + 100)} mm long, for about ${Math.max(1, Math.round(p.T / 25))} hour${p.T > 37 ? 's' : ''}, bends it over a former cut to a ${r0(arcR(p))} mm radius, and clamps it to dry for a day. Then trim it to ${p.L} mm between the ends`];
    return [`Cut it to a curve from a board at least ${r0(p.W + Math.abs(p.rise))} mm wide: the middle sits ${Math.abs(p.rise)} mm off the straight line between the ends (an arc of radius about ${r0(arcR(p))} mm). Bend a thin batten through three marks to draw it`];
  }
  function cutList(d) {
    const groups = [];
    for (const p of d.pieces) {
      const work = isMesh(p) ? [`Cut with tin snips, wearing gloves; leave 25 mm extra on each side to fold over the frame, and bend the cut ends inward`] : shapeWork(p).concat(p.ops.map(o => describeOp(p, o)));
      const key = JSON.stringify([p.material, p.shape, p.bent, p.L, p.W, p.T, work]);
      const g = groups.find(x => x.key === key);
      if (g) { g.qty++; g.names.push(p.name); } else groups.push({ key, qty: 1, names: [p.name], material: MATERIALS[p.material].n, shape: p.shape, L: p.L, W: p.W, T: p.T, size: sizeText(p), work });
    }
    const hw = {};
    for (const j of d.joints) if (j.type !== 'housing' && j.type !== 'mortise' && j.type !== 'glue') {
      const k = `${FASTENERS[j.type].n}${j.size ? `, ${j.size} ${FASTENERS[j.type].unit}` : ''}`;
      hw[k] = (hw[k] || 0) + j.count;
    }
    if (d.joints.some(j => j.type === 'glue')) hw['Wood glue'] = 1;
    const box = designBox(d);
    return { groups: groups.map(({ key, ...g }) => g), hardware: hw, size: [0, 1, 2].map(i => r0(box.max[i] - box.min[i])), weightKg: r1(d.pieces.reduce((s, p) => s + mass(p), 0)) };
  }
  function cutText(d, t) {
    const c = cutList(d), L = [`${d.name}: build kit cut list`, `Overall ${c.size[0]} wide × ${c.size[2]} deep × ${c.size[1]} high (mm), about ${c.weightKg} kg`, ''];
    c.groups.forEach((g, i) => {
      L.push(`${i + 1}. ${g.names[0]}${g.qty > 1 ? ` ×${g.qty}` : ''}: ${g.material}, ${g.size}`);
      for (const w of g.work) L.push(`   - ${w}`);
    });
    const hw = Object.entries(c.hardware);
    if (hw.length) { L.push('', 'Hardware:'); for (const [k, n] of hw) L.push(`- ${k}: ${n}`); }
    L.push('', 'Joints:');
    for (const j of d.joints) { const a = getP(d, j.a), b = getP(d, j.b); if (a && b) L.push(`- ${a.name} → ${b.name}: ${FASTENERS[j.type].n.toLowerCase()}${j.count > 1 && j.type !== 'glue' ? ` ×${j.count}` : ''}${j.motion ? (j.motion.kind === 'hinge' ? ` (opens up to ${j.motion.max}°)` : ` (pulls out up to ${j.motion.max} mm)`) : ''}`); }
    if (t) { L.push('', `Stress test: ${t.headline}`); if (t.maxKg !== null) L.push(`It can take about ${t.maxKg} kg before ${t.limit} gives way.`); }
    L.push('', 'Cutting and drilling are always done by an adult. Designed in the Learning by Making simulator.');
    if (d.pieces.some(isMesh)) L.splice(L.length - 1, 0, 'Wire mesh has sharp ends: wear gloves, and bend every cut end inward.');
    return L.join('\n');
  }

  // ---------- starting points ----------
  function template(kind) {
    const d = newDesign();
    const P = (name, o) => addPiece(d, Object.assign({ name, material: 'teak' }, o));
    if (kind === 'desk') {
      d.name = 'Slanted writing desk';
      const Wd = 508, D = 381, hb = 254, hf = 203, a = Math.atan2(hb - hf, D) * 180 / Math.PI;
      // Leg tops are cut to the slope (an angled end), so the top sits flat on all four.
      const cut = r0(45 * Math.tan(rad(a)));
      const legs = [[0, 0, hb, 'Back left leg'], [Wd - 45, 0, hb, 'Back right leg'], [0, D - 45, hf + cut, 'Front left leg'], [Wd - 45, D - 45, hf + cut, 'Front right leg']]
        .map(([x, z, h, n]) => P(n, { orient: 'upright', turn: 1, L: h, W: 45, T: 45, pos: [x, 0, z], ops: [{ type: 'angle', end: 'end', deg: r1(a) }] }));
      const rail = x => P(x > Wd / 2 ? 'Right side rail' : 'Left side rail', { orient: 'edge', turn: 1, L: D, W: 70, T: 20, pos: [x, hb - 70, 0], tiltX: a });
      const rl = rail(45), rr = rail(Wd - 65);
      join(d, rl, legs[0], { type: 'screw', count: 2, size: 40 }); join(d, rl, legs[2], { type: 'screw', count: 2, size: 40 });
      join(d, rr, legs[1], { type: 'screw', count: 2, size: 40 }); join(d, rr, legs[3], { type: 'screw', count: 2, size: 40 });
      const st = P('Back stretcher', { orient: 'edge', L: Wd - 90, W: 70, T: 20, pos: [45, 60, 12] });
      join(d, st, legs[0], { type: 'dowel', count: 2, size: 8 }); join(d, st, legs[1], { type: 'dowel', count: 2, size: 8 });
      const T = Rx(a), O = [0, hb - 70, 0];
      for (let i = 0; i < 3; i++) {
        const pid = P(`Top plank ${i + 1}`, { orient: 'flat', L: Wd, W: 127, T: 18, tiltX: a, pos: add(O, mv(T, [0, 70, i * 127])) });
        join(d, pid, rl, { type: 'screw', count: 2, size: 40 }); join(d, pid, rr, { type: 'screw', count: 2, size: 40 });
      }
    } else if (kind === 'stool') {
      d.name = 'Small stool';
      const S = 300, H = 300, t = 18, lg = 40, ins = 10;
      const legs = [[ins, ins], [S - ins - lg, ins], [ins, S - ins - lg], [S - ins - lg, S - ins - lg]].map(([x, z], i) => P(`Leg ${i + 1}`, { orient: 'upright', L: H - t, W: lg, T: lg, pos: [x, 0, z] }));
      const span = S - 2 * ins - 2 * lg;
      const fb = z => P(z ? 'Front apron' : 'Back apron', { orient: 'edge', L: span, W: 60, T: 20, pos: [ins + lg, H - t - 60, z ? S - ins - lg + lg / 2 - 10 : ins + lg / 2 - 10] });
      const sd = x => P(x ? 'Right apron' : 'Left apron', { orient: 'edge', turn: 1, L: span, W: 60, T: 20, pos: [x ? S - ins - lg + lg / 2 - 10 : ins + lg / 2 - 10, H - t - 60, ins + lg] });
      const back = fb(0), front = fb(1), left = sd(0), right = sd(1);
      for (const [ap, l1, l2] of [[back, 0, 1], [front, 2, 3], [left, 0, 2], [right, 1, 3]]) { join(d, ap, legs[l1], { type: 'mortise' }); join(d, ap, legs[l2], { type: 'mortise' }); }
      const seat = P('Seat', { orient: 'flat', L: S, W: S, T: t, pos: [0, H - t, 0] });
      for (const ap of [back, front, left, right]) join(d, seat, ap, { type: 'screw', count: 2, size: 40 });
    } else if (kind === 'shelf') {
      d.name = 'Book shelf';
      const H = 600, Wd = 500, Dp = 200, t = 18;
      const sides = [0, Wd - t].map((x, i) => P(i ? 'Right side' : 'Left side', { orient: 'upright', L: H, W: Dp, T: t, pos: [x, 0, 6] }));
      for (const [y, n] of [[40, 'Bottom shelf'], [300, 'Middle shelf'], [H - t, 'Top']]) {
        const s = P(n, { orient: 'flat', L: Wd - 2 * t, W: Dp, T: t, pos: [t, y, 6] });
        join(d, s, sides[0], { type: 'housing' }); join(d, s, sides[1], { type: 'housing' });
      }
      const back = P('Back panel', { material: 'ply', orient: 'edge', L: Wd, W: H, T: 6, pos: [0, 0, 0] });
      join(d, back, sides[0], { type: 'nail', count: 6, size: 25 }); join(d, back, sides[1], { type: 'nail', count: 6, size: 25 });
    } else if (kind === 'stand') {
      d.name = 'Book stand';
      const base = P('Base', { orient: 'flat', L: 300, W: 200, T: 18, pos: [0, 0, 0] });
      const lip = P('Lip', { orient: 'edge', L: 300, W: 30, T: 18, pos: [0, 18, 170] });
      join(d, lip, base, { type: 'screw', count: 2, size: 35 });
      const back = P('Back board', { orient: 'edge', L: 300, W: 250, T: 12, material: 'ply', pos: [0, 18, 90], tiltX: -15 });
      join(d, back, base, { type: 'screw', count: 3, size: 30 });
    } else if (kind === 'cabinet') {
      d.name = 'Small cabinet with a door and a drawer';
      const H = 450, Wd = 400, D = 300, t = 18, z = 6;
      const sides = [0, Wd - t].map((x, i) => P(i ? 'Right side' : 'Left side', { orient: 'upright', L: H, W: D, T: t, pos: [x, 0, z] }));
      const bottom = P('Bottom', { orient: 'flat', L: Wd - 2 * t, W: D, T: t, pos: [t, 40, z] });
      const shelf = P('Middle shelf', { orient: 'flat', L: Wd - 2 * t, W: D, T: t, pos: [t, 300, z] });
      for (const s2 of [bottom, shelf]) { join(d, s2, sides[0], { type: 'housing' }); join(d, s2, sides[1], { type: 'housing' }); }
      const top = P('Top', { orient: 'flat', L: Wd, W: D, T: t, pos: [0, H, z] });
      join(d, top, sides[0], { type: 'screw', count: 2, size: 40 }); join(d, top, sides[1], { type: 'screw', count: 2, size: 40 });
      const back = P('Back panel', { material: 'ply', orient: 'edge', L: Wd, W: H, T: 6, pos: [0, 0, 0] });
      join(d, back, sides[0], { type: 'nail', count: 6, size: 25 }); join(d, back, sides[1], { type: 'nail', count: 6, size: 25 });
      const door = P('Door', { orient: 'edge', L: Wd, W: 260, T: t, pos: [0, 40, z + D] });
      join(d, door, sides[0], { type: 'hinge', count: 2, size: 50 });
      const knob = P('Door knob', { shape: 'rod', orient: 'flat', turn: 1, L: 25, W: 25, T: 25, pos: [330, 158, z + D + t] });
      join(d, knob, door, { type: 'screw', count: 1, size: 30 });
      // The drawer: a box that slides on runners over the middle shelf.
      const dz = 24, dl = z + D - dz;
      const dbot = P('Drawer bottom', { material: 'ply', orient: 'flat', L: Wd - 40, W: dl, T: 6, pos: [20, 318, dz] });
      const dsides = [20, Wd - 32].map((x, i) => P(i ? 'Drawer right side' : 'Drawer left side', { orient: 'edge', turn: 1, L: dl, W: 100, T: 12, pos: [x, 324, dz] }));
      const dback = P('Drawer back', { orient: 'edge', L: Wd - 64, W: 100, T: 12, pos: [32, 324, dz] });
      const dfront = P('Drawer front', { orient: 'edge', L: Wd, W: 128, T: t, pos: [0, 320, z + D] });
      for (const s2 of dsides) { join(d, s2, dbot, { type: 'nail', count: 3, size: 25 }); join(d, dfront, s2, { type: 'screw', count: 2, size: 30 }); join(d, dback, s2, { type: 'nail', count: 2, size: 25 }); }
      join(d, dback, dbot, { type: 'nail', count: 3, size: 25 });
      const pull = P('Drawer pull', { shape: 'rod', orient: 'flat', L: 120, W: 18, T: 18, pos: [140, 375, z + D + t] });
      join(d, pull, dfront, { type: 'screw', count: 2, size: 30 });
      join(d, dbot, shelf, { type: 'slide', count: 1, size: 250 });
    } else if (kind === 'toybox') {
      d.name = 'Toy box with a lid';
      const Wd = 500, D = 320, H = 300, t = 18;
      const front = P('Front', { orient: 'edge', L: Wd, W: H, T: t, pos: [0, 0, D - t] });
      const back = P('Back', { orient: 'edge', L: Wd, W: H, T: t, pos: [0, 0, 0] });
      const ends = [0, Wd - t].map((x, i) => P(i ? 'Right end' : 'Left end', { orient: 'upright', L: H, W: D - 2 * t, T: t, pos: [x, 0, t] }));
      for (const e of ends) { join(d, e, front, { type: 'housing' }); join(d, e, back, { type: 'housing' }); }
      const bottom = P('Bottom', { material: 'ply', orient: 'flat', L: Wd - 2 * t, W: D - 2 * t, T: 12, pos: [t, 30, t] });
      for (const e of ends) join(d, bottom, e, { type: 'screw', count: 3, size: 30 });
      const lid = P('Lid', { orient: 'flat', L: Wd, W: D, T: t, pos: [0, H, 0] });
      join(d, lid, back, { type: 'hinge', count: 2, size: 50 });
      for (const x of [40, Wd - 82]) { const h = P(x < 100 ? 'Left handle' : 'Right handle', { shape: 'rod', orient: 'flat', turn: 1, L: 120, W: 25, T: 25, pos: [x === 40 ? -25 : Wd, 200, 100] }); join(d, h, x === 40 ? ends[0] : ends[1], { type: 'mortise' }); }
    } else if (kind === 'coop') {
      d.name = 'Hen coop';
      const Wd = 900, D = 600, H = 800, b = 45, yb = 150, yt = H - 70;
      const posts = [[0, 0, 'Back left post'], [Wd - b, 0, 'Back right post'], [0, D - b, 'Front left post'], [Wd - b, D - b, 'Front right post']]
        .map(([x, z, n]) => P(n, { orient: 'upright', L: H, W: b, T: b, pos: [x, 0, z] }));
      // Rails, bottom and top: front and back screwed, the sides in mortises so it can't lean front to back.
      for (const [y, lvl] of [[yb, 'Bottom'], [yt, 'Top']]) {
        const bk = P(`${lvl} back rail`, { orient: 'edge', L: Wd - 2 * b, W: 70, T: 20, pos: [b, y, 12.5] });
        const fr = P(`${lvl} front rail`, { orient: 'edge', L: Wd - 2 * b, W: 70, T: 20, pos: [b, y, D - b + 12.5] });
        join(d, bk, posts[0], { type: 'screw', count: 2, size: 60 }); join(d, bk, posts[1], { type: 'screw', count: 2, size: 60 });
        join(d, fr, posts[2], { type: 'screw', count: 2, size: 60 }); join(d, fr, posts[3], { type: 'screw', count: 2, size: 60 });
        const sl = P(`${lvl} left rail`, { orient: 'edge', turn: 1, L: D - 2 * b, W: 70, T: 20, pos: [12.5, y, b] });
        const sr = P(`${lvl} right rail`, { orient: 'edge', turn: 1, L: D - 2 * b, W: 70, T: 20, pos: [Wd - b + 12.5, y, b] });
        join(d, sl, posts[0], { type: 'mortise' }); join(d, sl, posts[2], { type: 'mortise' });
        join(d, sr, posts[1], { type: 'mortise' }); join(d, sr, posts[3], { type: 'mortise' });
        if (lvl === 'Bottom') {
          const floor = P('Floor', { material: 'ply', orient: 'flat', L: Wd - 2 * b, W: D - 50, T: 12, pos: [b, yb + 70, 25] });
          join(d, floor, bk, { type: 'screw', count: 3, size: 30 }); join(d, floor, fr, { type: 'screw', count: 3, size: 30 });
        } else {
          const roof = P('Roof', { material: 'ply', orient: 'flat', L: Wd + 100, W: D + 100, T: 18, pos: [-50, H, -50] });
          join(d, roof, bk, { type: 'screw', count: 4, size: 30 }); join(d, roof, fr, { type: 'screw', count: 4, size: 30 });
          join(d, roof, sl, { type: 'screw', count: 3, size: 30 }); join(d, roof, sr, { type: 'screw', count: 3, size: 30 });
          for (const q of posts) join(d, roof, q, { type: 'screw', count: 1, size: 60 });
        }
      }
      const back = P('Back panel', { material: 'ply', orient: 'edge', L: Wd, W: H, T: 12, pos: [0, 0, -12] });
      join(d, back, posts[0], { type: 'nail', count: 6, size: 30 }); join(d, back, posts[1], { type: 'nail', count: 6, size: 30 });
      const mh = H - yb - 70;  // mesh from the floor up to the roof
      const front = P('Front mesh', { material: 'mesh', orient: 'edge', L: Wd, W: mh, T: 2, pos: [0, yb + 70, D] });
      join(d, front, posts[2], { type: 'staple', count: 10, size: 20 }); join(d, front, posts[3], { type: 'staple', count: 10, size: 20 });
      const left = P('Left side mesh', { material: 'mesh', orient: 'upright', L: mh, W: D, T: 2, pos: [-2, yb + 70, 0] });
      join(d, left, posts[0], { type: 'staple', count: 8, size: 20 }); join(d, left, posts[2], { type: 'staple', count: 8, size: 20 });
      const door = P('Side door', { material: 'ply', orient: 'upright', L: mh - 10, W: D, T: 12, pos: [Wd, yb + 72, 0] });  // a gap under the roof so it swings
      join(d, door, posts[1], { type: 'hinge', count: 2, size: 75 });
      const perch = P('Perch', { shape: 'rod', orient: 'flat', L: Wd - 2 * b, W: 32, T: 32, pos: [b, 420, 6.5] });
      join(d, perch, posts[0], { type: 'mortise' }); join(d, perch, posts[1], { type: 'mortise' });
    } else if (kind === 'rocker') {
      d.name = 'Rocking stool';
      const Lr = 480, rise = -40, Wd = 280, H = 300, t = 18, run = { shape: 'curve', rise, orient: 'edge', turn: 1, L: Lr, W: 60, T: 22 };
      const runners = [0, Wd - 22].map((x, i) => P(i ? 'Right runner' : 'Left runner', Object.assign({ pos: [x, -rise, 0] }, run)));
      const R0 = getP(d, runners[0]), topAt = zz => -rise + 60 + bendZ(R0, zz);
      const legs = [];
      for (const [z, side] of [[100, 'back'], [335, 'front']]) for (const [x, lr] of [[0, 'left'], [Wd - 45, 'right']]) {
        const y = Math.max(topAt(z), topAt(z + 45));
        const id = P(`${side[0].toUpperCase() + side.slice(1)} ${lr} leg`, { orient: 'upright', L: r0(H - y), W: 45, T: 45, pos: [x, r1(y), z] });
        legs.push(id);
        join(d, id, runners[lr === 'left' ? 0 : 1], { type: 'dowel', count: 2, size: 8 });
      }
      const sideA = x => P(x ? 'Right apron' : 'Left apron', { orient: 'edge', turn: 1, L: 190, W: 60, T: 20, pos: [x + 12.5, H - 60, 145] });
      const fbA = (z, n) => P(n, { orient: 'edge', L: Wd - 90, W: 60, T: 20, pos: [45, H - 60, z] });
      const aprons = [[sideA(0), 0, 2], [sideA(Wd - 45), 1, 3], [fbA(112.5, 'Back apron'), 0, 1], [fbA(347.5, 'Front apron'), 2, 3]];
      for (const [ap, l1, l2] of aprons) { join(d, ap, legs[l1], { type: 'mortise' }); join(d, ap, legs[l2], { type: 'mortise' }); }
      const rung = P('Foot rung', { shape: 'rod', orient: 'flat', L: Wd - 90, W: 25, T: 25, pos: [45, 120, 345] });
      join(d, rung, legs[2], { type: 'mortise' }); join(d, rung, legs[3], { type: 'mortise' });
      const seat = P('Seat', { orient: 'flat', L: Wd, W: 300, T: t, pos: [0, H, 90] });
      for (const [ap] of aprons) join(d, seat, ap, { type: 'screw', count: 2, size: 40 });
    }
    return d;
  }
  const TEMPLATES = { blank: 'Start empty', desk: 'Slanted writing desk', stool: 'Small stool', shelf: 'Book shelf', stand: 'Book stand', cabinet: 'Cabinet with a door and a drawer', toybox: 'Toy box with a lid', rocker: 'Rocking stool (curved runners)', coop: 'Hen coop (wire mesh)' };

  /* From the build kit designer (kit-agent.js): its side-view pieces become boards in 3D.
     qty 2 puts one at the back and one at the front of the object. */
  function fromKit(ks) {
    const d = newDesign((ks.brief && ks.brief.object) || 'From the guide');
    const wide = ks.pieces.filter(p => (p.qty || 1) === 1 && p.width >= 150).map(p => p.width);
    const D = wide.length ? Math.max(...wide) : 450;
    const ids = {};
    for (const p of ks.pieces) {
      ids[p.id] = [];
      const n = p.qty || 1;
      for (let k = 0; k < n; k++) {
        const z = n === 1 ? 0 : k * (D - p.width) / (n - 1);
        const o = { name: p.name + (n > 1 ? (k ? ' (front)' : ' (back)') : ''), L: p.length, W: p.width, T: p.thickness };
        if (p.kind === 'standing') Object.assign(o, { orient: 'upright', pos: [p.x - p.thickness / 2, p.y, z] });
        else if (p.kind === 'sleeping') Object.assign(o, { orient: 'flat', pos: [p.x, p.y - p.thickness / 2, z] });
        else { const a = rad(p.angle); Object.assign(o, { orient: 'flat', tiltZ: p.angle, pos: [p.x + Math.sin(a) * p.thickness / 2, p.y - Math.cos(a) * p.thickness / 2, z] }); }
        ids[p.id].push(addPiece(d, o));
      }
    }
    const MAP = { notch: 'housing', housing: 'housing', halving: 'housing', slot: 'mortise', mortise: 'mortise', dowel: 'dowel', screw: 'screw', nail: 'nail', bolt: 'bolt', glue: 'glue' };
    for (const j of ks.joints || []) {
      const A = ids[j.a] || [], B = ids[j.b] || [];
      for (let i = 0; i < Math.max(A.length, B.length); i++) {
        const a = A[Math.min(i, A.length - 1)], b = B[Math.min(i, B.length - 1)];
        try { join(d, a, b, { type: MAP[j.method] || 'screw' }); } catch (e) { /* pieces that don't meet in 3D stay unjoined; the test will say so */ }
      }
    }
    return d;
  }

  function load(raw) {  // a saved design, checked
    try {
      const d = newDesign(String(raw.name || 'My design').slice(0, 60));
      d.next = Math.max(1, fin(raw.next, 1));
      if (raw.brief && typeof raw.brief === 'object') for (const k of Object.keys(raw.brief).slice(0, 12)) { const v = raw.brief[k]; if (typeof v === 'string' || typeof v === 'number') d.brief[k] = typeof v === 'string' ? v.slice(0, 200) : v; }
      d.pieces = (raw.pieces || []).slice(0, 200).map(cleanPiece);
      const ids = new Set(d.pieces.map(p => p.id));
      const v3 = (a, dflt) => [0, 1, 2].map(i => fin((a || [])[i], dflt[i]));
      d.joints = (raw.joints || []).filter(j => ids.has(j.a) && ids.has(j.b) && FASTENERS[j.type]).map(j => {
        const o = { id: String(j.id), a: j.a, b: j.b, type: j.type, count: clamp(r0(fin(j.count, 1)), 1, 12), size: clamp(r0(fin(j.size, 0)), 0, 600) };
        const m = j.motion;
        if (FASTENERS[j.type].moves && m) {
          const max = clamp(fin(m.max, 90), 1, m.kind === 'hinge' ? 180 : 2000);
          o.motion = m.kind === 'hinge' ? { kind: 'hinge', pivot: v3(m.pivot, [0, 0, 0]), axis: norm(v3(m.axis, [0, 1, 0])), sign: m.sign < 0 ? -1 : 1, max, open: clamp(fin(m.open, 0), 0, max) }
            : { kind: 'slide', dir: norm(v3(m.dir, [0, 0, 1])), max, open: clamp(fin(m.open, 0), 0, max) };
        }
        return o;
      });
      for (const p of d.pieces) { const n = Number(String(p.id).slice(1)); if (n >= d.next) d.next = n + 1; }
      for (const j of d.joints) { const n = Number(String(j.id).slice(1)); if (n >= d.next) d.next = n + 1; }
      return applyMotion(d);
    } catch (e) { return newDesign(); }
  }

  const api = {
    MATERIALS, STOCK, SHAPES, FASTENERS, SIDES, TEMPLATES, newDesign, addPiece, updatePiece, removePiece, duplicatePiece, getP,
    addHole, addNotch, setAngle, removeOp, attach, join, unjoin, test, cutList, cutText, describeOp, template, fromKit, load,
    moveBy, spinBy, turnPiece, drop, applyMotion, setOpen, motionOf, movingGroup,
    isMesh, geom: { rot, org, verts, parts, cells, localVerts, FACES, aabb, centre, designBox, gap, touching, contact, mass, toWorld, toLocal, isColumn, col, bendZ, arcR, arcLen },
  };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SimEngine = api;
})(typeof window !== 'undefined' ? window : this);
