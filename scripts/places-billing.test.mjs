import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Places Text Search / Place Details. Geocoding and the Maps JS loader are
// separate SKUs and are not this guard.
const PLACES_CALL = /places\.googleapis\.com|places:searchText/;

function sourceFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...sourceFiles(full));
    else if (/\.(ts|tsx|js|mjs|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

test('the public reviews endpoint is gone', () => {
  assert.equal(fs.existsSync(path.join(root, 'api/reviews.ts')), false);
});

test('processor pages render the stored rating and do not fetch reviews', () => {
  const src = fs.readFileSync(path.join(root, 'src/pages/ProcessorDetail.tsx'), 'utf8');
  assert.match(src, /processor\.rating != null/);
  assert.match(src, /processor\.userRatingCount/);
  assert.match(src, /function StarRow/);
  assert.doesNotMatch(src, /fetch\s*\(/);
  assert.doesNotMatch(src, /\/api\/reviews/);
  assert.doesNotMatch(src, /places\.googleapis\.com/);
});

test('no public page or API route calls Places', () => {
  const files = [
    ...sourceFiles(path.join(root, 'src')),
    ...sourceFiles(path.join(root, 'api')),
  ];
  const hits = [];
  for (const file of files) {
    const rel = path.relative(root, file);
    // Admin "look up a plant" only. Not called when a processor page loads.
    if (rel === path.join('api', 'admin', 'promote.ts')) continue;
    const text = fs.readFileSync(file, 'utf8');
    if (PLACES_CALL.test(text)) hits.push(rel);
  }
  assert.deepEqual(hits, []);
});
