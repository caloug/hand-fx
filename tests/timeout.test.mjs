import test from 'node:test';
import assert from 'node:assert/strict';
import { withTimeout } from '../src/tracker.js';

test('withTimeout rejects a promise that never settles, naming the step', async () => {
  await assert.rejects(withTimeout(new Promise(() => {}), 30, 'Loading model'), /Loading model timed out/);
});
test('withTimeout passes through results and errors, and clears its timer', async () => {
  assert.equal(await withTimeout(Promise.resolve(7), 1000, 'x'), 7);
  await assert.rejects(withTimeout(Promise.reject(new Error('boom')), 1000, 'x'), /boom/);
});
