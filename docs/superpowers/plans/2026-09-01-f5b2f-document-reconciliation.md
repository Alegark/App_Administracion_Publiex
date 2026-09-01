# F5-B2f Document Tombstone Reconciliation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Close the local F5-B2f document lifecycle gap by reconciling detached
PDF tombstones in bounded, deterministic batches through the existing Worker
R2 binding, while preserving the audit row and never exposing internal object
keys to the browser.

**Architecture:** Reuse the two-phase deletion protocol already implemented for
`media_objects`: Turso selects `document_files` rows in
`pending_delete|delete_failed`, the Worker retries idempotent `R2.delete`, and
the scheduled handler runs both media and document reconcilers against the
same environment-specific `MEDIA_BUCKET_SCOPE`. A successful object deletion
leaves the document tombstone for audit; a failed deletion remains retryable.

**Tech Stack:** TypeScript, Cloudflare Workers scheduled handler, Turso
executor, Cloudflare R2 `MediaObjectStore`, Vitest, Node SQLite test adapter,
Prettier and ESLint.

## Global Constraints

- Do not add or alter a Turso migration; `0027_document_files.sql` already
  defines the required states, scope, key and reconciliation index.
- Do not call staging, production, R2, Turso Cloud, Wrangler deploy, or any
  other external service from this cut. All verification uses injected stores
  and in-memory SQLite.
- Keep `r2_key` and `bucket_scope` inside Worker/repository code; no HTTP
  response, public contract, log payload, or browser state may expose them.
- Keep reconciliation bounded to at most 25 rows by default and cap injected
  batch sizes at 100; order by `updated_at ASC, id ASC`.
- A missing R2 binding is `deferred`, never success. A transport failure in
  the scheduled handler is caught and leaves tombstones for a later run.
- R2 deletion is safe to repeat. Retrying `delete_failed` must first return it
  to `pending_delete`, then mark it `delete_failed` again only if the delete
  fails.
- Preserve the existing request-time PDF cleanup behavior and the independent
  media reconciler. The scheduled event may run both reconcilers, but one
  failure must not reject the event or prevent the other from being observed.
- No UI, API contract, authentication, public website, migration, data
  migration, or public-image-policy changes belong in this plan.

---

### Task 1: Add the document reconciliation engine

**Files:**

- Modify: `apps/api-worker/src/document-file-cleanup.ts`
- Add: `apps/api-worker/src/document-file-cleanup.test.ts`

**Interfaces:**

- Export `DOCUMENT_FILE_RECONCILIATION_BATCH_SIZE` (25).
- Export `DocumentFileCleanupSummary` with `scanned`, `completed`, `failed`
  and `deferred` counters.
- Export `listDocumentFileDeletionTargets(executor, bucketScope, batchSize?)`.
- Export `reconcileDocumentFileDeletions(store, executor, clock, bucketScope,
  batchSize?)`.
- Keep `cleanupDocumentFileAfterCommit` as the request-time API, extending it
  only so a `delete_failed` replay is moved back to `pending_delete` before the
  idempotent R2 delete.

- [x] **Step 1: Write focused RED tests.**

  Build the same in-memory SQLite executor and migration loader used by
  `media-cleanup.test.ts`. Seed `document_files` with two in-scope tombstones
  (one `pending_delete`, one `delete_failed`), one ready row, and one tombstone
  in another scope. Assert that listing filters status, `deleted_at`, scope,
  stable order and `LIMIT`.

  Add tests that:

  - reconcile both tombstones without touching the ready or foreign-scope row;
  - retain successful tombstones and move a failed tombstone to
    `delete_failed`;
  - succeed on the next invocation after a single injected R2 failure;
  - return `{ scanned: 0, completed: 0, failed: 0, deferred: 1 }` when the
    store binding is absent;
  - reject an empty, overlong or control-character scope before issuing SQL.

- [x] **Step 2: Run the RED test.**

  ```bash
  pnpm --filter @publiex/api-worker test -- document-file-cleanup.test.ts
  ```

  It must fail because the list/reconcile exports and summary do not exist.

- [x] **Step 3: Implement the bounded selector and retry state machine.**

  Mirror the proven media implementation, changing only the table/ID names:
  select `id AS file_id, r2_key` from `document_files`, normalize the scope,
  clamp the batch, mark `delete_failed` rows as `pending_delete` before retry,
  call `store.delete`, and mark failures with `updated_at`. Use `inTransaction`
  for status updates and keep the existing best-effort error handling.

- [x] **Step 4: Run focused verification.**

  ```bash
  pnpm --filter @publiex/api-worker test -- document-file-cleanup.test.ts
  pnpm --filter @publiex/api-worker typecheck
  ```

### Task 2: Run document cleanup from the scheduled Worker event

**Files:**

- Modify: `apps/api-worker/src/index.ts`
- Add: `apps/api-worker/src/document-reconciliation-schedule.test.ts`

**Interfaces:**

- Export `ScheduledDocumentFileReconciliationOverrides` with optional
  `executor`, `store` and `clock` test seams.
- Export `runScheduledDocumentFileReconciliation(env, overrides?)` returning
  `Promise<void>` and logging only allowlisted event names and counters.

- [x] **Step 1: Write schedule RED tests.**

  Assert that missing bindings emit one `document_reconciliation_skipped`
  warning and resolve. Inject a Turso executor that throws on both execute and
  transaction, assert `runScheduledDocumentFileReconciliation` resolves and
  emits one `document_reconciliation_failed` error. Add a success case with an
  in-memory executor/store and assert the summary log has the expected counts.

- [x] **Step 2: Implement the scheduled wrapper.**

  Resolve the same executor, store, clock and trimmed scope as the media
  wrapper; default scope to `private`. Catch reconciliation/transport errors,
  log a stable event and return normally. Update the default `scheduled`
  handler to wait for both media and document reconciliation promises without
  changing the existing five-minute Wrangler schedule.

- [x] **Step 3: Run focused schedule verification.**

  ```bash
  pnpm --filter @publiex/api-worker test -- \
    document-reconciliation-schedule.test.ts media-reconciliation-schedule.test.ts
  pnpm --filter @publiex/api-worker typecheck
  ```

### Task 3: Record the local gate and current roadmap state

**Files:**

- Add: `docs/verification/2026-09-01-f5b2f-document-reconciliation-local.md`
- Modify: `docs/decisions/0012-media-lifecycle-cleanup.md`
- Modify: `ROADMAP.md`

- [x] **Step 1: Run the complete local gates and capture exact results.**

  Run `pnpm verify:structure`, `pnpm lint`, `pnpm format:check`,
  `pnpm typecheck`, `pnpm test`, `pnpm test:inventory`, `pnpm build`, and
  `pnpm scan:bundle`. Record the actual test counts, the Wrangler dry-run
  status, and the absence of secret markers. Run `git diff --check` and
  confirm no environment files or generated bundles are tracked.

- [x] **Step 2: Write dated evidence.**

  State that this is local-only, describe the selector/order/scope/retry and
  schedule tests, list commands and outcomes, and document that no remote
  tombstone, R2 object, migration, staging or production resource was touched.
  Include rollback as reverting the cleanup module, scheduled call, tests and
  documentation; no destructive migration rollback is needed.

- [x] **Step 3: Align durable documentation.**

  Extend ADR 0012 to explicitly cover PDF `document_files` tombstones under the
  same two-phase protocol. In the current-state section of `ROADMAP.md`, mark
  the local reconciliation gate complete while keeping remote deployment/smoke,
  mass R2 migration, and public-image policy explicitly pending. Do not rewrite
  historical evidence blocks.

## Verification and delivery gates

- [x] Run the focused tests after each implementation task.
- [x] Run the complete `pnpm check` pipeline (or its constituent commands when
  diagnosing a failure) after documentation is updated.
- [x] Inspect `git diff --stat`, `git diff --check`, tracked files and
  `git status --short --branch`; the tree must contain only this cut and the
  plan/evidence files.
- [x] Review the same diff for SQL scope, log privacy, bounded work and
  scheduled-handler failure isolation before claiming completion.
- [ ] Only after all local gates pass, create the conventional commit, push the
  short branch and open/update the pull request as authorized by ADR 0013.
  Do not deploy or run remote migrations in this plan.

## Rollback

Revert the document reconciliation exports, scheduled wrapper/call, focused
tests and the dated documentation. Existing `document_files` rows and
`0027_document_files.sql` remain unchanged; a rollback does not delete any
metadata or R2 object and does not require a remote operation.
