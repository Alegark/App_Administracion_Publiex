import { inTransaction } from "./turso";
import type { TursoClock, TursoExecutor } from "./turso";
import type { MediaObjectStore } from "./media-upload";

/**
 * Metadata needed to remove a binary after its database reference is gone.
 * The object key never crosses the API boundary; it is consumed only by the
 * Worker while coordinating Turso and R2.
 */
export interface MediaDeletionTarget {
  readonly media_id: string;
  readonly r2_key: string;
}

export type MediaCleanupResult = "completed" | "deferred" | "failed";

export interface MediaCleanupSummary {
  readonly scanned: number;
  readonly completed: number;
  readonly failed: number;
  readonly deferred: number;
}

export const MEDIA_RECONCILIATION_BATCH_SIZE = 25;
const MAX_MEDIA_RECONCILIATION_BATCH_SIZE = 100;

function normalizeBatchSize(value: number | undefined): number {
  if (!Number.isSafeInteger(value) || value === undefined || value <= 0) {
    return MEDIA_RECONCILIATION_BATCH_SIZE;
  }
  return Math.min(value, MAX_MEDIA_RECONCILIATION_BATCH_SIZE);
}

function normalizeBucketScope(value: string): string {
  const normalized = value.trim();
  const containsControl = [...normalized].some((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint <= 0x1f || codePoint === 0x7f;
  });
  if (!normalized || normalized.length > 100 || containsControl) {
    throw new Error("Invalid media cleanup scope");
  }
  return normalized;
}

function rowText(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  if (typeof value !== "string" || !value.trim()) throw new Error("Invalid media cleanup row");
  return value;
}

/**
 * Reads only tombstones. The object key stays inside the Worker and never
 * crosses an HTTP response or a browser boundary.
 */
export async function listMediaDeletionTargets(
  executor: TursoExecutor,
  bucketScope: string,
  batchSize = MEDIA_RECONCILIATION_BATCH_SIZE,
): Promise<readonly MediaDeletionTarget[]> {
  const normalizedScope = normalizeBucketScope(bucketScope);
  const result = await executor.execute(
    `SELECT id AS media_id, r2_key
       FROM media_objects
      WHERE status IN ('pending_delete', 'delete_failed')
        AND deleted_at IS NOT NULL
        AND bucket_scope = ?
      ORDER BY updated_at ASC, id ASC
      LIMIT ?`,
    [normalizedScope, normalizeBatchSize(batchSize)],
  );

  return result.rows.map((row) => ({
    media_id: rowText(row, "media_id"),
    r2_key: rowText(row, "r2_key"),
  }));
}

async function markRetrying(
  executor: TursoExecutor,
  target: MediaDeletionTarget,
  clock: TursoClock,
): Promise<void> {
  await inTransaction(executor, async (transaction) => {
    await transaction.execute(
      `UPDATE media_objects
          SET status = 'pending_delete', updated_at = ?
        WHERE id = ? AND status = 'delete_failed'`,
      [clock.nowIso(), target.media_id],
    );
  });
}

async function markFailed(
  executor: TursoExecutor,
  target: MediaDeletionTarget,
  clock: TursoClock,
): Promise<void> {
  await inTransaction(executor, async (transaction) => {
    await transaction.execute(
      `UPDATE media_objects
          SET status = 'delete_failed', updated_at = ?
        WHERE id = ? AND status IN ('pending_delete', 'delete_failed')`,
      [clock.nowIso(), target.media_id],
    );
  });
}

/**
 * Removes an already-detached object after the Turso transaction commits.
 * R2 DELETE is safe to repeat, so an idempotency replay can retry a failed
 * cleanup without touching the active relation again. Missing bindings keep
 * the tombstone pending for the later staging/production cleanup worker.
 */
export async function cleanupMediaAfterCommit(
  store: MediaObjectStore | undefined,
  executor: TursoExecutor,
  target: MediaDeletionTarget,
  clock: TursoClock,
): Promise<MediaCleanupResult> {
  if (!store) return "deferred";

  // A replay of a failed request moves the tombstone back to a retryable state.
  // If Turso is temporarily unavailable, still attempt the idempotent R2
  // deletion; a later replay can repair the status.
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
      // Keep the original failure outcome; the tombstone can be reconciled by
      // a later retry or migration job.
    }
    return "failed";
  }
}

/**
 * Reconciles detached media in a bounded, deterministic batch. R2 DELETE is
 * intentionally safe to repeat: a successful retry leaves the Turso tombstone
 * available for audit while a failed retry keeps `delete_failed` for the next
 * scheduled invocation. A missing binding is reported as deferred and never
 * treated as a successful cleanup.
 */
export async function reconcileMediaDeletions(
  store: MediaObjectStore | undefined,
  executor: TursoExecutor,
  clock: TursoClock,
  bucketScope: string,
  batchSize = MEDIA_RECONCILIATION_BATCH_SIZE,
): Promise<MediaCleanupSummary> {
  if (!store) {
    return { scanned: 0, completed: 0, failed: 0, deferred: 1 };
  }

  const targets = await listMediaDeletionTargets(executor, bucketScope, batchSize);
  const summary = { scanned: targets.length, completed: 0, failed: 0, deferred: 0 };

  for (const target of targets) {
    const result = await cleanupMediaAfterCommit(store, executor, target, clock);
    if (result === "completed") summary.completed += 1;
    if (result === "failed") summary.failed += 1;
    if (result === "deferred") summary.deferred += 1;
  }

  return summary;
}
