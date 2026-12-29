// Baseline-only CI probe. No application changes.
import test from 'node:test';
import assert from 'node:assert/strict';
test('baseline validation probe',()=>assert.ok(true));
