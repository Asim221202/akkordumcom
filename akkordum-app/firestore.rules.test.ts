import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesContent = fs.readFileSync('./firestore.rules', 'utf8');

test('Pillar 1 & Global Safety Net: Default-deny catch-all exists at top of rules', () => {
  assert.match(rulesContent, /rules_version = '2';/);
  assert.match(rulesContent, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
});

test('Pillar 2 & 5: Dirty Dozen #1 (Shadow Field Injection) blocked by hasAll and hasOnly on all entities including coverUrl', () => {
  assert.match(rulesContent, /function isValidArtist\(data\)[\s\S]*?data\.keys\(\)\.hasAll\([\s\S]*?data\.keys\(\)\.hasOnly\([\s\S]*?'coverUrl'/);
  assert.match(rulesContent, /function isValidAlbum\(data\)[\s\S]*?data\.keys\(\)\.hasAll\([\s\S]*?data\.keys\(\)\.hasOnly\([\s\S]*?'coverUrl'/);
  assert.match(rulesContent, /function isValidSong\(data\)[\s\S]*?data\.keys\(\)\.hasAll\([\s\S]*?data\.keys\(\)\.hasOnly\([\s\S]*?'coverUrl'/);
  assert.match(rulesContent, /data\.coverUrl is string && data\.coverUrl\.size\(\) <= 500/);
  assert.match(rulesContent, /function isValidUserProfile\(data\)[\s\S]*?data\.keys\(\)\.hasAll\([\s\S]*?data\.keys\(\)\.hasOnly\(/);
});

test('Pillar 3: Dirty Dozen #6 (Resource Poisoning via 2KB ID) blocked by isValidId regex and size guard', () => {
  assert.match(
    rulesContent,
    /function isValidId\(id\) \{\s*return id is string && id\.size\(\) >= 1 && id\.size\(\) <= 128 && id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\);\s*\}/
  );
});

test('Pillar 4 & Email Spoofing Guard: Dirty Dozen #2 & #3 blocked by email_verified and authorUid check', () => {
  assert.match(rulesContent, /function isVerifiedUser\(\) \{\s*return isSignedIn\(\) && request\.auth\.token\.email_verified == true;\s*\}/);
  assert.match(rulesContent, /incoming\(\)\.authorUid == request\.auth\.uid/);
  assert.match(rulesContent, /incoming\(\)\.authorUid == existing\(\)\.authorUid/);
});

test('Pillar 6: Dirty Dozen #4 & #5 (PII Blanket Read & Self-Assigned Admin) blocked', () => {
  assert.match(rulesContent, /match \/users\/\{userId\}[\s\S]*?request\.auth\.uid == userId/);
  assert.match(rulesContent, /match \/admins\/\{adminId\}[\s\S]*?allow create, update, delete: if false;/);
});

test('Pillar 7 & 8: Batch Atomicity (existsAfter) and Query Enforcer on list', () => {
  assert.match(rulesContent, /existsAfter\(\/databases\/\$\(database\)\/documents\/artists\//);
  assert.match(rulesContent, /allow list: if existing\(\)\.isPublished == true \|\|/);
});

test('Temporal Integrity & Action-Based Updates: Dirty Dozen #7, #8, #9, #11, #12 blocked', () => {
  assert.match(rulesContent, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesContent, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rulesContent, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rulesContent, /data\.difficulty in \['Asan', 'Orta', 'Çətin'\]/);
  assert.match(rulesContent, /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['viewsCount', 'updatedAt'\]\)/);
});
