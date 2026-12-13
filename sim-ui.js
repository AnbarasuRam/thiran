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
  let cam = { yaw: -35, pitch: 24, dist: 1600, target: [250, 150, 200], ortho: false };
  const att = { side: 'top', along: { x: 'centre', y: 'centre', z: 'centre' }, offset: { x: 0, y: 0, z: 0 }, fastener: 'screw', count: 2, size: 40, slope: true, target: null };
  const tst = { kg: 30, where: 'top', push: 0 };
  const drill = { face: 'face', u: 50, v: 20, d: 8, depth: 0 };
  const notch = { from: 'top', start: 0, len: 45, depth: 9 };
  const add = { name: 'Rail', stock: 'b70', material: 'teak', L: 400, W: 70, T: 20, orient: 'edge', place: 'beside' };

  // ---------- state ----------
  function save() { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* storage full or off */ } }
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
  function fit() {
    const b = G.designBox(d), size = Math.max(300, ...[0, 1, 2].map(i => b.max[i] - b.min[i]));
    cam.target = d.pieces.length ? [0, 1, 2].map(i => (b.min[i] + b.max[i]) / 2) : [0, 0, 0];
    cam.dist = size * 1.75 + 250;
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
  function circle(cx, cy, cz, rr, plane) {  // a circle in a local plane, as a polygon
    const out = [];
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, s = Math.sin(a) * rr, c = Math.cos(a) * rr;
      out.push(plane === 'xz' ? [cx + c, cy, cz + s] : plane === 'xy' ? [cx + c, cy + s, cz] : [cx, cy + s, cz + c]);
    }
    return out;
  }
  function decals(p) {  // holes and slots, as polygons on the piece's local faces
    const out = { top: [], bottom: [], front: [], back: [], start: [], end: [] }, { L, W, T } = p;
    for (const o of p.ops) {
      if (o.type === 'hole') {
        const r = o.d / 2, thru = !o.depth;
        if (o.face === 'face') { out.top.push({ k: 'hole', pts: circle(o.u, T, o.v, r, 'xz') }); if (thru) out.bottom.push({ k: 'hole', pts: circle(o.u, 0, o.v, r, 'xz') }); }
        if (o.face === 'edge') { out.front.push({ k: 'hole', pts: circle(o.u, o.v, W, r, 'xy') }); if (thru) out.back.push({ k: 'hole', pts: circle(o.u, o.v, 0, r, 'xy') }); }
        if (o.face === 'start') out.start.push({ k: 'hole', pts: circle(0, o.v, o.u, r, 'yz') });
        if (o.face === 'end') out.end.push({ k: 'hole', pts: circle(L, o.v, o.u, r, 'yz') });
      } else if (o.type === 'notch') {
        const a = o.start, b = Math.min(L, o.start + o.len), dp = o.depth;
        const rect = (pts, f) => out[f].push({ k: 'notch', pts });
        if (o.from === 'top' || o.from === 'bottom') {
          const y0 = o.from === 'top' ? T : 0, y1 = o.from === 'top' ? T - dp : dp;
          rect([[a, y0, 0], [b, y0, 0], [b, y0, W], [a, y0, W]], o.from);
          rect([[a, y0, W], [b, y0, W], [b, y1, W], [a, y1, W]], 'front');
          rect([[a, y0, 0], [b, y0, 0], [b, y1, 0], [a, y1, 0]], 'back');
        } else {
          const z0 = o.from === 'front' ? W : 0, z1 = o.from === 'front' ? W - dp : dp;
          rect([[a, 0, z0], [b, 0, z0], [b, T, z0], [a, T, z0]], o.from);
          rect([[a, T, z0], [b, T, z0], [b, T, z1], [a, T, z1]], 'top');
          rect([[a, 0, z0], [b, 0, z0], [b, 0, z1], [a, 0, z1]], 'bottom');
        }
      }
    }
    return out;
  }
  function draw() {
    if (!cv || !cv.width) return;
    const W = cv.width, H = cv.height, px = cv.width / cv.clientWidth || 1;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = dark ? '#141c26' : '#fbf8f1'; ctx.fillRect(0, 0, W, H);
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
      const V = G.verts(p).map(v => [v[0], 0, v[2]]), pts = V.map(proj);
      const hull = hull2(pts.map(q => [q[0], q[1]]));
      if (hull.length > 2) { ctx.beginPath(); hull.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.fill(); }
    }
    // Faces, far to near.
    const faces = [];
    for (const p of d.pieces) {
      const R = G.rot(p), Vl = G.localVerts(p), Vw = Vl.map(v => G.toWorld(p, R, v)), Vc = Vw.map(camPt);
      const cen = Vc.reduce((s, v) => [s[0] + v[0] / 8, s[1] + v[1] / 8, s[2] + v[2] / 8], [0, 0, 0]);
      const dec = decals(p), m = S.MATERIALS[p.material], u = res && res.pieces[p.id];
      const base = u != null ? stressColor(u) : m.color;
      for (const F of G.FACES) {
        const q = F.i.map(i => Vc[i]);
        let n = crossv(subv(q[1], q[0]), subv(q[3], q[0]));
        if (Math.hypot(...n) < 1e-9) n = crossv(subv(q[2], q[1]), subv(q[0], q[1]));
        const fc = q.reduce((s, v) => [s[0] + v[0] / 4, s[1] + v[1] / 4, s[2] + v[2] / 4], [0, 0, 0]);
        if (dotv(n, subv(fc, cen)) < 0) n = n.map(x => -x);
        const nl = Math.hypot(...n) || 1; n = n.map(x => x / nl);
        const toCam = cam.ortho ? [0, 0, 1] : subv([0, 0, cam.dist], fc);
        if (dotv(n, toCam) <= 0) continue;
        const shade = 0.55 + 0.45 * Math.max(0, dotv(n, light)), endGrain = F.f === 'start' || F.f === 'end';
        faces.push({ p, f: F.f, depth: -fc[2], pts: q.map(screen), color: rgb(base, shade * (endGrain ? 0.86 : 1)), dec: dec[F.f], R, Vl, grain: !endGrain && u == null });
      }
    }
    faces.sort((a, b) => b.depth - a.depth);
    drawn = [];
    for (const f of faces) {
      ctx.beginPath(); f.pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath();
      ctx.fillStyle = f.color; ctx.fill();
      if (f.grain) {  // a few grain lines along the length
        ctx.save(); ctx.clip(); ctx.strokeStyle = 'rgba(90,55,25,.13)'; ctx.lineWidth = 1 * px;
        const [a, b2, c, e] = f.pts;
        for (let t = 0.2; t < 1; t += 0.2) {
          const s0 = [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t], s1 = [b2[0] + (c[0] - b2[0]) * t, b2[1] + (c[1] - b2[1]) * t];
          ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(s1[0], s1[1]); ctx.stroke();
        }
        ctx.restore();
      }
      ctx.strokeStyle = f.p.id === sel ? (dark ? '#ffb45e' : '#c25e00') : (dark ? 'rgba(255,240,220,.28)' : 'rgba(60,35,15,.45)');
      ctx.lineWidth = (f.p.id === sel ? 2.4 : 1) * px;
      ctx.beginPath(); f.pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.stroke();
      for (const dc of f.dec || []) {
        const sp = dc.pts.map(v => proj(G.toWorld(f.p, f.R, v)));
        ctx.beginPath(); sp.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath();
        ctx.fillStyle = dc.k === 'hole' ? 'rgba(35,22,10,.88)' : 'rgba(70,42,18,.55)'; ctx.fill();
        if (dc.k === 'notch') { ctx.strokeStyle = 'rgba(40,20,5,.7)'; ctx.lineWidth = 1 * px; ctx.stroke(); }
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
    const dims = el.querySelector('.simdims');
    if (dims) dims.textContent = d.pieces.length ? `${r0(b.max[0] - b.min[0])} W × ${r0(b.max[2] - b.min[2])} D × ${r0(b.max[1] - b.min[1])} H mm` : 'Add a piece to start';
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

  // ---------- touch and mouse on the 3D view ----------
  function bindStage() {
    const pts = new Map();
    let moved = false, last = null, pinch = null;
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = false; last = [e.clientX, e.clientY]; pinch = null; });
    cv.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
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
      if (!was || moved || pts.size) return;
      const rect = cv.getBoundingClientRect(), k = cv.width / rect.width;
      const id = pick((e.clientX - rect.left) * k, (e.clientY - rect.top) * k);
      if (picking) { if (id && id !== sel) { att.target = id; picking = false; panel(); draw(); } return; }
      sel = id; if (sheet && sheet !== 'add' && sheet !== 'test' && sheet !== 'list') sheet = sel ? sheet : null;
      panel(); draw();
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { pts.delete(e.pointerId); });
    cv.addEventListener('wheel', e => { e.preventDefault(); cam.dist = Math.max(150, Math.min(20000, cam.dist * Math.exp(e.deltaY * 0.0015))); draw(); }, { passive: false });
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
    let h = '';
    if (sheet === 'add') {
      h = `<h3>Add a piece</h3>
      ${field('Name', `<input class="t" data-a="name" value="${esc(add.name)}" maxlength="40">`)}
      ${field('Timber', `<select class="t" data-a="stock">${opts(S.STOCK.map(s => [s.id, s.n]).concat([['custom', 'Custom size']]), add.stock)}</select>`)}
      ${field('Wood', `<select class="t" data-a="material">${opts(MATS(), add.material)}</select>`)}
      <div class="simrow3">${field('Length', `<input class="t" type="number" inputmode="decimal" data-a="L" value="${add.L}">`, 'mm')}${field('Width', `<input class="t" type="number" inputmode="decimal" data-a="W" value="${add.W}">`, 'mm')}${field('Thickness', `<input class="t" type="number" inputmode="decimal" data-a="T" value="${add.T}">`, 'mm')}</div>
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
      <p class="small">${att.fastener === 'housing' ? `The other piece gets a slot exactly as wide as ${esc(p.name)}: it gives up just what this piece brings in.` : att.fastener === 'screw' ? 'Pilot holes are drilled for you.' : att.fastener === 'dowel' || att.fastener === 'bolt' ? 'Matching holes are drilled in both pieces.' : ''}</p>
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
      <ol class="simlist">${c.groups.map(g => `<li><b>${esc(g.names[0])}${g.qty > 1 ? ` ×${g.qty}` : ''}</b>: ${esc(g.material)}, ${g.L} × ${g.W} × ${g.T} mm${g.work.length ? `<ul>${g.work.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}</li>`).join('')}</ol>
      ${Object.keys(c.hardware).length ? `<p class="small"><b>Hardware:</b> ${Object.entries(c.hardware).map(([k, n]) => `${esc(k)} ×${n}`).join(' · ')}</p>` : ''}
      <p class="small">Take this to a carpenter near you first: they're your educators. Or ask us to make the build kit.</p>
      <div class="cbtns"><button type="button" class="btn" data-act="share">Share or copy</button><a class="btn ghost" href="#makers">Find educators near you</a><a class="btn ghost" href="#contact">Ask us for this build kit</a></div>
      <textarea class="t simcopy" hidden readonly rows="8" aria-label="Cut list as text"></textarea>`;
    } else if (p) {
      const js = d.joints.filter(j => j.a === p.id || j.b === p.id);
      h = `<div class="simhead"><input class="t simname" data-k="name" value="${esc(p.name)}" maxlength="40" aria-label="Piece name"><button type="button" class="chip" data-act="deselect">All pieces</button></div>
      <div class="simrow2">${field('Wood', `<select class="t" data-k="material">${opts(MATS(), p.material)}</select>`)}${field('Timber', `<select class="t" data-k="stock"><option value="">Pick a size…</option>${opts(S.STOCK.map(s => [s.id, s.n]), '')}</select>`)}</div>
      ${field('Length', num('L', p.L, 10), inch(p.L))}${field('Width', num('W', p.W, 5), inch(p.W))}${field('Thickness', num('T', p.T, 1), inch(p.T))}
      ${field('How it lies', `<div class="simseg">${[['flat', 'Flat'], ['edge', 'On edge'], ['upright', 'Upright']].map(([k, n]) => `<button type="button" class="chip" data-k="orient" data-v="${k}" aria-pressed="${p.orient === k}">${n}</button>`).join('')}<button type="button" class="chip" data-k="turn" data-v="${p.turn ? 0 : 1}" aria-pressed="${!!p.turn}">Turned 90°</button></div>`)}
      <div class="simrow2">${field('Tilt front–back', num('tiltX', p.tiltX, 1, '°'))}${field('Tilt left–right', num('tiltZ', p.tiltZ, 1, '°'))}</div>
      <p class="simsub">Position of its corner <span class="small">step <select data-act="step" class="simstep">${opts([[1, '1 mm'], [10, '10 mm'], [50, '50 mm']], posStep)}</select></span></p>
      ${field('Left–right (x)', num('x', p.pos[0], posStep))}${field('Up from the floor (y)', num('y', p.pos[1], posStep))}${field('Back–front (z)', num('z', p.pos[2], posStep))}
      <p class="simsub">Work on it</p>
      ${p.ops.length ? `<ul class="simops">${p.ops.map((o, i) => `<li><span>${esc(S.describeOp(p, o))}</span><button type="button" class="lnk" data-op="${i}" aria-label="Remove">Remove</button></li>`).join('')}</ul>` : '<p class="small">No holes or cuts yet.</p>'}
      <p class="simsub">Joined to</p>
      ${js.length ? `<ul class="simops">${js.map(j => `<li><span>${esc(pname(j.a === p.id ? j.b : j.a))}: ${esc(S.FASTENERS[j.type].n.toLowerCase())}${j.count > 1 && j.type !== 'glue' ? ` ×${j.count}` : ''}${j.size ? `, ${j.size} mm` : ''}${res && res.joints[j.id] != null ? ` · ${r0(res.joints[j.id] * 100)}% loaded` : ''}</span><button type="button" class="lnk" data-unjoin="${esc(j.id)}">Undo</button></li>`).join('')}</ul>` : '<p class="small">Not joined to anything yet. Use Attach.</p>'}
      <p class="small">Weighs about ${r1(G.mass(p))} kg${res && res.pieces[p.id] != null ? ` · ${r0(res.pieces[p.id] * 100)}% of its safe limit in the last test` : ''}.</p>`;
    } else {
      h = `<h3>${d.pieces.length ? 'Pieces' : 'Start building'}</h3>
      ${d.pieces.length ? `<ul class="simparts">${d.pieces.map(q => `<li><button type="button" data-sel="${esc(q.id)}"><b>${esc(q.name)}</b><span class="small">${q.L} × ${q.W} × ${q.T} mm · ${esc(S.MATERIALS[q.material].n)}</span></button></li>`).join('')}</ul>
      <p class="small">Tap a piece in the view or the list to change it. Drag to turn the view, pinch to zoom.</p>
      <div class="cbtns"><button type="button" class="btn ghost" data-act="list">Cut list</button></div>`
        : `<p class="small">Pick a starting point above, or add your first piece. A standing line comes first: a leg, or a side.</p>`}`;
    }
    box.innerHTML = h;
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
      else if (['L', 'W', 'T', 'tiltX', 'tiltZ'].includes(k) && Number.isFinite(n)) S.updatePiece(d, p.id, { [k]: n });
      else if (['x', 'y', 'z'].includes(k) && Number.isFinite(n)) { const pos = p.pos.slice(); pos['xyz'.indexOf(k)] = n; S.updatePiece(d, p.id, { pos }); }
      else if (k.startsWith('ang.') && Number.isFinite(n)) S.setAngle(d, p.id, k.slice(4), n);
    });
  }
  function placeNew() {
    const s = S.STOCK.find(x => x.id === add.stock);
    const o = { name: add.name || 'Piece', material: add.material, L: add.L, W: add.W, T: add.T, orient: add.orient };
    if (s && add.stock !== 'custom' && add.stock !== 's18') { o.W = s.w; o.T = s.t; }
    change(() => {
      const b = G.designBox(d), id = S.addPiece(d, Object.assign(o, { pos: [d.pieces.length && add.place === 'beside' ? b.max[0] + 60 : 0, 0, 0] }));
      if (add.place === 'ontop' && sel) S.attach(d, id, sel, { side: 'top', fastener: null });
      sel = id; sheet = null;
    });
    if (d.pieces.length === 1) fit();
    draw(); panel();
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
      if (ds.a && ds.v) { add[ds.a] = ds.v; panel(); return; }
      if (ds.t && ds.v) { att[ds.t] = ds.v; panel(); return; }
      if (ds.r && ds.v) { drill[ds.r] = ds.v; const p = P(); if (p) drill.v = r0((ds.v === 'face' ? p.W : p.T) / 2); panel(); return; }
      if (ds.n && ds.v) { notch[ds.n] = ds.v; panel(); return; }
      if (ds.op != null) { const i = Number(ds.op); change(() => S.removeOp(d, sel, i)); return; }
      if (ds.unjoin) { change(() => S.unjoin(d, ds.unjoin)); return; }
      const act = ds.act;
      if (!act) return;
      if (act === 'undo' && undo.length) { redo.push(JSON.stringify(d)); d = S.load(JSON.parse(undo.pop())); if (sel && !S.getP(d, sel)) sel = null; if (res) res = S.test(d, testOpts()); save(); draw(); panel(); }
      else if (act === 'redo' && redo.length) { undo.push(JSON.stringify(d)); d = S.load(JSON.parse(redo.pop())); if (sel && !S.getP(d, sel)) sel = null; if (res) res = S.test(d, testOpts()); save(); draw(); panel(); }
      else if (act === 'close') { sheet = null; picking = false; panel(); draw(); }
      else if (act === 'deselect') { sel = null; panel(); draw(); }
      else if (act === 'list') { sheet = 'list'; panel(); }
      else if (act === 'add') placeNew();
      else if (act === 'pick') { picking = !picking; panel(); }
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
      if (ds.a) {
        add[ds.a] = ['L', 'W', 'T'].includes(ds.a) ? Number(t.value) : t.value;
        if (ds.a === 'stock') { const s = S.STOCK.find(x => x.id === t.value); if (s) { add.W = s.w; add.T = s.t; if (s.m) add.material = s.m; add.orient = s.w === s.t ? 'upright' : s.w <= 100 ? 'edge' : 'flat'; } }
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
      if (t.classList.contains('simtpl')) {
        if (!t.value) return;
        const k = t.value; t.value = '';
        const had = d.pieces.length;
        change(() => { const nd = S.template(k); d.pieces = nd.pieces; d.joints = nd.joints; d.next = nd.next; d.name = nd.name; sel = null; sheet = null; });
        el.querySelector('.simtitle').value = d.name; res = null; fit(); draw(); panel();
        if (had) flash('Started again. Undo (↶) brings your last design back.');
      }
      if (t.classList.contains('simtitle')) { d.name = t.value.slice(0, 60) || 'My design'; save(); }
    });
    el.addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.s && t.type === 'range') { tst[t.dataset.s] = Number(t.value); t.parentNode.querySelector('.simkg').textContent = `${t.value} kg`; }
      if (t.dataset.k && t.dataset.k.startsWith('off.')) att.offset[t.dataset.k.slice(4)] = Number(t.value);
    });
  }

  function mount(root) {
    el = root;
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* ignore */ }
    d = saved ? S.load(saved) : S.template('desk');
    el.innerHTML = `<div class="sim">
      <div class="simbar"><input class="t simtitle" value="${esc(d.name)}" maxlength="60" aria-label="Design name">
        <select class="t simtpl" aria-label="Start from"><option value="">Start from…</option>${opts(Object.entries(S.TEMPLATES), '')}</select>
        <button type="button" class="chip" data-act="undo" aria-label="Undo">↶</button><button type="button" class="chip" data-act="redo" aria-label="Redo">↷</button></div>
      <div class="simstage"><canvas aria-label="3D view of the design. Drag to turn, pinch to zoom, tap a piece to choose it."></canvas>
        <div class="simviews">${[['3d', '3D'], ['front', 'Front'], ['side', 'Side'], ['top', 'Top']].map(([k, n]) => `<button type="button" class="chip" data-view="${k}">${n}</button>`).join('')}</div>
        <div class="simdims small"></div><div class="simflash" role="status" hidden></div></div>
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
  window.SimUI = { mount, open, refresh: size };
})();
