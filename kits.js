/* The kits: ready designs in fixed sizes (Small, Medium, Large). No customising: a different size
   is a WhatsApp message to us. Each size is the kit's 3D design stretched to its size (the 3D engine
   only draws it and shows how it goes together). Pure functions: window.Kits in the page, require in tests. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const S = node ? require('./sim-engine.js') : root.SimEngine;
  const DT = node ? require('./design-talk.js') : root.DesignTalk;

  // w, h, d: the size in mm (wide, high, deep); left out, that side stays as the design has it.
  // shelves: extra shelves for that size. note: one line to know about that size.
  const KITS = [
    { id: 'coop', preset: 'coop', name: 'Hen coop', color: '#ff7a59', tag: 'A cosy home for your hens: wire mesh to keep them safe, a perch to roost, a door to clean.', level: 'Weekend project',
      sizes: [{ id: 'S', label: 'Small', fits: '2 hens', w: 800 }, { id: 'M', label: 'Medium', fits: '3 hens', w: 1000 }, { id: 'L', label: 'Large', fits: '4 to 5 hens', w: 1300 }] },
    { id: 'shelf', preset: 'shelf', name: 'Bookshelf', color: '#4fb286', tag: 'Your books, plants and treasures, on a shelf you put together yourself.', level: 'Easy',
      sizes: [{ id: 'S', label: 'Small', fits: 'a few favourite books', w: 500 }, { id: 'M', label: 'Medium', fits: 'a growing library', w: 700, h: 900, d: 240, shelves: 1, note: 'Comes with a wall bracket: tall shelves are fixed to the wall so they can never tip.' }, { id: 'L', label: 'Large', fits: 'a whole wall of books', w: 800, h: 1200, d: 260, shelves: 2, note: 'Comes with a wall bracket: tall shelves are fixed to the wall so they can never tip.' }] },
    { id: 'stool', preset: 'stool', name: 'Stool', color: '#ffb534', tag: 'Four legs, a top and a few screws: the perfect first build.', level: 'Easy',
      sizes: [{ id: 'S', label: 'Small', fits: 'little ones', h: 250 }, { id: 'M', label: 'Medium', fits: 'a step up', h: 300 }, { id: 'L', label: 'Large', fits: 'a plant stand or a seat', h: 450 }] },
    { id: 'toybox', preset: 'toybox', name: 'Toy box', color: '#9b6dff', tag: 'A box with a lid on hinges, for toys, blankets or secret things.', level: 'Easy',
      sizes: [{ id: 'S', label: 'Small', fits: 'a shelf of toys', w: 450 }, { id: 'M', label: 'Medium', fits: 'a room of toys', w: 550 }, { id: 'L', label: 'Large', fits: 'blankets and big toys', w: 750 }] },
    { id: 'desk', preset: 'desk', name: 'Writing slope', color: '#3aa0ff', tag: 'A sloped desk that sits on any table, for writing, drawing and reading.', level: 'Medium',
      sizes: [{ id: 'S', label: 'Small', fits: 'a notebook', w: 508 }, { id: 'M', label: 'Medium', fits: 'a sketchbook', w: 650 }, { id: 'L', label: 'Large', fits: 'big drawings', w: 800 }] },
    { id: 'stand', preset: 'stand', name: 'Book stand', color: '#ff5fa2', tag: 'Holds a book or a tablet open for you. Done in an afternoon.', level: 'Easy',
      sizes: [{ id: 'S', label: 'Small', fits: 'a paperback', w: 300 }, { id: 'L', label: 'Large', fits: 'a cookbook or a tablet', w: 400 }] },
    { id: 'rocker', preset: 'rocker', name: 'Rocking stool', color: '#00b8b8', tag: 'Curved runners that really rock. A fun one for a second build.', level: 'Medium',
      sizes: [{ id: 'M', label: 'One size', fits: 'little rockers' }] },
  ];

  const get = id => KITS.find(k => k.id === id) || null;
  const sizeOf = (kit, sid) => kit.sizes.find(s => s.id === sid) || kit.sizes[Math.floor((kit.sizes.length - 1) / 2)];

  // The kit's 3D design in that size.
  function design(kitId, sid) {
    const kit = get(kitId); if (!kit) return null;
    const sz = sizeOf(kit, sid);
    let d = S.template(kit.preset);
    [[0, sz.w], [1, sz.h], [2, sz.d]].forEach(([a, want]) => {
      if (want == null) return;
      const dmm = Math.round(want - DT.size(d)[a]);
      if (dmm) d = DT.stretch(d, a, dmm).design;
    });
    for (let i = 0; i < (sz.shelves || 0); i++) { const r = DT.addShelf(d, null, `Shelf ${i + 2}`); if (r.design) d = r.design; }
    d.name = kit.sizes.length > 1 ? `${kit.name}, ${sz.label.toLowerCase()}` : kit.name;
    return S.load(d);
  }

  // What a size is: its size in mm (wide, deep, high), pieces, steps and build time.
  function facts(d, spec, pack) {
    const s = DT.size(d);
    return { wide: s[0], high: s[1], deep: s[2], pieces: d.pieces.length, steps: spec ? spec.steps.length : null,
      hours: pack ? Math.max(1, Math.round(pack.process.totalMinutes / 60 * 2) / 2) : null };
  }

  const api = { KITS, get, sizeOf, design, facts };
  if (node) module.exports = api; else root.Kits = api;
})(typeof window !== 'undefined' ? window : this);
