# Security Specification: Raven Digital Firestore Rules

## 1. Data Invariants
1. **Owner & Verified Identity**: Only verified Google-authenticated users (`request.auth.token.email_verified == true`) can create user profiles, examinee records, or test session captures, and `userId` / `uid` must strictly equal `request.auth.uid`.
2. **PII Isolation**: User profile documents containing email addresses (`/users/{userId}`) and examinee dossiers (`/examinees/{examineeId}`) are readable only by the owning user or a verified admin. List queries require `resource.data.uid == request.auth.uid` / `resource.data.userId == request.auth.uid` or bootstrapped admin verification.
3. **Immutable Captures & Terminal Locking**: Completed test sessions (`status == 'completed'`) cannot have their `selections`, `rawScore`, `estimatedIQ`, `percentile`, `userId`, `examineeId`, timer metrics, or `createdAt` modified after submission. Only the owning evaluator or verified admin can update `evaluatorNotes`, `narrativeReport`, and `updatedAt`.
4. **Strict Schema & Boundary Enforcement**: Every write checks exact key allowlists (`hasAll` + `hasOnly`), string length limits (including `narrativeReport.size() <= 8000`), integer score and timer ranges, selection array bounds (`selections.size() == totalItems`), and server-validated `request.time` timestamps.
5. **Relational Atomicity & Query Enforcer**: Creating a `/testSessions/{sessionId}` verifies `existsAfter` on its parent `/examinees/{examineeId}` belonging to the same user, and all `list` operations validate `resource.data.userId == request.auth.uid || isBootstrappedAdmin()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing on Create**: `userId: "other-uid-999"` on `/examinees` or `/testSessions` while signed in as `"user-123"` -> `PERMISSION_DENIED`.
2. **Shadow / Ghost Field Injection**: Adding `isAdmin: true` or `verifiedOverride: true` to `/users/{uid}`, `/examinees/{id}`, or `/testSessions/{id}` -> `PERMISSION_DENIED`.
3. **Unverified Email Spoofing**: Token has `email: "ramonmeza030523@gmail.com"` with `email_verified: false` -> `PERMISSION_DENIED`.
4. **Client Timestamp Forgery**: Setting `createdAt` or `updatedAt` to a past/future client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
5. **Score Manipulation**: `rawScore: 60` with `mode: "quick_20"` and `totalItems: 20` -> `PERMISSION_DENIED`.
6. **Selection Array Overflow (Denial of Wallet)**: Sending 150 selection objects in `selections` -> `PERMISSION_DENIED`.
7. **Selection Array Element Poisoning**: `selections[0]` missing `correctOption` or containing invalid `selectedOption: 99` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Creating a document with a 300-character ID or slashes/special characters -> `PERMISSION_DENIED`.
9. **Oversized String Exhaustion**: `narrativeReport` with 20,000 characters or `candidateName` with 5,000 characters -> `PERMISSION_DENIED`.
10. **Cross-Tenant List Scraping**: Non-admin running unrestricted `getDocs(collection(db, 'examinees'))` or `getDocs(collection(db, 'testSessions'))` without `where('userId', '==', uid)` -> `PERMISSION_DENIED`.
11. **Post-Completion Score Tampering**: Owner attempting `updateDoc` on `rawScore` or `estimatedIQ` alongside `narrativeReport` -> `PERMISSION_DENIED`.
12. **Orphaned Session Creation**: Creating a `/testSessions` document pointing to an `examineeId` owned by another user or non-existent -> `PERMISSION_DENIED`.
