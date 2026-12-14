/* The 3D design engine for the Python server: the very same files the app runs (sim-engine.js,
   sim-agent.js, design-guard.js, maker-spec.js), so the server and the page always agree.

   One JSON request per line on stdin, one JSON answer per line on stdout:
     {"op": "init"}                                → {rules, tools}
     {"op": "guard", "text": …}                    → {block?, reply?, options?}
     {"op": "load", "design": …}                   → {design, state, test}
     {"op": "start_from", "preset": …, "name"?: …} → {design, state, test}
     {"op": "edit", "design": …, "input": …}       → {design, added, notes, state, test}
     {"op": "test", "design": …, "kg"?, "on"?, "push"?} → {verdict, headline, …}
     {"op": "spec", "design": …, "title"?, "notes"?}    → {title, pieces, joints, steps, test, verdict}
   A plain-language problem comes back as {"error": "…"}. */
'use strict';
const path = require('path');
const root = path.join(__dirname, '..', '..');
const S = require(path.join(root, 'sim-engine.js'));
const SA = require(path.join(root, 'sim-agent.js'));
const DG = require(path.join(root, 'design-guard.js'));
const MS = require(path.join(root, 'maker-spec.js'));

const view = d => ({ design: d, state: SA.stateForPrompt(d), test: SA.testSummary(d) });
const load = raw => {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.pieces)) return S.newDesign();
  return S.load(raw);
};

const ops = {
  init: () => ({ rules: SA.RULES, tools: SA.TOOLS.map(t => ({ name: t.name, description: t.description, input_schema: t.inputSchema })) }),
  guard: q => DG.checkRequest(q.text) || {},
  load: q => { const d = load(q.design); const g = DG.checkDesign(d); return Object.assign(view(d), g.ok ? {} : { warning: g.text }); },
  start_from: q => {
    if (!S.TEMPLATES[q.preset]) throw new Error(`Unknown preset. Presets: ${Object.keys(S.TEMPLATES).join(', ')}.`);
    const d = S.template(q.preset);
    if (q.name) d.name = String(q.name).slice(0, 60);
    return view(d);
  },
  edit: q => { const r = SA.applyEdit(load(q.design), q.input || {}); return Object.assign(view(r.design), { added: r.added, notes: r.notes }); },
  test: q => {
    const d = load(q.design), on = q.on ? SA.find(d, q.on) : null;
    if (q.on && !on) throw new Error(`There is no piece called "${q.on}".`);
    const t = S.test(d, { kg: +q.kg || 30, target: on ? on.id : undefined, push: +q.push || 0 });
    return { verdict: t.verdict, headline: t.headline, maxKg: t.maxKg, pushToTipKg: t.pushKg, issues: t.issues.slice(0, 6).map(x => x.level + ': ' + x.text) };
  },
  spec: q => {
    const d = load(q.design);
    if (!d.pieces.length) throw new Error('There is nothing to make a spec from yet: start from a preset or add pieces.');
    const t = S.test(d, { kg: 30 });
    if (!['holds', 'wobbles'].includes(t.verdict)) throw new Error(`Not yet: ${t.headline} Fix it before making the spec.`);
    const k = MS.makeSpec(d, { title: q.title, notes: q.notes });
    return { title: k.title, pieces: k.cut.reduce((a, g) => a + g.qty, 0), joints: k.joints.length, steps: k.steps.map(s => s.title), test: k.test.headline, verdict: t.verdict };
  },
};

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1);
    if (!line.trim()) continue;
    let out;
    try {
      const q = JSON.parse(line), f = ops[q.op];
      out = f ? f(q) : { error: `Unknown op ${q.op}` };
    } catch (e) { out = { error: String(e && e.message || e) }; }
    process.stdout.write(JSON.stringify(out) + '\n');
  }
});
process.stdin.on('end', () => process.exit(0));
