/* The maker spec for a 3D design (sim-engine.js): everything a maker near you, or our team, needs to
   prepare the materials, and everything the builder needs to build it, in the Maker Spec's own words.

   makeSpec(design, {title, notes, kg}) returns plain data:
     title, size, weightKg, test (the stress test), lines (each piece as a standing, sleeping or slanting
     line, a curve or a round rod; movable or not), cut (cut list), hardware, joints (internal, external
     or moving, with how to make each, and the fit rule), slopes (complementary angles), steps (the build
     order, ground up: who does what, which pieces), skills, safety, tools.
   specText(spec) gives it as plain text to share. Pure: used by the page (window.MakerSpec) and tests. */
(function (root) {
  'use strict';
  const r0 = Math.round;

  function makeSpec(d, o) {
    const S = root.SimEngine || (typeof require === 'function' ? require('./sim-engine.js') : null), G = S.geom;
    o = o || {};
    const kg = Number.isFinite(o.kg) ? o.kg : 30;
    // Build from the closed design: doors shut, drawers in.
    const dc = S.load(JSON.parse(JSON.stringify(d)));
    for (const j of dc.joints) if (j.motion) j.motion.open = 0;
    S.applyMotion(dc);
    const P = dc.pieces, byId = id => P.find(p => p.id === id);
    const test = S.test(dc, { kg }), cut = S.cutList(dc);
    const moving = new Set();
    for (const j of dc.joints) if (j.motion) for (const p of S.movingGroup(dc, j)) moving.add(p.id);

    // The Maker Spec's primitives: what kind of line each piece is.
    const mesh = p => !!S.MATERIALS[p.material].mesh;
    const kindOf = p => {
      if (mesh(p)) return 'mesh';
      if (p.shape === 'curve') return 'curve';
      const dir = G.col(G.rot(p), 0), up = Math.abs(dir[1]);
      if (up > 0.95) return 'standing';
      if (up > 0.05) return 'slanting';  // even a gentle writing slope (3° or more) is a slanting line
      const R = G.rot(p), t = Math.abs(G.col(R, 1)[1]), w = Math.abs(G.col(R, 2)[1]);
      if (p.shape !== 'rod' && w > 0.9 && p.W > 2 * p.T && p.W >= p.L * 0.5) return 'standing';  // a panel standing up on its long edge
      if (p.shape !== 'rod' && t < 0.2 && w < 0.2) return 'standing';
      return 'sleeping';
    };
    const KIND = { standing: 'standing line', sleeping: 'sleeping line', slanting: 'slanting line', curve: 'curve (slanting and sleeping lines knitted together)', mesh: 'wire mesh (it encloses; it carries no load)' };
    const lines = P.map(p => ({ id: p.id, name: p.name, kind: kindOf(p), what: KIND[kindOf(p)] + (p.shape === 'rod' ? ', round' : ''), moves: moving.has(p.id) }));
    const kindById = Object.fromEntries(lines.map(l => [l.id, l.kind]));

    // Joints: internal (one piece gives up part of itself to let the other in), external, or moving.
    const INTERNAL = { housing: 1, mortise: 1, dowel: 1 }, MOVING = { hinge: 1, slide: 1 };
    const notchFor = (b, a) => b.ops.find(x => x.why && x.why.endsWith(a.name) && (x.type === 'notch' || x.type === 'hole'));
    const joints = dc.joints.map(j => {
      const a = byId(j.a), b = byId(j.b);
      if (!a || !b) return null;
      const n = notchFor(b, a), cutTxt = n ? (n.type === 'hole' ? `a round hole Ø${n.d} mm, ${n.depth} mm deep` : `a slot ${r0(n.len)} mm wide and ${n.depth} mm deep`) : '';
      const how = {
        screw: `${j.count} screw${j.count > 1 ? 's' : ''}, ${j.size} mm. Drill 3 mm pilot holes first, countersunk, then drive the screws.`,
        nail: `${j.count} nails, ${j.size} mm. Tap them in with a small hammer, starting each one gently.`,
        dowel: `${j.count} dowel${j.count > 1 ? 's' : ''}, Ø${j.size} mm, in matching holes in both pieces, glued. Drill both holes to depth, then glue the dowels and tap them home.`,
        bolt: `${j.count} bolt${j.count > 1 ? 's' : ''}, Ø${j.size} mm, through both pieces. Tighten the nut over a washer.`,
        glue: 'Glued and clamped overnight.',
        housing: `${b.name} has ${cutTxt || 'a slot'}, exactly as ${a.shape === 'rod' ? 'wide as' : 'thick as'} ${a.name}: the fit rule, it gives up exactly what ${a.name} brings in. Fit it with glue.`,
        mortise: `${b.name} has ${cutTxt || 'a mortise'} that ${a.name} goes into: the fit rule, no more and no less. Fit it with glue.`,
        hinge: `${j.count} hinges, ${j.size} mm. ${a.name} swings open. Hold it square while the screws go in.`,
        slide: `A pair of drawer runners, ${j.size} mm. ${a.name} slides out, with everything fixed to it.`,
        staple: `${j.count} fencing staples, ${j.size} mm. Pull the mesh tight, fold the extra 25 mm over the frame, and hammer a staple over a wire every 100 mm or so. Bend every cut end inward so no sharp wire sticks out.`,
      }[j.type];
      return { id: j.id, a: a.name, b: b.name, type: j.type, kind: MOVING[j.type] ? 'moving' : INTERNAL[j.type] ? 'internal' : 'external', how };
    }).filter(Boolean);

    // Slopes: a slanting piece across two standing lines; they receive it at angles adding up to 180°.
    const slopes = [];
    for (const p of P) if (kindById[p.id] === 'slanting' || (kindById[p.id] === 'sleeping' && (Math.abs(p.tiltX) >= 2 || Math.abs(p.tiltZ) >= 2))) {
      const deg = r0(Math.asin(Math.min(1, Math.abs(G.col(G.rot(p), 0)[1]) || Math.abs(G.col(G.rot(p), 2)[1]))) * 180 / Math.PI) || r0(Math.max(Math.abs(p.tiltX), Math.abs(p.tiltZ)));
      const legs = dc.joints.filter(j => j.a === p.id || j.b === p.id).map(j => byId(j.a === p.id ? j.b : j.a)).filter(q => q && kindById[q.id] === 'standing');
      if (deg >= 2 && legs.length >= 2) slopes.push({ piece: p.name, deg, legs: [legs[0].name, legs[1].name], receive: [90 - deg, 90 + deg] });
    }

    // Build order, from the ground up: pieces on the floor, then what joins to them, and so on.
    const adj = id => {
      const out = new Set();
      for (const j of dc.joints) { if (j.a === id) out.add(j.b); if (j.b === id) out.add(j.a); }
      const p = byId(id);
      for (const q of P) if (q.id !== id && !out.has(q.id) && G.touching(p, q)) out.add(q.id);
      return [...out];
    };
    const level = {}, q0 = [];
    for (const p of P) if (G.aabb(p).min[1] <= 1.5) { level[p.id] = 0; q0.push(p.id); }
    while (q0.length) { const id = q0.shift(); for (const x of adj(id)) if (level[x] === undefined) { level[x] = level[id] + 1; q0.push(x); } }
    // A moving part is built from the piece on the hinge or runner outward (a drawer: its bottom, then its sides…).
    const mlevel = {};
    dc.joints.filter(j => j.motion).forEach((j, gi) => {
      const mq = [j.a]; mlevel[j.a] = gi * 100;
      while (mq.length) { const id = mq.shift(); for (const k of dc.joints) if (!k.motion && (k.a === id || k.b === id)) { const x = k.a === id ? k.b : k.a; if (moving.has(x) && mlevel[x] === undefined) { mlevel[x] = mlevel[id] + 1; mq.push(x); } } }
    });
    const lv = p => (moving.has(p.id) ? 1000 + (mlevel[p.id] || 0) : level[p.id] === undefined ? 99 : level[p.id]);
    const sorted = P.slice().sort((a, b) => (moving.has(a.id) - moving.has(b.id)) || lv(a) - lv(b) || G.aabb(a).min[1] - G.aabb(b).min[1]);
    const groupKey = p => JSON.stringify([lv(p), kindById[p.id], p.shape, p.L, p.W, p.T, moving.has(p.id)]);
    const groups = [];
    for (const p of sorted) { const k = groupKey(p), g = groups.find(x => x.k === k); if (g) g.ids.push(p.id); else groups.push({ k, ids: [p.id] }); }
    const placed = new Set(), steps = [], usedJ = new Set();
    for (const g of groups) {
      const ps = g.ids.map(byId), names = ps.map(p => p.name), kind = kindById[ps[0].id];
      g.ids.forEach(id => placed.add(id));
      const js = dc.joints.filter(j => !usedJ.has(j.id) && placed.has(j.a) && placed.has(j.b) && (g.ids.includes(j.a) || g.ids.includes(j.b)));
      js.forEach(j => usedJ.add(j.id));
      const verb = moving.has(ps[0].id) ? 'Fit the moving part:' : kind === 'mesh' ? 'Staple on' : kind === 'standing' ? (lv(ps[0]) === 0 ? 'Stand up' : 'Stand') : kind === 'slanting' ? 'Lay the slope:' : moving.has(ps[0].id) ? 'Fit the moving part:' : kind === 'curve' ? 'Set' : 'Lay';
      const list = names.length > 2 ? `${names.length} pieces (${names.join(', ')})` : names.join(' and ');
      const why = kind === 'standing' && lv(ps[0]) === 0 ? 'Standing lines come first: they carry the load down to the ground.'
        : kind === 'sleeping' ? 'A sleeping line steadies the standing lines and spreads the load.'
          : kind === 'slanting' ? 'The slanting line meets the sleeping and standing lines to make the slope.'
            : kind === 'curve' ? 'The curve is many slanting lines knitted together.'
              : kind === 'mesh' ? 'Wire mesh encloses the space: it keeps animals in and predators out, but carries no load, so the frame must stand without it.' : '';
      const joinTxt = js.map(j => { const x = joints.find(y => y.id === j.id); return `${x.a} → ${x.b}: ${x.how}`; });
      steps.push({ n: steps.length + 1, title: `${verb} ${list}`, ids: g.ids.slice(), why, joins: joinTxt });
    }

    const types = new Set(dc.joints.map(j => j.type));
    const ops = P.flatMap(p => p.ops);
    const skills = ['Measuring and marking with a pencil, ruler and try square', 'Sanding edges smooth, with the grain'];
    if (types.has('screw')) skills.push('Driving screws straight with a screwdriver');
    if (types.has('nail')) skills.push('Tapping in nails with a small hammer');
    if (types.has('housing') || types.has('mortise')) skills.push('Fitting a joint where one piece lets the other in (the fit rule)');
    if (types.has('dowel')) skills.push('Gluing and fitting dowels');
    if (types.has('hinge') || types.has('slide')) skills.push('Lining up a moving part so it opens smoothly');
    if (slopes.length) skills.push('Reading an angle: two angles that add up to 180°');
    if (P.some(p => p.shape === 'curve')) skills.push('Drawing a curve with a bent batten');
    if (P.some(mesh)) skills.push('Cutting wire mesh and stapling it tight to a frame');
    skills.push('Checking it stands square, and testing it with a load');
    const tools = ['Pencil, ruler, try square', 'Sandpaper (120 and 240) on a block'];
    if (types.has('screw') || types.has('hinge') || types.has('slide')) tools.push('Screwdriver');
    if (types.has('nail')) tools.push('Small hammer');
    if (types.has('glue') || types.has('housing') || types.has('mortise') || types.has('dowel')) tools.push('Wood glue and two clamps');
    if (types.has('bolt')) tools.push('Spanner');
    if (P.some(mesh)) tools.push('Tin snips or wire cutters, pliers, a hammer for the staples, and thick work gloves');
    tools.push('For the adult only: saw, drill and bits' + (ops.some(x => x.type === 'notch') ? ', chisel' : '') + (P.some(p => p.bent) ? ', a steamer and a curved former' : ''));

    return {
      title: (o.title || dc.name || 'My design').slice(0, 80), name: dc.name, brief: dc.brief || {}, notes: o.notes || '',
      size: cut.size, weightKg: cut.weightKg,
      test: { headline: test.headline, verdict: test.verdict, maxKg: test.maxKg, limit: test.limit, pushKg: test.pushKg, kg, issues: test.issues.filter(i => i.level !== 'info').map(i => i.text).slice(0, 6) },
      lines, counts: lines.reduce((m, l) => { m[l.kind] = (m[l.kind] || 0) + 1; return m; }, {}),
      cut: cut.groups, hardware: cut.hardware, joints, slopes,
      prepare: 'Cut every piece to the cut list, cut the slots and angled ends, and drill the holes. Mark each piece with its number and name, and sand every edge smooth.' + (P.some(mesh) ? ' Cut the wire mesh with tin snips, wearing gloves, 25 mm larger on each side than its panel.' : ''),
      steps, finish: `Test it: lean on it, then load it with about ${kg} kg. Then finish it with beeswax or a food-safe oil.`,
      skills, tools,
      safety: ['Wear safety glasses when cutting, drilling and hammering, and a dust mask when sanding.', 'If children build it: children never use saws or power tools; an adult cuts and drills.', ...(P.some(mesh) ? ['Wire mesh has sharp ends: wear thick gloves, bend every cut end inward, and only an adult cuts mesh.'] : []), 'Sand every edge and corner round before use.', 'Use a safe finish: beeswax or food-safe oil.'],
    };
  }

  function specText(k) {
    const L = [`MAKER SPEC: ${k.title}`, `${k.size[0]} wide × ${k.size[2]} deep × ${k.size[1]} high (mm), about ${k.weightKg} kg`, `Stress test: ${k.test.headline}${k.test.maxKg != null ? ` It can take about ${k.test.maxKg} kg.` : ''}`];
    if (k.notes) L.push(`Notes: ${k.notes}`);
    L.push('', 'THE LINES');
    for (const l of k.lines) L.push(`- ${l.name}: ${l.what}${l.moves ? ', moves' : ''}`);
    L.push('', 'CUT LIST');
    k.cut.forEach((g, i) => { L.push(`${i + 1}. ${g.names[0]}${g.qty > 1 ? ` ×${g.qty}` : ''}: ${g.material}, ${g.size}`); for (const w of g.work) L.push(`   - ${w}`); });
    const hw = Object.entries(k.hardware);
    if (hw.length) { L.push('', 'HARDWARE'); for (const [n, c] of hw) L.push(`- ${n}: ${c}`); }
    L.push('', 'JOINTS');
    for (const j of k.joints) L.push(`- ${j.a} → ${j.b} (${j.kind}): ${j.how}`);
    for (const s of k.slopes) L.push(`- ${s.piece} slopes ${s.deg}°: ${s.legs[0]} receives it at ${s.receive[0]}°, ${s.legs[1]} at ${s.receive[1]}° (they add up to 180°)`);
    L.push('', 'BUILD', `0. Prepare: ${k.prepare}`);
    for (const s of k.steps) { L.push(`${s.n}. ${s.title}. ${s.why}`); for (const j of s.joins) L.push(`   - ${j}`); }
    L.push(`${k.steps.length + 1}. ${k.finish}`);
    L.push('', 'WHAT YOU LEARN'); for (const s of k.skills) L.push(`- ${s}`);
    L.push('', 'TOOLS'); for (const t of k.tools) L.push(`- ${t}`);
    L.push('', 'SAFETY'); for (const t of k.safety) L.push(`- ${t}`);
    L.push('', 'To build it, ask Learning by Making to arrange a maker near you (we deal with the maker for you), or to send you everything in this spec as one kit. Or share it with a carpenter you know.');
    return L.join('\n');
  }

  const api = { makeSpec, specText };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.MakerSpec = api;
})(typeof window !== 'undefined' ? window : this);
