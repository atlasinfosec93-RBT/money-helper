# Security Specification: DZD Personal Finance Command Center

## 1. Data Invariants & Relational Ownership

1. **Root Isolation (PII Boundary)**: `/users/{userId}` stores the user's private profile (`uid`, `email`, `displayName`, `createdAtTs`, `updatedAt`). Only `isVerifiedOwner(userId)` can read or write `/users/{userId}` (`request.auth.uid == userId && request.auth.token.email_verified == true`). Blanket `isSignedIn()` reads or collection `list` queries across `/users` are strictly forbidden.
2. **Master Gate Sync**: Every user subcollection (`/settings`, `/transactions`, `/budgets`, `/goals`, `/bills`, `/slef`) checks `exists(/databases/$(database)/documents/users/$(userId))` (or `existsAfter(...)` when batched during initial account bootstrap) and `data.ownerId == request.auth.uid`.
3. **Whole-Integer DZD Integrity**: All DZD currency values (`amount`, `limit`, `targetAmount`, `currentAmount`, `paidAmount`) must be strict `int` values within bounded ranges (`0` to `2000000000` or `> 0` where required). No floats, negative amounts, or unbounded numeric fields.
4. **Immutable Ownership & Timestamps**: `id`, `ownerId`, and `createdAtTs` are immutable after creation (`incoming().ownerId == existing().ownerId`, `incoming().createdAtTs == existing().createdAtTs`), and server timestamps `createdAtTs == request.time` (on create) and `updatedAt == request.time` (on create/update) prevent client clock spoofing.
5. **Terminal State Locking**: Once a `BillDoc` reaches `status == 'completed'` (`remainingInstallments == 0`) or a `SlefDoc` reaches `status == 'settled'` (`paidAmount == amount`), further `update` mutations are blocked (only `delete` is permitted).
6. **Bounded Strings & Path IDs**: All document IDs match `^[a-zA-Z0-9_-]{1,128}$` via `isValidId()` on single-doc `get`/`create`/`update`/`delete`, and every string enforces explicit `.size()` caps matching `firebase-blueprint.json`.
7. **Secure List Queries**: Every `allow list` validates both `isVerifiedOwner(userId)` and `resource.data.ownerId == request.auth.uid`, never relying solely on client queries.

## 2. "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)

1. **Identity Spoofing on Transaction Create**: User `alice` tries to write `/users/bob/transactions/tx1` with `ownerId: "bob"` -> Denied by `isVerifiedOwner(userId)`.
2. **Owner Field Poisoning**: User `alice` writes `/users/alice/transactions/tx1` with `ownerId: "bob"` -> Denied by `isValidTransaction` checking `data.ownerId == request.auth.uid`.
3. **Unverified Email Bypass**: Authenticated user with `email_verified: false` tries to create `/users/alice` or `/users/alice/bills/b1` -> Denied by `request.auth.token.email_verified == true`.
4. **Shadow Ghost Field Injection**: User `alice` includes `"isAdmin": true` on `/users/alice` or `/users/alice/settings/preferences` -> Denied by `data.keys().hasOnly(...)`.
5. **Path ID Poisoning (Denial of Wallet)**: User `alice` attempts to create `/users/alice/transactions/aaa...200chars` or ID containing `/` or `$` -> Denied by `isValidId(txId)`.
6. **1MB String Overflow**: User `alice` sets `title` to 5,000 characters or `description` to 500,000 characters -> Denied by `data.title.size() <= 120` / `data.description.size() <= 300`.
7. **Negative / Float DZD Amount**: User `alice` submits `amount: -5000` or `amount: 12.5` on `TransactionDoc` -> Denied by `data.amount is int && data.amount > 0`.
8. **Terminal State Bypass on Settled Slef**: User `alice` attempts to edit `amount` or revert `status` from `'settled'` back to `'open'` on `/users/alice/slef/s1` -> Denied by `existing().status != 'settled'`.
9. **Terminal State Bypass on Completed Bill**: User `alice` updates `remainingInstallments` after `existing().status == 'completed'` -> Denied by `existing().status != 'completed'`.
10. **Immutable CreatedAt Spoofing**: User `alice` sends a backdated `createdAtTs` timestamp on create or modifies `createdAtTs` on update -> Denied by `incoming().createdAtTs == request.time` / `incoming().createdAtTs == existing().createdAtTs`.
11. **Arbitrary Settings Document ID**: User `alice` creates `/users/alice/settings/hacked_doc` instead of `preferences` -> Denied by `settingId == 'preferences'`.
12. **PII Cross-User Read / Blanket List**: User `alice` tries to `get(/users/bob)` or `list(/users)` -> Denied by `allow list: if false;` on `/users/{userId}` and strict `isVerifiedOwner(userId)`.
