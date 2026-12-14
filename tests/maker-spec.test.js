// Tests for the 3D maker spec (maker-spec.js), the guide's 3D tools (sim-agent.js) and this round's engine work.
const test = require('node:test');
const assert = require('node:assert');
const S = require('../sim-engine.js');
const M = require('../maker-spec.js');
const A = require('../sim-agent.js');

test('every preset makes a maker spec, built from the ground up', () => {
  for (const k of Object.keys(S.TEMPLATES).filter(k => k !== 'blank')) {
    const d = S.template(k), sp = M.makeSpec(d);
    assert.ok(sp.steps.length >= 2, k);
    const placed = sp.steps.flatMap(s => s.ids);
    assert.deepStrictEqual(placed.slice().sort(), d.pieces.map(p => p.id).sort(), `${k}: every piece placed once`);
    assert.strictEqual(sp.steps.flatMap(s => s.joins).length, d.joints.length, `${k}: every joint made in a step`);
    assert.match(M.specText(sp), /MAKER SPEC/);
    assert.ok(sp.safety.some(t => /never use saws/.test(t)));
  }
});

test('the spec reads the Maker Spec lines: legs stand, rails slant, moving parts last', () => {
  const desk = M.makeSpec(S.template('desk'));
  assert.strictEqual(desk.counts.standing, 4);
  assert.strictEqual(desk.counts.slanting, 2);
  assert.strictEqual(desk.slopes.length, 2);
  assert.strictEqual(desk.slopes[0].receive[0] + desk.slopes[0].receive[1], 180);
  assert.match(desk.steps[0].title, /^Stand up/);
  const cab = M.makeSpec(S.template('cabinet'));
  const firstMoving = cab.steps.findIndex(s => /moving part/.test(s.title));
  assert.ok(firstMoving > 0 && cab.steps.slice(firstMoving).every(s => /moving part/.test(s.title)));
  assert.ok(cab.joints.some(j => j.kind === 'moving'));
});

test('a rod joined into a board gets a round hole, and a rod slot is carved', () => {
  const r = S.template('rocker');
  const holes = r.pieces.flatMap(p => p.ops).filter(o => o.type === 'hole' && /round hole/.test(o.why || ''));
  assert.ok(holes.length >= 2 && holes.every(h => h.d === 25));
  const d = S.newDesign(), id = S.addPiece(d, { shape: 'rod', L: 300, W: 32, T: 32, orient: 'flat' });
  S.addNotch(d, id, { from: 'top', start: 100, len: 40, depth: 10 });
  assert.strictEqual(S.geom.cells(S.getP(d, id)).length, 3);
});

test('steam-bent curves: the cut list says how, MDF cannot bend, tight bends warn', () => {
  const d = S.newDesign();
  const id = S.addPiece(d, { shape: 'curve', bent: 1, rise: -40, orient: 'edge', L: 500, W: 60, T: 20, material: 'mango' });
  assert.match(S.cutList(d).groups[0].work[0], /Steam-bend/);
  S.updatePiece(d, id, { material: 'mdf' });
  assert.ok(S.test(d).issues.some(i => i.kind === 'bend'));
  S.updatePiece(d, id, { material: 'mango', rise: -200 });
  assert.ok(S.test(d).issues.some(i => i.kind === 'bend' && /too tightly/.test(i.text)));
});

test('the guide edits the 3D design all-or-nothing, by piece name', () => {
  const d0 = S.template('stool');
  const r = A.applyEdit(d0, { name: 'Tall stool', change: [{ piece: 'Seat', material: 'mango' }], add: [{ name: 'Foot bar', shape: 'rod', L: 200, W: 25, T: 25, orient: 'flat', on: { piece: 'Seat', side: 'bottom' } }] });
  assert.strictEqual(r.design.name, 'Tall stool');
  assert.strictEqual(A.find(r.design, 'seat').material, 'mango');
  assert.ok(r.added['Foot bar']);
  assert.strictEqual(d0.name, S.template('stool').name, 'the original is untouched');
  assert.throws(() => A.applyEdit(d0, { join: [{ a: 'Seat', b: 'Nothing', type: 'screw' }] }), /no piece called "Nothing"/);
  const s = JSON.parse(A.stateForPrompt(r.design));
  assert.ok(s.pieces.every(p => p.box && p.box.length === 2));
  assert.ok(A.TOOLS.map(t => t.name).join() === 'ask_user,start_from,edit_design,test_design,make_maker_spec');
  assert.match(A.RULES, /educator/);
  assert.doesNotMatch(A.RULES, /\bprice\b(?! )/);
});

test('the toy box lid opens on its hinges', () => {
  const d = S.template('toybox'), lid = d.pieces.find(p => p.name === 'Lid'), j = S.motionOf(d, lid.id);
  const y0 = S.geom.centre(lid)[1];
  S.setOpen(d, j.id, 80);
  assert.ok(S.geom.centre(d.pieces.find(p => p.name === 'Lid'))[1] > y0 + 100);
});
