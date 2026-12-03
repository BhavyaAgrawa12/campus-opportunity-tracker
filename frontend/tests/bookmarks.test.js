import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveBookmarks } from '../src/utils/bookmarks.js';

test('a filtered-out bookmark keeps its saved listing', () => {
  const opportunity = { id: 'one', title: 'Internship' };
  assert.deepEqual(resolveBookmarks([{ opportunity_id: 'one', opportunity }], []), [opportunity]);
});

test('older ID-only guest bookmarks can use the current listing', () => {
  const opportunity = { id: 'two', title: 'Job' };
  assert.deepEqual(resolveBookmarks([{ opportunity_id: 'two' }], [opportunity]), [opportunity]);
});
