# TodoStock Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every workspace, inventory item, attached document, and stock movement belongs to a single verified `ownerId` matching `request.auth.uid` and `request.auth.token.email_verified == true`.
2. **Subscription Tamper-Resistance**: Clients cannot create, update, or delete `/subscriptions/{userId}` documents. Plan upgrades (`pro`, `business`) only occur through verified server-side payment confirmation.
3. **Master Gate Relational Integrity**: Subcollections under `/workspaces/{workspaceId}` verify via `get()` on single-document operations that the parent workspace exists and is owned by `request.auth.uid`, and verify on `list` queries via `resource.data.ownerId == request.auth.uid`.
4. **Temporal & Structural Integrity**: `createdAt` and `updatedAt` must equal `request.time`; `ownerId`, `workspaceId`, and `createdAt` are immutable after creation; all strings enforce strict `.size()` bounds and IDs match `^[a-zA-Z0-9_\\-]+$`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated read/write** on `/workspaces/ws-1` → `PERMISSION_DENIED`.
2. **Unverified email write** (`email_verified: false`) on `/users/{uid}` → `PERMISSION_DENIED`.
3. **Cross-user get** by User B on User A's `/users/{userA}` → `PERMISSION_DENIED`.
4. **Client self-upgrade** writing `plan: "business"` to `/subscriptions/{uid}` → `PERMISSION_DENIED`.
5. **Shadow field injection** adding `isAdmin: true` on `/users/{uid}` create → `PERMISSION_DENIED`.
6. **Owner spoofing** creating a workspace with `ownerId: "victim-uid"` → `PERMISSION_DENIED`.
7. **List query without owner filter** on `/workspaces` → `PERMISSION_DENIED`.
8. **ID poisoning** creating `/workspaces/invalid$$id!!` → `PERMISSION_DENIED`.
9. **Oversized payload** sending a 300KB string in `name` or `photoDataUrl` → `PERMISSION_DENIED`.
10. **Immutable field mutation** updating `ownerId` or `createdAt` on an existing item → `PERMISSION_DENIED`.
11. **Client-forged timestamp** setting `createdAt` to a past timestamp instead of `request.time` → `PERMISSION_DENIED`.
12. **Orphaned subcollection write** creating an item under a non-existent `workspaceId` → `PERMISSION_DENIED`.
