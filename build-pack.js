/* The build kit pack: everything needed to make a design, for the maker near you who prepares and
   delivers it, and for the family who builds it. Made from a 3D design (sim-engine.js) and its maker spec
   (maker-spec.js).

   makePack(design, spec, options) returns plain data:
     code       a short spec code (the same design always gets the same code)
     options    what the maker prepares and supplies (see OPTIONS)
     pieces     every piece, numbered in build order, with its label
     buy        everything to get, grouped: timber, sheets, rods, hardware, glue and finish, templates,
                tools, safety; each line says who supplies it
     process    the maker's preparation (tasks and minutes), build sessions for the family, checks
     learning   step cards, words to learn, the measuring sheet, questions, make-it-yours ideas
     handover   the maker's work order: what to do, quality checks, packing list, and the family's
                checklist when it arrives
   packText(pack, spec) gives the pack as plain text. designCode/readDesignCode turn a design into a
   short code the maker can open in the Simulator, and back. Pure: used by the page and by tests. */
(function (root) {
  'use strict';
  const S = root.SimEngine || (typeof require === 'function' ? require('./sim-engine.js') : null), G = S.geom;
  const r0 = Math.round, up = (v, s) => Math.ceil(v / s - 1e-9) * s;

  const OPTIONS = {
    level: {
      cut: { n: 'Cut and drilled', d: 'The maker cuts every piece, cuts every slot and angle, drills every hole and labels each piece. You sand, fit, join and finish it.' },
      mark: { n: 'Marked, you cut', d: 'The maker supplies the timber with every cut and hole marked. You saw and drill on the lines, then build it.' },
      make: { n: 'Make it yourself', d: 'Planks cut to rough lengths, with full-size templates and step cards. You measure, mark, saw and drill every piece, then build it.' },
      print: { n: 'Plans only', d: 'The full-size plan and templates, printed (free from us for now). You buy the timber with the list below, cut, drill and build it.' },
    },
    tools: {
      maker: { n: 'At the maker\'s workshop', d: 'Build it with the maker, using their tools.' },
      kit: { n: 'Add a tool set to keep', d: 'A hand tool set for each builder, to keep.' },
      own: { n: 'We have our own tools', d: 'Check the tool list below.' },
    },
    builders: {
      adults: { n: 'Me, or adults', d: '' },
      children: { n: 'With children', d: 'Children mark, sand, fit, join and finish; an adult always cuts and drills.' },
    },
  };
  const DEF = { level: 'cut', hardware: true, finish: true, tools: 'maker', learning: 'print', builders: 'adults', people: 1 };
  function cleanOpts(o) {
    o = Object.assign({}, o || {});
    if (o.people == null && o.children != null) o.people = o.children;  // older saved choices
    o = Object.assign({}, DEF, o);
    if (!OPTIONS.level[o.level]) o.level = DEF.level;
    if (!OPTIONS.tools[o.tools]) o.tools = DEF.tools;
    o.hardware = o.hardware !== false; o.finish = o.finish !== false;
    o.learning = o.learning === 'digital' ? 'digital' : 'print';
    if (!OPTIONS.builders[o.builders]) o.builders = DEF.builders;
    o.people = Math.max(1, Math.min(4, Math.round(Number(o.people) || 1)));
    delete o.children;
    return o;
  }

  // A short code for a design: the same pieces and joints always give the same code.
  function specCode(d) {
    const s = JSON.stringify([d.pieces.map(p => [p.material, p.shape, p.L, p.W, p.T, p.orient, p.turn, p.tiltX, p.tiltZ, p.yaw, p.rise, p.bent, p.pos, p.ops]), d.joints.map(j => [j.a, j.b, j.type, j.count, j.size])]);
    let h = 2166136261 >>> 0, h2 = 5381;
    for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; h2 = ((h2 * 33) ^ s.charCodeAt(i)) >>> 0; }
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '', x = h, y = h2;
    for (let i = 0; i < 6; i++) { out += A[(i < 3 ? x : y) % 32]; if (i < 3) x = Math.floor(x / 32); else y = Math.floor(y / 32); }
    return 'MS-' + out;
  }

  const SCREW_GAUGE = len => (len <= 20 ? 'No.6 (3.5 mm)' : len <= 40 ? 'No.8 (4 mm)' : 'No.10 (5 mm)');
  const spare = n => n + Math.max(2, Math.ceil(n * 0.1));
  const ft = mm => Math.ceil(mm / 304.8);
  const lenTxt = mm => (mm < 1000 ? `${up(mm, 50)} mm` : `${ft(mm)} ft (${(mm / 1000).toFixed(1)} m)`);

  function makePack(d0, spec, opts) {
    const o = cleanOpts(opts);
    const d = S.load(JSON.parse(JSON.stringify(d0)));
    for (const j of d.joints) if (j.motion) j.motion.open = 0;
    S.applyMotion(d);
    const P = d.pieces, byId = id => P.find(p => p.id === id), M = S.MATERIALS;
    const home = o.level !== 'cut';   // someone at home cuts or drills
    const kids = o.builders === 'children', N = o.people;

    // ---- Pieces, numbered in build order, with their labels ----
    const order = spec.steps.flatMap(s => s.ids), stepOf = {};
    spec.steps.forEach((s, i) => s.ids.forEach(id => { stepOf[id] = i + 1; }));
    const pieces = order.map((id, i) => {
      const p = byId(id);
      const size = p.shape === 'rod' ? `Ø${p.W} × ${p.L} mm` : `${p.L} × ${p.W} × ${p.T} mm`;
      return { n: i + 1, id, name: p.name, material: M[p.material].n, size, step: stepOf[id], label: `${i + 1} · ${p.name} · ${size} · step ${stepOf[id]}` };
    });

    // ---- Timber: what to buy, by section ----
    const solid = {}, sheets = {}, rods = {}, meshes = {};
    for (const p of P) {
      const m = M[p.material], sheet = !!m.nobend;
      if (m.mesh) { const k = p.material; (meshes[k] = meshes[k] || { m, area: 0, n: 0, names: [], wide: 0 }); const x = meshes[k]; x.area += (p.L + 50) * (p.W + 50); x.n++; x.names.push(p.name); x.wide = Math.max(x.wide, Math.min(p.L, p.W) + 50); continue; }
      let L = p.L, W = p.W, T = p.T, how = '';
      if (p.shape === 'curve' && p.bent) { L = r0(G.arcLen(p) + 100); how = 'steam-bent strip'; }
      else if (p.shape === 'curve') { W = r0(p.W + Math.abs(p.rise)); how = 'curve cut from it'; }
      if (p.shape === 'rod') { const k = `${p.material}|${p.W}`; (rods[k] = rods[k] || { what: `${m.n} round rod (dowel rod), Ø${p.W} mm`, len: 0, n: 0, names: [] }); rods[k].len += L + 20; rods[k].n++; rods[k].names.push(p.name); continue; }
      if (sheet) { const k = `${p.material}|${T}`; (sheets[k] = sheets[k] || { what: `${m.n}, ${T} mm sheet`, area: 0, n: 0, names: [], max: [0, 0] }); const s = sheets[k]; s.area += (L + 10) * (W + 10); s.n++; s.names.push(p.name); s.max = [Math.max(s.max[0], L, W), Math.max(s.max[1], Math.min(L, W))]; continue; }
      // Solid wood: by section (width × thickness, the wider first), as a timber shop sells it.
      const a = Math.max(W, T), b = Math.min(W, T), k = `${p.material}|${a}|${b}`;
      (solid[k] = solid[k] || { what: `${m.n}, ${a} × ${b} mm`, len: 0, vol: 0, n: 0, names: [], how: new Set() });
      const s = solid[k]; s.len += L + 20; s.vol += (L + 20) * a * b; s.n++; s.names.push(p.name); if (how) s.how.add(how);
    }
    const supplier = item => (item === 'timber' ? (o.level === 'print' ? 'you' : 'maker') : item === 'hardware' ? (o.hardware ? 'maker' : 'you') : item === 'finish' ? (o.finish ? 'maker' : 'you') : item === 'templates' ? 'maker' : item);
    const timber = Object.values(solid).map(s => {
      const need = s.len * 1.1;  // 10% for knots, splits and squaring the ends
      return { what: s.what, qty: `${lenTxt(need)} running length, about ${(s.vol * 1.1 / 28.3168e6).toFixed(2)} cft`, for: `${s.n} piece${s.n > 1 ? 's' : ''}: ${s.names.join(', ')}`, note: [...s.how].join(', '), by: supplier('timber') };
    }).concat(Object.values(sheets).map(s => {
      const need = s.area * 1.15, sheet = 2440 * 1220, frac = need / sheet;
      const buy = frac > 0.5 ? `${Math.ceil(frac)} full sheet${Math.ceil(frac) > 1 ? 's' : ''} (8 × 4 ft)` : frac > 0.25 ? 'a half sheet (4 × 4 ft)' : `a piece at least ${up(s.max[0] + 20, 10)} × ${up(s.max[1] + 20, 10)} mm`;
      return { what: s.what, qty: `${(need / 92903).toFixed(1)} sq ft: ${buy}`, for: `${s.n} piece${s.n > 1 ? 's' : ''}: ${s.names.join(', ')}`, note: '', by: supplier('timber') };
    })).concat(Object.values(rods).map(s => ({ what: s.what, qty: lenTxt(s.len * 1.1), for: `${s.n} piece${s.n > 1 ? 's' : ''}: ${s.names.join(', ')}`, note: '', by: supplier('timber') })));

    // ---- Hardware, from the joints ----
    const hw = {}, add = (k, n, forWhat, unit) => { (hw[k] = hw[k] || { what: k, n: 0, for: new Set(), unit: unit || '' }); hw[k].n += n; if (forWhat) hw[k].for.add(forWhat); };
    let glueJoints = 0;
    for (const j of d.joints) {
      const a = byId(j.a), b = byId(j.b), where = `${a.name} → ${b.name}`;
      if (j.type === 'screw') add(`Countersunk wood screws, ${SCREW_GAUGE(j.size)} × ${j.size} mm, brass or zinc-plated`, j.count, where);
      else if (j.type === 'nail') add(`Panel pins / wire nails, ${j.size} mm`, j.count, where);
      else if (j.type === 'dowel') { add(`Fluted wooden dowels, Ø${j.size} × ${up(Math.max(30, j.size * 5), 5)} mm`, j.count, where); glueJoints++; }
      else if (j.type === 'bolt') { const L = up(Math.min(a.T, a.W) + Math.min(b.T, b.W) + 15, 5); add(`Carriage bolts, M${j.size} × ${L} mm, with a nut and two washers each`, j.count, where); }
      else if (j.type === 'hinge') { add(`Butt hinges, ${j.size} mm, with their screws (No.6 × 16 mm)`, j.count, where); }
      else if (j.type === 'slide') { add(`Drawer runners (telescopic), ${up(j.size, 50)} mm, a pair, with screws`, 1, where, 'pair'); }
      else if (j.type === 'staple') add(`Galvanised fencing staples (U-nails), ${j.size} mm`, j.count, where);
      else if (j.type === 'glue' || j.type === 'housing' || j.type === 'mortise') glueJoints++;
    }
    // Wire mesh is sold by the roll, in standard widths (900 mm, 1200 mm); buy the length that covers every panel.
    const meshBuy = Object.values(meshes).map(x => {
      const rollW = x.wide <= 900 ? 900 : 1200, len = Math.ceil(x.area * 1.1 / rollW / 100) / 10;
      return { what: `${x.m.n}, a roll ${rollW} mm wide`, qty: `${len.toFixed(1)} m of roll (about ${(x.area / 1e6).toFixed(1)} m² with folds)`, for: `${x.n} panel${x.n > 1 ? 's' : ''}: ${x.names.join(', ')}`, by: supplier('hardware') };
    });
    const hardware = meshBuy.concat(Object.values(hw).map(h => ({ what: h.what, qty: h.unit === 'pair' ? `${h.n} pair${h.n > 1 ? 's' : ''}` : `${spare(h.n)} (${h.n} + spares)`, for: h.for.size > 3 ? `${h.for.size} joints, like ${[...h.for][0]}` : [...h.for].join('; '), by: supplier('hardware') })));

    // ---- Glue, sanding and finish, from the joints and the surface ----
    const area = P.filter(p => !M[p.material].mesh).reduce((s, p) => s + 2 * (p.L * p.W + p.L * p.T + p.W * p.T), 0) / 1e6;  // m² of wood
    const finish = [];
    if (glueJoints) finish.push({ what: 'Wood glue (PVA, white), non-toxic', qty: `${Math.max(50, up(glueJoints * 6, 25))} ml`, for: `${glueJoints} glued joint${glueJoints > 1 ? 's' : ''}`, by: supplier('hardware') });
    const sheetsOf = r => Math.max(1, Math.ceil(area / r));
    if (home) finish.push({ what: 'Sandpaper, 80 grit', qty: `${sheetsOf(0.5)} sheet${sheetsOf(0.5) > 1 ? 's' : ''}`, for: 'smoothing saw cuts', by: supplier('finish') });
    finish.push({ what: 'Sandpaper, 120 grit', qty: `${sheetsOf(0.3)} sheets`, for: 'sanding every face and edge', by: supplier('finish') });
    finish.push({ what: 'Sandpaper, 240 grit', qty: `${sheetsOf(0.6)} sheet${sheetsOf(0.6) > 1 ? 's' : ''}`, for: 'the last smooth sanding', by: supplier('finish') });
    finish.push({ what: 'A cork or wooden sanding block', qty: `${N}`, for: kids ? 'each child' : 'each person sanding', by: supplier('finish') });
    finish.push({ what: 'Beeswax polish or food-safe oil (safe for children and food)', qty: `${Math.max(50, up(area * 40, 25))} g`, for: `about ${area.toFixed(1)} m² of wood, two coats`, by: supplier('finish') });
    finish.push({ what: 'Soft cotton cloths', qty: '2', for: 'waxing', by: supplier('finish') });
    finish.push({ what: 'Masking tape and a pencil', qty: '1 roll, 1 pencil', for: 'labels and marks', by: supplier('finish') });

    // ---- Full-size templates and jigs ----
    const templates = [];
    for (const p of P) if (p.shape === 'curve' && p.rise) {
      templates.push({ what: `Full-size curve template: ${p.name}`, qty: '1 print, at 100%', for: `chord ${p.L} mm, rise ${Math.abs(p.rise)} mm, radius ${r0(G.arcR(p))} mm`, by: 'maker', curve: { L: p.L, rise: Math.abs(p.rise), R: r0(G.arcR(p)), W: p.W, name: p.name, bent: !!p.bent } });
      if (p.bent) templates.push({ what: `Bending former for ${p.name}`, qty: '1', for: `plywood or blocks cut to a ${r0(G.arcR(p))} mm radius`, by: 'maker' });
    }
    for (const s of spec.slopes) templates.push({ what: `Angle guide: ${s.piece}, ${s.deg}°`, qty: '1 print', for: `${s.legs[0]} at ${s.receive[0]}°, ${s.legs[1]} at ${s.receive[1]}°`, by: 'maker', angle: s });
    templates.push({ what: 'Piece labels (numbered stickers)', qty: `${P.length}`, for: 'one on each piece, in build order', by: 'maker' });

    // ---- Tools ----
    const holes = new Set(), ops = P.flatMap(p => p.ops);
    for (const x of ops) if (x.type === 'hole') holes.add(x.d);
    const types = new Set(d.joints.map(j => j.type));
    const child = ['Steel ruler (300 mm) and a measuring tape', 'Try square', 'Pencil and eraser'];
    if (types.has('screw') || types.has('hinge') || types.has('slide')) child.push('Screwdriver to fit the screws (No.2 cross-head)');
    if (types.has('nail') || types.has('dowel')) child.push('Small hammer (8 oz) or a wooden mallet');
    if (types.has('bolt')) child.push('Spanner to fit the nuts');
    const hasMesh = Object.keys(meshes).length > 0;
    if (types.has('staple') && !types.has('nail') && !types.has('dowel')) child.push('Claw hammer for the staples');
    const clamps = glueJoints ? Math.max(2, Math.min(4, glueJoints)) : 0;
    const adult = [];
    if (home) {
      adult.push('Tenon saw (or a jigsaw) and a mitre box for square and angled cuts');
      if (holes.size || types.has('screw')) adult.push(`Drill with bits: ${[...holes].sort((a, b) => a - b).map(x => `Ø${x} mm`).join(', ') || 'Ø3 mm'}, a countersink, and a depth stop (or tape on the bit)`);
      if (ops.some(x => x.type === 'notch')) adult.push(`Chisel (${Math.min(25, Math.max(12, ...ops.filter(x => x.type === 'notch').map(x => Math.min(25, x.len || 12))))} mm) and a mallet for the slots`);
      if (P.some(p => p.shape === 'curve' && !p.bent)) adult.push('Coping saw or jigsaw for the curves, and a thin batten to draw them');
      if (P.some(p => p.bent)) adult.push('A steamer (a pipe and a kettle) and clamps, for the bent pieces');
    }
    if (hasMesh) adult.push('Tin snips (aviation snips) or wire cutters, and pliers to fold and bend the cut ends');
    const tools = [
      ...(clamps ? [{ what: 'Quick clamps', qty: `${clamps}`, for: 'holding glued joints', by: o.tools === 'own' ? 'you' : 'maker' }] : []),
      ...child.map(t => ({ what: t, qty: o.tools === 'kit' ? `${N}` : '1', for: kids ? 'the children' : 'building', by: o.tools === 'kit' ? 'maker' : o.tools === 'maker' ? 'maker (at the workshop)' : 'you' })),
      ...adult.map(t => ({ what: t, qty: '1', for: kids ? 'the adult only' : 'cutting and drilling', by: o.tools === 'maker' ? 'maker (at the workshop)' : 'you' })),
    ];
    const safety = [
      { what: 'Safety glasses', qty: `${N + (kids ? 1 : 0)}`, for: 'everyone, while hammering, drilling or sanding', by: o.tools === 'own' ? 'you' : 'maker' },
      { what: 'Dust masks', qty: `${(N + (kids ? 1 : 0)) * 2}`, for: 'while sanding', by: o.tools === 'own' ? 'you' : 'maker' },
      { what: 'A small first-aid kit (plasters, antiseptic)', qty: '1', for: 'splinters and scrapes', by: o.tools === 'own' ? 'you' : 'maker' },
      ...(hasMesh ? [{ what: 'Thick work gloves (leather or cut-resistant)', qty: `${N + (kids ? 1 : 0)}`, for: 'handling wire mesh: its cut ends are sharp', by: o.tools === 'own' ? 'you' : 'maker' }] : []),
    ];

    // ---- Learning materials ----
    const learnBy = o.learning === 'print' ? 'maker' : 'in the app';
    const learningItems = [
      { what: 'The maker spec and full-size plan', qty: o.learning === 'print' ? '1 printed copy' : 'in the app', for: 'you and the maker', by: learnBy },
      { what: 'Step cards: what to do, a check, and the ideas behind it', qty: o.learning === 'print' ? `${spec.steps.length} cards${N > 1 ? ' × ' + N : ''}` : `${spec.steps.length} cards`, for: 'one per build step', by: learnBy },
      { what: 'Measuring sheet', qty: o.learning === 'print' ? `${N}` : '1', for: 'checking every piece', by: learnBy },
      { what: 'The build course: animation, GIFs and a video of this design', qty: 'in the app', for: 'watch before each session', by: 'in the app' },
    ];

    // ---- Process: the maker's preparation, then the family's sessions ----
    const prep = [], mins = { cut: 4, angle: 6, hole: 2, notch: 12, curve: 25, bend: 150, label: 1 };
    const cutN = P.length, angleN = ops.filter(x => x.type === 'angle').length;
    const holeN = ops.filter(x => x.type === 'hole').length, notchN = ops.filter(x => x.type === 'notch').length;
    const curveN = P.filter(p => p.shape === 'curve' && !p.bent && p.rise).length, bendN = P.filter(p => p.bent).length;
    if (o.level === 'print') {
      prep.push({ task: 'Print the maker spec, full-size templates and step cards at 100%, and check the 100 mm scale bar', who: 'maker', min: 15 });
    } else {
      prep.push({ task: 'Choose straight, dry timber without loose knots or splits (moisture under 15%)', who: 'maker', min: 15 });
      if (o.level === 'make') {
        prep.push({ task: `Cut planks to rough lengths, each about 20 mm longer than the pieces it makes, and write on each which pieces it makes`, who: 'maker', min: Math.max(10, r0(cutN * 2)) });
      } else if (o.level === 'mark') {
        prep.push({ task: `Mark every cut, slot, angle and hole on the timber with a sharp pencil and try square; write each piece's number on it`, who: 'maker', min: r0(cutN * 3 + holeN + notchN * 3) });
      } else {
        prep.push({ task: `Cut ${cutN} piece${cutN > 1 ? 's' : ''} to the cut list, ends square`, who: 'maker', min: cutN * mins.cut });
        if (angleN) prep.push({ task: `Cut ${angleN} angled end${angleN > 1 ? 's' : ''} to the angle guide`, who: 'maker', min: angleN * mins.angle });
        if (curveN) prep.push({ task: `Cut ${curveN} curve${curveN > 1 ? 's' : ''} to the full-size template`, who: 'maker', min: curveN * mins.curve });
        if (bendN) prep.push({ task: `Steam-bend ${bendN} piece${bendN > 1 ? 's' : ''} over the former; leave a day to dry`, who: 'maker', min: bendN * mins.bend });
        if (notchN) prep.push({ task: `Cut ${notchN} slot${notchN > 1 ? 's' : ''}: test each against the piece that goes in (the fit rule: snug, not forced)`, who: 'maker', min: notchN * mins.notch });
        if (holeN) prep.push({ task: `Drill ${holeN} hole${holeN > 1 ? 's' : ''} (pilot holes countersunk)`, who: 'maker', min: holeN * mins.hole });
        if (hasMesh) { const n = Object.values(meshes).reduce((a, x) => a + x.n, 0); prep.push({ task: `Cut ${n} wire mesh panel${n > 1 ? 's' : ''} with tin snips, 25 mm bigger on each side, and roll them for carrying`, who: 'maker', min: n * 8 }); }
        prep.push({ task: 'Take the sharp corners off every edge (a light pass with 80 grit)', who: 'maker', min: Math.max(5, cutN) });
        prep.push({ task: 'Dry-fit the whole build without glue or screws, then take it apart', who: 'maker', min: Math.max(10, cutN * 2) });
      }
      if (o.level !== 'make') prep.push({ task: `Label every piece with its number sticker (1 to ${cutN})`, who: 'maker', min: cutN * mins.label + 2 });
    }
    if (o.hardware || o.finish) prep.push({ task: `Count the ${[o.hardware && 'hardware and glue', o.finish && 'sandpaper and finish'].filter(Boolean).join(', ')} into the bag, with a few spares`, who: 'maker', min: 10 });
    if (o.learning === 'print' && o.level !== 'print') prep.push({ task: 'Print the maker spec, step cards, measuring sheet and templates at 100%', who: 'maker', min: 10 });
    const jMin = { screw: 1.5, nail: 1, dowel: 4, bolt: 4, glue: 4, housing: 5, mortise: 5, hinge: 10, slide: 15 };
    // The joints made in each step: those whose two pieces are both in place by then, and not made before.
    const placedB = new Set(), madeB = new Set();
    const stepJ = spec.steps.map(s => {
      s.ids.forEach(id => placedB.add(id));
      const js = d.joints.filter(j => !madeB.has(j.id) && placedB.has(j.a) && placedB.has(j.b));
      js.forEach(j => madeB.add(j.id));
      return js;
    });
    const stepMin = spec.steps.map((s, i) => {
      const js = stepJ[i];
      return Math.max(10, 5 + s.ids.length * 2 + js.reduce((m, j) => m + (jMin[j.type] || 4) * (j.type === 'screw' || j.type === 'nail' ? Math.min(j.count, 4) : 1), 0));
    });
    const sessions = [];
    const first = { title: 'Get ready', mins: home ? 20 + (o.level === 'mark' ? cutN * 6 + holeN * 2 + notchN * 12 : o.level === 'make' ? cutN * 11 + holeN * 4 + notchN * 18 : cutN * 8 + holeN * 3 + notchN * 15) : 30, steps: [], what: home ? (o.level === 'make'
      ? (kids ? 'The children measure and mark every piece from the templates; an adult saws and drills on their lines; the children sand every piece and fill in the measuring sheet.' : 'Measure and mark every piece from the templates, saw and drill on your lines, sand every piece, and check each one on the measuring sheet.')
      : (kids ? 'An adult cuts and drills (the children mark, measure and hold the tape); the children sand every piece and fill in the measuring sheet.' : 'Cut and drill on the lines, sand every piece, and check each one on the measuring sheet.'))
      : 'Unpack, check every piece against the measuring sheet, and sand every face and edge: 120 grit, then 240.' };
    if (first.mins > 60) {  // a long cutting session is split into sittings an hour or less
      const n = Math.ceil(first.mins / 60);
      for (let i = 0; i < n; i++) sessions.push({ title: `Cut and drill, part ${i + 1} of ${n}`, mins: first.mins / n, steps: [], what: first.what });
    } else sessions.push(first);
    let cur = null;
    spec.steps.forEach((s, i) => {
      if (stepMin[i] > 55) {  // one long step: split it into sittings
        const n = Math.ceil(stepMin[i] / 50);
        for (let k = 0; k < n; k++) sessions.push({ title: `Step ${i + 1}, part ${k + 1} of ${n}`, mins: stepMin[i] / n, steps: [i + 1], what: `${s.title}: ${k ? 'finish the rest' : 'start with the first pieces'}.` });
        cur = null; return;
      }
      if (!cur || cur.mins + stepMin[i] > 50) { cur = { title: '', mins: 0, steps: [], what: '' }; sessions.push(cur); }
      cur.mins += r0(stepMin[i]); cur.steps.push(i + 1);
    });
    sessions.push({ title: 'Finish and test', mins: 40, steps: [], what: `Wax or oil it (two thin coats, an hour apart), then test it: lean on it, then load it with about ${spec.test.kg} kg. Write your name on it.` });
    sessions.forEach((x, i) => { x.n = i + 1; if (!x.title) x.title = x.steps.length > 1 ? `Steps ${x.steps[0]} to ${x.steps[x.steps.length - 1]}` : `Step ${x.steps[0]}`; if (!x.what) x.what = x.steps.map(k => spec.steps[k - 1].title).join('; ') + '.'; x.mins = up(x.mins, 5); });
    const checks = [
      'Every piece within 1 mm of its size on the measuring sheet.',
      'Every slot takes its piece snugly by hand: not loose, not forced (the fit rule).',
      'The standing lines stand straight: check with the try square before the glue sets.',
      'Diagonals across the frame are equal, so it is square.',
      'Nothing wobbles when you push the top sideways.',
      `It takes a ${spec.test.kg} kg load without creaking, bending or tipping.`,
    ];
    if (d.joints.some(j => j.motion)) checks.splice(4, 0, 'Doors and drawers open and close smoothly, without rubbing.');

    // ---- Step cards, words, measuring sheet, questions ----
    const lineOf = Object.fromEntries(spec.lines.map(l => [l.id, l]));
    const ASK = {
      standing: 'If one leg were shorter, what would happen? Stand it up and see.',
      sleeping: 'Push the top sideways. Now imagine this piece wasn\'t there: what would the standing lines do?',
      slanting: 'Measure the angle at each end of the slope. What do the two angles add up to?',
      curve: 'Rock it gently. Where does it come to rest, and why there?',
      moving: 'Open and close it. What turns or slides, and what stays still?',
      mesh: 'Push the mesh gently. Does it hold the frame up, or does the frame hold it? What gets through the holes, and what can\'t?',
    };
    const WORDS = {
      standing: ['standing line', 'load path'], sleeping: ['sleeping line', 'brace'], slanting: ['slanting line', 'angle', 'complementary angles'],
      curve: ['curve', 'radius'], moving: ['hinge', 'runner'], mesh: ['wire mesh', 'enclosure'], staple: ['staple'],
      screw: ['pilot hole', 'countersink'], nail: ['nail'], dowel: ['dowel'], glue: ['glue line'], housing: ['internal joint', 'fit rule'], mortise: ['mortise', 'fit rule'], bolt: ['bolt', 'washer'],
    };
    const GLOSS = {
      'standing line': 'an upright piece that carries the weight down to the ground', 'sleeping line': 'a flat piece that lies across and holds the standing lines together',
      'slanting line': 'a sloping piece, between standing and sleeping', 'load path': 'the way weight travels through the pieces to the floor', brace: 'a piece that stops a frame from leaning',
      angle: 'how far one line turns from another, in degrees', 'complementary angles': 'two angles that add up to 180° where a slope meets two legs', curve: 'many tiny slanting lines joined smoothly',
      radius: 'the distance from a curve to its centre', hinge: 'a joint that lets a piece swing', runner: 'a rail that lets a drawer slide', 'pilot hole': 'a small hole drilled first so a screw goes in straight without splitting the wood',
      countersink: 'a cone cut at the top of a hole so the screw head sits flush', nail: 'a pin hammered in to hold pieces together', dowel: 'a wooden peg glued into holes in both pieces',
      'glue line': 'the thin layer of glue between two pieces', 'internal joint': 'one piece gives up part of itself to let the other in', 'fit rule': 'a slot is exactly as big as what goes into it: no more, no less',
      mortise: 'a hole cut for another piece to fit into', bolt: 'a rod with a thread and a nut that clamps pieces together', washer: 'a flat ring that spreads the pressure of a nut',
      'external joint': 'pieces held together from outside, by screws, nails or bolts',
      'wire mesh': 'a net of thin steel wires, welded or twisted, that keeps animals in and out', enclosure: 'a space closed in on every side, with air and light passing through', staple: 'a U-shaped nail that holds a wire against wood',
    };
    const used = new Set();
    const cards = spec.steps.map((s, i) => {
      const kind = s.title.startsWith('Fit the moving') ? 'moving' : lineOf[s.ids[0]].kind;
      const js = stepJ[i];
      const words = [...new Set([...(WORDS[kind] || []), ...js.flatMap(j => WORDS[j.type] || [])])].slice(0, 4);
      words.forEach(w => used.add(w));
      const child = [], adultDo = [];
      if (js.some(j => j.type === 'screw')) { child.push('drive the screws'); adultDo.push(home ? 'drill the pilot holes' : 'start each screw'); }
      if (js.some(j => j.type === 'nail')) { child.push('tap in the nails'); adultDo.push('start each nail'); }
      if (js.some(j => ['housing', 'mortise', 'dowel', 'glue'].includes(j.type))) child.push('spread the glue and fit the pieces');
      if (js.some(j => j.type === 'hinge' || j.type === 'slide')) { child.push('hold the moving part square'); adultDo.push('line it up and start the screws'); }
      if (js.some(j => j.type === 'staple')) { child.push('hold the mesh tight against the frame, wearing gloves'); adultDo.push('hammer in the staples and bend the cut ends inward'); }
      if (!child.length) child.push('place the pieces');
      return {
        n: i + 1, title: s.title, pieces: s.ids.map(id => pieces.find(x => x.id === id).n), why: s.why, mins: up(stepMin[i], 5),
        child: kids ? `Children: ${child.join(', ')}.` : `You: ${[...adultDo, ...child].join(', ')}.`, adult: kids ? (adultDo.length ? `The adult: ${adultDo.join(', ')}.` : 'The adult: hold and help.') : '',
        words, ask: ASK[kind], askLabel: kids ? 'Ask' : 'Think about it', check: kind === 'mesh' ? 'Check the mesh is tight and no sharp wire sticks out.' : kind === 'standing' ? 'Check it stands straight with the try square.' : kind === 'moving' ? 'Check it opens and closes smoothly.' : 'Check nothing wobbles.',
      };
    });
    ['internal joint', 'external joint', 'fit rule', 'load path'].forEach(w => { if (w === 'external joint' ? d.joints.some(j => ['screw', 'nail', 'bolt'].includes(j.type)) : w !== 'internal joint' || d.joints.some(j => j.type === 'housing' || j.type === 'mortise')) used.add(w); });
    const words = [...used].filter(w => GLOSS[w]).map(w => ({ word: w, means: GLOSS[w] }));
    const worksheet = pieces.map(p => ({ n: p.n, name: p.name, should: p.size }));
    const questions = [
      'Which pieces carry the weight down to the floor? Trace the load path with your finger.',
      'Which joint was the hardest to make, and why?',
      'What would you change if you made it again?',
      `How much weight do you think it can hold? (The test says about ${spec.test.maxKg != null ? spec.test.maxKg : '?'} kg.)`,
    ];
    const ideas = ['Burn or paint your name on it.', 'Choose where it lives at home and measure the space first.', 'Draw your own design for the next make in the Simulator.'];

    // ---- The handover: the maker's work order and the family's checklist ----
    const L = OPTIONS.level[o.level];
    const packing = []
      .concat(o.level === 'print' ? [] : o.level === 'make' ? [{ item: `Planks cut to rough lengths, for ${cutN} pieces`, qty: '' }] : [{ item: `${cutN} labelled pieces${o.level === 'mark' ? ' of marked timber' : ''} (numbers 1 to ${cutN})`, qty: '' }])
      .concat(o.hardware ? hardware.map(h => ({ item: h.what, qty: h.qty })) : [])
      .concat(o.finish ? finish.filter(f => f.by === 'maker').map(f => ({ item: f.what, qty: f.qty })) : finish.filter(f => /glue/i.test(f.what) && f.by === 'maker').map(f => ({ item: f.what, qty: f.qty })))
      .concat(templates.filter(t => t.by === 'maker').map(t => ({ item: t.what, qty: t.qty })))
      .concat(o.tools === 'kit' ? tools.filter(t => t.by === 'maker').map(t => ({ item: t.what, qty: t.qty })) : [])
      .concat(o.tools !== 'own' ? safety.map(t => ({ item: t.what, qty: t.qty })) : [])
      .concat(o.learning === 'print' ? learningItems.filter(x => x.by === 'maker').map(x => ({ item: x.what, qty: x.qty })) : []);
    const acceptance = [
      o.level === 'print' ? 'The printed plan, templates and step cards are all there, and the 100 mm scale bar measures 100 mm.' : o.level === 'make' ? `The planks are all there, each a little longer than the pieces written on it, and the templates' 100 mm scale bar measures 100 mm.` : `There are ${cutN} pieces, numbered 1 to ${cutN}, and each matches the measuring sheet within 1 mm.`,
      'Every edge is smooth to the touch: no splinters.',
      o.hardware ? 'The hardware matches the list, with spares.' : 'You have the hardware on the list.',
      o.level === 'cut' ? 'A test fit: the first two pieces go together by hand.' : o.level === 'make' ? 'Every curve and angle has its full-size template.' : 'The marks are clear and every piece has its number.',
      'You can open the design in the app with the design code, and the course plays.',
    ];
    const handover = {
      level: L.n, levelText: L.d,
      makerDoes: prep.map(x => x.task),
      prepMinutes: prep.reduce((a, x) => a + x.min, 0),
      qc: ['Each piece within 1 mm of the cut list; ends square.', 'Holes in the right place, the right size and depth; pilot holes countersunk.', 'Every slot fits its piece snugly (the fit rule).', 'No splinters, no loose knots, no cracks; corners eased.', 'Every piece labelled with its number.', 'Hardware counted, with spares.'],
      packing, acceptance,
    };

    return {
      code: specCode(d0), options: o, title: spec.title, pieces,
      buy: { timber, hardware, finish, templates, tools, safety, learning: learningItems },
      process: { prep, sessions, checks, totalMinutes: sessions.reduce((a, x) => a + x.mins, 0) },
      learning: { cards, words, worksheet, questions, ideas },
      handover,
    };
  }

  const SECTIONS = [['timber', 'Timber'], ['hardware', 'Hardware'], ['finish', 'Glue, sanding and finish'], ['templates', 'Templates and labels'], ['tools', 'Tools'], ['safety', 'Safety'], ['learning', 'Spec, cards and build course']];
  function packText(k, sp, code) {
    const L = [`BUILD KIT PACK ${k.code}: ${k.title}`, `${k.handover.level}: ${k.handover.levelText}`, ''];
    L.push('EVERYTHING YOU NEED (who supplies it in brackets)');
    for (const [key, n] of SECTIONS) {
      if (!k.buy[key].length) continue;
      L.push(`${n}:`);
      for (const x of k.buy[key]) L.push(`- ${x.what}: ${x.qty}${x.for ? ` (for ${x.for})` : ''} [${x.by}]`);
    }
    L.push('', 'PIECES, NUMBERED IN BUILD ORDER');
    for (const p of k.pieces) L.push(`${p.n}. ${p.name}: ${p.material}, ${p.size}, step ${p.step}`);
    L.push('', `FOR THE EDUCATOR (about ${k.handover.prepMinutes} minutes of preparation)`);
    k.handover.makerDoes.forEach((t, i) => L.push(`${i + 1}. ${t}`));
    L.push('Quality checks:'); k.handover.qc.forEach(t => L.push(`- ${t}`));
    L.push('Packing list:'); k.handover.packing.forEach(t => L.push(`[ ] ${t.item}${t.qty ? ': ' + t.qty : ''}`));
    L.push('', `BUILD SESSIONS (about ${k.process.totalMinutes} minutes in all)`);
    k.process.sessions.forEach(s => L.push(`Session ${s.n}, ${s.title} (about ${s.mins} min): ${s.what}`));
    L.push('Checks:'); k.process.checks.forEach(t => L.push(`- ${t}`));
    L.push('', 'STEP CARDS');
    k.learning.cards.forEach(c => L.push(`${c.n}. ${c.title} (pieces ${c.pieces.join(', ')}, about ${c.mins} min). ${c.child}${c.adult ? ' ' + c.adult : ''} ${c.askLabel}: ${c.ask} ${c.check} Words: ${c.words.join(', ')}.`));
    L.push('', 'WORDS TO LEARN'); k.learning.words.forEach(w => L.push(`- ${w.word}: ${w.means}`));
    L.push('', 'WHEN IT ARRIVES, CHECK'); k.handover.acceptance.forEach(t => L.push(`[ ] ${t}`));
    if (sp) L.push('', sp);
    if (code) L.push('', 'DESIGN CODE (open it in the Learning by Making app: Simulator → Open a design code):', code);
    return L.join('\n');
  }

  // ---- Design codes: the design, compressed, as text that survives WhatsApp ----
  const b64u = bytes => { let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return (typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = t => { const s = (typeof atob === 'function' ? atob(t.replace(/-/g, '+').replace(/_/g, '/')) : Buffer.from(t.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('binary')); const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i); return out; };
  async function pipe(bytes, Stream, kind) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Stream(kind))).arrayBuffer()); }
  async function designCode(d) {
    const json = new TextEncoder().encode(JSON.stringify(d));
    if (typeof CompressionStream === 'function') return 'LBM1.' + b64u(await pipe(json, CompressionStream, 'deflate-raw'));
    return 'LBM0.' + b64u(json);
  }
  async function readDesignCode(text) {
    const m = String(text || '').match(/LBM([01])\.([A-Za-z0-9_-]+)/);
    if (!m) throw new Error('That isn\'t a design code. It starts with LBM1.');
    let bytes = unb64u(m[2]);
    if (m[1] === '1') { if (typeof DecompressionStream !== 'function') throw new Error('This browser can\'t open design codes.'); bytes = await pipe(bytes, DecompressionStream, 'deflate-raw'); }
    return S.load(JSON.parse(new TextDecoder().decode(bytes)));
  }

  const api = { OPTIONS, DEF, cleanOpts, makePack, packText, specCode, designCode, readDesignCode, SECTIONS };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.BuildPack = api;
})(typeof window !== 'undefined' ? window : this);
