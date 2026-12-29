import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatReferenceBadgeLabel } from '../backend/index.js';

test('reference extension formatter returns empty when disabled', () => {
  assert.equal(formatReferenceBadgeLabel('Sample', false), '');
  assert.equal(formatReferenceBadgeLabel(' Sample ', true), '[Badge] Sample');
});
