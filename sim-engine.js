/* The design simulator's engine: real wooden pieces in millimetres, drilled, cut, joined and load-tested.

   World axes: x left → right, y up from the floor, z back → front (toward you). All sizes in mm.

   A piece is a board L × W × T (length, width, thickness) of a material. In its own (local) frame it
   fills 0..L along x, 0..T along y and 0..W along z. Its orientation says where those go in the world:
     flat     lying down, like a shelf or a top plank
     edge     standing on its long edge, like a rail or an apron
     upright  standing up on its end, like a leg or a side panel
   then turn (0 or 90°, swaps x and z), then tilt about z and x in degrees (for slopes and braces).
   World point = pos + R · local point.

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
    teak: { n: 'Teak', density: 650, mor: 95, e: 12, comp: 55, color: [176, 122, 66] },
    sal: { n: 'Sal', density: 850, mor: 110, e: 14, comp: 60, color: [150, 98, 58] },
    rubber: { n: 'Rubberwood', density: 600, mor: 70, e: 9, comp: 35, color: [222, 190, 140] },
    mango: { n: 'Mango wood', density: 650, mor: 70, e: 9, comp: 35, color: [205, 160, 105] },
    pine: { n: 'Pine', density: 500, mor: 70, e: 9, comp: 35, color: [232, 200, 150] },
    ply: { n: 'Plywood (BWR)', density: 650, mor: 40, e: 6, comp: 25, color: [214, 178, 128] },
    mdf: { n: 'MDF', density: 750, mor: 25, e: 2.5, comp: 15, color: [180, 150, 115] },
  };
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
  ];

  const FASTENERS = {
    screw: { n: 'Screws', count: 2, size: 40, unit: 'mm long', each: 700 },
    nail: { n: 'Nails', count: 3, size: 40, unit: 'mm long', each: 250 },
    dowel: { n: 'Dowels', count: 2, size: 8, unit: 'mm thick', each: 900 },
    bolt: { n: 'Bolts', count: 1, size: 8, unit: 'mm thick', each: 3000 },
    glue: { n: 'Glue', count: 1, size: 0, unit: '', each: 0 },
    housing: { n: 'Housing joint (cut a slot)', count: 1, size: 0, unit: '', each: 4000 },
    mortise: { n: 'Mortise and tenon', count: 1, size: 0, unit: '', each: 3500 },
  };

  const SIDES = ['top', 'bottom', 'left', 'right', 'front', 'back'];
  const TOL = 1.5;      // mm: closer than this, two pieces touch
  const G = 9.81;
  const r0 = Math.round, r1 = v => Math.round(v * 10) / 10;
  const clone = o => JSON.parse(JSON.stringify(o));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const fin = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);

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
  const tiltM = p => mm(Rx(p.tiltX || 0), Rz(p.tiltZ || 0));
  function rot(p) {
    let M = BASE[p.orient] || BASE.flat;
    if (p.turn) M = mm(TURN, M);
    return mm(tiltM(p), M);
  }
  const col = (M, i) => [M[0][i], M[1][i], M[2][i]];

  // ---------- pieces ----------
  let seq = 0;
  function newDesign(name) { return { v: 1, name: name || 'My design', pieces: [], joints: [], next: 1 }; }

  function cleanPiece(p) {
    const q = {
      id: String(p.id), name: String(p.name || 'Piece').slice(0, 40),
      material: MATERIALS[p.material] ? p.material : 'teak',
      L: clamp(r0(fin(p.L, 400)), 10, 2440), W: clamp(r0(fin(p.W, 70)), 4, 1220), T: clamp(r1(fin(p.T, 18)), 3, 200),
      pos: [0, 1, 2].map(i => r1(clamp(fin((p.pos || [])[i], 0), -5000, 5000))),
      orient: BASE[p.orient] ? p.orient : 'flat', turn: p.turn ? 1 : 0,
      tiltZ: r1(clamp(fin(p.tiltZ, 0), -89, 89)), tiltX: r1(clamp(fin(p.tiltX, 0), -89, 89)),
      ops: [],
    };
    for (const o of p.ops || []) {
      if (o.type === 'hole') q.ops.push({ type: 'hole', face: ['face', 'edge', 'start', 'end'].includes(o.face) ? o.face : 'face', u: r1(fin(o.u, 0)), v: r1(fin(o.v, 0)), d: clamp(r1(fin(o.d, 8)), 1, 100), depth: clamp(r1(fin(o.depth, 0)), 0, 2440), why: o.why ? String(o.why).slice(0, 60) : undefined });
      else if (o.type === 'notch') q.ops.push({ type: 'notch', from: ['top', 'bottom', 'front', 'back'].includes(o.from) ? o.from : 'top', start: r1(fin(o.start, 0)), len: clamp(r1(fin(o.len, 20)), 1, 2440), depth: clamp(r1(fin(o.depth, 5)), 0.5, 1220), why: o.why ? String(o.why).slice(0, 60) : undefined });
      else if (o.type === 'angle') q.ops.push({ type: 'angle', end: o.end === 'start' ? 'start' : 'end', deg: clamp(r1(fin(o.deg, 0)), -60, 60) });
    }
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
  const toWorld = (p, R, v) => add(p.pos, mv(R, v));
  function verts(p) { const R = rot(p); return localVerts(p).map(v => toWorld(p, R, v)); }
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
  function volume(p) {
    let v = p.L * p.W * p.T;
    for (const o of p.ops) if (o.type === 'angle') v -= 0.5 * p.T * Math.min(p.T * Math.tan(rad(Math.abs(o.deg))), p.L * 0.45) * p.W;
    return Math.max(v, 1);
  }
  const mass = p => volume(p) * MATERIALS[p.material].density * 1e-9;  // kg

  // Separation between two pieces along the separating axes (box faces and edge pairs). ≤ 0: touching or overlapping.
  function gap(a, b) {
    const Va = verts(a), Vb = verts(b), Ra = rot(a), Rb = rot(b);
    const axes = [0, 1, 2].map(i => col(Ra, i)).concat([0, 1, 2].map(i => col(Rb, i)));
    for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) { const c = cross(col(Ra, i), col(Rb, k)); if (len(c) > 1e-6) axes.push(norm(c)); }
    let best = -Infinity;
    for (const ax of axes) {
      const pa = Va.map(v => dot(v, ax)), pb = Vb.map(v => dot(v, ax));
      const g = Math.max(Math.min(...pb) - Math.max(...pa), Math.min(...pa) - Math.max(...pb));
      if (g > best) best = g;
    }
    return best;
  }
  const touching = (a, b) => gap(a, b) <= TOL;
  function contact(a, b) {  // where two pieces meet: centre and size of their overlap, a little enlarged
    const A = aabb(a), B = aabb(b);
    const lo = [0, 1, 2].map(i => Math.max(A.min[i], B.min[i]) - TOL), hi = [0, 1, 2].map(i => Math.min(A.max[i], B.max[i]) + TOL);
    const size = [0, 1, 2].map(i => Math.max(0, hi[i] - lo[i]));
    return { c: mul(add(lo, hi), 0.5), size };
  }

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

  // Where on piece p (local frame) a world point lies.
  const toLocal = (p, w) => mv(tr(rot(p)), sub(w, p.pos));

  // ---------- attaching ----------
  /* Move piece a so it sits against a side of piece b, lined up as asked, and join them.
     opts: side (top|bottom|left|right|front|back), along: {x|y|z: 'start'|'centre'|'end'|'keep'}, offset: {x,y,z} mm,
     slope: follow b's tilt (default when b is tilted), fastener: {type, count, size}. */
  function attach(d, aId, bId, opts) {
    const a = getP(d, aId), b = getP(d, bId);
    if (!a || !b || a === b) throw new Error('Choose two different pieces.');
    opts = opts || {};
    const side = SIDES.includes(opts.side) ? opts.side : 'top';
    const follow = opts.slope !== false && (b.tiltX || b.tiltZ);
    if (follow) { a.tiltX = b.tiltX; a.tiltZ = b.tiltZ; }
    // Snap in a frame where b's tilt is undone (if a follows it), so faces line up even on a slope.
    const T = follow ? tiltM(b) : [[1, 0, 0], [0, 1, 0], [0, 0, 1]], Ti = tr(T), O = b.pos;
    const untilt = p => { const q = clone(p); if (follow) { q.tiltX = 0; q.tiltZ = 0; q.pos = mv(Ti, sub(p.pos, O)); } return q; };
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
    const a = getP(d, aId), b = getP(d, bId);
    if (!a || !b || a === b) throw new Error('Choose two different pieces.');
    const g = gap(a, b);
    if (g > TOL) throw new Error(`${a.name} and ${b.name} don't touch (${r0(g)} mm apart). Attach one to the other first.`);
    const type = FASTENERS[(f || {}).type] ? f.type : 'screw', def = FASTENERS[type];
    const j = { id: 'j' + (d.next++), a: aId, b: bId, type, count: clamp(r0(fin(f.count, def.count)), 1, 12), size: clamp(r0(fin(f.size, def.size)), 0, 200) };
    d.joints = d.joints.filter(x => !((x.a === aId && x.b === bId) || (x.a === bId && x.b === aId)));
    d.joints.push(j);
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
    if (type === 'housing' || type === 'mortise') {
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
  function unjoin(d, jid) { d.joints = d.joints.filter(j => j.id !== jid); }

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
      const flatish = ct.size[1] <= Math.min(ct.size[0], ct.size[2]) + 2 * TOL;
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
    else loaded = P.filter(p => !isColumn(p) && BB[p.id].max[1] >= top - 20);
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
      if (isColumn(p)) {
        const Q = total[p.id], A = p.W * p.T, Imin = Math.max(p.W, p.T) * Math.pow(Math.min(p.W, p.T), 3) / 12;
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
        const dir = col(sec.R, ax), ps = sups.map(s => dot(sub(s.at, p.pos), dir)).sort((x, y) => x - y);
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
      const h = sec.h, S = b * h * h / 6, I = b * h * h * h / 12;
      const s1 = best.ps[0], s2 = best.ps[best.ps.length - 1], span = s2 - s1;
      let M = 0, defl = 0;
      const Qd = spread[p.id], pts = pointLoads[p.id];
      if (span < 20) {  // one support: it sticks out (cantilever)
        const arm = Math.max(s1, Lax - s2);
        M = Qd * arm / 2 + pts.reduce((s, x) => s + x.F * Math.abs(dot(sub(x.at, p.pos), best.dir) - s1), 0);
        defl = (Qd * Math.pow(arm, 3) / 8) / (E * I);
      } else {
        M = Qd * span / 8;
        defl = 5 * Qd * Math.pow(span, 3) / 384 / (E * I);
        for (const x of pts) {
          const t = dot(sub(x.at, p.pos), best.dir);
          if (t < s1 || t > s2) M += x.F * Math.min(Math.abs(t - s1), Math.abs(t - s2));
          else { M += x.F * (t - s1) * (s2 - t) / span; defl += x.F * Math.pow(span, 3) / 48 / (E * I); }
        }
        const over = Math.max(s1, Lax - s2);
        if (over > 0) M = Math.max(M, (Qd * over / Lax) * over / 2);
      }
      const u = (M / S) / (m.mor / SAFETY);
      const sagLimit = Math.max(span, 1) / 200;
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
      let W = 0, cx = 0, cz = 0;
      for (const p of group) { const w = own[p.id] + (loadOn[p.id] || 0); W += w; cx += w * C[p.id][0]; cz += w * C[p.id][2]; }
      const com = [cx / W, cz / W], feet = [];
      for (const p of group.filter(grounded)) for (const v of verts(p)) if (v[1] <= TOL) feet.push([v[0], v[2]]);
      const hull = convexHull(feet), H = Math.max(...group.map(p => BB[p.id].max[1]), 1);
      let t;
      if (hull.length < 3 || polyArea(hull) < 400) t = { inside: false, margin: 0, pushKg: 0 };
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
    const groups = new Set();
    return { items, issues, tip, links, groups, weightKg: r1(P.reduce((s, p) => s + mass(p), 0)), loaded: loaded.map(p => p.id), top };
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
        const R = rot(p), tAx = col(R, 1);
        const vert = Math.abs(tAx[1]) < 0.3 && Math.abs(tAx[i]) < 0.3;  // panel stands in the plane of this direction
        return vert && Math.min(p.L, p.W) >= 150 && fixedJ(p) >= 2;
      });
      const brace = P.some(p => { const dir = col(rot(p), 0); return Math.abs(dir[1]) >= 0.3 && Math.abs(dir[1]) <= 0.95 && Math.abs(dir[i]) >= 0.3 && fixedJ(p) >= 2; });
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
    if (tip && !tip.inside) issues.push({ level: 'fail', kind: 'tips', text: part ? `${part}${tip.group.length > 1 ? 'they fall' : 'it falls'} over on ${tip.group.length > 1 ? 'their' : 'its'} own. Join ${tip.group.length > 1 ? 'them' : 'it'} to the rest with a sleeping line (a rail or a stretcher).` : tip.margin === 0 ? 'It has no proper base to stand on: it needs at least three feet apart.' : `It tips over: the weight sits ${-tip.margin} mm outside its feet.` });
    else if (tip && opts.push && opts.push > tip.pushKg) issues.push({ level: 'fail', kind: 'tips', text: `A ${opts.push} kg push at the top tips it over (it takes about ${tip.pushKg} kg).` });
    else if (tip && tip.ratio < 0.1) issues.push({ level: 'warn', kind: 'tippy', text: part ? `${part}a light push (about ${tip.pushKg} kg) tips ${tip.group.length > 1 ? 'them' : 'it'} over. Join ${tip.group.length > 1 ? 'them' : 'it'} to the rest with a sleeping line (a rail or a stretcher).` : `A light push at the top (about ${tip.pushKg} kg) would tip it. Spread its feet wider or make it lower.` });
    const rack = racking(d, r.links);
    for (const k in rack) if (rack[k] === 'wobbles') issues.push({ level: 'warn', kind: 'wobbles', text: `It would wobble ${k}: its joints alone can't keep it square. Add a brace, a back panel, or cut joints (housing or mortise) at the legs.` });
    else if (rack[k] === 'slight') issues.push({ level: 'info', kind: 'wobbles', text: `A slight wobble ${k} is possible; glue in the joints or a brace makes it firm.` });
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
  function cutList(d) {
    const groups = [];
    for (const p of d.pieces) {
      const key = JSON.stringify([p.material, p.L, p.W, p.T, p.ops.map(o => describeOp(p, o))]);
      const g = groups.find(x => x.key === key);
      if (g) { g.qty++; g.names.push(p.name); } else groups.push({ key, qty: 1, names: [p.name], material: MATERIALS[p.material].n, L: p.L, W: p.W, T: p.T, work: p.ops.map(o => describeOp(p, o)) });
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
      L.push(`${i + 1}. ${g.names[0]}${g.qty > 1 ? ` ×${g.qty}` : ''}: ${g.material}, ${g.L} × ${g.W} × ${g.T} mm`);
      for (const w of g.work) L.push(`   - ${w}`);
    });
    const hw = Object.entries(c.hardware);
    if (hw.length) { L.push('', 'Hardware:'); for (const [k, n] of hw) L.push(`- ${k}: ${n}`); }
    L.push('', 'Joints:');
    for (const j of d.joints) { const a = getP(d, j.a), b = getP(d, j.b); if (a && b) L.push(`- ${a.name} → ${b.name}: ${FASTENERS[j.type].n.toLowerCase()}${j.count > 1 && j.type !== 'glue' ? ` ×${j.count}` : ''}`); }
    if (t) { L.push('', `Stress test: ${t.headline}`); if (t.maxKg !== null) L.push(`It can take about ${t.maxKg} kg before ${t.limit} gives way.`); }
    L.push('', 'Cutting and drilling are always done by an adult. Designed in the Learning by Making simulator.');
    return L.join('\n');
  }

  // ---------- starting points ----------
  function template(kind) {
    const d = newDesign();
    const P = (name, o) => addPiece(d, Object.assign({ name, material: 'teak' }, o));
    if (kind === 'desk') {
      d.name = 'Slanted writing desk';
      const Wd = 508, D = 381, hb = 254, hf = 203, a = Math.atan2(hb - hf, D) * 180 / Math.PI;
      const legs = [[0, 0, hb, 'Back left leg'], [Wd - 45, 0, hb, 'Back right leg'], [0, D - 45, hf, 'Front left leg'], [Wd - 45, D - 45, hf, 'Front right leg']]
        .map(([x, z, h, n]) => P(n, { orient: 'upright', L: h, W: 45, T: 45, pos: [x, 0, z] }));
      const rail = x => P(x ? 'Right side rail' : 'Left side rail', { orient: 'edge', turn: 1, L: D, W: 70, T: 20, pos: [x, hb - 70, 0], tiltX: a });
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
    }
    return d;
  }
  const TEMPLATES = { blank: 'Start empty', desk: 'Slanted writing desk', stool: 'Small stool', shelf: 'Book shelf', stand: 'Book stand' };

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
      d.pieces = (raw.pieces || []).slice(0, 200).map(cleanPiece);
      const ids = new Set(d.pieces.map(p => p.id));
      d.joints = (raw.joints || []).filter(j => ids.has(j.a) && ids.has(j.b) && FASTENERS[j.type]).map(j => ({ id: String(j.id), a: j.a, b: j.b, type: j.type, count: clamp(r0(fin(j.count, 1)), 1, 12), size: clamp(r0(fin(j.size, 0)), 0, 200) }));
      for (const p of d.pieces) { const n = Number(String(p.id).slice(1)); if (n >= d.next) d.next = n + 1; }
      for (const j of d.joints) { const n = Number(String(j.id).slice(1)); if (n >= d.next) d.next = n + 1; }
      return d;
    } catch (e) { return newDesign(); }
  }

  const api = {
    MATERIALS, STOCK, FASTENERS, SIDES, TEMPLATES, newDesign, addPiece, updatePiece, removePiece, duplicatePiece, getP,
    addHole, addNotch, setAngle, removeOp, attach, join, unjoin, test, cutList, cutText, describeOp, template, fromKit, load,
    geom: { rot, verts, localVerts, FACES, aabb, centre, designBox, gap, touching, contact, mass, toWorld, toLocal, isColumn, col },
  };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.SimEngine = api;
})(typeof window !== 'undefined' ? window : this);
