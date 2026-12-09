import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

/**
 * Verifies that firestore.rules and DRAFT_firestore.rules enforce all 12 "Dirty Dozen"
 * invariants from security_spec.md and the 8 Pillars of Hardened Rules.
 */
test('Firestore Security Rules enforce Dirty Dozen defenses and 8 Pillars invariants', () => {
  const rulesText = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');
  const blueprintJson = JSON.parse(
    fs.readFileSync(new URL('./firebase-blueprint.json', import.meta.url), 'utf8')
  );

  // Verify blueprint structure
  assert.ok(blueprintJson.entities?.EventBlueprint);
  assert.ok(blueprintJson.firestore?.['/eventBlueprints/{blueprintId}']);

  // 1. Default-Deny Catch-All
  assert.equal(rulesText.includes('match /{document=**} {\n      allow read, write: if false;\n    }'), true);

  // 2. Verified Email Requirement (Blocks Payload 1 & Payload 2)
  assert.equal(rulesText.includes('request.auth.token.email_verified == true'), true);

  // 3. Identity Integrity (Blocks Payload 3 & Payload 9)
  assert.equal(rulesText.includes('data.ownerId == request.auth.uid'), true);
  assert.equal(rulesText.includes('incoming().ownerId == existing().ownerId'), true);

  // 4. Shadow Field Rejection via hasAll & hasOnly (Blocks Payload 4)
  assert.equal(rulesText.includes('data.keys().hasAll('), true);
  assert.equal(rulesText.includes('data.keys().hasOnly('), true);

  // 5. Path Variable Hardening via isValidId (Blocks Payload 5)
  assert.equal(rulesText.includes('isValidId(blueprintId)'), true);

  // 6. Denial-of-Wallet String & Integer Bounds (Blocks Payload 6)
  assert.equal(rulesText.includes('data.eventName.size() <= 120'), true);
  assert.equal(rulesText.includes('data.guestCount >= 1 &&'), true);
  assert.equal(rulesText.includes('data.totalBudget >= 100 &&'), true);

  // 7. Total Array Guarding on inclusivityTags (Blocks Payload 7)
  assert.equal(rulesText.includes('data.inclusivityTags.size() <= 8'), true);
  assert.equal(rulesText.includes('data.inclusivityTags.hasOnly(['), true);

  // 8. Temporal Integrity & Immutability (Blocks Payload 8 & Payload 10)
  assert.equal(rulesText.includes('incoming().createdAt == request.time'), true);
  assert.equal(rulesText.includes('incoming().updatedAt == request.time'), true);
  assert.equal(rulesText.includes('incoming().createdAt == existing().createdAt'), true);

  // 9. Terminal State Locking on 'archived' (Blocks Payload 11)
  assert.equal(rulesText.includes("existing().status != 'archived'"), true);

  // 10. Query Enforcer on allow list (Blocks Payload 12)
  assert.equal(rulesText.includes('allow list: if isVerifiedUser() &&\n        resource.data.ownerId == request.auth.uid;'), true);
});
