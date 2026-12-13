// Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const K = require('../kit-agent.js');

const LEGS = {
  brief: { object: 'Writing desk', posture: 'floor', child_height_cm: 130 },
  add: [
    { id: 'back_leg', name: 'Back leg', kind: 'standing', x: 0, y: 0, length: 254, width: 45, thickness: 45, qty: 2 },
    { id: 'front_leg', name: 'Front leg', kind: 'standing', x: 300, y: 0, length: 203, width: 45, thickness: 45, qty: 2 },
  ],
};
const slope = Math.atan2(203 - 254, 300) * 180 / Math.PI;
const RAIL = {
  add: [{ id: 'rail', name: 'Side rail', kind: 'slanting', x: 0, y: 254, length: Math.hypot(300, 51), angle: slope, width: 20, thickness: 45, qty: 2 }],
  join: [{ a: 'rail', b: 'back_leg', method: 'notch' }, { a: 'rail', b: 'front_leg', method: 'notch' }],
};
function plank(i) {
  const a = slope * Math.PI / 180, s = 10 + i * 127, n = 32;
  return { id: 'plank' + i, name: 'Top plank ' + (i + 1), kind: 'slanting', angle: slope, length: 127, width: 508, thickness: 18,
    x: s * Math.cos(a) - Math.sin(a) * n, y: 254 + s * Math.sin(a) + Math.cos(a) * n };
}
const TOP = { add: [0, 1, 2].map(plank), join: [0, 1, 2].map(i => ({ a: 'plank' + i, b: 'rail', method: 'screw' })) };

const build = (...steps) => steps.reduce((s, step) => K.updateDesign(s, step).state, K.newState());

test('standing lines alone fall', () => {
  const s = build(LEGS);
  assert.equal(s.test.status, 'falls');
  assert.ok(s.test.issues.some(i => /stands alone/.test(i.text)));
});

test('a slanting rail steadies the legs, with complementary angles', () => {
  const s = build(LEGS, RAIL);
  assert.notEqual(s.test.status, 'falls');
  const a = s.test.angles[0];
  assert.equal(a.receive[0] + a.receive[1], 180);
  assert.ok(!s.test.issues.some(i => /slopes at/.test(i.text)), JSON.stringify(s.test.issues));
});

test('a wrong slope is caught', () => {
  const s = build(LEGS, { ...RAIL, add: [{ ...RAIL.add[0], angle: -20 }] });
  assert.ok(s.test.issues.some(i => /slopes at/.test(i.text)));
});

test('the full desk holds, and the kit spec follows the build sequence', () => {
  const s = build(LEGS, RAIL, TOP);
  assert.equal(s.test.status, 'holds', JSON.stringify(s.test));
  const k = K.kitSpec(s, { title: 'Slanted writing desk' });
  assert.match(k.steps[0], /^Start with a standing line/);
  assert.ok(k.joints.find(j => j.type === 'internal').how.includes('gives up exactly'));
  assert.ok(k.hardware.screws > 0);
  assert.match(K.specText(k), /Cut list/);
  assert.match(K.svg(s), /^<svg/);
});

test('a thin top breaks under a heavy load', () => {
  const s = build(LEGS, RAIL, TOP);
  const t = K.testStrength(s, { load_kg: 400 });
  assert.equal(t.status, 'breaks');
});

test('errors change nothing', () => {
  const s = build(LEGS);
  assert.throws(() => K.updateDesign(s, { add: [{ id: 'x', name: 'X', kind: 'standing', x: 0, y: 0, length: 5, width: 45, thickness: 45 }] }), /Nothing was changed/);
  assert.throws(() => K.updateDesign(s, { join: [{ a: 'back_leg', b: 'front_leg', method: 'screw' }] }), /don't touch/);
});

test('a piece floating in the air has no path to the ground', () => {
  const s = build(LEGS, RAIL, { add: [{ id: 'shelf', name: 'Shelf', kind: 'sleeping', x: 600, y: 300, length: 200, width: 300, thickness: 18 }] });
  assert.equal(s.test.status, 'falls');
});

test('tools fit the page tool limits', () => {
  for (const t of K.TOOLS) {
    assert.ok(t.description.length <= 1024, t.name);
    assert.ok(JSON.stringify(t.inputSchema).length <= 4096, t.name);
  }
  assert.ok(K.RULES.length < 12000);
});
