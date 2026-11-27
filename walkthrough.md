# Security Summary

Reviewed 9 core security-sensitive files across Firebase Authentication, Firestore security rules, file/document upload handling, and rendered media views (`firestore.rules`, `src/firebase.ts`, `src/utils/format.ts`, `src/context/BuildTrackContext.tsx`, `src/components/AuthGate.tsx`, `src/pages/DocumentsPage.tsx`, `src/pages/DailyProgressPage.tsx`, `src/pages/IssuesSafetyPage.tsx`, and `package.json`). No project records in Firestore were modified or deleted during this audit.

## Issues Resolved

| Area | Issue Found | Fix Applied |
| :--- | :--- | :--- |
| Document & Attachment Security | Uploaded files previously allowed arbitrary MIME types (including HTML or SVG), rendered/downloaded URLs without scheme checks, and allowed path-traversal strings under `/src/assets/images/` or `attached://` in rules. | Added strict allowlist validation (`validateUploadFile`, `isSafeAssetUrl`, `sanitizeAttachmentName`) with clear inline rejection alerts across all upload modals (`DocumentsPage`, `ExpensesPage`, `OwnersInvestmentPage`, `DailyProgressPage`, `IssuesSafetyPage`), restricted `fileToSafeDataUrl` to raster images (`jpeg`/`png`/`webp`) and `application/pdf`, and enforced bounded regex + `..` path-traversal rejection inside `isSafeStoredUrl` in `firestore.rules`. |
| Photo Array Validation | `isValidPhotoList` in Firestore rules only checked that the first item was a map without validating keys, URL safety, string lengths, or elements at indices 1–5. | Added `isValidPhotoItem` and validated all array positions (0..5) for exact keys (`url`, `caption`), safe URL prefixes, and strict length limits. |
| Auth Provider & Email Matching | Firestore rules and client auth checked `email_verified` and exact email strings without explicitly requiring Google Sign-In (`google.com`) or case-insensitive email matching, and client memory kept loaded financial records until page reload on sign-out. | Required `request.auth.token.firebase.sign_in_provider == 'google.com'` and case-insensitive `.lower()` email allowlist matching in `firestore.rules`; enforced `providerId === 'google.com'` in client auth; added `clearLocalState()` to wipe all 20 React state slices immediately on sign-out or unauthorized rejection. |
| Single-Document Project Scoping | Child collection `list` queries enforced `projectId == 'main-project'`, while single-document `get` and `delete` rules did not check `projectId`. | Added `isScopedRead()` (`resource == null || resource.data.projectId == 'main-project'`) on `allow get` and `existing().projectId == 'main-project'` on `allow delete` across all 19 child collections. |

## Safeguards Verified

| Area | Verification Result |
| :--- | :--- |
| Two-Partner Access Control | Verified default-deny catch-all (`match /{document=**}`) plus strict `isAuthorizedPartner()` enforcement on every collection (`projects` and all 19 child collections). Unauthenticated requests and any third-party accounts are blocked at the database layer. |
| Document Storage Exposure | Verified Firebase Cloud Storage (`firebase/storage`) is not initialized or used anywhere in the application; there is no public Cloud Storage bucket. All document records, bills, proofs, and site photos reside inside Firestore documents protected by the same two-partner rules. |
| Immutable Audit Trail | Verified `auditLogs` enforces `allow update: if false; allow delete: if false;` and binds `actorEmail` to the authenticated partner's email. |
| No Raw HTML Sinks | Verified zero uses of `dangerouslySetInnerHTML`, `innerHTML`, or `window.open` across `src/`. |
| Dependency Audit | Ran `bun audit`. Flagged 2 transitive advisories inside `@grpc/grpc-js@1.9.16` (pulled in by `firebase` for Node.js environments). This gRPC transport is not bundled into the browser SPA; keep `firebase` updated as new upstream releases patch it. |

## PoC Verification

### 1. Unsafe Document / Data-URI Injection Blocked Across Client and Database
- **Before**: A crafted `data:text/html;base64,...`, `data:image/svg+xml;base64,...`, or `javascript:alert(1)` string could be saved in `documents.fileUrl` (accepted by `isOptStr`) and invoked when clicking **Download** or rendering an inline preview in `DocumentsPage`.
- **After**:
  1. Upload layer (`src/utils/format.ts`): `fileToSafeDataUrl` rejects any file that is neither a safe raster image (`image/jpeg`, `image/png`, `image/webp`) nor `application/pdf`.
  2. Database layer (`firestore.rules`): `isSafeStoredUrl` rejects any `fileUrl`, `invoiceUrl`, or `proofUrl` that does not start with `/src/assets/images/`, `data:image/jpeg;base64,`, `data:image/png;base64,`, `data:image/webp;base64,`, `data:application/pdf;base64,`, or `attached://`.
  3. Render/Download layer (`DocumentsPage.tsx`, `DailyProgressPage.tsx`, `IssuesSafetyPage.tsx`): `isSafeAssetUrl` blocks unsafe URLs before setting `link.href` or `<img src>` and sanitizes path separators in downloaded filenames.

### 2. Unauthenticated, Third-Party, and Non-Google Sign-In Blocked
- **Before**: Firestore rules checked `email_verified == true` and exact email string membership, without verifying `sign_in_provider == 'google.com'` or case normalization.
- **After**:
  1. Any unauthenticated request fails `isSignedIn()` and hits the default-deny rule.
  2. Any third-party Gmail or non-Gmail account (e.g., `unauthorized@gmail.com`) fails `request.auth.token.email.lower() in ['ajay.data.acc@gmail.com', 'varun.pandey4369@gmail.com']` in Firestore rules and is immediately signed out by `BuildTrackContext` on the client.
  3. Any non-Google auth token fails `request.auth.token.firebase.sign_in_provider == 'google.com'` in Firestore rules and `providerId === 'google.com'` in `BuildTrackContext`.

### 3. Photo Array Poisoning at Index > 0 Blocked
- **Before**: Submitting a `dailyLogs` or `issues` document with a valid `photos[0]` map and a malicious or oversized `photos[1]` element (extra keys, oversized payload, or unsafe `javascript:` URL) bypassed `isValidPhotoList`.
- **After**: `isValidPhotoList` invokes `isValidPhotoItem` for every index from `0` to `5`, requiring `item is map`, exact key set `['url', 'caption']`, `isSafeStoredUrl(item.url)`, `item.url.size() <= 150000`, and `item.caption.size() <= 300`.

### 4. In-Memory Financial Data Cleared Immediately on Sign-Out
- **Before**: Calling `logout()` triggered `signOut(auth)` and detached Firestore listeners, leaving previously loaded financial arrays in React state until a full page reload.
- **After**: `logout()` and unauthorized/signed-out branches in `onAuthStateChanged` invoke `clearLocalState()`, immediately resetting `project` and all 19 collection slices to empty defaults.
