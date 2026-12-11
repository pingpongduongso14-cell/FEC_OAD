# Security Specification — FEC (Facilities and Environmental Conditions · ISO 17025/GLP)

## 1. Data Invariants
1. Every document in `monitoring_logs`, `capa_tickets`, `saved_reports`, `catalog_items`, and `access_policies` MUST have `ownerId == request.auth.uid` on create and `ownerId` is immutable on update (PII such as `email` in `access_policies` is strictly restricted to owner/admin reads).
2. All authenticated write operations require a verified email (`request.auth.token.email_verified == true`).
3. Every `capa_tickets/{capaId}` document MUST reference a valid `logId` that exists in `monitoring_logs/{logId}` (verified via `exists()` or `existsAfter()` during atomic batch creation) and belongs to the same owner.
4. Once a `capa_tickets` document reaches terminal status `'closed'`, non-admin users CANNOT modify it further (Terminal State Locking).
5. All `createdAt` timestamps MUST equal `request.time` on create and remain immutable on update; `updatedAt` MUST equal `request.time` on create and update.
6. User profiles in `/users/{userId}` forbid self-assigning `'lab_manager'` role during creation (must be `'analyst'`, unless bootstrapped admin).
7. All `allow list` rules explicitly enforce `resource.data.ownerId == request.auth.uid || isAdmin()`, never blanket `isSignedIn()`.
8. Every string field enforces strict `.size()` caps matching `firebase-blueprint.json` verbatim, and every ID path variable enforces `isValidId(id)`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Create**: Creating `/monitoring_logs/log-1` with `ownerId: "victim-uid"` while signed in as `"attacker-uid"` -> `PERMISSION_DENIED`.
2. **Ghost / Shadow Field Injection**: Creating `/monitoring_logs/log-2` with an extra undeclared field `isApproved: true` -> `PERMISSION_DENIED`.
3. **Unverified Email Bypass**: Admin email with `email_verified: false` attempting write -> `PERMISSION_DENIED`.
4. **Path ID Poisoning**: Creating `/monitoring_logs/bad$id..with..chars` or a 200-char ID -> `PERMISSION_DENIED`.
5. **Privilege Escalation on Profile Create**: Creating `/users/{uid}` with `role: "lab_manager"` as non-admin -> `PERMISSION_DENIED`.
6. **Client Timestamp Forgery**: Creating `/monitoring_logs/log-3` with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
7. **Orphaned CAPA Creation**: Creating `/capa_tickets/capa-1` referencing non-existent `logId: "ghost-log"` -> `PERMISSION_DENIED`.
8. **Terminal State Violation**: Updating a `/capa_tickets/{id}` whose existing status is `'closed'` back to `'open'` as non-admin -> `PERMISSION_DENIED`.
9. **Value Poisoning on Update**: Updating `/capa_tickets/{id}` allowed field `rootCause` with a 2000-character string or boolean -> `PERMISSION_DENIED`.
10. **Immutable Owner Mutation**: Updating `/monitoring_logs/{id}` to change `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
11. **Cross-User PII / Profile Read**: Reading `/users/{otherUid}` as a different non-admin user -> `PERMISSION_DENIED`.
12. **Unscoped List Scraping**: Querying `monitoring_logs` without `where('ownerId', '==', uid)` as a non-admin user -> `PERMISSION_DENIED`.
