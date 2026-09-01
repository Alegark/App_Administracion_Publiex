import { useEffect, useId, useState } from "react";

import type { DocumentFile, DocumentFileStatus, DocumentFileType } from "@publiex/api-contract";
import { Badge, Button, Modal, useToast } from "@publiex/ui";
import { ExternalLink, FileText, RefreshCw, Trash2 } from "lucide-react";

import {
  deleteDocumentFile,
  documentFileContentUrl,
  listDocumentFiles,
} from "./document-files-api";
import "./document-files.css";

export interface DocumentFilesPanelProps {
  readonly open: boolean;
  readonly type: DocumentFileType;
  readonly documentId: string;
  readonly refreshKey?: number;
  readonly allowDelete?: boolean;
}

type PanelStatus = "idle" | "loading" | "ready" | "error";

function documentLabel(type: DocumentFileType): string {
  return type === "quote" ? "presupuesto" : "recibo";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDate(value: string): string {
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return value;
  return new Intl.DateTimeFormat("es-VE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(timestamp);
}

function statusLabel(status: DocumentFileStatus): string {
  if (status === "pending_delete") return "Retirando";
  if (status === "delete_failed") return "Pendiente de limpieza";
  return "Disponible";
}

function statusTone(status: DocumentFileStatus): "success" | "warning" | "danger" {
  if (status === "pending_delete") return "warning";
  if (status === "delete_failed") return "danger";
  return "success";
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function DocumentFilesPanel({
  open,
  type,
  documentId,
  refreshKey = 0,
  allowDelete = false,
}: DocumentFilesPanelProps) {
  const titleId = useId();
  const [files, setFiles] = useState<readonly DocumentFile[]>([]);
  const [status, setStatus] = useState<PanelStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<DocumentFile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (!open || !documentId.trim()) return;
    let cancelled = false;
    setStatus("loading");
    setError(null);
    setDeleteTarget(null);
    void listDocumentFiles(type, documentId)
      .then((next) => {
        if (cancelled) return;
        setFiles(next);
        setStatus("ready");
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setStatus("error");
        setError(errorMessage(loadError, "No se pudieron cargar los documentos guardados."));
      });
    return () => {
      cancelled = true;
    };
  }, [documentId, open, refreshKey, retryKey, type]);

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    const target = deleteTarget;
    setDeleting(true);
    setError(null);
    try {
      const next = await deleteDocumentFile(type, documentId, target.id);
      setFiles(next);
      setDeleteTarget(null);
      toast("Documento retirado.", "success");
    } catch (deleteError: unknown) {
      setError(errorMessage(deleteError, "No se pudo retirar el documento."));
    } finally {
      setDeleting(false);
    }
  }

  if (!open) return null;

  return (
    <>
      <section className="document-files-panel" aria-labelledby={titleId}>
        <div className="document-files-panel__header">
          <div className="document-files-panel__title">
            <FileText size={18} aria-hidden="true" />
            <div>
              <h3 id={titleId}>Documentos guardados</h3>
              <p>PDFs privados asociados a este {documentLabel(type)}.</p>
            </div>
          </div>
          {status === "ready" ? <Badge tone="neutral">{files.length}</Badge> : null}
        </div>

        {status === "loading" || status === "idle" ? (
          <p className="document-files-panel__message" role="status">
            Cargando documentos…
          </p>
        ) : status === "error" ? (
          <div className="document-files-panel__error" role="alert">
            <span>{error ?? "No se pudieron cargar los documentos guardados."}</span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setRetryKey((current) => current + 1)}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Reintentar
            </Button>
          </div>
        ) : files.length === 0 ? (
          <p className="document-files-panel__empty" role="status">
            Todavía no hay PDFs guardados para este documento.
          </p>
        ) : (
          <ul className="document-files-panel__list">
            {files.map((file) => (
              <li className="document-files-panel__item" key={file.id}>
                <div className="document-files-panel__details">
                  <strong title={file.original_filename}>{file.original_filename}</strong>
                  <span>
                    {formatBytes(file.size_bytes)} · {formatDate(file.created_at)}
                  </span>
                  <Badge tone={statusTone(file.status)}>{statusLabel(file.status)}</Badge>
                </div>
                <div className="document-files-panel__actions">
                  <a
                    className="publiex-button publiex-button--secondary publiex-button--sm"
                    href={documentFileContentUrl(type, documentId, file.id)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={14} aria-hidden="true" />
                    Abrir PDF
                  </a>
                  {allowDelete ? (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => setDeleteTarget(file)}
                      disabled={deleting}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      Retirar
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}

        {error && status === "ready" ? (
          <p className="document-files-panel__inline-error" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      <Modal
        open={deleteTarget !== null}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
        title="Retirar documento"
        className="document-files-confirm-modal"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              onClick={() => void confirmDelete()}
              disabled={deleting}
              autoFocus
            >
              <Trash2 size={15} aria-hidden="true" />
              {deleting ? "Retirando…" : "Retirar documento"}
            </Button>
          </>
        }
      >
        <p className="document-files-confirm-modal__copy">
          {deleteTarget
            ? `“${deleteTarget.original_filename}” dejará de estar disponible en la aplicación. Esta acción no modifica el ${documentLabel(type)}.`
            : ""}
        </p>
      </Modal>
    </>
  );
}
