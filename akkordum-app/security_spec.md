# Security Specification — Akorlar.az (Cloud Firestore)

## 1. Data Invariants

1. **Global Default-Deny**: All paths not explicitly matched under `/databases/{database}/documents` are unconditionally denied (`allow read, write: if false;`).
2. **Verified Identity & Anti-Spoofing**: Every write operation requires a signed-in user with a verified email (`request.auth != null && request.auth.token.email_verified == true`). Bootstrapped admin access (`rahimasim15@gmail.com`) also requires `request.auth.token.email_verified == true`.
3. **Strict Schema & Anti-Shadow-Fields**: Every `create` and `update` on `/songs/{songId}`, `/artists/{artistId}`, `/albums/{albumId}`, and `/users/{userId}` invokes a dedicated `isValid[Entity](incoming())` blueprint enforcing `keys().hasAll(...)`, `keys().hasOnly(...)`, strict field types, and bounded string sizes (`.size() <= maxLength`).
4. **Immutable Ownership & Temporal Integrity**:
   - On `create`, `authorUid` (or `uid`) must equal `request.auth.uid`, and `createdAt == request.time && updatedAt == request.time`.
   - On `update`, `incoming().authorUid == existing().authorUid`, `incoming().createdAt == existing().createdAt`, and `incoming().updatedAt == request.time`.
5. **PII Isolation (`/users/{userId}`)**: User profiles contain `email` (PII). Reads (`get` and `list`) are strictly restricted to the document owner (`request.auth.uid == userId`) or `isAdmin()`. Self-assigned privilege escalation is impossible because `/users/{userId}` forbids `role` or `isAdmin` fields, and `/admins/{adminId}` is strictly read-only for clients.
6. **Query Enforcer on `list`**: `allow list` on `/songs`, `/artists`, and `/albums` evaluates `resource.data.isPublished == true || (isVerifiedUser() && resource.data.authorUid == request.auth.uid) || isAdmin()` without any `get()` or `exists()` calls inside `list`.

---

## 2. The "Dirty Dozen" Payloads

1. **Shadow Field Injection on Song Create**: Adding `{ "isVerified": true }` to `/songs/song_1` -> Rejected by `data.keys().hasOnly(...)`.
2. **Unverified Email Admin Spoof**: Token with `email: "rahimasim15@gmail.com"` but `email_verified: false` attempting to delete `/songs/song_1` -> Rejected by `isVerifiedUser()`.
3. **Identity Spoofing on Song Create**: Setting `authorUid: "victim_uid"` when `request.auth.uid == "attacker_uid"` -> Rejected by `incoming().authorUid == request.auth.uid`.
4. **Cross-User PII Read (`/users/victim_uid`)**: Authenticated user `attacker_uid` calling `get` on `/users/victim_uid` -> Rejected by `request.auth.uid == userId || isAdmin()`.
5. **Self-Assigned Admin Escalation (`/admins/attacker_uid`)**: Authenticated user attempting to `create` `/admins/attacker_uid` -> Rejected by `allow write: if false;` on `/admins/{adminId}`.
6. **Resource Poisoning (2KB Document ID)**: Creating `/songs/{2000_char_id}` -> Rejected by `isValidId(songId)` (`id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\-]+$')`).
7. **Value Poisoning on Update**: Updating `title` on `/songs/song_1` with an integer `99999` or a 50,000-character string -> Rejected by `isValidSong(incoming())` wrapping the `allow update` block.
8. **Immortal Field Tampering (`createdAt` / `authorUid`)**: Updating `createdAt` or `authorUid` on `/songs/song_1` -> Rejected by `incoming().createdAt == existing().createdAt && incoming().authorUid == existing().authorUid`.
9. **Client Timestamp Forgery**: Providing a past/future timestamp instead of `request.time` for `createdAt` or `updatedAt` -> Rejected by `incoming().createdAt == request.time` / `incoming().updatedAt == request.time`.
10. **Unpublished Data Scraping via `list`**: Querying `/songs` where `isPublished == false` belonging to another user -> Rejected by `allow list: if resource.data.isPublished == true || ...`.
11. **Difficulty Enum Bypass**: Creating a song with `difficulty: "Impossible"` -> Rejected by `data.difficulty in ['Asan', 'Orta', 'Çətin']`.
12. **Unauthorized View Counter Tampering**: Non-owner attempting to modify `title` while pretending to increment `viewsCount` -> Rejected by `affectedKeys().hasOnly(['viewsCount', 'updatedAt'])`.
