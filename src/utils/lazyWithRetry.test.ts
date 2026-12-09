import assert from 'node:assert/strict';
import test from 'node:test';
import { isStaleBundleError } from './lazyWithRetry';

test('isStaleBundleError detects stale dynamic imports and mismatched React hook errors', () => {
  assert.equal(
    isStaleBundleError(new Error('Failed to fetch dynamically imported module: /x.js')),
    true
  );
  assert.equal(
    isStaleBundleError(new Error('error loading dynamically imported module: /chunk.js')),
    true
  );
  assert.equal(
    isStaleBundleError(new Error('Invalid hook call. Hooks can only be called inside of the body of a function component.')),
    true
  );
  assert.equal(
    isStaleBundleError(new TypeError("Cannot read properties of null (reading 'useState')")),
    true
  );
  assert.equal(isStaleBundleError(new Error('Normal validation error')), false);
  assert.equal(isStaleBundleError('non-error string'), false);
});
