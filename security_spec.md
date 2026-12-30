# Security Specification — dockplay Firestore Rules

## 1. Data Invariants
1. Public catalog collections (`public_site`, `games`, `banners`, `promotions`, `missions`, `vipLevels`, `paymentMethods`, `rewards_config`) are readable by all visitors so Netlify static hosting loads live site content from Firebase, but writable ONLY by verified Admin (`email_verified == true && email == 'marymdouskurny@gmail.com'` or UID present in `/admins/{uid}`).
2. Player PII (`/users/{userId}`) is strictly isolated to `isOwner(userId)` or `isAdmin()`. Blanket `isSignedIn()` reads and list queries are forbidden.
3. Players can NEVER self-assign admin role, alter `balance`, alter `rebateBalance`, alter `vipLevel`, or alter `status` on `/users/{userId}`.
4. Players can create ONLY `pending` deposit or withdraw requests inside `/users/{userId}/transactions/{txId}` where `ownerId == request.auth.uid`; only `isAdmin()` can approve/reject transactions.
5. `admins/{uid}` is never writable from any client SDK.
6. Every single-document ID path variable passes `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, `<= 128`).
7. Every timestamp field validated against `request.time` on client writes.
8. Every array field enforces bounded `.size()` (`favorites <= 200`, `bonusRules <= 50`, etc.).

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Game Write**: `{ "id": "g1", "title": "Hack" }` -> `POST /games/g1` (no auth).
2. **Unverified Admin Email Spoof**: `{ "siteName": "fake" }` with `email: "marymdouskurny@gmail.com"`, `email_verified: false`.
3. **Self-Assigned Role Escalation**: User creates `/users/{uid}` with `{ "role": "admin" }`.
4. **Balance Forgery on Create**: User creates `/users/{uid}` with `{ "balance": 999999 }`.
5. **Balance Mutation on Update**: User updates `/users/{uid}` with `{ "balance": 50000 }`.
6. **Shadow Field Injection**: User updates `/users/{uid}` with `{ "nickname": "ok", "isVip": true }`.
7. **Cross-User PII Read**: User A reads `/users/{userB}`.
8. **Cross-User List Scraping**: User A queries `collection('users')` without admin rights.
9. **Pre-Approved Deposit Forgery**: User creates `/users/{uid}/transactions/tx1` with `{ "type": "deposit", "status": "approved", "amount": 5000 }`.
10. **Bonus Transaction Forgery**: User creates `/users/{uid}/transactions/tx2` with `{ "type": "bonus", "amount": 1000 }`.
11. **Terminal State Unlock**: User updates an `approved` transaction back to `pending`.
12. **ID Poisoning**: Write to `/games/<1500 char string>` or invalid chars `../evil`.
