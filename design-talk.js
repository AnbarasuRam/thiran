/* Design by talking: plain words change the 3D design.
   "I want to build a hen coop", "make it 20 cm taller", "900 mm wide", "use pine", "will it hold 50 kg?"
   Pure functions on SimEngine designs: used in the page (window.DesignTalk) when the full guide isn't
   live, and by tests (require). The full guide (sim-agent.js, on Claude) can do everything else. */
(function (root) {
  'use strict';
  const S = typeof module === 'object' && module.exports ? require('./sim-engine.js') : root.SimEngine;
  const G = S.geom;
  const clone = d => JSON.parse(JSON.stringify(d));
  const r0 = Math.round;

  // Ready designs, and the words people use for them.
  const PRESETS = [
    ['coop', /\b(hen|hens|chicken|chickens|coop|poultry|bird ?house|rabbit|hutch)\b/],
    ['desk', /\b(writing desk|desk|study table|slope)\b/],
    ['rocker', /\b(rocking|rocker)\b/],
    ['stool', /\b(stool|seat|step)\b/],
    ['stand', /\b(book ?stand|reading stand|stand)\b/],
    ['shelf', /\b(book ?shelf|bookcase|shelf|shelves|rack)\b/],
    ['cabinet', /\b(cabinet|cupboard|drawer)\b/],
    ['toybox', /\b(toy ?box|box|chest|trunk)\b/],
  ];
  const AXIS = { wide: 0, width: 0, broad: 0, long: 0, length: 0, tall: 1, high: 1, height: 1, deep: 2, depth: 2 };
  const COMPARE = { wider: [0, 1], broader: [0, 1], longer: [0, 1], narrower: [0, -1], taller: [1, 1], higher: [1, 1], shorter: [1, -1], lower: [1, -1], deeper: [2, 1], shallower: [2, -1] };
  const AX_NAME = ['wide', 'high', 'deep'];
  const UNIT = { mm: 1, cm: 10, m: 1000, metre: 1000, meter: 1000, inch: 25.4, inches: 25.4, in: 25.4, ft: 304.8, feet: 304.8, foot: 304.8 };
  const WOODS = [['teak', /\bteak\b/], ['sal', /\bsal\b/], ['rubber', /\brubber ?wood\b|\brubber\b/], ['mango', /\bmango\b/], ['pine', /\bpine\b/], ['ply', /\bply(wood)?\b/]];

  const size = d => { const b = G.designBox(d); return [0, 1, 2].map(i => r0(b.max[i] - b.min[i])); };
  const sizeText = d => { const s = size(d); return `${s[0]} wide × ${s[2]} deep × ${s[1]} high (mm)`; };
  const toMm = (n, u) => n * (UNIT[u] || (n < 10 ? 1000 : n < 300 ? 10 : 1));  // no unit: a small number is metres, a middling one cm

  /* Stretch the design along a world axis (0 width, 1 height, 2 depth) by dmm: pieces past the middle
     move, pieces across the middle grow (or shrink), the rest stay. A frame stays a frame. */
  function stretch(d0, a, dmm) {
    const d = clone(d0), b = G.designBox(d), mid = (b.min[a] + b.max[a]) / 2, eps = 0.5, stuck = [];
    for (const p of d.pieces) {
      const bb = G.aabb(p);
      if (bb.max[a] <= mid + eps) continue;
      if (bb.min[a] >= mid - eps) { const pos = p.pos.slice(); pos[a] += dmm; S.updatePiece(d, p.id, { pos }); continue; }
      const R = G.rot(p), dims = ['L', 'T', 'W'];
      const k = [0, 1, 2].find(i => Math.abs(G.col(R, i)[a]) > 0.999);
      if (k === undefined || (p.shape === 'curve' && k === 0)) { stuck.push(p.name); continue; }
      const key = dims[k], was = p[key], now = was + dmm;
      if (now < (key === 'L' ? 30 : 6)) { stuck.push(p.name); continue; }
      const patch = { [key]: now }, pos = p.pos.slice();
      if (G.col(R, k)[a] < 0) { pos[a] += dmm; patch.pos = pos; }
      // Holes and slots past the middle of the piece move with its far end.
      patch.ops = p.ops.map(o => {
        const q = Object.assign({}, o);
        if (key === 'L' && q.u != null && q.face !== 'start' && q.face !== 'end' && q.u > was / 2) q.u += dmm;
        if (key === 'L' && q.type === 'notch' && q.start > was / 2) q.start += dmm;
        if (key === 'W' && q.type === 'hole' && q.face === 'face' && q.v > was / 2) q.v += dmm;
        return q;
      });
      S.updatePiece(d, p.id, patch);
    }
    return { design: S.load(d), stuck };
  }

  function holdsText(d, kg) {
    const t = S.test(d, { kg: kg || 30 });
    return { t, text: t.headline + (t.maxKg != null ? ` It can take about ${t.maxKg} kg.` : '') };
  }

  // A ready design to start from, and what to say about it.
  function start(k) {
    const nd = S.template(k), h = holdsText(nd);
    const extra = k === 'coop' ? ' Wire mesh on the front and side keeps the hens in and predators out; the door on the side lets you clean it.' : '';
    return { design: nd, preset: k, reply: `Here's a ${S.TEMPLATES[k].toLowerCase().replace(/ \(.*\)/, '')} to start from: ${sizeText(nd)}.${extra} ${h.text} Tell me what to change: "make it 20 cm taller", "900 mm wide", "use pine". When it looks right, make the spec.` };
  }


  // ---------- adding and removing pieces ----------
  const NUM = { a: 1, an: 1, one: 1, another: 1, two: 2, three: 3, four: 4, '1': 1, '2': 2, '3': 3, '4': 4 };
  // The main wood of a design: its most used solid timber.
  function mainWood(d) {
    const n = {};
    for (const p of d.pieces) if (!S.MATERIALS[p.material].nobend) n[p.material] = (n[p.material] || 0) + 1;
    return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || 'teak';
  }
  // A moving part (a door, a lid, a drawer): only hinged or sliding, never fixed.
  const moving = (d, p) => d.joints.some(j => j.a === p.id && (j.type === 'hinge' || j.type === 'slide'));
  // The frame's sides: tall pieces on the left and right (legs, posts, side panels).
  function sides(d) {
    const b = G.designBox(d), W = b.max[0] - b.min[0], H = b.max[1] - b.min[1], mid = (b.min[0] + b.max[0]) / 2;
    const up = d.pieces.filter(p => { const a = G.aabb(p); return !S.isMesh(p) && !moving(d, p) && a.max[1] - a.min[1] >= 0.5 * H && a.max[0] - a.min[0] <= 0.3 * W; });
    const L = up.filter(p => { const a = G.aabb(p); return (a.min[0] + a.max[0]) / 2 < mid; }), R = up.filter(p => !L.includes(p));
    return { b, L, R, up };
  }
  const clashes = (d, id) => { const p = S.getP(d, id); return d.pieces.filter(q => q.id !== p.id && G.gap(p, q) < -1); };

  function addShelf(d0, atY, name) {
    const d = clone(d0), { L, R, up } = sides(d);
    if (!L.length || !R.length) return { error: "I can't find two sides to hold a shelf in this design." };
    const box = up.map(G.aabb);
    const x0 = Math.max(...L.map(p => G.aabb(p).max[0])), x1 = Math.min(...R.map(p => G.aabb(p).min[0]));
    const z0 = Math.min(...box.map(a => a.min[2])), z1 = Math.max(...box.map(a => a.max[2]));
    const yLo = Math.max(...box.map(a => a.min[1])), yHi = Math.min(...box.map(a => a.max[1]));
    if (x1 - x0 < 100 || z1 - z0 < 80) return { error: 'There is no room for a shelf between the sides.' };
    const T = 18;
    // Free heights between the pieces already across the inside.
    const across = d.pieces.filter(p => !up.includes(p) && !S.isMesh(p)).map(G.aabb)
      .filter(a => a.max[0] > x0 + 5 && a.min[0] < x1 - 5 && a.max[2] > z0 + 5 && a.min[2] < z1 - 5)
      .map(a => [a.min[1], a.max[1]]).sort((a, b) => a[0] - b[0]);
    const gaps = []; let y = yLo;
    for (const [a, b] of across) { if (a > y) gaps.push([y, a]); y = Math.max(y, b); }
    if (yHi > y) gaps.push([y, yHi]);
    const fit = gaps.filter(([a, b]) => b - a >= T + 120);
    let tries = atY != null ? [atY] : fit.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])).map(([a, b]) => r0((a + b - T) / 2));
    if (!tries.length) return { error: 'There is no free height left for a shelf: it would be too close to the other pieces.' };
    for (const yy of tries) {
      if (yy < yLo + 20 || yy + T > yHi) continue;
      const t = clone(d);
      const id = S.addPiece(t, { name: name || 'Shelf', material: mainWood(t), orient: 'flat', L: r0(x1 - x0), W: r0(z1 - z0), T, pos: [r0(x0), r0(yy), r0(z0)] });
      if (clashes(t, id).length) continue;
      const sp = S.getP(t, id);
      for (const q of t.pieces) if (q.id !== id && up.some(u => u.id === q.id) && G.touching(sp, q)) {
        const panel = Math.min(q.W, q.T) < 30 && Math.max(q.W, q.T) >= 100;
        S.join(t, id, q.id, panel ? { type: 'housing' } : { type: 'screw', count: 2, size: 50 });
      }
      if (!t.joints.some(j => j.a === id || j.b === id)) continue;
      return { design: S.load(t), y: r0(yy) };
    }
    return { error: atY != null ? `A shelf at ${r0(atY / 10)} cm would hit another piece. Try another height.` : 'Every free height I tried hits another piece.' };
  }

  function addBack(d0) {
    const d = clone(d0), { L, R, up } = sides(d);
    if (!L.length || !R.length) return { error: "I can't find the sides to fix a back panel to." };
    const b = G.designBox(d), box = up.map(G.aabb);
    const zb = Math.min(...box.map(a => a.min[2])), wide = Math.max(...box.map(a => a.max[0])) - Math.min(...box.map(a => a.min[0]));
    if (d.pieces.some(p => !S.isMesh(p) && p.orient === 'edge' && Math.min(p.W, p.T) <= 18 && G.aabb(p).min[2] <= zb + 50 && p.L >= wide * 0.7 && G.aabb(p).max[1] - G.aabb(p).min[1] >= (b.max[1] - b.min[1]) * 0.5)) return { error: 'It already has a back panel.' };
    const x0 = Math.min(...box.map(a => a.min[0])), x1 = Math.max(...box.map(a => a.max[0]));
    const y0 = Math.max(0, Math.min(...box.map(a => a.min[1]))), y1 = Math.min(...box.map(a => a.max[1]));
    const t = clone(d), z = Math.min(...box.map(a => a.min[2])) - 6;
    const id = S.addPiece(t, { name: 'Back panel', material: 'ply', orient: 'edge', L: r0(x1 - x0), W: r0(y1 - y0), T: 6, pos: [r0(x0), r0(y0), r0(z)] });
    if (clashes(t, id).length) return { error: 'A back panel would hit another piece at the back.' };
    const sp = S.getP(t, id);
    for (const q of t.pieces) if (q.id !== id && !S.isMesh(q) && !moving(t, q) && G.touching(sp, q)) S.join(t, id, q.id, { type: 'nail', count: 4, size: 30 });
    return { design: S.load(t) };
  }

  function removeNamed(d0, words) {
    const w = words.replace(/^(the|a|an|one|that|this)\s+/, '').replace(/s$/, '').trim();
    if (!w) return { error: 'Which piece? Say its name, like "remove the middle shelf".' };
    const exact = d0.pieces.find(p => p.name.toLowerCase() === w);
    const like = d0.pieces.filter(p => p.name.toLowerCase().includes(w));
    const p = exact || like[like.length - 1];
    if (!p) return { error: `There's no piece called "${w}". The pieces are: ${d0.pieces.map(x => x.name).slice(0, 12).join(', ')}.` };
    const d = clone(d0); S.removePiece(d, p.id);
    return { design: S.load(d), name: p.name };
  }

  // ---------- the piece they tapped ----------
  const dimsText = p => p.shape === 'rod' ? `${r0(p.L)} mm long, Ø${r0(p.W)} mm` : `${r0(p.L)} × ${r0(p.W)} × ${r0(p.T)} mm`;
  const UNITS = '(mm|cm|m|metres?|meters?|inch(?:es)?|in|ft|feet|foot)';
  const DIR = { up: [1, 1], higher: [1, 1], down: [1, -1], lower: [1, -1], left: [0, -1], right: [0, 1], forward: [2, 1], front: [2, 1], back: [2, -1], backward: [2, -1], backwards: [2, -1] };
  // Which of the piece's sizes (L, T, W) runs along a world axis, if one does.
  const dimAlong = (p, a) => { const R = G.rot(p), k = [0, 1, 2].find(i => Math.abs(G.col(R, i)[a]) > 0.999); return k == null ? null : { key: ['L', 'T', 'W'][k], neg: G.col(R, k)[a] < 0 }; };
  function resize(d, p, key, now, neg) {
    const min = key === 'L' ? 30 : key === 'T' ? 3 : 10;
    if (!(now >= min && now <= 2440)) return { error: `${r0(now)} mm is outside what I can cut for ${p.name} (${min}–2440 mm).` };
    const patch = { [key]: r0(now) };
    if (p.shape === 'rod' && key !== 'L') { patch.W = patch.T = r0(now); }  // a rod's thickness is its diameter
    if (neg) { const pos = p.pos.slice(), a = [0, 1, 2].find(i => Math.abs(G.col(G.rot(p), ['L', 'T', 'W'].indexOf(key))[i]) > 0.999); pos[a] -= r0(now - p[key]); patch.pos = pos; }
    S.updatePiece(d, p.id, patch);
    return {};
  }
  // A copy that doesn't sit inside another piece: beside, above, then behind.
  function copyBeside(d, id) {
    const p = S.getP(d, id), bb = G.aabb(p), sz = [0, 1, 2].map(i => bb.max[i] - bb.min[i]);
    for (const [a, sgn] of [[0, 1], [0, -1], [1, 1], [2, 1], [2, -1]]) {
      const t = clone(d), nid = S.duplicatePiece(t, id), c = S.getP(t, nid), pos = p.pos.slice();
      pos[a] += sgn * (sz[a] + 20);
      if (a === 1 || pos[1] >= 0) { S.updatePiece(t, nid, { pos }); if (!clashes(t, nid).length) return { design: t, id: nid, name: c.name }; }
    }
    return { error: `There's no free space right next to ${p.name} for a copy.` };
  }
  /* A change to the tapped piece: "remove it", "make it 5 cm longer", "300 mm long", "thicker",
     "move it up 10 cm", "a copy", "make it pine", "call it the perch". null when the words aren't about it. */
  function pieceTalk(d0, id, s, text) {
    const p0 = S.getP(d0, id);
    if (!p0 || /\b(whole|everything|all of it|the design|overall)\b/.test(s)) return null;
    const d = clone(d0), p = S.getP(d, id), did = [], errs = [];
    const rm = s.match(/\b(?:remove|delete|take|get rid of)\b\s*(.*?)\s*(?:away|out|off)?\s*(?:please)?[.!]?$/);
    const what = rm && rm[1].replace(/^(the|this|that)\s+/, '').replace(/\b(away|out|off)\b/g, '').trim();
    if (rm && !/\b(down|lower)\b/.test(s) && (!what || /^(it|this|that|one|piece|selected|the selected one)$/.test(what) || p0.name.toLowerCase().includes(what.replace(/s$/, '')))) {
      S.removePiece(d, id);
      return { design: S.load(d), selected: null, reply: `Removed ${p0.name}. ${holdsText(S.load(d)).text}` };
    }
    if (/\b(copy|duplicate|another (?:one )?like (?:it|this|that)|one more like|same again|clone)\b/.test(s)) {
      const r = copyBeside(d, id);
      if (r.error) return { reply: r.error };
      return { design: S.load(r.design), selected: r.id, reply: `Added ${r.name}, ${dimsText(p0)}, next to it. It isn't joined to anything yet: tell me where it goes, like "move it up 20 cm".` };
    }
    // Sizes: "5 cm longer", "a bit thicker", "300 mm long", "taller"
    const REL = { longer: ['L', 1], shorter: ['L', -1], thicker: ['T', 1], thinner: ['T', -1], wider: [0, 1], narrower: [0, -1], taller: [1, 1], higher: [1, 1], deeper: [2, 1], shallower: [2, -1] };
    const moveWords = /\bmove\b|\b(slide|shift|lift|raise|drop|lower) (it|this|that)\b/.test(s);
    for (const m of s.matchAll(new RegExp(`(?:(\\d+(?:\\.\\d+)?)\\s*${UNITS}?\\s*)?(?:a (?:little|bit|lot) )?\\b(longer|shorter|thicker|thinner|wider|narrower|taller|higher|deeper|shallower)\\b`, 'g'))) {
      if (moveWords && m[3] === 'higher') continue;
      const [ax, sign] = REL[m[3]], q = S.getP(d, id);
      const dd = typeof ax === 'string' ? { key: ax, neg: false } : dimAlong(q, ax);
      if (!dd) { errs.push(`${q.name} sits at an angle, so it has no simple ${m[3].replace(/er$/, '')} size to change.`); continue; }
      const cur = q[dd.key], dmm = r0(m[1] ? toMm(+m[1], m[2] || 'cm') : /a lot/.test(m[0]) ? cur * 0.3 : dd.key === 'T' ? Math.max(3, cur * 0.3) : cur * 0.15) * sign;
      const r = resize(d, q, dd.key, cur + dmm, dd.neg);
      if (r.error) errs.push(r.error); else did.push(`${Math.abs(dmm)} mm ${m[3]}`);
    }
    for (const m of s.matchAll(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${UNITS}?\\s*(long|thick|wide|tall|high|deep)\\b`, 'g'))) {
      const q = S.getP(d, id), w = m[3], mm = toMm(+m[1], m[2] || (+m[1] < 100 ? 'cm' : 'mm'));
      const dd = w === 'long' ? { key: 'L', neg: false } : w === 'thick' ? { key: 'T', neg: false } : dimAlong(q, AXIS[w]);
      if (!dd) { errs.push(`${q.name} sits at an angle, so I can't set how ${w} it is.`); continue; }
      const r = resize(d, q, dd.key, mm, dd.neg);
      if (r.error) errs.push(r.error); else did.push(`${r0(mm)} mm ${w}`);
    }
    // Moves: "move it up 10 cm", "5 cm to the left", "lower it a bit"
    if (moveWords || /\b(up|down|left|right|forward|backwards?)\b/.test(s) && /\d/.test(s) && !did.length) {
      for (const m of s.matchAll(new RegExp(`(?:(\\d+(?:\\.\\d+)?)\\s*${UNITS}?\\s*(?:to the |towards? the )?)?\\b(up|higher|down|lower|left|right|forward|front|backwards?|back)\\b(?:\\s*(?:it|this|that))?(?:\\s*(?:by\\s*)?(\\d+(?:\\.\\d+)?)\\s*${UNITS}?)?`, 'g'))) {
        const n = m[1] || m[4], u = m[1] ? m[2] : m[5];
        const [a, sgn] = DIR[m[3]], q = S.getP(d, id), mm = r0(n ? toMm(+n, u || 'cm') : 50) * sgn, pos = q.pos.slice();
        pos[a] += mm;
        if (a === 1 && G.aabb(Object.assign({}, q, { pos })).min[1] < -0.5) { errs.push(`${q.name} can't go below the floor.`); continue; }
        S.updatePiece(d, id, { pos }); did.push(`moved ${Math.abs(mm)} mm ${m[3]}`);
      }
    }
    const wood = WOODS.find(([, re]) => re.test(s));
    if (wood && !S.MATERIALS[p.material].mesh) { S.updatePiece(d, id, { material: wood[0] }); did.push(S.MATERIALS[wood[0]].n.replace(/ \(.*\)/, '').toLowerCase()); }
    const nm = s.match(/\b(?:call it|name it|rename it(?: to)?|call this(?: piece)?)\s+(.{2,40})$/);
    if (nm) { const name = text.trim().slice(-nm[1].length).replace(/^(the\s+)?["']?|["'.]$/gi, '').trim(); S.updatePiece(d, id, { name: name[0].toUpperCase() + name.slice(1) }); did.push(`named it "${name}"`); }
    if (!did.length && !errs.length) return null;
    if (!did.length) return { reply: errs.join(' ') };
    const nd = S.load(d), q = S.getP(nd, id), touch = clashes(nd, id).map(x => x.name);
    return { design: nd, selected: id, reply: `${p0.name}: ${did.join(', ')}. It's now ${dimsText(q)}.${touch.length ? ` It now runs into ${touch.slice(0, 2).join(' and ')}, so you may want to move it.` : ''} ${holdsText(nd).text}${errs.length ? ' ' + errs.join(' ') : ''}` };
  }

  /* What they said → a changed design and a short reply. opts.selected: the id of the piece they tapped,
     which "it", "this" and "remove" then mean.
     Returns { design?, reply, preset?, go?, selected? } — design is set only when something changed. */
  function talk(d, text, opts) {
    const s = String(text || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
    if (!s) return { reply: '' };
    const empty = !d || !d.pieces.length;
    if (/\b(make|show|get|create|open|see)\b.*\bspec\b|^spec\b|\bready\b.*\bspec\b/.test(s)) return { go: 'spec', reply: 'Opening the spec.' };
    const sel = opts && opts.selected && !empty && S.getP(d, opts.selected) ? opts.selected : null;
    if (sel && !(PRESETS.some(([, re]) => re.test(s)) && /\b(build|want|need|new|instead|start)\b/.test(s))) {
      const r = pieceTalk(d, sel, s, text);
      if (r) return r;
    }

    // A new idea: start from the nearest ready design.
    const want = /\b(build|make|want|need|like|design|start|new|i'd|for my|for our)\b/.test(s);
    const hit = PRESETS.find(([, re]) => re.test(s));
    const measure = /\d/.test(s) && /(wide|tall|high|deep|long|width|height|depth|wider|taller|deeper|narrower|shorter|higher|lower|longer)/.test(s);
    if (hit && (empty || (want && !measure))) {
      return start(hit[0]);
    }
    if (empty) return { reply: 'What would you like to build? Pick a ready design above, or say something like "a hen coop", "a bookshelf" or "a small stool".' };

    let nd = d, did = [], stuck = [], errs = [];
    // Add pieces: "add a shelf", "two more shelves", "a shelf at 40 cm", "add a back panel"
    const addm = s.match(/\b(?:add|put|fit|want|need|give it|with)\b[^.]*?\b(a|an|one|another|two|three|four|1|2|3|4)?\s*(?:more\s+)?(?:extra\s+)?(shel(?:f|ves)|back(?: panel| board)?)\b(?:[^.]*?\bat\s+(\d+(?:\.\d+)?)\s*(mm|cm|m)?)?/);
    if (addm) {
      if (/^back/.test(addm[2])) { const r = addBack(nd); if (r.error) errs.push(r.error); else { nd = r.design; did.push('added a plywood back panel, nailed on'); } }
      else {
        const n = NUM[addm[1]] || (addm[2] === 'shelves' ? 2 : 1), at = addm[3] ? toMm(+addm[3], addm[4] || 'cm') : null;
        let added = 0, last = null;
        for (let i = 0; i < n; i++) {
          const nm = d.pieces.some(p => /^shelf/i.test(p.name)) || i ? `Shelf ${nd.pieces.filter(p => /^shelf/i.test(p.name)).length + 1}` : 'Shelf';
          const r = addShelf(nd, i === 0 ? at : null, nm);
          if (r.error) { errs.push(added ? `There was room for only ${added} more shel${added > 1 ? 'ves' : 'f'}.` : r.error); break; }
          nd = r.design; added++; last = r.y;
        }
        if (added) did.push(`added ${added > 1 ? added + ' shelves' : `a shelf ${r0(last / 10)} cm up`}, joined to the sides`);
      }
    }
    // Remove: "remove the middle shelf", "take away the perch"
    const rmm = s.match(/\b(?:remove|delete|take (?:away|out|off)|get rid of|drop)\s+(.{2,40}?)(?:[.,!?]|$| and )/);
    if (rmm) { const r = removeNamed(nd, rmm[1]); if (r.error) errs.push(r.error); else { nd = r.design; did.push(`removed ${r.name}`); } }
    const nice = k => S.MATERIALS[k].n.replace(/ \(.*\)/, '').replace(/ sheet$/, '').toLowerCase();
    // A sloped or curved piece can't simply grow: then leave that size as it is, and say why.
    const apply = (a, dmm) => { const r = stretch(nd, a, dmm); if (r.stuck.length) { stuck.push(...r.stuck); return false; } nd = r.design; return true; };

    // "20 cm taller", "a bit wider", "twice as tall"
    for (const m of s.matchAll(/(?:(\d+(?:\.\d+)?)\s*(mm|cm|m|metres?|meters?|inch(?:es)?|in|ft|feet|foot)?\s*)?(?:a (?:little|bit|lot) )?\b(wider|broader|longer|narrower|taller|higher|shorter|lower|deeper|shallower)\b/g)) {
      const [ax, sign] = COMPARE[m[3]], cur = size(nd)[ax];
      let dmm = m[1] ? toMm(+m[1], m[2] || 'cm') : /a lot/.test(m[0]) ? cur * 0.3 : cur * 0.15;
      if (/twice|double/.test(s)) dmm = cur;
      dmm = r0(dmm) * sign;
      if (apply(ax, dmm)) did.push(`${Math.abs(dmm)} mm ${m[3]}`);
    }
    // "900 mm wide", "width 90 cm", "1.2 m long"
    const abs = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(mm|cm|m|metres?|meters?|inch(?:es)?|in|ft|feet|foot)?\s*(wide|width|broad|long|length|tall|high|height|deep|depth)\b/g)]
      .map(m => [AXIS[m[3]], toMm(+m[1], m[2])])
      .concat([...s.matchAll(/\b(width|height|depth|length)\s*(?:of|to|is|=|:)?\s*(\d+(?:\.\d+)?)\s*(mm|cm|m|inch(?:es)?|in|ft|feet)?/g)].map(m => [AXIS[m[1]], toMm(+m[2], m[3])]));
    for (const [ax, mm] of abs) {
      if (!(mm >= 100 && mm <= 3000)) { did.push(`(${r0(mm)} mm ${AX_NAME[ax]} is outside 100–3000 mm, so I left it)`); continue; }
      const dmm = r0(mm - size(nd)[ax]);
      if (dmm && apply(ax, dmm)) did.push(`${r0(mm)} mm ${AX_NAME[ax]}`);
    }
    // "bigger" / "smaller"
    if (!did.length && /\b(bigger|larger|smaller)\b/.test(s)) {
      const k = /smaller/.test(s) ? -0.15 : 0.15;
      const ok = [0, 1, 2].map(ax => apply(ax, r0(size(nd)[ax] * k)));
      if (ok.some(Boolean)) did.push(k > 0 ? 'bigger' : 'smaller');
    }
    // Wood and mesh
    const wood = WOODS.find(([, re]) => re.test(s));
    if (wood && /\b(use|in|make|made|change|switch|with|from|of)\b/.test(s)) {
      const sheet = wood[0] === 'ply';
      const pick = p => { const m = S.MATERIALS[p.material]; return !m.mesh && (sheet ? p.shape !== 'rod' && p.T <= 18 && Math.min(p.W, p.L) >= 150 : !m.nobend); };
      const c = clone(nd); let n = 0;
      for (const p of c.pieces) if (pick(p) && p.material !== wood[0]) { p.material = wood[0]; n++; }
      if (n) { nd = S.load(c); did.push(`${nice(wood[0])} for ${n} piece${n > 1 ? 's' : ''}`); }
      else did.push(`(it's already ${nice(wood[0])})`);
    }
    const meshKind = /chicken wire|hexagonal/.test(s) ? 'chicken' : /welded|wire mesh|\bmesh\b/.test(s) && /\b(use|change|switch|make|welded)\b/.test(s) ? 'mesh' : null;
    if (meshKind) {
      const c = clone(nd); let n = 0;
      for (const p of c.pieces) if (S.MATERIALS[p.material].mesh && p.material !== meshKind) { p.material = meshKind; n++; }
      if (n) { nd = S.load(c); did.push(nice(meshKind)); }
      else if (!nd.pieces.some(S.isMesh)) did.push('(this design has no wire mesh; start from the hen coop for one)');
    }
    // Rename: "call it …"
    const nm = s.match(/\b(?:call it|name it)\s+(.{2,50})$/);
    if (nm) { const c = clone(nd); c.name = text.trim().slice(-nm[1].length).replace(/^["']|["'.]$/g, ''); nd = S.load(c); did.push(`named "${c.name}"`); }

    // A load: "will it hold 50 kg?"
    const kgm = s.match(/(\d+(?:\.\d+)?)\s*(kg|kilo)/);
    if (kgm || /\b(strong|hold|test|safe|sturdy|wobble|break)\b/.test(s)) {
      const kg = kgm ? +kgm[1] : 30, h = holdsText(nd, kg);
      if (!did.length) return { reply: `With ${kg} kg on it: ${h.text}${h.t.issues.filter(i => i.level !== 'info').slice(0, 2).map(i => ' ' + i.text).join('')}` };
    }
    let why = stuck.length ? `Its sloped or curved pieces (${[...new Set(stuck)].slice(0, 3).join(', ')}) can't simply stretch that way, so I left that size as it is. ` : '';
    if (!did.length && errs.length) return { reply: errs.join(' ') };
    if (!did.length && why) return { reply: why + 'The full guide can reshape them when you open this in Claude.' };
    if (!did.length) return { reply: 'I can change its size ("make it 20 cm taller", "900 mm wide", "a bit deeper"), its wood ("use pine", "plywood"), the wire mesh ("chicken wire"), or start from another ready design ("a bookshelf instead"). You can also add a shelf ("a shelf at 40 cm", "two more shelves"), a back panel, or remove a piece ("remove the perch"). Doors and other new parts need the full guide, when you open this in Claude.' };

    const real = did.filter(x => !x.startsWith('('));
    if (!real.length) { const t = did.join(' ').replace(/[()]/g, ''); return { reply: t[0].toUpperCase() + t.slice(1) + '.' }; }
    const h = holdsText(nd);
    return { design: nd, reply: `${why}Done: ${did.join(', ').replace(/[()]/g, '')}. It's now ${sizeText(nd)}. ${h.text}${errs.length ? ' ' + errs.join(' ') : ''}` };
  }

  const api = { talk, start, stretch, addShelf, addBack, removeNamed, pieceTalk, copyBeside, size, sizeText, PRESETS };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.DesignTalk = api;
})(typeof window !== 'undefined' ? window : this);
