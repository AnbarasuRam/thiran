/* The instruction book for a kit: a picture-by-picture PDF, like the book in a box of building bricks.

   Two books for every kit and size:
   - Assemble: the parts in the box, then one step per page, each with the pieces and screws it needs
     (screws drawn at actual size), a big picture with the new pieces outlined, and what to do.
   - Make: the same steps, plus a shopping list to buy everything locally, how to mark, saw and drill,
     and a dimensioned drawing of every piece to cut. Free to download: build it without buying a kit.

   Manual.plan(d, spec, pack, info) works out the book's content (no drawing).
   Manual.pdf(plan, images, measure) lays it out on A4 pages and returns the PDF's bytes (Uint8Array).
   images: { cover, finished, steps: [..], pieces: { id: .. } }, each { jpeg: Uint8Array, w, h } or absent.
   measure(text, size, bold) gives the width of text in points (Helvetica); without it, an estimate.
   Works in the browser (window.Manual) and in Node. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;

  // ---------------------------------------------------------------------------------------------
  // The content
  // ---------------------------------------------------------------------------------------------
  const up = (v, s) => Math.ceil(v / s - 1e-9) * s;
  function hardwareOf(j, byId) {
    const a = byId[j.a], b = byId[j.b];
    if (j.type === 'screw') return { key: `screw${j.size}`, name: `Screw, ${j.size} mm`, n: j.count, draw: { kind: 'screw', len: j.size } };
    if (j.type === 'nail') return { key: `nail${j.size}`, name: `Panel pin, ${j.size} mm`, n: j.count, draw: { kind: 'nail', len: j.size } };
    if (j.type === 'dowel') { const L = up(Math.max(30, j.size * 5), 5); return { key: `dowel${j.size}`, name: `Dowel, Ø${j.size} × ${L} mm`, n: j.count, draw: { kind: 'dowel', len: L, dia: j.size } }; }
    if (j.type === 'bolt') { const L = up(Math.min(a.T, a.W) + Math.min(b.T, b.W) + 15, 5); return { key: `bolt${j.size}`, name: `Bolt M${j.size} × ${L} mm, nut, 2 washers`, n: j.count, draw: { kind: 'bolt', len: L, dia: j.size } }; }
    if (j.type === 'hinge') return { key: `hinge${j.size}`, name: `Hinge, ${j.size} mm, with its screws`, n: j.count };
    if (j.type === 'slide') return { key: `slide${j.size}`, name: `Drawer runners, a pair`, n: 1 };
    if (j.type === 'staple') return { key: `staple${j.size}`, name: `Fencing staple, ${j.size} mm`, n: j.count, draw: { kind: 'staple', len: j.size } };
    if (j.type === 'glue' || j.type === 'housing' || j.type === 'mortise' || j.type === 'dowel') return { key: 'glue', name: 'Wood glue', n: 0 };
    return null;
  }
  const TIPS = {
    screw: 'Screws go in straight and their heads sit flush. Snug is enough: stop before the wood squeaks.',
    nail: 'Tap pins in straight with light blows; hold the pin with a strip of card, not your fingers.',
    glue: 'A thin line of glue on both faces. Clamp, then wipe off what squeezes out with a damp cloth.',
    dowel: 'Glue in the hole, not on the dowel. Tap it home with the mallet.',
    hinge: 'Fit one screw in each hinge first, check the lid opens and closes, then fit the rest.',
    staple: 'Wear gloves for the mesh. Pull it tight, then staple every 100 mm.',
    bolt: 'A washer under the head and under the nut. Tighten until snug, not crushing.',
  };

  // The spec's joint notes, one per joint, become one plain sentence per piece: the slots it goes into,
  // or what fixes it, with the piece numbers.
  function bookJoins(joins, nm) {
    const groups = [], said = new Set(), list = bs => bs.length > 1 ? bs.slice(0, -1).map(nm).join(', ') + ' and ' + nm(bs[bs.length - 1]) : nm(bs[0]);
    for (const j of joins) {
      const m = /^(.+?) → (.+?): (.*)$/.exec(j);
      if (!m) { groups.push({ k: groups.length + '|', bs: [], say: () => j }); continue; }
      const [, a, b, rest] = m;
      let k, say, x;
      if ((x = /has a slot ([\d.]+) mm wide and ([\d.]+) mm deep/.exec(rest))) {
        k = `slot|${a}|${x[1]}|${x[2]}`; const [w, dp] = [x[1], x[2]];
        say = bs => `Glue ${nm(a)} into the slot${bs.length > 1 ? 's' : ''} in ${list(bs)}. ${bs.length > 1 ? 'Each slot is' : 'The slot is'} ${w} mm wide and ${dp} mm deep: a snug fit, not forced.`;
      } else if ((x = /has a round hole Ø([\d.]+) mm, ([\d.]+) mm deep/.exec(rest))) {
        k = `hole|${a}|${x[1]}|${x[2]}`; const [dia, dp] = [x[1], x[2]];
        say = bs => `Glue ${nm(a)} into the round hole${bs.length > 1 ? 's' : ''} in ${list(bs)} (Ø${dia} mm, ${dp} mm deep).`;
      } else if ((x = /^(\d+) ([a-z ]+?)(,[^.]*)?\.\s*(.*)$/i.exec(rest))) {
        k = `fix|${a}|${x[1]}|${x[2]}|${x[3] || ''}|${x[4]}`; const [n, what, det, after] = [x[1], x[2], x[3] || '', x[4]];
        say = bs => `Fix ${nm(a)} to ${list(bs)}: ${n} ${what}${det}${bs.length > 1 ? ', at each' : ''}.${said.has(after) ? '' : (said.add(after), ' ' + after)}`.trim();
      } else { k = groups.length + '|'; say = () => `${nm(a)} to ${nm(b)}: ${rest}`; }
      const g = groups.find(q => q.k === k);
      if (g) g.bs.push(b); else groups.push({ k, bs: [b], say });
    }
    return groups.map(g => g.say(g.bs).replace(/: the fit rule[^.]*\./g, '.'));
  }

  // The curved pieces, one full-size template per shape: pieces that are the same curve share it.
  function curvesOf(d, pack) {
    const out = [];
    for (const t of pack.buy.templates.filter(t => t.curve)) {
      const p = d.pieces.find(q => q.name === t.curve.name); if (!p) continue;
      const ops = p.ops.filter(o => o.type === 'hole' || o.type === 'notch')
        .filter((o, i, a) => a.findIndex(q => JSON.stringify(q) === JSON.stringify(o)) === i);
      const key = [p.L, p.rise, p.W, p.T, p.material, JSON.stringify(ops)].join('|');
      const g = out.find(c => c.key === key);
      if (g) { g.names.push(p.name); g.qty++; g.name = g.names.join(' and '); continue; }
      out.push(Object.assign({}, t.curve, { key, names: [p.name], qty: 1, sign: p.rise < 0 ? -1 : 1, T: p.T, material: p.material, ops }));
    }
    return out;
  }

  function plan(d, spec, pack, info) {
    info = info || {};
    const make = info.build === 'make';
    const byId = Object.fromEntries(d.pieces.map(p => [p.id, p]));
    const num = Object.fromEntries(pack.pieces.map(p => [p.id, p.n]));
    // Each step: its new pieces, and the hardware for the joints it makes.
    const placed = new Set(), done = new Set();
    const steps = spec.steps.map((s, i) => {
      s.ids.forEach(id => placed.add(id));
      const js = d.joints.filter(j => !done.has(j.id) && placed.has(j.a) && placed.has(j.b));
      js.forEach(j => done.add(j.id));
      const hw = {};
      for (const j of js) { const h = hardwareOf(j, byId); if (!h) continue; (hw[h.key] = hw[h.key] || Object.assign({}, h, { n: 0 })).n += h.n; }
      const tips = [...new Set(js.map(j => (j.type === 'housing' || j.type === 'mortise') ? 'glue' : j.type))].map(t => TIPS[t]).filter(Boolean);
      const pieces = s.ids.map(id => ({ id, n: num[id], name: byId[id].name, size: pack.pieces.find(p => p.id === id).size }));
      const nm = name => { const q = d.pieces.find(p => p.name === name); return q ? `${name} (${num[q.id]})` : name; };
      const take = `Find piece${pieces.length > 1 ? 's' : ''} ${pieces.map(p => p.n).join(', ')} and place ${pieces.length > 1 ? 'them' : 'it'} as in the picture.`;
      return { n: i + 1, title: s.title.replace(/\s*\(.*\)\s*$/, ''), pieces, hardware: Object.values(hw), todo: [take].concat(s.joins.length ? bookJoins(s.joins, nm) : ['Hold it in place, as in the picture: the next step fixes it.']), why: s.why, tips };
    });
    const allHw = {};
    for (const s of steps) for (const h of s.hardware) (allHw[h.key] = allHw[h.key] || Object.assign({}, h, { n: 0 })).n += h.n;
    const shop = info.shop || pack;
    return {
      title: info.kitName || spec.title, size: info.sizeLabel || '', fits: info.fits || '', build: make ? 'make' : 'assemble',
      color: info.color || '#ff6b4a', hours: info.hours || Math.max(1, Math.round(pack.process.totalMinutes / 30) / 2), level: info.level || '',
      dims: `${spec.size[0]} × ${spec.size[2]} × ${spec.size[1]} mm (wide × deep × high)`, code: pack.code, url: info.url || '',
      pieces: pack.pieces.map(p => ({ id: p.id, n: p.n, name: p.name, size: p.size, material: p.material })),
      hardware: Object.values(allHw).filter(h => h.key !== 'glue').map(h => Object.assign(h, { spare: Math.ceil(h.n * 0.1) })),
      glue: !!allHw.glue,
      tools: (make ? shop.buy.tools : pack.buy.tools).map(t => ({ what: t.what.replace(/\s*\(or a jigsaw\)/, '').replace(/ or jigsaw/, ''), adult: /adult/.test(t.for || '') || /saw|drill|chisel|steamer/i.test(t.what) })),
      safety: spec.safety,
      finishing: pack.buy.finish.map(f => f.what),
      shop: make ? {
        timber: shop.buy.timber.map(t => ({ what: t.what, qty: t.qty, for: t.for })),
        hardware: shop.buy.hardware.map(h => ({ what: h.what, qty: h.qty })),
        finish: shop.buy.finish.map(f => ({ what: f.what, qty: f.qty })),
        safety: shop.buy.safety.map(f => ({ what: f.what, qty: f.qty })),
      } : null,
      cut: make ? spec.cut.map(c => ({ qty: c.qty, names: c.names, size: c.size, material: c.material, work: c.work, piece: d.pieces.find(p => p.name === c.names[0]) })) : null,
      curves: make ? curvesOf(d, shop) : [],
      slopes: make ? spec.slopes : [],
      steps, test: spec.test, finish: spec.finish,
    };
  }

  // ---------------------------------------------------------------------------------------------
  // A small PDF writer: A4 pages, Helvetica, lines, boxes, circles, JPEG pictures
  // ---------------------------------------------------------------------------------------------
  const PW = 595.28, PH = 841.89, MM = 72 / 25.4;
  const WIN = { '×': 0xD7, '°': 0xB0, 'Ø': 0xD8, 'ø': 0xF8, '–': 0x96, '—': 0x97, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '…': 0x85, '½': 0xBD, '·': 0xB7, '²': 0xB2 };
  // Text as Helvetica can show it (WinAnsi): arrows become ->, anything else it lacks is dropped.
  function clean(s) {
    return String(s).replace(/→/g, '->').replace(/≈/g, '~').replace(/[✓✔]/g, 'OK').replace(/[^\x20-\x7e\xa0-\xff×°Øø–—‘’“”•…½·²]/gu, '').replace(/\s+/g, ' ').trim();
  }
  const bytesOf = s => { let o = ''; for (const ch of s) { const c = ch.charCodeAt(0); o += WIN[ch] ? String.fromCharCode(WIN[ch]) : c < 256 ? ch : '?'; } return o; };
  const esc = s => bytesOf(s).replace(/[\\()]/g, m => '\\' + m);
  const hex = c => { const m = /^#?([0-9a-f]{6})$/i.exec(c || '') || [0, '000000']; const n = parseInt(m[1], 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  const mix = (c, k) => hex(c).map(v => v + (1 - v) * k);
  const f3 = n => (Math.round(n * 1000) / 1000).toString();
  const rgbOp = (c, stroke) => (Array.isArray(c) ? c : hex(c)).map(f3).join(' ') + (stroke ? ' RG' : ' rg');

  function Doc(measure) {
    const pages = [], imgs = [];
    let pg = null;
    const width = (s, size, bold) => measure ? measure(clean(s), size, !!bold) : clean(s).length * size * (bold ? 0.56 : 0.5);
    const api = {
      W: PW, H: PH, pages, width,
      page() { pg = { ops: [], im: [] }; pages.push(pg); return pg; },
      get cur() { return pg; },
      text(x, y, s, size, o) {
        o = o || {}; s = clean(s); if (!s) return;
        // rot: degrees clockwise on the page (90 reads downwards).
        const a = (o.rot || 0) * Math.PI / 180, cs = Math.cos(a), sn = Math.sin(a);
        const k = o.align === 'center' ? 0.5 : o.align === 'right' ? 1 : 0, w = k ? width(s, size, o.bold) * k : 0;
        const xx = x - cs * w, yy = y - sn * w;
        pg.ops.push(`BT /${o.bold ? 'F2' : 'F1'} ${f3(size)} Tf ${rgbOp(o.color || '#1d1b24')} ${f3(cs)} ${f3(-sn)} ${f3(sn)} ${f3(cs)} ${f3(xx)} ${f3(PH - yy)} Tm (${esc(s)}) Tj ET`);
      },
      wrap(s, size, bold, maxW) {
        const words = clean(s).split(' '), lines = []; let line = '';
        for (const w of words) { const t = line ? line + ' ' + w : w; if (line && width(t, size, bold) > maxW) { lines.push(line); line = w; } else line = t; }
        if (line) lines.push(line);
        return lines;
      },
      rect(x, y, w, h, o) {
        o = o || {}; const r = o.r || 0, Y = PH - y - h, k = 0.5523 * r;
        let path;
        if (!r) path = `${f3(x)} ${f3(Y)} ${f3(w)} ${f3(h)} re`;
        else path = [`${f3(x + r)} ${f3(Y)} m`, `${f3(x + w - r)} ${f3(Y)} l`, `${f3(x + w - r + k)} ${f3(Y)} ${f3(x + w)} ${f3(Y + r - k)} ${f3(x + w)} ${f3(Y + r)} c`,
          `${f3(x + w)} ${f3(Y + h - r)} l`, `${f3(x + w)} ${f3(Y + h - r + k)} ${f3(x + w - r + k)} ${f3(Y + h)} ${f3(x + w - r)} ${f3(Y + h)} c`,
          `${f3(x + r)} ${f3(Y + h)} l`, `${f3(x + r - k)} ${f3(Y + h)} ${f3(x)} ${f3(Y + h - r + k)} ${f3(x)} ${f3(Y + h - r)} c`,
          `${f3(x)} ${f3(Y + r)} l`, `${f3(x)} ${f3(Y + r - k)} ${f3(x + r - k)} ${f3(Y)} ${f3(x + r)} ${f3(Y)} c`, 'h'].join(' ');
        api.paint(path, o);
      },
      circle(cx, cy, r, o) {
        const Y = PH - cy, k = 0.5523 * r;
        api.paint([`${f3(cx + r)} ${f3(Y)} m`, `${f3(cx + r)} ${f3(Y + k)} ${f3(cx + k)} ${f3(Y + r)} ${f3(cx)} ${f3(Y + r)} c`, `${f3(cx - k)} ${f3(Y + r)} ${f3(cx - r)} ${f3(Y + k)} ${f3(cx - r)} ${f3(Y)} c`,
          `${f3(cx - r)} ${f3(Y - k)} ${f3(cx - k)} ${f3(Y - r)} ${f3(cx)} ${f3(Y - r)} c`, `${f3(cx + k)} ${f3(Y - r)} ${f3(cx + r)} ${f3(Y - k)} ${f3(cx + r)} ${f3(Y)} c`, 'h'].join(' '), o);
      },
      line(pts, o) { o = Object.assign({ stroke: '#1d1b24' }, o || {}); api.paint(pts.map((p, i) => `${f3(p[0])} ${f3(PH - p[1])} ${i ? 'l' : 'm'}`).join(' ') + (o.close ? ' h' : ''), o); },
      curve(p0, c, p1, o) { o = Object.assign({ stroke: '#1d1b24' }, o || {}); api.paint(`${f3(p0[0])} ${f3(PH - p0[1])} m ${f3(c[0])} ${f3(PH - c[1])} ${f3(c[0])} ${f3(PH - c[1])} ${f3(p1[0])} ${f3(PH - p1[1])} c`, o); },
      clip(x, y, w, h) { pg.ops.push(`q ${f3(x)} ${f3(PH - y - h)} ${f3(w)} ${f3(h)} re W n`); },
      unclip() { pg.ops.push('Q'); },
      paint(path, o) {
        o = o || {}; const ops = ['q'];
        if (o.fill) ops.push(rgbOp(o.fill));
        if (o.stroke) ops.push(rgbOp(o.stroke, true), `${f3(o.lw || 0.8)} w`);
        if (o.dash) ops.push(`[${o.dash.join(' ')}] 0 d`);
        ops.push(path, o.fill && o.stroke ? 'B' : o.fill ? 'f' : 'S', 'Q');
        pg.ops.push(ops.join(' '));
      },
      image(img, x, y, w, h) {
        if (!img || !img.jpeg) return;
        let i = imgs.indexOf(img); if (i < 0) { imgs.push(img); i = imgs.length - 1; }
        if (!pg.im.includes(i)) pg.im.push(i);
        pg.ops.push(`q ${f3(w)} 0 0 ${f3(h)} ${f3(x)} ${f3(PH - y - h)} cm /Im${i} Do Q`);
      },
      bytes(title) {
        let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'; const offs = [];
        const obj = (n, body) => { offs[n] = out.length; out += `${n} 0 obj\n${body}\nendobj\n`; };
        const nImg = imgs.length, first = 5 + nImg;
        obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
        obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${first + i * 2} 0 R`).join(' ')}] >>`);
        obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
        obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
        imgs.forEach((im, i) => {
          let bin = ''; for (let k = 0; k < im.jpeg.length; k += 8192) bin += String.fromCharCode.apply(null, im.jpeg.subarray(k, k + 8192));
          offs[5 + i] = out.length;
          out += `${5 + i} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.jpeg.length} >>\nstream\n${bin}\nendstream\nendobj\n`;
        });
        pages.forEach((p, i) => {
          const n = first + i * 2, content = p.ops.join('\n');
          obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${p.im.map(k => `/Im${k} ${5 + k} 0 R`).join(' ')} >> >> /Contents ${n + 1} 0 R >>`);
          obj(n + 1, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
        });
        const info = first + pages.length * 2;
        obj(info, `<< /Title (${esc(title || 'Instruction book')}) /Producer (Learning by Making) >>`);
        const xref = out.length;
        out += `xref\n0 ${info + 1}\n0000000000 65535 f \n`;
        for (let n = 1; n <= info; n++) out += String(offs[n]).padStart(10, '0') + ' 00000 n \n';
        out += `trailer\n<< /Size ${info + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
        const b = new Uint8Array(out.length); for (let k = 0; k < out.length; k++) b[k] = out.charCodeAt(k) & 255;
        return b;
      },
    };
    return api;
  }

  // ---------------------------------------------------------------------------------------------
  // The layout
  // ---------------------------------------------------------------------------------------------
  const INK = '#1d1b24', MUTE = '#6b6675', LINE = '#dcd6cc', M0 = 40;

  // Screws, pins and dowels drawn at actual size (1 mm on the page is 1 mm of screw).
  function drawHardware(doc, h, x, y) {
    const k = h.draw; if (!k) return 0;
    const L = k.len * MM, c = '#5b6470';
    if (k.kind === 'screw') {
      const hd = 3.6 * MM, sh = 1.8 * MM;
      doc.line([[x, y - hd], [x + 1.2 * MM, y - sh / 2], [x + 1.2 * MM, y + sh / 2], [x, y + hd]], { fill: c, stroke: c, lw: 0.5, close: true });
      doc.rect(x + 1.2 * MM, y - sh / 2, L - 3 * MM, sh, { fill: c });
      doc.line([[x + L - 1.8 * MM, y - sh / 2], [x + L, y], [x + L - 1.8 * MM, y + sh / 2]], { fill: c, close: true });
      for (let t = x + 4 * MM; t < x + L - 2 * MM; t += 1.6 * MM) doc.line([[t, y - sh / 2 - 0.6], [t + 0.8 * MM, y + sh / 2 + 0.6]], { stroke: '#fff', lw: 0.4 });
      return L;
    }
    if (k.kind === 'nail' || k.kind === 'staple') {
      doc.rect(x, y - 1.4 * MM, 0.6 * MM, 2.8 * MM, { fill: c }); doc.rect(x + 0.6 * MM, y - 0.5 * MM, L - 1.5 * MM, 1 * MM, { fill: c });
      doc.line([[x + L - 0.9 * MM, y - 0.5 * MM], [x + L, y], [x + L - 0.9 * MM, y + 0.5 * MM]], { fill: c, close: true });
      return L;
    }
    const dia = (k.dia || 8) * MM;
    doc.rect(x, y - dia / 2, L, dia, { fill: k.kind === 'dowel' ? '#d9b27c' : c, r: k.kind === 'dowel' ? dia / 3 : 0 });
    return L;
  }

  function pdf(P, images, measure) {
    images = images || {};
    const doc = Doc(measure), make = P.build === 'make', C = P.color, tint = mix(C, 0.86), CW = PW - 2 * M0;
    const book = make ? 'Make it yourself' : 'Assemble';
    let y = 0;
    const header = () => {
      doc.rect(0, 0, PW, 6, { fill: C });
      doc.text(M0, 26, `${P.title}${P.size ? ', ' + P.size.toLowerCase() : ''}`, 9, { bold: true, color: MUTE });
      doc.text(PW - M0, 26, `${book} book`, 9, { color: MUTE, align: 'right' });
      y = 48;
    };
    const newPage = () => { doc.page(); header(); };
    const room = h => { if (y + h > PH - 50) { newPage(); return true; } return false; };
    const h1 = (s, sub) => { room(60); doc.text(M0, y + 22, s, 24, { bold: true }); y += 34; if (sub) { for (const l of doc.wrap(sub, 11, false, CW)) { doc.text(M0, y + 4, l, 11, { color: MUTE }); y += 15; } } y += 8; };
    const h2 = s => { room(40); doc.text(M0, y + 14, s, 14, { bold: true, color: C }); y += 24; };
    const para = (s, o) => {
      o = o || {}; const size = o.size || 10.5, x = M0 + (o.indent || 0), w = CW - (o.indent || 0), lh = size * 1.38;
      const lines = doc.wrap(s, size, o.bold, w - (o.bullet ? 12 : 0));
      room(lines.length * lh + 2);
      if (o.bullet) { if (o.bullet === '•') doc.circle(x + 3, y + size * 0.55, 1.8, { fill: o.bulletColor || C }); else doc.text(x, y + size, o.bullet, size, { bold: true, color: o.bulletColor || C }); }
      lines.forEach((l, i) => doc.text(x + (o.bullet ? 14 : 0), y + size + i * lh, l, size, { bold: o.bold, color: o.color || INK }));
      y += lines.length * lh + (o.after != null ? o.after : 4);
    };
    const table = (rows, cols) => {   // rows: [[a, b, c]], cols: widths (fractions)
      for (const r of rows) {
        const cells = r.map((t, i) => doc.wrap(t || '', 9.5, i === 0, CW * cols[i] - 8));
        const h = Math.max(...cells.map(c => c.length)) * 12.5 + 8;
        room(h);
        let x = M0; cells.forEach((c, i) => { c.forEach((l, k) => doc.text(x, y + 13 + k * 12.5, l, 9.5, { bold: i === 0, color: i ? INK : INK })); x += CW * cols[i]; });
        doc.line([[M0, y + h], [M0 + CW, y + h]], { stroke: LINE, lw: 0.5 });
        y += h;
      }
      y += 8;
    };
    const fitImg = (img, x, yy, w, h) => {
      if (!img) { doc.rect(x, yy, w, h, { fill: tint, r: 10 }); return; }
      const s = Math.min(w / img.w, h / img.h), iw = img.w * s, ih = img.h * s;
      doc.image(img, x + (w - iw) / 2, yy + (h - ih) / 2, iw, ih);
    };
    const badge = (x, yy, n, r) => { doc.circle(x, yy, r, { fill: C }); doc.text(x, yy + r * 0.38, String(n), r * 1.05, { bold: true, color: '#ffffff', align: 'center' }); };

    // ---- Cover ----
    doc.page();
    doc.rect(0, 0, PW, 250, { fill: C });
    doc.text(M0, 70, 'LEARNING BY MAKING', 11, { bold: true, color: '#ffffff' });
    doc.text(M0, 120, P.title, 40, { bold: true, color: '#ffffff' });
    if (P.size) doc.text(M0, 152, `${P.size}${P.fits ? ': ' + P.fits : ''}`, 16, { color: '#ffffff' });
    doc.rect(M0, 178, doc.width(`${book} book`, 14, true) + 28, 30, { fill: '#ffffff', r: 15 });
    doc.text(M0 + 14, 198, `${book} book`, 14, { bold: true, color: C });
    fitImg(images.cover, M0, 270, CW, 400);
    y = 690;
    const facts = [P.dims, `${P.pieces.length} pieces · ${P.steps.length} steps · about ${P.hours} hours`, make ? 'Hand tools only. With children, an adult saws, chisels and drills.' : 'No power tools. Every piece comes cut, drilled and numbered.'];
    facts.forEach((f, i) => doc.text(M0, y + i * 18, f, i ? 11 : 12, { bold: !i, color: i ? MUTE : INK }));
    doc.text(M0, PH - 40, make ? 'Free to download and build. Buy everything locally with the shopping list inside, or order the Make kit from us.' : 'Stuck? Ask us any time: a creator, a maker or an educator will help.', 9, { color: MUTE });

    // ---- Before you start ----
    newPage();
    h1('Before you start', make ? 'This book takes you from planks to a finished piece: buy, mark, cut, drill, build, test and finish. Read each step to the end before you start it.' : 'Everything is cut and drilled for you. Follow the steps in order, one page at a time.');
    h2('How to read this book');
    const lg = y;
    doc.rect(M0, lg, 70, 44, { fill: tint, r: 8 }); doc.rect(M0 + 18, lg + 12, 34, 20, { stroke: '#c25e00', lw: 2.2, r: 2 });
    doc.text(M0 + 84, lg + 16, 'New pieces in each step are outlined in orange.', 10.5, { bold: true });
    doc.text(M0 + 84, lg + 32, 'The pieces you already fitted are plain.', 10, { color: MUTE });
    badge(M0 + 22, lg + 74, 3, 13);
    doc.text(M0 + 84, lg + 70, 'Every piece has a number. Find it on the parts page.', 10.5, { bold: true });
    doc.text(M0 + 84, lg + 86, 'Screws and pins are drawn at actual size: lay yours on top to check.', 10, { color: MUTE });
    y = lg + 108;
    h2('Stay safe');
    for (const s of P.safety) para(s, { bullet: '•' });
    para('Children never use saws, chisels or power tools. They measure, mark, sand, fit and screw; an adult does the cutting and drilling.', { bullet: '•', bold: true });
    h2('Get ready');
    const ready = make
      ? ['Clear a table at a good height, with a cloth or cardboard on it.', 'Buy everything on the shopping list (next pages), or open your Make kit.', 'Mark, cut and drill the pieces: one drawing per piece in this book.', 'Write each piece\'s number on it in pencil as soon as it is cut.']
      : ['Clear a table, with a cloth or cardboard on it.', 'Lay out every piece by its number and tick it off the parts page.', 'Count the screws: there are a few spares.', 'Sand every face and edge: 120 grit, then 240, along the grain.'];
    ready.forEach((s, i) => para(s, { bullet: `${i + 1}.` }));

    // ---- Parts ----
    newPage();
    h1(make ? 'The pieces you will make' : 'What\'s in the box', make ? 'Cut each piece to its drawing, then number it. Check every piece against this page.' : 'Check every piece against this page before you start.');
    const cols = 3, gap = 12, cw = (CW - gap * (cols - 1)) / cols, ch = 132;
    P.pieces.forEach((p, i) => {
      if (i % cols === 0) { if (i) y += ch + gap; if (room(ch)) {} }
      const x = M0 + (i % cols) * (cw + gap);
      doc.rect(x, y, cw, ch, { stroke: LINE, r: 10, lw: 0.8 });
      fitImg(images.pieces && images.pieces[p.id], x + 6, y + 6, cw - 12, 76);
      badge(x + 18, y + 18, p.n, 11);
      doc.text(x + 10, y + 98, doc.wrap(p.name, 10, true, cw - 20)[0], 10, { bold: true });
      doc.text(x + 10, y + 112, p.size, 9, { color: MUTE });
      doc.text(x + 10, y + 124, doc.wrap(String(p.material).replace(/\s*\(.*\)/, ''), 8.5, false, cw - 20)[0], 8.5, { color: MUTE });
    });
    y += ch + 20;
    if (P.hardware.length || P.glue) {
      h2(make ? 'Screws and hardware' : 'In the bag');
      for (const h of P.hardware) {
        room(28);
        doc.text(M0, y + 12, `${h.n + h.spare}×`, 14, { bold: true, color: C });
        doc.text(M0 + 44, y + 12, h.name + (h.spare ? `  (${h.n} + ${h.spare} spare)` : ''), 10.5);
        if (h.draw) { const w = drawHardware(doc, h, M0 + 300, y + 8); doc.text(M0 + 300 + w + 8, y + 11, 'actual size', 8, { color: MUTE }); }
        y += 28;
      }
      if (P.glue) para('Wood glue (PVA), sandpaper, a sanding block, beeswax and cloths.', { color: MUTE });
    }
    h2('Tools');
    for (const t of P.tools) para(t.what + (t.adult ? ' (adult only)' : ''), { bullet: '•', bulletColor: t.adult ? '#e0453a' : C });

    // ---- Make: shopping, how to mark and cut, a drawing of each piece ----
    if (make && P.shop) {
      newPage();
      h1('Buy it locally', 'Take this list to a timber depot or saw mill and a hardware shop. Ask for planed, dry timber (no loose knots, no cracks). The lengths include about 10% extra for squaring the ends and the odd knot.');
      h2('Timber');
      table(P.shop.timber.map(t => [t.what, t.qty, t.for]), [0.3, 0.33, 0.37]);
      if (P.shop.hardware.length) { h2('Hardware'); table(P.shop.hardware.map(t => [t.what, t.qty]), [0.7, 0.3]); }
      h2('Glue, sanding and finish'); table(P.shop.finish.map(t => [t.what, t.qty]), [0.7, 0.3]);
      h2('Safety'); table(P.shop.safety.map(t => [t.what, t.qty]), [0.7, 0.3]);
      para('Rather not shop? Order the Make kit: we send the planks cut to rough lengths, the hardware and the finish.', { color: MUTE, size: 9.5 });

      newPage();
      h1('Mark, cut and drill', 'Seven skills make every piece in this book. Practise each one on an offcut first.');
      const SK = [
        ['Measure twice', 'Hook the tape on the end of the plank and mark the length with a small V, its point on the mark. Measure again before you cut.'],
        ['Square it across', 'Hold the try square tight against a straight edge and draw the line through the V. Carry the line round all four faces so the saw can follow it.'],
        ['Cross the waste', 'Draw an X on the side you will throw away. You always saw on the waste side of the line, so the piece keeps its length.'],
        ['Saw to the line', 'Clamp the plank. Start with two or three short back strokes at a low angle, then use long, easy strokes and let the saw do the work. A mitre box keeps the cut square.'],
        ['Cut a slot', 'Saw down both sides of the slot to the depth line, make a few cuts in between, then chisel the waste out from both faces, flat side down. Test it: snug, not forced.'],
        ['Drill true', 'Mark the centre with a nail. Wrap tape round the bit at the depth. Drill straight, checking from two sides. For screws, drill a 3 mm pilot hole and a countersink so the head sits flush.'],
        ['Sand and number', 'Smooth every saw cut with 80 grit, then 120. Round each corner a little. Write the piece number on a face that will not show.'],
      ];
      SK.forEach(([a, b], i) => { room(56); badge(M0 + 13, y + 12, i + 1, 13); doc.text(M0 + 36, y + 16, a, 12.5, { bold: true }); y += 22; para(b, { indent: 36, after: 10 }); });
      para('With children: they measure, mark, cross the waste, sand and number. An adult saws, chisels and drills.', { bold: true, color: C });

      newPage();
      h1('Cut the pieces', 'Every piece, with its sizes in millimetres. The top drawing is the face, the one under it the edge. Mark everything before you cut anything.');
      for (const c of P.cut) {
        const p = c.piece, work = c.work.length ? c.work : ['Cut to length, ends square.'];
        const lines = work.reduce((n, w) => n + doc.wrap(w, 9.5, false, CW - 20).length, 0);
        const sc = p ? Math.min((CW - 110) / p.L, 110 / (p.W + p.T), 2.2) : 1, drawH = p ? 16 + Math.max(4, p.W * sc) + 22 + Math.max(4, p.T * sc) + 24 : 40, boxH = 34 + drawH + lines * 13 + 14;
        room(boxH + 10);
        doc.rect(M0, y, CW, boxH, { stroke: LINE, r: 10 });
        doc.text(M0 + 12, y + 20, `${c.qty > 1 ? c.qty + '× ' : ''}${c.names.join(', ')}`, 11.5, { bold: true });
        doc.text(M0 + CW - 12, y + 20, `${c.size} · ${c.material}`, 9.5, { color: MUTE, align: 'right' });
        if (p) drawPiece(doc, p, M0 + 40, y + 34, CW - 110, drawH, C);
        let yy = y + 34 + drawH + 6;
        for (const w of work) for (const l of doc.wrap(w, 9.5, false, CW - 20)) { doc.text(M0 + 12, yy + 9, l, 9.5); yy += 13; }
        y += boxH + 10;
      }
      if (P.curves.length || P.slopes.length) {
        h2('Curves and angles');
        for (const cv of P.curves) {
          room(150);
          para(`${cv.name}: a curve ${cv.L} mm long that rises ${cv.rise} mm in the middle (a ${cv.R} mm radius). Its full-size template is at the end of this book: print those pages at 100% (Actual size), tape them together and glue the template onto the board. Or draw it yourself: mark both ends and the middle point, bend a thin, straight batten through the three marks and draw along it.`);
          const w = CW - 60, s = w / cv.L, x0 = M0 + 30, base = y + 70;
          doc.line([[x0, base], [x0 + w, base]], { stroke: MUTE, dash: [3, 3] });
          doc.curve([x0, base], [x0 + w / 2, base - cv.rise * s * 4 / 3], [x0 + w, base], { stroke: C, lw: 2 });
          doc.line([[x0 + w / 2, base], [x0 + w / 2, base - cv.rise * s]], { stroke: MUTE, lw: 0.6 });
          doc.text(x0 + w / 2 + 6, base - cv.rise * s / 2 + 4, `${cv.rise} mm`, 9, { color: MUTE });
          doc.text(x0 + w / 2, base + 16, `${cv.L} mm`, 9, { color: MUTE, align: 'center' });
          y = base + 30;
        }
        for (const s of P.slopes) para(`${s.piece}: angled at ${s.deg}°. Set a sliding bevel to the angle and mark it on ${s.legs.join(' and ')}.`, { bullet: '•' });
      }
    }

    // ---- The build, one step per page ----
    for (const s of P.steps) {
      newPage();
      badge(M0 + 26, y + 26, s.n, 26);
      doc.text(M0 + 66, y + 20, `Step ${s.n} of ${P.steps.length}`, 11, { bold: true, color: C });
      const tl = doc.wrap(s.title, 15, true, CW - 70).slice(0, 2);
      tl.forEach((l, i) => doc.text(M0 + 66, y + 38 + i * 18, l, 15, { bold: true }));
      y += Math.max(64, 30 + tl.length * 18) + 4;
      // What you need for this step.
      const chips = s.pieces.map(p => `${p.n}  ${p.name}`);
      const hw = s.hardware.filter(h => h.n || h.key === 'glue');
      const needH = 30 + Math.ceil(chips.length / 3) * 22 + hw.length * 22;
      doc.rect(M0, y, CW, needH, { fill: tint, r: 12 });
      doc.text(M0 + 14, y + 18, 'You need', 10, { bold: true, color: C });
      let cy = y + 28;
      chips.forEach((c, i) => {
        const x = M0 + 14 + (i % 3) * ((CW - 28) / 3);
        if (i && i % 3 === 0) cy += 22;
        const p = s.pieces[i];
        badge(x + 8, cy + 8, p.n, 8);
        doc.text(x + 22, cy + 12, p.name, 9.5);
      });
      cy += 24;
      for (const h of hw) {
        if (h.key === 'glue') { doc.text(M0 + 14, cy + 12, 'Wood glue', 10, { bold: true }); cy += 22; continue; }
        doc.text(M0 + 14, cy + 12, `${h.n}×`, 12, { bold: true, color: C });
        doc.text(M0 + 48, cy + 12, h.name, 10);
        if (h.draw) drawHardware(doc, h, M0 + 260, cy + 8);
        cy += 22;
      }
      y += needH + 10;
      const textH = s.todo.reduce((a, t) => a + doc.wrap(t, 10.5, false, CW - 14).length * 14.5 + 4, 0)
        + s.tips.reduce((a, t) => a + doc.wrap(t, 9.5, false, CW - 14).length * 13.1 + 4, 0) + (s.why ? doc.wrap('Why it works: ' + s.why, 9.5, false, CW).length * 13.1 + 8 : 0);
      const ph = Math.max(190, Math.min(340, PH - 52 - y - 12 - textH));
      fitImg(images.steps && images.steps[s.n - 1], M0, y, CW, ph);
      y += ph + 12;
      s.todo.forEach((t, i) => para(t, { bullet: `${i + 1}.`, size: 10.5 }));
      if (s.tips.length) { y += 2; for (const t of s.tips) para(t, { bullet: '•', color: MUTE, size: 9.5 }); }
      if (s.why) { y += 2; para(`Why it works: ${s.why}`, { size: 9.5, color: MUTE }); }
    }

    // ---- Test and finish ----
    newPage();
    h1('Test it, then finish it', 'You built it. Now make sure it is strong, and make it beautiful.');
    fitImg(images.finished || images.cover, M0, y, CW, 300); y += 314;
    h2('Test it');
    para(`Rock it gently with both hands: nothing should move or creak. Then load it with about ${P.test.kg} kg (a bag of rice or a few big books).`, { bullet: '1.' });
    para(P.test.headline, { bullet: '2.' });
    para('Something moves? Find the joint, tighten its screws or add a little glue, and test again.', { bullet: '3.' });
    h2('Finish it');
    para('Sand it all once more with 240 grit, along the grain, and wipe off the dust.', { bullet: '1.' });
    para('Rub on a thin coat of beeswax polish or food-safe oil with a soft cloth. Wait 15 minutes, then buff it.', { bullet: '2.' });
    para('A second coat the next day. Then sign it and date it underneath: you made this.', { bullet: '3.' });
    h2('Show it off');
    para('Share a photo with the Learning by Making community, and tell us what you will build next.');

    // ---- Full-size curve templates, at the end so they print on their own ----
    if (make) for (const cv of P.curves) templateSheets(doc, cv, C);

    // ---- Footers ----
    const n = doc.pages.length;
    doc.pages.forEach((p, i) => {
      if (!i) return;
      p.ops.push(`BT /F1 8.5 Tf ${rgbOp(MUTE)} 1 0 0 1 ${f3(PW / 2 - 12)} 24 Tm (${esc(`${i + 1} / ${n}`)}) Tj ET`);
      p.ops.push(`BT /F1 8 Tf ${rgbOp(MUTE)} 1 0 0 1 ${M0} 24 Tm (${esc(`Design code ${P.code}`)}) Tj ET`);
    });
    return doc.bytes(`${P.title}${P.size ? ', ' + P.size.toLowerCase() : ''}: ${book} book`);
  }

  // A full-size (1:1) template of a curved piece, tiled over as many A4 sheets as it needs. Each sheet
  // shows a window onto the drawing; neighbouring windows share a 10 mm strip with + marks, so the
  // sheets are taped together + on +. A 10 mm grid and a 50 mm bar prove it printed at actual size.
  const SHEET = { x: 8, y: 29, w: 194, h: 255, ov: 10, pad: 4 };   // mm
  function templateSheets(doc, cv, C) {
    const { x: X0, y: Y0, w: WX, h: WY, ov: OV, pad } = SHEET, mm = v => v * MM;
    const R = cv.R, h = cv.rise, sg = cv.sign, L = cv.L, W = cv.W;
    const bz = u => sg * (Math.sqrt(Math.max(0, R * R - (u - L / 2) ** 2)) - (R - h));   // the lower edge
    const zMin = Math.min(0, sg * h), zMax = W + Math.max(0, sg * h);
    const len = L + 2 * pad, wid = zMax - zMin + 2 * pad;
    const tiles = (n, win) => (n <= win ? 1 : Math.ceil((n - OV) / (win - OV)));
    const horiz = tiles(len, WX) * tiles(wid, WY), vert = tiles(wid, WX) * tiles(len, WY);
    const down = vert < horiz;                       // the length runs down the page
    const cw = down ? wid : len, ch = down ? len : wid;
    const cols = tiles(cw, WX), rows = tiles(ch, WY);
    const offX = (WX + (cols - 1) * (WX - OV) - cw) / 2, offY = (WY + (rows - 1) * (WY - OV) - ch) / 2;
    const ox = i => -offX + i * (WX - OV), oy = j => -offY + j * (WY - OV);
    // u along the piece, z across it -> drawing mm -> page points on sheet (i, j).
    const uz = (u, z) => (down ? [zMax - z + pad, u + pad] : [u + pad, zMax - z + pad]);
    const rot = down ? 90 : 0, n = cols * rows;
    let k = 0;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      k++;
      doc.page();
      const pg = (X, Y) => [mm(X0 + X - ox(i)), mm(Y0 + Y - oy(j))];
      const P = (u, z) => pg(...uz(u, z));
      const line = (pts, o) => doc.line(pts.map(p => pg(...p)), o);
      // Header.
      doc.rect(0, 0, PW, 4, { fill: C });
      doc.text(mm(X0), mm(12.5), `Full-size template: ${cv.name}`, 11, { bold: true });
      doc.text(mm(X0), mm(16.8), `Sheet ${k} of ${n} · cut ${cv.qty} · ${cv.material}, ${cv.T} mm thick${cv.bent ? ' (the shape of the bending former)' : ''}`, 8, { color: MUTE });
      const how = n > 1 ? 'Print at 100% (Actual size), never Fit to page. Cut off the dashed edges, lay each sheet on the one before, + on +, and tape.' : 'Print at 100% (Actual size), never Fit to page.';
      const rest = 'Glue it onto the board with a glue stick, saw just outside the line, then sand down to it.';
      doc.wrap(`${how} ${rest}`, 7.5, false, mm(120)).slice(0, 3).forEach((l, q) => doc.text(mm(X0), mm(20.6 + q * 3.2), l, 7.5, { color: MUTE }));
      // The sheet map: where this sheet goes.
      const mx = mm(132), my = mm(11), cell = Math.min(mm(5), mm(14) / Math.max(cols, rows));
      for (let b = 0; b < rows; b++) for (let a = 0; a < cols; a++) doc.rect(mx + a * cell, my + b * cell, cell - 1, cell - 1, { fill: a === i && b === j ? C : LINE });
      doc.text(mx, my + rows * cell + 8, 'this sheet', 6.5, { color: MUTE });
      // The 50 mm check bar.
      const bx = mm(150), by = mm(20);
      doc.rect(bx, by - 3, mm(50), 3, { fill: INK });
      for (let t = 0; t <= 50; t += 10) doc.line([[bx + mm(t), by - 6], [bx + mm(t), by + 1]], { lw: 0.5 });
      doc.text(bx, by - 9, 'Check: this bar is 50 mm', 7.5, { bold: true });
      doc.text(bx, by + 8.5, 'If not, print again at 100%.', 7, { color: MUTE });
      // The window.
      doc.clip(mm(X0), mm(Y0), mm(WX), mm(WY));
      // Strips that the next sheets cover.
      if (i < cols - 1) { const [a, b] = pg(ox(i + 1), oy(j)); doc.rect(a, b, mm(OV), mm(WY), { fill: mix(C, 0.9) }); }
      if (j < rows - 1) { const [a, b] = pg(ox(i), oy(j + 1)); doc.rect(a, b, mm(WX), mm(OV), { fill: mix(C, 0.9) }); }
      // 10 mm grid over the drawing.
      for (let gx = 0; gx <= cw + 0.01; gx += 10) line([[gx, 0], [gx, ch]], { stroke: (Math.round(gx) % 50) ? '#ece7de' : '#d8d1c4', lw: 0.35 });
      for (let gy = 0; gy <= ch + 0.01; gy += 10) line([[0, gy], [cw, gy]], { stroke: (Math.round(gy) % 50) ? '#ece7de' : '#d8d1c4', lw: 0.35 });
      // The piece.
      const N = Math.ceil(L / 2), lo = [], hi = [];
      for (let q = 0; q <= N; q++) { const u = L * q / N; lo.push(P(u, bz(u))); hi.unshift(P(u, bz(u) + W)); }
      doc.line(lo.concat(hi), { fill: '#f6e7cc', stroke: C, lw: 1.7, close: true });
      // The straight line between the ends and the rise in the middle: a check with a ruler.
      doc.line([P(0, 0), P(L, 0)], { stroke: MUTE, lw: 0.6, dash: [4, 3] });
      doc.line([P(L / 2, 0), P(L / 2, bz(L / 2))], { stroke: MUTE, lw: 0.6 });
      const mid = P(L / 2 + 3, bz(L / 2) / 2);
      doc.text(mid[0] + (down ? -3 : 0), mid[1] + (down ? 0 : 3), `${h} mm rise`, 8, { color: MUTE, rot, align: 'left' });
      // Holes and slots, at actual size.
      const labels = [];
      const say = (u, t) => labels.push([u, t]);
      for (const o of cv.ops) {
        if (o.type === 'hole' && o.face === 'face') {
          const [cx, cy] = P(o.u, bz(o.u) + o.v), r = mm(o.d / 2);
          doc.circle(cx, cy, r, { fill: '#ffffff', stroke: C, lw: 0.9 });
          doc.line([[cx - r - 4, cy], [cx + r + 4, cy]], { stroke: C, lw: 0.5 }); doc.line([[cx, cy - r - 4], [cx, cy + r + 4]], { stroke: C, lw: 0.5 });
          say(o.u, `Ø${o.d} hole${o.depth ? `, ${o.depth} deep` : ' right through'}`);
        } else if (o.type === 'hole' && o.face === 'edge') {
          doc.line([P(o.u, bz(o.u) - 3), P(o.u, bz(o.u) + W + 3)], { stroke: C, lw: 0.8, dash: [3, 2] });
          say(o.u, `Ø${o.d} hole into the edge, ${o.depth} deep, centred`);
        } else if (o.type === 'notch' && (o.from === 'front' || o.from === 'back')) {
          const z0 = o.from === 'front' ? W - o.depth : 0, z1 = o.from === 'front' ? W : o.depth, M2 = Math.max(2, Math.ceil(o.len / 4)), a = [], b = [];
          for (let q = 0; q <= M2; q++) { const u = o.start + o.len * q / M2; a.push(P(u, bz(u) + z0)); b.unshift(P(u, bz(u) + z1)); }
          doc.line(a.concat(b), { fill: '#ffffff', stroke: C, lw: 0.9, close: true });
          say(o.start + o.len / 2, `slot ${o.len} wide, ${o.depth} deep`);
        } else if (o.type === 'notch') {
          for (const u of [o.start, o.start + o.len]) doc.line([P(u, bz(u) - 3), P(u, bz(u) + W + 3)], { stroke: C, lw: 0.8, dash: [3, 2] });
          say(o.start + o.len / 2, `slot in the thickness, ${o.len} wide, ${o.depth} deep`);
        }
      }
      // Hole and slot labels, along the piece, just outside its lower edge.
      for (const [u, t] of labels) {
        const tl = doc.width(t, 7.5) / MM, z = Math.min(bz(u + 2), bz(Math.min(L, u + 2 + tl))) - 3;
        const [lx, ly] = P(u + 2, z); doc.text(lx + (down ? 1 : 0), ly + (down ? 0 : 6), t, 7.5, { color: C, rot });
      }
      // The name, once on each sheet, where the sheet shows the piece and no label is near.
      const nameT = `${cv.name}  ·  grain this way ->`, half = doc.width(nameT, 8.5, true) / 2 + mm(6);
      const seen = (q => { const a = [], step = L / 60; for (let u = 0; u <= L; u += step) { const [px, py] = P(u, bz(u) + W / 2), hx = down ? mm(6) : half, hy = down ? half : mm(6); if (px > mm(X0) + hx && px < mm(X0 + WX) - hx && py > mm(Y0) + hy && py < mm(Y0 + WY) - hy) a.push(u); } return a; })();
      if (seen.length) {
        const free = seen.filter(u => labels.every(([v]) => Math.abs(v - u) > 25) && Math.abs(u - L / 2) > 25);
        const u = (free.length ? free : seen)[Math.floor((free.length ? free : seen).length / 2)];
        const [tx, ty] = P(u, bz(u) + W / 2);
        doc.text(tx + (down ? -3 : 0), ty + (down ? 0 : 3), nameT, 8.5, { bold: true, color: INK, rot, align: 'center' });
      }
      // + marks in every shared strip, on both sheets.
      const plus = (X, Y) => { const [a, b] = pg(X, Y); doc.line([[a - 9, b], [a + 9, b]], { lw: 0.6 }); doc.line([[a, b - 9], [a, b + 9]], { lw: 0.6 }); doc.circle(a, b, 3.2, { stroke: INK, lw: 0.5 }); };
      for (let a = 1; a < cols; a++) for (const f of [0.3, 0.55, 0.8]) plus(ox(a) + OV / 2, oy(0) + (WY + (rows - 1) * (WY - OV)) * f);
      for (let b = 1; b < rows; b++) for (const f of [0.3, 0.55, 0.8]) plus(ox(0) + (WX + (cols - 1) * (WX - OV)) * f, oy(b) + OV / 2);
      doc.unclip();
      // The window's edge: dashed where this sheet is cut to lie on the one before.
      const [wx, wy, ww, wh] = [mm(X0), mm(Y0), mm(WX), mm(WY)];
      doc.rect(wx, wy, ww, wh, { stroke: LINE, lw: 0.5 });
      if (i > 0) { doc.line([[wx, wy - 6], [wx, wy + wh + 2]], { stroke: INK, lw: 0.8, dash: [5, 3] }); doc.text(wx + 3, wy + wh - 4, `Cut here. Lay this on sheet ${k - 1}, + on +.`, 7, { color: INK, rot: -90 }); }
      if (j > 0) { doc.line([[wx - 2, wy], [wx + ww + 2, wy]], { stroke: INK, lw: 0.8, dash: [5, 3] }); doc.text(wx + 4, wy + 9, `Cut here. Lay this on sheet ${k - cols}, + on +.`, 7, { color: INK }); }
      if (i < cols - 1) doc.text(wx + ww - mm(OV) / 2 - 2.5, wy + 6, `Sheet ${k + 1} goes on top here`, 7, { color: MUTE, rot: 90 });
      if (j < rows - 1) doc.text(wx + 4, wy + wh - mm(OV) / 2 + 2.5, `Sheet ${k + cols} goes on top here`, 7, { color: MUTE });
    }
    return n;
  }

  // A dimensioned drawing of one piece: the face (length × width) and, under it, the edge (length × thickness).
  function drawPiece(doc, p, x, y, w, h, C) {
    const L = p.L, Wd = p.W, T = p.T, cut = '#ffffff', wood = '#f1dcb8', edge = '#9a7a4e';
    const s = Math.min(w / L, 110 / (Wd + T + 0.0001), 2.2), fw = L * s, fh = Math.max(4, Wd * s), eh = Math.max(4, T * s);
    const fy = y + 16, ey = fy + fh + 22, dimC = '#6b6675';
    const isRod = p.shape === 'rod', rows = {};
    const label = (cx, base, t) => {   // a small label under a view, dropped a row if it would touch the one before
      const w = doc.width(t, 7) + 6, x0 = cx - w / 2; let r = 0;
      while ((rows[base + '|' + r] || []).some(([a, b]) => x0 < b && x0 + w > a) && r < 2) r++;
      (rows[base + '|' + r] = rows[base + '|' + r] || []).push([x0, x0 + w]);
      doc.text(cx, base + 10 + r * 8, t, 7, { color: C, align: 'center' });
    };
    // Face.
    if (p.shape === 'curve' && p.rise) {
      const r = Math.abs(p.rise) * s * 2 / 3;
      doc.paint(`${x} ${doc.H - fy - fh} m ${x + fw / 2} ${doc.H - fy - fh - r * 2} ${x + fw / 2} ${doc.H - fy - fh - r * 2} ${x + fw} ${doc.H - fy - fh} c ${x + fw} ${doc.H - fy} l ${x + fw / 2} ${doc.H - fy - r * 2} ${x + fw / 2} ${doc.H - fy - r * 2} ${x} ${doc.H - fy} c h`, { fill: wood, stroke: edge, lw: 0.8 });
    } else doc.rect(x, fy, fw, fh, { fill: wood, stroke: edge, r: isRod ? fh / 2 : 0 });
    doc.rect(x, ey, fw, eh, { fill: wood, stroke: edge, r: isRod ? eh / 2 : 0 });
    // Slots and holes.
    for (const o of p.ops) {
      if (o.type === 'notch') {
        const inFace = o.from === 'front' || o.from === 'back';
        const by = inFace ? fy : ey, bh = inFace ? fh : eh, dd = Math.min(bh, o.depth * s);
        const top = o.from === 'back' || o.from === 'top';
        const nx = x + o.start * s, ny = top ? by : by + bh - dd;
        doc.rect(nx, ny, Math.max(1, o.len * s), dd, { fill: cut, stroke: C, lw: 0.9 });
        label(nx + o.len * s / 2, by + bh, `${Math.round(o.start)} to ${Math.round(o.start + o.len)}, ${o.depth} deep`);
      } else if (o.type === 'hole') {
        const r = Math.max(1.4, o.d * s / 2);
        if ((o.face === 'face' || o.face === 'edge') && p.ops.filter(q => q.type === 'hole' && q.face === o.face).length <= 3) label(x + o.u * s, o.face === 'face' ? fy + fh : ey + eh, `Ø${o.d} at ${Math.round(o.u)}`);
        if (o.face === 'face') doc.circle(x + o.u * s, fy + Math.min(fh, o.v * s), r, { fill: cut, stroke: C, lw: 0.9 });
        else if (o.face === 'edge') doc.circle(x + o.u * s, ey + Math.min(eh, (o.v != null ? o.v : T / 2) * s), Math.min(r, eh / 2), { fill: cut, stroke: C, lw: 0.9 });
        else { const ex = o.face === 'start' ? x : x + fw; doc.line([[ex, fy + fh / 2 - r], [ex, fy + fh / 2 + r]], { stroke: C, lw: 2 }); }
      } else if (o.type === 'angle') {
        const ex = o.end === 'start' ? x : x + fw, off = Math.min(fw / 4, Math.tan(o.deg * Math.PI / 180) * fh);
        doc.line([[ex, fy], [o.end === 'start' ? ex + off : ex - off, fy + fh]], { stroke: C, lw: 1.2, dash: [3, 2] });
      }
    }
    for (const face of ['face', 'edge']) {
      const hs = p.ops.filter(q => q.type === 'hole' && q.face === face);
      if (hs.length > 3) label(x + fw / 2, face === 'face' ? fy + fh : ey + eh, `${hs.length} holes, Ø${[...new Set(hs.map(q => q.d))].join(' / ')}: see the list`);
    }
    // Dimensions.
    doc.line([[x, fy - 8], [x + fw, fy - 8]], { stroke: dimC, lw: 0.5 });
    doc.line([[x, fy - 12], [x, fy - 4]], { stroke: dimC, lw: 0.5 }); doc.line([[x + fw, fy - 12], [x + fw, fy - 4]], { stroke: dimC, lw: 0.5 });
    doc.rect(x + fw / 2 - 22, fy - 15, 44, 12, { fill: '#ffffff' });
    doc.text(x + fw / 2, fy - 5.5, `${L}`, 9, { bold: true, color: INK, align: 'center' });
    doc.text(x + fw + 8, fy + fh / 2 + 3, `${Wd} wide`, 8.5, { color: dimC });
    doc.text(x + fw + 8, ey + eh / 2 + 3, `${T} thick`, 8.5, { color: dimC });
    doc.text(x - 6, fy + fh / 2 + 3, 'face', 7.5, { color: dimC, align: 'right' });
    doc.text(x - 6, ey + eh / 2 + 3, 'edge', 7.5, { color: dimC, align: 'right' });
  }

  const api = { plan, pdf, clean, Doc };
  if (node) module.exports = api; else root.Manual = api;
})(typeof window !== 'undefined' ? window : this);
