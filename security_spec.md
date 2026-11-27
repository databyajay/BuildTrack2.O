# BuildTrack Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Two-Partner Authorization**: Only `ajay.data.acc@gmail.com` and `varun.pandey4369@gmail.com` with `request.auth.token.email_verified == true` may read or write any document in BuildTrack. All unauthenticated requests and all other Gmail/Google accounts are strictly denied.
2. **Project Scoping**: Every operational and financial document must belong to `projectId == 'main-project'` and enforce `resource.data.projectId == 'main-project'` on `allow list` queries.
3. **Immutable Financial Audit Trail**: `auditLogs` are strictly append-only (`allow create`, `allow update: if false`, `allow delete: if false`). Financial ledger entries (`expenses`, `investments`, `receipts`) cannot be deleted once live (`isDemo != true`), and once marked `Voided`, their state is terminally locked against further modification.
4. **Identity & Temporal Integrity**: On `create`, `createdBy == request.auth.uid`, `createdAt == request.time`, and `updatedAt == request.time`. On `update`, `createdBy`, `createdAt`, and `projectId` are immutable and `updatedAt == request.time`.
5. **Strict Key Allowlists & Size Bounds**: Every collection enforces `hasAll` + `hasOnly` schema checks, path ID regex `^[a-zA-Z0-9_\-]+$`, bounded string sizes, and bounded arrays.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /expenses/exp_001` with `auth: null`.
2. **Unauthorized Gmail Account**: `GET /projects/main-project` with `email: "stranger@gmail.com", email_verified: true`.
3. **Email Spoofing (Unverified Email)**: `GET /expenses/exp_001` with `email: "ajay.data.acc@gmail.com", email_verified: false`.
4. **Shadow Field Injection**: `CREATE /expenses/exp_999` with valid fields plus `"isAdmin": true`.
5. **Path ID Poisoning**: `CREATE /expenses/bad..id/../../hack` or 200-char document ID.
6. **Identity Spoofing on Create**: `CREATE /investments/inv_999` with `createdBy: "other_uid"` != `request.auth.uid`.
7. **Timestamp Forgery**: `CREATE /expenses/exp_998` with client-forged `createdAt: "2020-01-01"`.
8. **Silent Deletion of Live Financial Record**: `DELETE /expenses/exp_live_1` where `existing().isDemo == false`.
9. **Mutation of Voided Receipt**: `UPDATE /receipts/rcp_voided` attempting to change `amountReceived` after `status == 'Voided'`.
10. **Audit Log Tampering**: `UPDATE` or `DELETE` on `/auditLogs/audit_001`.
11. **Value Poisoning on Update**: `UPDATE /expenses/exp_001` setting `amount: "not-a-number"` or 5000-char `category`.
12. **Unbounded Array / Oversized Payload**: `CREATE /dailyLogs/log_999` with `photos` array of length 50.
