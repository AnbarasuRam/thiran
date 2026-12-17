// The instruction books: every kit, size and way makes a sound PDF with one page per step.
const test = require('node:test');
const assert = require('node:assert');
const K = require('../kits.js'), M = require('../maker-spec.js'), B = require('../build-pack.js'), Man = require('../manual.js');

const jpeg = { jpeg: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), w: 4, h: 3 };  // a stand-in picture
function book(kit, sz, how) {
  const d = K.design(kit.id, sz.id), sp = M.makeSpec(d);
  const pk = B.makePack(d, sp, { level: how === 'make' ? 'make' : 'cut', tools: 'kit', builders: 'children' });
  const shop = how === 'make' ? B.makePack(d, sp, { level: 'print', tools: 'own', hardware: false, finish: false, builders: 'children' }) : null;
  const plan = Man.plan(d, sp, pk, { build: how, kitName: kit.name, sizeLabel: sz.label, color: kit.color, shop });
  const imgs = { cover: jpeg, steps: sp.steps.map(() => jpeg), pieces: Object.fromEntries(d.pieces.map(p => [p.id, jpeg])) };
  return { d, sp, plan, bytes: Man.pdf(plan, imgs) };
}
const text = b => Buffer.from(b).toString('latin1');

test('every kit, size and way makes a PDF whose cross-reference table points at its objects', () => {
  for (const kit of K.KITS) for (const sz of kit.sizes) for (const how of ['assemble', 'make']) {
    const { sp, plan, bytes } = book(kit, sz, how), s = text(bytes), name = `${kit.id} ${sz.id} ${how}`;
    assert.ok(s.startsWith('%PDF-1.4') && s.trimEnd().endsWith('%%EOF'), name);
    const xref = +/startxref\n(\d+)/.exec(s)[1];
    assert.ok(s.startsWith('xref', xref), `${name}: startxref`);
    const rows = s.slice(xref).split('\n').slice(3).filter(l => / 00000 n $/.test(l));
    rows.forEach((r, i) => assert.ok(s.startsWith(`${i + 1} 0 obj`, +r.slice(0, 10)), `${name}: object ${i + 1}`));
    const pages = +/\/Count (\d+)/.exec(s)[1];
    assert.ok(pages >= 4 + sp.steps.length, `${name}: a page for every step`);
    assert.equal(plan.steps.length, sp.steps.length);
    assert.ok(plan.steps.every(st => st.pieces.length && st.todo.length >= 1), `${name}: every step says what to take and do`);
    if (how === 'make') {
      assert.ok(plan.shop.timber.length && plan.cut.length, `${name}: a shopping list and the pieces to cut`);
      assert.ok(/Buy it locally/.test(s) && /Cut the pieces/.test(s), `${name}: make pages`);
      assert.ok(!plan.tools.some(t => /jigsaw/i.test(t.what)), `${name}: hand tools only`);
      assert.ok(plan.tools.filter(t => /saw|drill|chisel/i.test(t.what)).every(t => t.adult), `${name}: saws and drills are for adults`);
    } else assert.ok(!/Buy it locally/.test(s), `${name}: no shopping list in the Assemble book`);
  }
});

test('the screws in a step add up to the screws in the book, and the text is what Helvetica can show', () => {
  const { d, plan } = book(K.get('coop'), K.get('coop').sizes[1], 'assemble');
  const screws = d.joints.filter(j => j.type === 'screw').reduce((a, j) => a + j.count, 0);
  const inSteps = plan.steps.flatMap(s => s.hardware).filter(h => /^screw/.test(h.key)).reduce((a, h) => a + h.n, 0);
  assert.equal(inSteps, screws);
  assert.equal(Man.clean('Ø8 × 40 mm → 7.6° 🎉'), 'Ø8 × 40 mm -> 7.6°');
});

test('a curved piece gets a full-size template, tiled over A4 sheets, at 1 mm to 1 mm', () => {
  const kit = K.get('rocker'), sz = kit.sizes[0];
  const { plan, bytes } = book(kit, sz, 'make'), s = text(bytes);
  // Both runners are the same curve: one template, cut 2.
  assert.equal(plan.curves.length, 1);
  assert.equal(plan.curves[0].qty, 2);
  assert.deepEqual(plan.curves[0].names, ['Left runner', 'Right runner']);
  // A 480 mm runner needs two A4 sheets, each says so and carries the 50 mm check bar.
  const sheets = s.match(/\(Full-size template: Left runner and Right runner\) Tj/g) || [];
  assert.equal(sheets.length, 2);
  assert.ok(/\(Sheet 1 of 2 /.test(s) && /\(Sheet 2 of 2 /.test(s));
  const bar = (50 * 72 / 25.4).toFixed(3).replace(/0+$/, '');
  assert.ok(s.includes(` ${bar} 3 re`), 'the check bar is 50 mm');
  // The dowel holes are marked.
  assert.ok(/Ø8 hole into the edge, 25 deep/.test(Buffer.from(bytes).toString('latin1').replace(/\xd8/g, 'Ø')));
  // No template in the Assemble book: its pieces come cut.
  assert.ok(!/Full-size template/.test(text(book(kit, sz, 'assemble').bytes)));
});
