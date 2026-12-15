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

test('every kit can be assembled or made: Make sends planks and templates, takes longer and needs a saw', () => {
  for (const kit of K.KITS) for (const sz of kit.sizes) {
    const d = K.design(kit.id, sz.id), sp = M.makeSpec(d);
    const opts = { tools: 'kit', builders: 'children' };
    const a = B.makePack(d, sp, { ...opts, level: 'cut' }), m = B.makePack(d, sp, { ...opts, level: 'make' });
    assert.equal(m.options.level, 'make', `${d.name}: make is a known level`);
    assert.ok(m.process.totalMinutes > a.process.totalMinutes, `${d.name}: making takes longer`);
    assert.ok(m.buy.timber.every(t => t.by === 'maker'), `${d.name}: we send the planks`);
    assert.match(m.handover.packing[0].item, /rough lengths/, `${d.name}: planks in rough lengths`);
    assert.ok(m.buy.tools.some(t => /saw/i.test(t.what)) && !a.buy.tools.some(t => /saw/i.test(t.what)), `${d.name}: only Make needs a saw`);
    assert.ok(m.buy.tools.filter(t => /saw|drill|chisel/i.test(t.what)).every(t => /adult/.test(t.for)), `${d.name}: with children, only an adult saws and drills`);
    assert.ok(!m.handover.makerDoes.some(x => /Drill \d+ hole|Label every piece/.test(x)), `${d.name}: we don't drill or label for Make`);
  }
});
