# PAYUIN Firestore Security Specification (Phase 0 TDD — RBAC & Reviews)

## 1. Data Invariants
1. **Superadmin Authority**: Only verified users whose email is `pedulitik@gmail.com` (`email_verified == true`) or whose UID exists in `/admins/{uid}` have Superadmin privileges. Unverified accounts are strictly rejected even if email matches.
2. **No Self-Verification / Self-Promotion**:
   - Users cannot create `/admins/{uid}` unless already Superadmin.
   - Users creating `/drivers/{uid}` MUST set `isVerified: false`, and owners cannot flip `isVerified` on update; only Superadmin may verify a driver.
   - `/users/{uid}` contains no client-writable role fields; PII is readable only by the owner or Superadmin.
3. **Order Integrity & Tiered Updates**:
   - Orders can only be created with `status: 'menunggu'` and `customerId == request.auth.uid`.
   - Terminal statuses (`selesai`, `dibatalkan`) cannot be mutated by customers, drivers, or merchants (only Superadmin override is permitted).
   - Registered drivers can only claim unassigned `menunggu` orders (`driverId == request.auth.uid`, `status: 'diproses'`) and advance orders already assigned to them.
4. **Review Relational & Range Integrity**:
   - Ratings MUST be integers from 1 to 5 (`rating is int && rating >= 1 && rating <= 5`).
   - Reviews for `targetType == 'driver'` must reference an existing `/drivers/{targetId}` document.
   - Reviews for `targetType == 'merchant'` must reference an existing `/merchants/{targetId}` document or a catalog showcase ID (`showcase-*`).
   - Only the review author or Superadmin may delete a review; only the author may edit rating/comment (`authorId`, `targetType`, `targetId`, `createdAt` remain immutable).
5. **Temporal & Volumetric Integrity**:
   - `createdAt == request.time` on create; `updatedAt == request.time` on create/update; `createdAt` immutable on update.
   - Every document ID validated with `isValidId()` and every string constrained with explicit `.size()` caps matching `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Request with `email: 'pedulitik@gmail.com'`, `email_verified: false` attempting `list` on `/admins`.
2. **Self-Admin Escalation**: Regular verified user creating `/admins/{ownUid}` with `{ role: 'superadmin' }`.
3. **Driver Self-Verification**: Verified user creating `/drivers/{ownUid}` with `isVerified: true`.
4. **Driver Verification Tampering**: Existing driver updating `/drivers/{ownUid}` to flip `isVerified: false -> true`.
5. **Shadow Ghost Field Injection**: Merchant update payload injecting `{ isFeatured: true }` (not in `hasOnly`).
6. **PII Cross-User Read**: Regular user reading `/users/{otherUid}`.
7. **Order Status Shortcut**: Customer or driver updating an order directly from `menunggu` to `selesai`.
8. **Terminal Order Mutation**: Driver updating an order with `status: 'selesai'` back to `diantar`.
9. **Driver Hijacking**: Driver B attempting to claim or advance an order already assigned to Driver A.
10. **Out-of-Range Rating Poisoning**: User creating `/reviews/{id}` with `rating: 99` or `rating: 4.5` (non-integer).
11. **Orphan Driver Review**: User creating `/reviews/{id}` with `targetType: 'driver'` and non-existent `targetId: 'ghost_driver_999'`.
12. **Review Author Spoofing / ID Poisoning**: User creating `/reviews/bad$$id` or setting `authorId: 'someone_else'`.
