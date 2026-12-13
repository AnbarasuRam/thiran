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
