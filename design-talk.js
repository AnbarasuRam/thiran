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

  /* What they said → a changed design and a short reply.
     Returns { design?, reply, preset?, go? } — design is set only when something changed. */
  function talk(d, text) {
    const s = String(text || '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
    if (!s) return { reply: '' };
    const empty = !d || !d.pieces.length;
    if (/\b(make|show|get|create|open|see)\b.*\bspec\b|^spec\b|\bready\b.*\bspec\b/.test(s)) return { go: 'spec', reply: 'Opening the spec.' };

    // A new idea: start from the nearest ready design.
    const want = /\b(build|make|want|need|like|design|start|new|i'd|for my|for our)\b/.test(s);
    const hit = PRESETS.find(([, re]) => re.test(s));
    const measure = /\d/.test(s) && /(wide|tall|high|deep|long|width|height|depth|wider|taller|deeper|narrower|shorter|higher|lower|longer)/.test(s);
    if (hit && (empty || (want && !measure))) {
      return start(hit[0]);
    }
    if (empty) return { reply: 'What would you like to build? Pick a ready design above, or say something like "a hen coop", "a bookshelf" or "a small stool".' };

    let nd = d, did = [], stuck = [];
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
    const why = stuck.length ? `Its sloped or curved pieces (${[...new Set(stuck)].slice(0, 3).join(', ')}) can't simply stretch that way, so I left that size as it is. ` : '';
    if (!did.length && why) return { reply: why + 'The full guide can reshape them when you open this in Claude.' };
    if (!did.length) return { reply: 'I can change its size ("make it 20 cm taller", "900 mm wide", "a bit deeper"), its wood ("use pine", "plywood"), the wire mesh ("chicken wire"), or start from another ready design ("a bookshelf instead"). Adding new pieces is something the full guide can do when you open this in Claude.' };

    const real = did.filter(x => !x.startsWith('('));
    if (!real.length) { const t = did.join(' ').replace(/[()]/g, ''); return { reply: t[0].toUpperCase() + t.slice(1) + '.' }; }
    const h = holdsText(nd);
    return { design: nd, reply: `${why}Done: ${did.join(', ').replace(/[()]/g, '')}. It's now ${sizeText(nd)}. ${h.text}` };
  }

  const api = { talk, start, stretch, size, sizeText, PRESETS };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.DesignTalk = api;
})(typeof window !== 'undefined' ? window : this);
