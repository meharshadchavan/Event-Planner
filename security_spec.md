# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every path not explicitly matched under `/databases/{database}/documents` is unconditionally denied (`allow read, write: if false;`).
2. **Verified Owner Identity**: Only authenticated users with `request.auth != null` and `request.auth.token.email_verified == true` may create, read, update, or delete their own `/eventBlueprints/{blueprintId}` documents (`ownerId == request.auth.uid`).
3. **Path Variable Hardening (ID Poisoning Guard)**: Every single-document operation (`get`, `create`, `update`, `delete`) validates `isValidId(blueprintId)` (`blueprintId is string && blueprintId.size() >= 1 && blueprintId.size() <= 128 && blueprintId.matches('^[a-zA-Z0-9_\\-]+$')`).
4. **Strict Schema & Anti-Update-Gap**: `isValidEventBlueprint(data)` is enforced on both `create` and `update`, verifying `hasAll` and `hasOnly` for all 17 required keys, exact string length bounds, integer bounds (`guestCount` 1..100000, `totalBudget` 100..10000000), enum memberships (`eventType`, `currency`, `status`), and bounded allowlisted array `inclusivityTags` (`size() <= 8` and `.hasOnly(...)`).
5. **Temporal & Ownership Immutability**: On `create`, `createdAt == request.time` and `updatedAt == request.time` and `status == 'active'`. On `update`, `ownerId == existing().ownerId`, `createdAt == existing().createdAt`, and `updatedAt == request.time`.
6. **Terminal State Locking**: Once a blueprint transitions to `status == 'archived'`, no further updates are permitted (`existing().status != 'archived'`).
7. **Query Enforcer on List**: `allow list` strictly requires `isSignedIn() && isVerifiedUser() && resource.data.ownerId == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Payload 1 (Unauthenticated Write)**: `auth = null` attempting to create `/eventBlueprints/bp_1` -> `PERMISSION_DENIED`.
2. **Payload 2 (Unverified Email Spoof)**: `auth = { uid: 'user_1', token: { email_verified: false } }` attempting to create `/eventBlueprints/bp_1` -> `PERMISSION_DENIED`.
3. **Payload 3 (Cross-User Identity Spoofing on Create)**: `auth.uid = 'user_1'` creating document with `ownerId: 'user_2'` -> `PERMISSION_DENIED`.
4. **Payload 4 (Shadow / Ghost Field Injection)**: Valid payload plus `isAdmin: true` ghost key -> `PERMISSION_DENIED` via `hasOnly()`.
5. **Payload 5 (ID Poisoning Attack)**: Creating document with invalid path ID `bp$bad!id` -> `PERMISSION_DENIED` via `isValidId()`.
6. **Payload 6 (Denial-of-Wallet String Overflow)**: `eventName` with 500 characters (exceeds `maxLength: 120`) -> `PERMISSION_DENIED`.
7. **Payload 7 (Array Poisoning Attack)**: `inclusivityTags` containing unauthorized string `'MaliciousTag'` or > 8 elements -> `PERMISSION_DENIED`.
8. **Payload 8 (Client Timestamp Forgery)**: Creating document with forged past/future `createdAt` != `request.time` -> `PERMISSION_DENIED`.
9. **Payload 9 (Ownership Hijack on Update)**: Updating `ownerId` from `'user_1'` to `'attacker'` -> `PERMISSION_DENIED`.
10. **Payload 10 (Immutable `createdAt` Tampering)**: Updating `createdAt` during an `update` call -> `PERMISSION_DENIED`.
11. **Payload 11 (Terminal State Bypass)**: Updating an already `'archived'` blueprint -> `PERMISSION_DENIED`.
12. **Payload 12 (Cross-User Read / Unscoped List Scrape)**: `user_2` attempting `get` or unconstrained `list` on `user_1`'s blueprints -> `PERMISSION_DENIED`.
