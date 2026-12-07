# Security Specification — POPKOTA Klasemen & Statistik Atlet

## 1. Data Invariants
1. **Admin-Only Tournament Mutations**: Only verified administrators (`request.auth.token.email_verified == true` and bootstrapped admin email `mochamad821@guru.smp.belajar.id` or listed in `/admins/{uid}`) may create, update, or delete `sports`, `contingents`, `athletes`, `matches`, and `notifications`.
2. **Public Scoreboard Read Boundary**: Public spectators can read `sports`, `contingents`, `athletes`, `matches`, and `notifications` only when `resource.data.visibility == 'public'`. No PII is ever stored in public collections.
3. **PII Isolation**: User email addresses are isolated in `/users/{userId}/private/{docId}` and readable/writable solely by `isOwner(userId)` or `isAdmin()`.
4. **Relational Integrity**: Every `athlete` references an existing `contingents/{contingentId}` and `sports/{sportId}`; every `match` references an existing `sports/{sportId}`; every `notification` references an existing `matches/{matchId}` (enforced via `exists()` / `existsAfter()`).
5. **Terminal State Locking**: Once a `match` reaches `status == 'finished'`, non-admin updates are blocked and even admin edits must pass strict `isValidMatch()` validation and `request.time` temporal checks.
6. **Strict Timestamp & Schema Enforcement**: Every document creation requires `createdAt`/`updatedAt == request.time`, exact `keys().hasAll(...) && keys().hasOnly(...)`, bounded strings, bounded arrays (`<= 12`), and non-negative numeric counters.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Match Creation**: Unauthenticated client writes `{ id: "m1", ... }` to `/matches/m1` -> DENIED.
2. **Non-Admin Score Tampering**: Verified non-admin user updates `scoreA: 99` on `/matches/m1` -> DENIED.
3. **Shadow Field Injection**: Authenticated user injects `{ isVerified: true, ghostField: "x" }` on `/users/{uid}` -> DENIED (`hasOnly` check).
4. **Email Spoofing (Unverified)**: User with `email: "mochamad821@guru.smp.belajar.id"` and `email_verified: false` attempts admin write -> DENIED.
5. **Self-Assigned Admin Escalation**: Non-admin user writes `{ uid: auth.uid, role: "admin" }` to `/admins/{auth.uid}` -> DENIED.
6. **PII Cross-User Read**: Authenticated user A reads `/users/userB/private/info` -> DENIED.
7. **ID Poisoning**: Admin attempts write to `/sports/${'a'.repeat(500)}` or `/sports/bad$id` -> DENIED (`isValidId`).
8. **Type/Value Poisoning on Update**: Update `winnerSide` on `/matches/m1` with boolean `true` or 10KB string -> DENIED (`isValidMatch`).
9. **Client-Spoofed Timestamp**: Create notification with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> DENIED.
10. **Orphaned Notification**: Create notification referencing non-existent `matchId: "nonexistent"` -> DENIED (`exists` / `existsAfter`).
11. **Unbounded Array Exhaustion**: Create athlete with `performanceScores` of length 50 -> DENIED (`size() <= 12`).
12. **Blanket User List Scraping**: Non-admin user runs `list` query on `/users` -> DENIED.
