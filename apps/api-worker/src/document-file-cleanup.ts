import { inTransaction } from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";
import type { MediaObjectStore } from "./media-upload";
import type { DocumentFileDeletionTarget } from "./document-file-repository";

export type DocumentFileCleanupResult = "completed" | "deferred" | "failed";

export interface DocumentFileCleanupSummary {
  readonly scanned: number;
  readonly completed: number;
  readonly failed: number;
  readonly deferred: number;
}

export const DOCUMENT_FILE_RECONCILIATION_BATCH_SIZE = 25;
const MAX_DOCUMENT_FILE_RECONCILIATION_BATCH_SIZE = 100;

function normalizeBatchSize(value: number | undefined): number {
  if (!Number.isSafeInteger(value) || value === undefined || value <= 0) {
    return DOCUMENT_FILE_RECONCILIATION_BATCH_SIZE;
  }
  return Math.min(value, MAX_DOCUMENT_FILE_RECONCILIATION_BATCH_SIZE);
}

function normalizeBucketScope(value: string): string {
  const normalized = value.trim();
  const containsControl = [...normalized].some((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint <= 0x1f || codePoint === 0x7f;
  });
  if (!normalized || normalized.length > 100 || containsControl) {
    throw new Error("Invalid document cleanup scope");
  }
  return normalized;
}

function rowText(row: SqlRow, key: string): string {
  const value = row[key];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error("Invalid document cleanup row");
  }
  return value;
}

/**
 * Reads only detached PDF tombstones. The object key stays inside the Worker
 * and never crosses an HTTP response or browser boundary.
 */
export async function listDocumentFileDeletionTargets(
  executor: TursoExecutor,
  bucketScope: string,
  batchSize = DOCUMENT_FILE_RECONCILIATION_BATCH_SIZE,
): Promise<readonly DocumentFileDeletionTarget[]> {
  const normalizedScope = normalizeBucketScope(bucketScope);
  const result = await executor.execute(
    `SELECT id AS file_id, r2_key
       FROM document_files
      WHERE status IN ('pending_delete', 'delete_failed')
        AND deleted_at IS NOT NULL
        AND bucket_scope = ?
      ORDER BY updated_at ASC, id ASC
      LIMIT ?`,
    [normalizedScope, normalizeBatchSize(batchSize)],
  );

  return result.rows.map((row) => ({
    file_id: rowText(row, "file_id"),
    r2_key: rowText(row, "r2_key"),
  }));
}

async function markRetrying(
  executor: TursoExecutor,
  target: DocumentFileDeletionTarget,
  clock: TursoClock,
): Promise<void> {
  await inTransaction(executor, async (transaction) => {
    await transaction.execute(
      `UPDATE document_files
          SET status = 'pending_delete', updated_at = ?
        WHERE id = ? AND status = 'delete_failed'`,
      [clock.nowIso(), target.file_id],
    );
  });
}

async function markFailed(
  executor: TursoExecutor,
  target: DocumentFileDeletionTarget,
  clock: TursoClock,
): Promise<void> {
  await inTransaction(executor, async (transaction) => {
    await transaction.execute(
      `UPDATE document_files
          SET status = 'delete_failed', updated_at = ?
        WHERE id = ? AND status IN ('pending_delete', 'delete_failed')`,
      [clock.nowIso(), target.file_id],
    );
  });
}

/**
 * Removes a document PDF after its metadata transaction commits.  The
 * database tombstone is retained so a later idempotent retry can reconcile a
 * failed R2 deletion without exposing the object key to the browser.
 */
export async function cleanupDocumentFileAfterCommit(
  store: MediaObjectStore | undefined,
  executor: TursoExecutor,
  target: DocumentFileDeletionTarget,
  clock: TursoClock,
): Promise<DocumentFileCleanupResult> {
  if (!store) return "deferred";

  // A replay of a failed request moves the tombstone back to a retryable state.
  // If Turso is temporarily unavailable, still attempt the idempotent R2
  // deletion; a later scheduled run can repair the status.
  try {
    await markRetrying(executor, target, clock);
  } catch {
    // The binary cleanup remains the source of truth for this best-effort step.
  }

  try {
    await store.delete(target.r2_key);
    return "completed";
  } catch {
    try {
      await markFailed(executor, target, clock);
    } catch {
      // Keep the cleanup failure; the pending tombstone can be reconciled later.
    }
    return "failed";
  }
}

/**
 * Reconciles detached PDF files in a bounded, deterministic batch. R2 DELETE
 * is intentionally safe to repeat: a successful retry leaves the Turso
 * tombstone available for audit while a failed retry keeps `delete_failed` for
 * the next scheduled invocation.
 */
export async function reconcileDocumentFileDeletions(
  store: MediaObjectStore | undefined,
  executor: TursoExecutor,
  clock: TursoClock,
  bucketScope: string,
  batchSize = DOCUMENT_FILE_RECONCILIATION_BATCH_SIZE,
): Promise<DocumentFileCleanupSummary> {
  if (!store) {
    return { scanned: 0, completed: 0, failed: 0, deferred: 1 };
  }

  const targets = await listDocumentFileDeletionTargets(executor, bucketScope, batchSize);
  const summary = { scanned: targets.length, completed: 0, failed: 0, deferred: 0 };

  for (const target of targets) {
    const result = await cleanupDocumentFileAfterCommit(store, executor, target, clock);
    if (result === "completed") summary.completed += 1;
    if (result === "failed") summary.failed += 1;
    if (result === "deferred") summary.deferred += 1;
  }

  return summary;
}
