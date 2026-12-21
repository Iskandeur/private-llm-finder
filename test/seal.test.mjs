import test from 'node:test'; import assert from 'node:assert';
import { recordSeal } from '../scripts/rank.mjs';

test('a record-only route is sealed only when every model of the provider is', () => {
  const of = (tee, e2ee) => recordSeal({ tee: { value: tee }, e2ee: { value: e2ee } });
  assert.deepStrictEqual(of('all-models', 'to-gateway'), { tee: true, e2ee: false });
  assert.deepStrictEqual(of('all-models', 'to-model'), { tee: true, e2ee: true });
  assert.deepStrictEqual(of('some-models', 'to-model'), { tee: false, e2ee: false });
});
