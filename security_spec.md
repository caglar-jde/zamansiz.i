# Firestore Security Specification (`archiveEntries`)

## 1. Data Invariants
1. Every document in `/archiveEntries/{entryId}` MUST belong strictly to its creator (`ownerId == request.auth.uid`).
2. No unauthenticated user may read, list, create, update, or delete any document in `/archiveEntries`.
3. No authenticated user may read, list, update, or delete another user's archive entry.
4. `ownerId`, `id`, and `createdAt` are strictly immutable after creation.
5. `createdAt` and `updatedAt` MUST match `request.time` (server timestamp only — client-forged timestamps are rejected).
6. Document ID `{entryId}` and `id` / `ownerId` MUST match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
7. All strings enforce explicit `.size()` bounds; `category` and `visualDensity` enforce strict allowlists; `snapshot.scenes` is strictly bounded to 1–12 scene maps.
8. Unknown/shadow fields (e.g., `isAdmin`, `role`, `isVerified`) MUST be rejected on both `create` and `update`.
9. Standard writes require `request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read/write**: `auth = null` attempting `get`, `list`, or `create` -> `PERMISSION_DENIED`.
2. **Unverified email write**: `auth.token.email_verified = false` attempting `create` -> `PERMISSION_DENIED`.
3. **Identity spoofing on create**: `ownerId = "other-user-uid"` while `auth.uid = "user-a"` -> `PERMISSION_DENIED`.
4. **Cross-tenant read**: `user-b` calling `get` on `user-a`'s entry -> `PERMISSION_DENIED`.
5. **Cross-tenant list scrape**: `user-b` running unfiltered `list` on `/archiveEntries` -> `PERMISSION_DENIED`.
6. **Shadow field injection on create**: valid entry plus `{ isAdmin: true }` -> `PERMISSION_DENIED`.
7. **Shadow field injection on update**: valid Drive sync update plus `{ role: "admin" }` -> `PERMISSION_DENIED`.
8. **Immutable field tampering on update**: changing `ownerId`, `id`, or `createdAt` -> `PERMISSION_DENIED`.
9. **Client-forged timestamp**: `createdAt` or `updatedAt` set to a client-provided past/future timestamp instead of `request.time` -> `PERMISSION_DENIED`.
10. **Path ID poisoning**: `{entryId}` containing invalid chars or >128 bytes (e.g. `../admin` or 200-char string), or `data.id != entryId` -> `PERMISSION_DENIED`.
11. **Value/Enum poisoning**: `category = "hacked"` or `topic` exceeding 300 chars or `videoSizeBytes = -5` -> `PERMISSION_DENIED`.
12. **Unbounded array / blob stuffing**: `snapshot.scenes` with >12 items or non-map element -> `PERMISSION_DENIED`.
