import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesContent = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(new URL('./firebase-blueprint.json', import.meta.url), 'utf8'));

test('firestore.rules includes default-deny safety net and rules_version 2', () => {
  assert.match(rulesContent, /rules_version\s*=\s*'2';/);
  assert.match(rulesContent, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('every collection in firebase-blueprint.json has an explicit match block in firestore.rules', () => {
  const collections = Object.keys(blueprint.firestore);
  for (const path of collections) {
    assert.ok(
      rulesContent.includes(`match ${path}`),
      `Missing match block for collection ${path}`
    );
  }
});

test('Dirty Dozen security invariants are structurally enforced in firestore.rules', () => {
  // 1 & 3: Verified email required for writes and admin check
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);
  // 2: Strict hasAll & hasOnly prevent shadow/ghost fields
  assert.match(rulesContent, /data\.keys\(\)\.hasAll/);
  assert.match(rulesContent, /data\.keys\(\)\.hasOnly/);
  // 4: ID regex guard
  assert.match(rulesContent, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
  // 5: Self-assigned role blocked on user creation
  assert.match(rulesContent, /incoming\(\)\.role == 'analyst' \|\| isAdmin\(\)/);
  // 6: Server timestamp enforcement
  assert.match(rulesContent, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesContent, /incoming\(\)\.updatedAt == request\.time/);
  // 7: CAPA parent existence check (exists / existsAfter)
  assert.match(rulesContent, /existsAfter\(\/databases\/\$\(database\)\/documents\/monitoring_logs\/\$\(incoming\(\)\.logId\)\)/);
  // 8: Terminal state locking on closed CAPAs
  assert.match(rulesContent, /existing\(\)\.status != 'closed'/);
  // 9 & 10: Action-based affectedKeys().hasOnly() + ownerId immutability
  assert.match(rulesContent, /affectedKeys\(\)\.hasOnly/);
  assert.match(rulesContent, /incoming\(\)\.ownerId == existing\(\)\.ownerId/);
  // 11 & 12: No blanket isSignedIn() list rules
  assert.doesNotMatch(rulesContent, /allow list:\s*if isSignedIn\(\);/);
  // Catalog items allow standard thresholds alongside areas, equipment, and personnel
  assert.match(rulesContent, /data\.itemType in \['area', 'equipment', 'personnel', 'standard'/);
});
