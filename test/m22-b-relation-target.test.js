// A requiredWhen TARGET is presence only (hamr 2026-12-01: "yeah, just shape, fix it"): signed as text with no bound and no read option, whatever kind the AI proposed.
// Live defect: run mx515syg signed refund_amount as money "$" though the page writes "Refund amount: 24.50" with no "$"; the close then failed 3 times until the worker wrote "$24.50", a sign not on the page.
// The REAL shape-map answer of that draft (panel session smx5150fapahj) is tests/fixtures/m22-b-relation-target/shape-map.raw.json. $0, no provider.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CheckBlock } from '../src/checkblock.js';
import { buildShapes } from '../src/shapebuild.js';
import { createRubric, checkStep } from 'bareguard';
import { shapeItemCheck, shapePartOf } from '../src/shaperows.js';
import { plainStepGap } from '../src/rubricstep.js';

const D = new URL('./fixtures/m22-b-relation-target/', import.meta.url);
const TEXT = readFileSync(new URL('orders.txt', D), 'utf8');
const RAW = JSON.parse(readFileSync(new URL('shape-map.raw.json', D), 'utf8')).raw;
const NR = { max: 128, forbidden: ['.', ':', '[', ']'], reserved: null };
const LINES = [{ n: 1, text: 'List every order with its order id, order date, ship date, status and refund amount.', rules: ['the ship date is after the order date', 'no order is listed twice', 'if the status is refunded, give the refund amount in full'] }];

function draft() {
  const b = new CheckBlock({ texts: { Orders: TEXT }, labels: ['Orders'], asks: false, split: true });
  b.fromJob(LINES); b.setGuards(['changed-from-seed'], ['output/']); b.reconcile();
  const left = b.shapeCandidates();
  b.setShape(buildShapes({ lines: LINES, labels: ['Orders'], suggestions: [JSON.parse(RAW).shapes[0]], nameRules: NR, relationOnly: left.filter((x) => /** @type {any} */ (x).relationOnly === true) }));
  b.reconcile();
  return b;
}
const item = (/** @type {string} */ id, /** @type {string} */ status, /** @type {any} */ extra = {}) => ({ order_id: id, order_date: '2026-11-02', ship_date: '2026-11-04', status, ...extra });

test('REAL live shape-map: the requiredWhen target refund_amount signs as plain text, relation kept, rubric accepted', () => {
  const close = draft().closeView();
  const part = close.stages.flatMap((/** @type {any} */ s) => s.params.parts ?? []).find((/** @type {any} */ p) => p.class === 'shape');
  const amount = part.fields.find((/** @type {any} */ x) => x.name === 'refund_amount');
  assert.deepEqual(amount.spec, { kind: 'text' }, 'presence only: no currency, no decimal, no bound');
  assert.deepEqual(part.relations.filter((/** @type {any} */ r) => r.kind === 'requiredWhen'), [{ rule: 3, kind: 'requiredWhen', target: 'refund_amount', field: 'status', in: ['refunded'] }]);
  assert.doesNotThrow(() => createRubric({ schema: 1, goal: 'shape', inputs: [], checkpoints: { s: { gating: false, checks: [shapeItemCheck(shapePartOf(close.stages[0].params), 'shape')] } } }));
});

test('REAL bareguard grade: "24.50" with no sign is GREEN on a refunded item; a refunded item with no amount is RED in plain words', async () => {
  const close = draft().closeView();
  const st = close.stages[0];
  const grade = async (/** @type {any[]} */ results) => {
    const part = shapePartOf(st.params);
    const rubric = createRubric({ schema: 1, goal: 'shape', inputs: [], checkpoints: { s: { gating: false, checks: [shapeItemCheck(part, 'shape')] } } });
    const res = await checkStep(rubric, 's', { results }, { inputs: {} });
    return { gapLines: res.full.gaps.filter((/** @type {any} */ g) => g.check === 'itemShape').flatMap((/** @type {any} */ g) => plainStepGap(1, 'empty', g, st.params).split('\n')) };
  };
  const ok = await grade([item('A-101', 'paid'), item('A-102', 'refunded', { refund_amount: '24.50' })]);
  assert.equal([...ok.gapLines].some((l) => /refund/.test(l)), false, [...ok.gapLines].join('\n'));
  const bad = await grade([item('A-101', 'paid'), item('A-102', 'refunded')]);
  assert.match([...bad.gapLines].join('\n'), /item 2: refund amount is missing \(status is refunded\)/);
});
