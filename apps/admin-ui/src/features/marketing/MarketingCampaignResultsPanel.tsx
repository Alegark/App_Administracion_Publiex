import { useCallback, useEffect, useState } from "react";

import type { MarketingCampaignResults } from "@publiex/api-contract";
import { Button, Modal } from "@publiex/ui";
import { RefreshCw } from "lucide-react";

import { getMarketingCampaignResults } from "./marketing-api";

type ResultsStatus = "loading" | "ready" | "error";

export interface MarketingCampaignResultsPanelProps {
  readonly campaignId: string;
  readonly campaignName: string;
  readonly load?: (campaignId: string) => Promise<MarketingCampaignResults>;
  readonly onClose: () => void;
}

function formatActivity(value: string | null): string {
  if (!value) return "Sin actividad registrada";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sin actividad registrada";
  return new Intl.DateTimeFormat("es-VE", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(date);
}

function countLabel(value: number, singular: string, plural = `${singular}s`): string {
  return `${value} ${value === 1 ? singular : plural}`;
}

export function MarketingCampaignResultsPanel({
  campaignId,
  campaignName,
  load = getMarketingCampaignResults,
  onClose,
}: MarketingCampaignResultsPanelProps) {
  const [status, setStatus] = useState<ResultsStatus>("loading");
  const [results, setResults] = useState<MarketingCampaignResults | null>(null);

  const reload = useCallback(async () => {
    setStatus("loading");
    try {
      const next = await load(campaignId);
      setResults(next);
      setStatus("ready");
    } catch {
      setResults(null);
      setStatus("error");
    }
  }, [campaignId, load]);

  useEffect(() => {
    let active = true;
    void load(campaignId)
      .then((next) => {
        if (!active) return;
        setResults(next);
        setStatus("ready");
      })
      .catch(() => {
        if (!active) return;
        setResults(null);
        setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [campaignId, load]);

  return (
    <Modal
      open
      onClose={onClose}
      title={`Resultados de ${campaignName}`}
      className="marketing-results-modal"
      footer={<Button onClick={onClose}>Cerrar</Button>}
    >
      {status === "loading" ? (
        <div className="marketing-results__status" role="status" aria-live="polite">
          <RefreshCw size={18} aria-hidden="true" />
          <span>Cargando resultados…</span>
        </div>
      ) : status === "error" ? (
        <div className="marketing-results__status marketing-results__status--error" role="alert">
          <p>No se pudieron cargar los resultados de la campaña.</p>
          <Button variant="secondary" onClick={() => void reload()}>
            Reintentar
          </Button>
        </div>
      ) : results ? (
        <div className="marketing-results" aria-live="polite">
          <p className="marketing-results__intro">
            Resumen del procesamiento. “Aceptado por Gmail” significa que el proveedor recibió la
            solicitud; no confirma entrega ni apertura.
          </p>
          <div className="marketing-results__grid">
            <article>
              <span>Total destinatarios</span>
              <strong>{countLabel(results.recipient_count, "destinatario")}</strong>
            </article>
            <article>
              <span>En cola</span>
              <strong>{countLabel(results.queued_count, "mensaje")}</strong>
            </article>
            <article>
              <span>En proceso</span>
              <strong>{countLabel(results.sending_count, "mensaje")}</strong>
            </article>
            <article>
              <span>Enviados</span>
              <strong>{countLabel(results.sent_count, "enviado")}</strong>
            </article>
            <article>
              <span>Con error</span>
              <strong>{countLabel(results.error_count, "con error", "con errores")}</strong>
            </article>
            <article>
              <span>En reintento</span>
              <strong>{countLabel(results.retry_count ?? 0, "mensaje")}</strong>
            </article>
            <article>
              <span>Resultado desconocido</span>
              <strong>{countLabel(results.unknown_count ?? 0, "mensaje")}</strong>
            </article>
            <article>
              <span>No preparados</span>
              <strong>{countLabel(results.not_queued_count, "destinatario")}</strong>
            </article>
          </div>
          <dl className="marketing-results__events">
            <div>
              <dt>Aceptados por Gmail</dt>
              <dd>{countLabel(results.accepted_event_count, "evento", "eventos")}</dd>
            </div>
            <div>
              <dt>Fallos temporales</dt>
              <dd>{countLabel(results.temporary_failure_event_count, "evento", "eventos")}</dd>
            </div>
            <div>
              <dt>Fallos permanentes</dt>
              <dd>{countLabel(results.permanent_failure_event_count, "evento", "eventos")}</dd>
            </div>
            <div>
              <dt>Resultados desconocidos</dt>
              <dd>{countLabel(results.unknown_event_count ?? 0, "evento", "eventos")}</dd>
            </div>
            <div>
              <dt>Última actividad</dt>
              <dd>{formatActivity(results.last_activity_at)}</dd>
            </div>
          </dl>
        </div>
      ) : null}
    </Modal>
  );
}
