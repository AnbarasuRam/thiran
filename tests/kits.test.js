// Tests for the kits (kits.js): fixed sizes, each one a real design that holds.
const test = require('node:test');
const assert = require('node:assert');
const S = require('../sim-engine.js');
const K = require('../kits.js');
const M = require('../maker-spec.js');
const B = require('../build-pack.js');

test('every kit size is made, holds 30 kg, and is the size it says', () => {
  for (const kit of K.KITS) {
    assert.ok(kit.sizes.length >= 1 && kit.name && kit.tag && kit.color, kit.id);
    let last = null;
    for (const sz of kit.sizes) {
      const d = K.design(kit.id, sz.id), f = K.facts(d, M.makeSpec(d), B.makePack(d, M.makeSpec(d)));
      assert.ok(['holds', 'wobbles'].includes(S.test(d, { kg: 30 }).verdict), `${d.name} holds`);
      if (sz.w) assert.equal(f.wide, sz.w, `${d.name} wide`);
      if (sz.h) assert.equal(f.high, sz.h, `${d.name} high`);
      if (sz.d) assert.equal(f.deep, sz.d, `${d.name} deep`);
      assert.ok(f.steps > 0 && f.hours > 0 && f.pieces > 0);
      if (last) assert.ok(f.wide * f.high * f.deep > last, `${d.name} is bigger than the size before`);
      last = f.wide * f.high * f.deep;
    }
  }
});

test('tall shelves say they come with a wall bracket; short ones stand on their own', () => {
  for (const kit of K.KITS) for (const sz of kit.sizes) {
    const d = K.design(kit.id, sz.id), tips = S.test(d, { kg: 30, push: 5 }).verdict === 'tips';
    assert.ok(!tips || /wall/.test(sz.note || ''), `${d.name} tips without a wall bracket`);
  }
  assert.equal(K.design('nope', 'S'), null);
  assert.equal(K.sizeOf(K.get('stool'), 'XL').id, 'M');  // an unknown size falls back to the middle one
});
