// Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const S = require('../sim-engine.js');

test('every starter design stands and holds its everyday load', () => {
  for (const [k, kg] of [['desk', 30], ['stool', 80], ['shelf', 30], ['stand', 5]]) {
    const t = S.test(S.template(k), { kg });
    assert.ok(['holds', 'wobbles'].includes(t.verdict), `${k}: ${t.headline} ${JSON.stringify(t.issues)}`);
    assert.ok(t.maxKg > kg, k);
  }
});

test('attach snaps a piece on top, centred, and screws it with pilot holes', () => {
  const d = S.newDesign();
  const a = S.addPiece(d, { name: 'Leg', orient: 'upright', L: 300, W: 45, T: 45, pos: [0, 0, 0] });
  const b = S.addPiece(d, { name: 'Top', orient: 'flat', L: 400, W: 200, T: 18, pos: [500, 500, 500] });
  S.attach(d, b, a, { side: 'top', along: { x: 'start', z: 'start' }, fastener: { type: 'screw', count: 2, size: 40 } });
  const bb = S.geom.aabb(S.getP(d, b));
  assert.deepStrictEqual([bb.min[0], bb.min[1], bb.min[2]], [0, 300, 0]);
  assert.equal(d.joints.length, 1);
  assert.equal(S.getP(d, b).ops.filter(o => o.type === 'hole' && o.d === 3).length, 2);
});

test('a housing joint cuts a slot exactly as wide as the shelf', () => {
  const d = S.newDesign();
  const side = S.addPiece(d, { name: 'Side', orient: 'upright', L: 600, W: 200, T: 18, pos: [0, 0, 0] });
  const shelf = S.addPiece(d, { name: 'Shelf', orient: 'flat', L: 400, W: 200, T: 18, pos: [18, 300, 0] });
  S.join(d, shelf, side, { type: 'housing' });
  const n = S.getP(d, side).ops.find(o => o.type === 'notch');
  assert.ok(n && Math.abs(n.len - 18) <= 1, JSON.stringify(n));
});

test('pieces that do not touch cannot be joined', () => {
  const d = S.newDesign();
  const a = S.addPiece(d, { orient: 'flat', L: 100, pos: [0, 0, 0] });
  const b = S.addPiece(d, { orient: 'flat', L: 100, pos: [300, 0, 0] });
  assert.throws(() => S.join(d, a, b, { type: 'screw' }), /don't touch/);
});

test('a long thin shelf breaks, and turning it on edge saves it', () => {
  const d = S.newDesign();
  const l = S.addPiece(d, { name: 'Left post', orient: 'upright', L: 400, W: 100, T: 45, pos: [0, 0, 0] });
  const r = S.addPiece(d, { name: 'Right post', orient: 'upright', L: 400, W: 100, T: 45, pos: [1545, 0, 0] });
  const sh = S.addPiece(d, { name: 'Shelf', material: 'pine', orient: 'flat', L: 1500, W: 100, T: 12, pos: [45, 400 - 12, 0] });
  S.join(d, sh, l, { type: 'bolt', count: 4, size: 10 }); S.join(d, sh, r, { type: 'bolt', count: 4, size: 10 });
  const t = S.test(d, { kg: 40 });
  assert.equal(t.verdict === 'breaks' || t.verdict === 'sags', true, t.headline);
  assert.ok(t.issues.some(i => /Shelf would (break|sag)/.test(i.text)));
  S.updatePiece(d, sh, { orient: 'edge', pos: [45, 400 - 100, 0] });
  assert.ok(!S.test(d, { kg: 40 }).issues.some(i => /Shelf would (break|sag)/.test(i.text)));
});

test('a floating piece falls; a tall thin tower tips with a push', () => {
  const d = S.template('desk');
  S.addPiece(d, { name: 'Loose board', orient: 'flat', L: 200, W: 100, T: 18, pos: [2000, 500, 0] });
  assert.equal(S.test(d, { kg: 10 }).verdict, 'falls');
  const t = S.newDesign();
  S.addPiece(t, { name: 'Pole', orient: 'upright', L: 1500, W: 100, T: 100, pos: [0, 0, 0] });
  assert.equal(S.test(t, { kg: 1 }).verdict, 'tippy');
  assert.equal(S.test(t, { kg: 1, push: 2 }).verdict, 'tips');
});

test('screws alone let a frame wobble; a cut joint holds it square', () => {
  const frame = type => {
    const d = S.newDesign();
    const a = S.addPiece(d, { name: 'Leg A', orient: 'upright', L: 400, W: 45, T: 45, pos: [0, 0, 0] });
    const b = S.addPiece(d, { name: 'Leg B', orient: 'upright', L: 400, W: 45, T: 45, pos: [455, 0, 0] });
    const c = S.addPiece(d, { name: 'Leg C', orient: 'upright', L: 400, W: 45, T: 45, pos: [0, 0, 300] });
    const e = S.addPiece(d, { name: 'Rail', orient: 'edge', L: 410, W: 70, T: 20, pos: [45, 330, 10] });
    S.join(d, e, a, { type, count: 1 }); S.join(d, e, b, { type, count: 1 });
    return S.test(d, { kg: 5 }).rack['left-right'];
  };
  assert.equal(frame('screw'), 'wobbles');
  assert.equal(frame('mortise'), 'firm');
});

test('a slope: a plank attached on top of a tilted rail follows it', () => {
  const d = S.newDesign();
  const rail = S.addPiece(d, { name: 'Rail', orient: 'edge', turn: 1, L: 380, W: 70, T: 20, pos: [0, 200, 0], tiltX: 8 });
  const pl = S.addPiece(d, { name: 'Plank', orient: 'flat', L: 300, W: 127, T: 18, pos: [0, 0, 0] });
  S.attach(d, pl, rail, { side: 'top', fastener: { type: 'screw' } });
  assert.equal(S.getP(d, pl).tiltX, 8);
  assert.ok(S.geom.gap(S.getP(d, pl), S.getP(d, rail)) <= 1.5);
});

test('a design from the guide becomes 3D pieces, joined', () => {
  const K = require('../kit-agent.js');
  let s = K.newState();
  s = K.updateDesign(s, { add: [
    { id: 'l1', name: 'Left leg', kind: 'standing', x: 0, y: 0, length: 300, width: 45, thickness: 45, qty: 2 },
    { id: 'l2', name: 'Right leg', kind: 'standing', x: 400, y: 0, length: 300, width: 45, thickness: 45, qty: 2 },
    { id: 'r', name: 'Rail', kind: 'sleeping', x: 0, y: 300 - 22, length: 400, width: 20, thickness: 45, qty: 2 }],
    join: [{ a: 'r', b: 'l1', method: 'notch' }, { a: 'r', b: 'l2', method: 'screw' }] }).state;
  const d = S.fromKit(s);
  assert.equal(d.pieces.length, 6);
  assert.ok(d.joints.length >= 2);
});

test('saving and loading keeps a design', () => {
  const d = S.template('stool');
  const e = S.load(JSON.parse(JSON.stringify(d)));
  assert.equal(e.pieces.length, d.pieces.length);
  assert.equal(e.joints.length, d.joints.length);
  const id = S.addPiece(e, { name: 'New' });
  assert.ok(!d.pieces.some(p => p.id === id));
  assert.match(S.cutText(e, S.test(e, { kg: 60 })), /Cut and drilling|Cutting and drilling/);
});

test('two side frames standing apart are caught, not called stable', () => {
  const d = S.newDesign();
  for (const z of [0, 400]) {
    const a = S.addPiece(d, { name: 'Leg A' + z, orient: 'upright', L: 300, W: 45, T: 45, pos: [0, 0, z] });
    const b = S.addPiece(d, { name: 'Leg B' + z, orient: 'upright', L: 300, W: 45, T: 45, pos: [400, 0, z] });
    const r = S.addPiece(d, { name: 'Rail' + z, orient: 'edge', L: 355, W: 70, T: 20, pos: [45, 230, z + 12] });
    S.join(d, r, a, { type: 'mortise' }); S.join(d, r, b, { type: 'mortise' });
  }
  const t = S.test(d, { kg: 10 });
  assert.ok(['tippy', 'tips'].includes(t.verdict), t.headline);
  assert.ok(t.issues.some(i => /stand apart from the rest/.test(i.text)));
});

test('the new starters stand and hold: a cabinet with a door and drawer, a rocking stool', () => {
  for (const [k, kg] of [['cabinet', 30], ['rocker', 80]]) {
    const t = S.test(S.template(k), { kg });
    assert.ok(['holds', 'wobbles'].includes(t.verdict), `${k}: ${t.headline} ${JSON.stringify(t.issues)}`);
  }
  assert.ok(S.test(S.template('rocker'), { kg: 30 }).issues.some(i => i.kind === 'rocks'));
});

test('a round rod is weaker than the square it fits in; a curve rises and rests on its middle', () => {
  const beam = shape => {
    const d = S.newDesign();
    const a = S.addPiece(d, { orient: 'upright', L: 300, W: 45, T: 45, pos: [0, 0, 0] });
    const b = S.addPiece(d, { orient: 'upright', L: 300, W: 45, T: 45, pos: [645, 0, 0] });
    const r = S.addPiece(d, { name: 'Bar', shape, orient: 'flat', L: 600, W: 25, T: 25, pos: [45, 275, 10] });
    S.join(d, r, a, { type: 'glue' }); S.join(d, r, b, { type: 'glue' });
    return S.test(d, { kg: 10 }).pieces[r];
  };
  assert.ok(beam('rod') > beam('board') * 1.5, `${beam('rod')} vs ${beam('board')}`);
  const d = S.newDesign();
  const c = S.addPiece(d, { shape: 'curve', rise: -40, orient: 'edge', L: 480, W: 60, T: 22, pos: [0, 40, 0] });
  const bb = S.geom.aabb(S.getP(d, c));
  assert.ok(Math.abs(bb.min[1]) < 0.5 && Math.abs(bb.max[1] - 100) < 0.5, JSON.stringify(bb));
});

test('a slot cut in the middle of a shelf weakens it; carving leaves boxes', () => {
  const d = S.newDesign();
  const a = S.addPiece(d, { orient: 'upright', L: 300, W: 200, T: 18, pos: [0, 0, 0] });
  const b = S.addPiece(d, { orient: 'upright', L: 300, W: 200, T: 18, pos: [618, 0, 0] });
  const sh = S.addPiece(d, { name: 'Shelf', orient: 'flat', L: 600, W: 200, T: 18, pos: [18, 282, 0] });
  S.join(d, sh, a, { type: 'screw' }); S.join(d, sh, b, { type: 'screw' });
  const u0 = S.test(d, { kg: 20 }).pieces[sh];
  S.addNotch(d, sh, { from: 'top', start: 280, len: 40, depth: 9 });
  assert.ok(S.test(d, { kg: 20 }).pieces[sh] > u0 * 2);
  const cells = S.geom.cells(S.getP(d, sh));
  assert.equal(cells.length, 3);
  assert.equal(cells[1].y1, 9);
});

test('a hinged door swings with its knob, a drawer slides out, and both shift the balance', () => {
  const d = S.template('cabinet');
  const hinge = d.joints.find(j => j.type === 'hinge'), slide = d.joints.find(j => j.type === 'slide');
  const c = n => S.geom.centre(d.pieces.find(p => p.name === n));
  const push0 = S.test(d, { kg: 0 }).pushKg, knob0 = c('Door knob'), front0 = c('Drawer front');
  S.setOpen(d, hinge.id, 90); S.setOpen(d, slide.id, 200);
  assert.ok(c('Door knob')[2] > knob0[2] + 100, 'knob swings out with the door');
  assert.ok(Math.abs(c('Drawer front')[2] - front0[2] - 200) < 1, 'drawer front slides 200 mm');
  assert.ok(S.test(d, { kg: 0 }).pushKg < push0, 'open, it tips more easily');
  const back = S.load(JSON.parse(JSON.stringify(d)));
  assert.equal(back.joints.find(j => j.type === 'hinge').motion.open, 90);
  assert.ok(Math.abs(S.geom.centre(back.pieces.find(p => p.name === 'Door knob'))[2] - c('Door knob')[2]) < 1);
});

test('moving by hand: drop lands on the piece below, spin turns a group, pieces passing through are flagged', () => {
  const d = S.newDesign();
  const base = S.addPiece(d, { name: 'Base', orient: 'flat', L: 300, W: 200, T: 18, pos: [0, 0, 0] });
  const box = S.addPiece(d, { name: 'Block', orient: 'flat', L: 100, W: 100, T: 50, pos: [50, 400, 50] });
  assert.ok(Math.abs(S.drop(d, [box]) - 382) < 0.5);
  assert.ok(S.geom.touching(S.getP(d, box), S.getP(d, base)));
  S.spinBy(d, [box], 90);
  assert.equal(S.getP(d, box).yaw, 90);
  const c = S.geom.centre(S.getP(d, box));
  assert.ok(Math.abs(c[0] - 100) < 0.5 && Math.abs(c[2] - 100) < 0.5, 'spins about its middle');
  S.moveBy(d, [box], [0, -20, 0]);
  assert.ok(S.test(d, { kg: 1 }).issues.some(i => i.kind === 'clash'));
});
