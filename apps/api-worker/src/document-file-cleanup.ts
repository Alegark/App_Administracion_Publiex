import { inTransaction } from "./turso";
import type { TursoClock, TursoExecutor } from "./turso";
import type { MediaObjectStore } from "./media-upload";
import type { DocumentFileDeletionTarget } from "./document-file-repository";

export type DocumentFileCleanupResult = "completed" | "deferred" | "failed";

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
