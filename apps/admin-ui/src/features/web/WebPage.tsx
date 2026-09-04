import { useCallback, useEffect, useMemo, useState } from "react";

import { Badge, Button, Input, Modal, ServiceStatusIndicator, Switch, Tabs } from "@publiex/ui";
import type {
  CreateWebsiteBannerRequest,
  PatchWebsiteBannerRequest,
  WebsiteOverviewResponse,
  WebsiteBannerListResponse,
  WebsiteAnalyticsResponse,
  WebsitePublication,
  WebsiteRate,
  WebsiteRateResponse,
} from "@publiex/api-contract";
import { History, RefreshCw, Save, Trash2, TrendingUp } from "lucide-react";

import { mutationErrorMessage } from "../../app/mutation-guard";
import { BannersPanel } from "./BannersPanel";
import { AnalyticsPanel } from "./AnalyticsPanel";
import {
  WebsiteApiError,
  createWebsiteBanner,
  deleteWebsiteBanner,
  deleteWebsiteBannerMedia,
  loadWebsiteData,
  getWebsiteAnalytics,
  patchWebsiteBanner,
  putWebsitePublication,
  putWebsiteRate,
  reorderWebsiteBanners,
  replaceWebsiteBannerMedia,
  uploadWebsiteBannerMedia,
} from "./web-api";
import "./web.css";

type WebPageStatus = "loading" | "ready" | "error";
type WebTab = "summary" | "analytics" | "rate" | "publication" | "banners";

type PendingWebConfirmation =
  | {
      readonly kind: "rate";
      readonly numeric: number;
      readonly source: string;
      readonly expectedRevision: number | null;
    }
  | {
      readonly kind: "banner";
      readonly id: string;
      readonly revision: number;
      readonly title: string;
    };

export interface WebPageData {
  readonly overview: WebsiteOverviewResponse;
  readonly rate: WebsiteRateResponse;
  readonly publication: { readonly publication: WebsitePublication };
  readonly banners: WebsiteBannerListResponse;
  readonly analytics: WebsiteAnalyticsResponse;
}

export interface WebPageViewProps {
  readonly status: WebPageStatus;
  readonly data?: WebPageData;
  readonly savingRate?: boolean;
  readonly savingPublication?: boolean;
  readonly savingBanners?: boolean;
  readonly error?: string;
  readonly feedback?: string;
  readonly onRetry: () => void;
  readonly onSaveRate: (value: string, source: string) => void;
  readonly onToggleAutomaticPublish: (checked: boolean) => void;
  readonly onCreateBanner?: (input: CreateWebsiteBannerRequest) => void;
  readonly onUpdateBanner?: (
    id: string,
    input: PatchWebsiteBannerRequest,
    revision: number,
  ) => void;
  readonly onDeleteBanner?: (id: string, revision: number) => void;
  readonly onReorderBanners?: (ids: readonly string[]) => void;
  readonly onUploadBanner?: (id: string, file: File) => void;
  readonly onReplaceBanner?: (id: string, file: File, revision: number) => void;
  readonly onRemoveBannerMedia?: (id: string, mediaId: string, revision: number) => void;
  readonly onAnalyticsRangeChange?: (days: number) => void;
  readonly loadingAnalytics?: boolean;
}

const tabs = [
  { id: "summary", label: "Resumen" },
  { id: "analytics", label: "Analíticas" },
  { id: "rate", label: "Tasa de cambio" },
  { id: "publication", label: "Publicación" },
  { id: "banners", label: "Banners" },
] as const;

const STATUS_LABELS: Record<WebsitePublication["status"], string> = {
  published: "Publicado",
  processing: "Procesando",
  error: "Error",
  offline: "Sin conexión",
};

function statusIndicator(
  status: WebsitePublication["status"],
): "available" | "checking" | "degraded" | "offline" {
  if (status === "published") return "available";
  if (status === "processing") return "checking";
  if (status === "offline") return "offline";
  return "degraded";
}

function formatRate(value: number | null): string {
  if (value === null) return "Sin configurar";
  return new Intl.NumberFormat("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value / 100);
}

function formatDate(value: string | null): string {
  if (!value) return "Sin registro";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-VE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function rateInputValue(rate: WebsiteRate | null): string {
  return rate ? (rate.ves_minor_per_usd / 100).toFixed(2) : "";
}

export function WebPageView({
  status,
  data,
  savingRate = false,
  savingPublication = false,
  savingBanners = false,
  error,
  feedback,
  onRetry,
  onSaveRate,
  onToggleAutomaticPublish,
  onCreateBanner = () => undefined,
  onUpdateBanner = () => undefined,
  onDeleteBanner = () => undefined,
  onReorderBanners = () => undefined,
  onUploadBanner = () => undefined,
  onReplaceBanner = () => undefined,
  onRemoveBannerMedia = () => undefined,
  onAnalyticsRangeChange = () => undefined,
  loadingAnalytics = false,
}: WebPageViewProps) {
  const [tab, setTab] = useState<WebTab>("summary");
  const [rateValue, setRateValue] = useState("");
  const [rateSource, setRateSource] = useState("manual");

  const currentRate = data?.rate.current ?? data?.overview.rate ?? null;
  const publication = data?.publication.publication ?? data?.overview.publication;

  useEffect(() => {
    setRateValue(rateInputValue(currentRate));
    setRateSource(currentRate?.source ?? "manual");
  }, [currentRate]);

  if (status === "loading") {
    return (
      <div className="page web-page">
        <header className="page__header">
          <div className="page__heading">
            <h1>Página web</h1>
            <p>Catálogo público, tasa y publicación</p>
          </div>
        </header>
        <section className="page__panel web-state" role="status" aria-live="polite">
          <RefreshCw
            size={18}
            aria-hidden="true"
            className="web-state__icon web-state__icon--spin"
          />
          <strong>Cargando configuración web…</strong>
        </section>
      </div>
    );
  }

  if (status === "error" || !data || !publication) {
    return (
      <div className="page web-page">
        <header className="page__header">
          <div className="page__heading">
            <h1>Página web</h1>
            <p>Catálogo público, tasa y publicación</p>
          </div>
        </header>
        <section className="page__panel web-state web-state--error" role="alert">
          <strong>{error ?? "No se pudo cargar la configuración web."}</strong>
          <p>Comprueba la conexión y vuelve a intentarlo.</p>
          <Button variant="secondary" onClick={onRetry}>
            <RefreshCw size={16} aria-hidden="true" />
            Reintentar
          </Button>
        </section>
      </div>
    );
  }

  const summary = data.overview;
  const history = data.rate.history;

  return (
    <div className="page web-page">
      <header className="page__header web-page__header">
        <div className="page__heading">
          <h1>Página web</h1>
          <p>Catálogo público, tasa y publicación</p>
        </div>
        <div className="page__actions">
          <Button variant="secondary" onClick={onRetry} disabled={savingRate || savingPublication}>
            <RefreshCw size={16} aria-hidden="true" />
            Actualizar
          </Button>
        </div>
      </header>

      {feedback ? (
        <p className="web-feedback" role="status" aria-live="polite">
          {feedback}
        </p>
      ) : null}

      <Tabs
        tabs={tabs}
        value={tab}
        onChange={(value) => setTab(value as WebTab)}
        aria-label="Secciones de Página web"
        className="web-tabs"
      />

      {tab === "summary" ? (
        <div className="web-page__stack" role="tabpanel" aria-label="Resumen">
          <section className="page__panel web-overview">
            <div className="page__panel-head">
              <div>
                <h2>Resumen</h2>
                <p className="web-panel__hint">Estado actual del catálogo público</p>
              </div>
              <ServiceStatusIndicator
                status={statusIndicator(publication.status)}
                label={STATUS_LABELS[publication.status]}
              />
            </div>
            <div className="web-metrics" aria-label="Métricas de publicación">
              <div className="web-metric">
                <span>Productos</span>
                <strong>{publication.products_total}</strong>
                <small>{publication.products_visible} visibles</small>
              </div>
              <div className="web-metric">
                <span>Imágenes</span>
                <strong>{publication.images_total}</strong>
                <small>archivos listos</small>
              </div>
              <div className="web-metric">
                <span>Cambios pendientes</span>
                <strong>{publication.pending_changes}</strong>
                <small>{publication.error_count} errores</small>
              </div>
            </div>
            <div className="web-overview__footer">
              <div>
                <span className="web-label">Tasa publicada</span>
                <strong className="web-overview__rate">
                  1 USD = {formatRate(summary.rate?.ves_minor_per_usd ?? null)} BsF
                </strong>
              </div>
              <div>
                <span className="web-label">Última publicación</span>
                <strong>{formatDate(publication.last_published_at)}</strong>
              </div>
            </div>
            {publication.last_error ? (
              <p className="web-inline-error" role="status">
                {publication.last_error}
              </p>
            ) : null}
          </section>

          <section className="page__panel web-rate-card">
            <div className="page__panel-head">
              <div>
                <h2>Tasa de cambio</h2>
                <p className="web-panel__hint">Actualización manual con historial</p>
              </div>
              <TrendingUp size={20} aria-hidden="true" className="web-rate-card__icon" />
            </div>
            <strong className="web-rate-card__value">
              1 USD = {formatRate(currentRate?.ves_minor_per_usd ?? null)} BsF
            </strong>
            <Button size="sm" variant="secondary" onClick={() => setTab("rate")}>
              <History size={14} aria-hidden="true" />
              Ver historial y actualizar
            </Button>
          </section>
        </div>
      ) : null}

      {tab === "rate" ? (
        <div className="web-page__stack" role="tabpanel" aria-label="Tasa de cambio">
          <section className="page__panel web-rate-editor">
            <div className="page__panel-head">
              <div>
                <h2>Tasa de cambio</h2>
                <p className="web-panel__hint">
                  La tasa se guarda en centésimas de BsF; el Worker la usará al publicar el
                  catálogo.
                </p>
              </div>
              {currentRate ? <Badge tone="neutral">Revisión {currentRate.revision}</Badge> : null}
            </div>
            <form
              className="web-rate-form"
              onSubmit={(event) => {
                event.preventDefault();
                const normalized = rateValue.replace(",", ".");
                const numeric = Number(normalized);
                if (!Number.isFinite(numeric) || numeric <= 0 || numeric > 10_000_000_000) return;
                onSaveRate(numeric.toFixed(2), rateSource.trim() || "manual");
              }}
            >
              <Input
                label="Tasa (BsF por USD)"
                type="number"
                min="0.01"
                step="0.01"
                inputMode="decimal"
                value={rateValue}
                onChange={(event) => setRateValue(event.target.value)}
                required
              />
              <Input
                label="Fuente"
                value={rateSource}
                onChange={(event) => setRateSource(event.target.value)}
                maxLength={120}
                required
              />
              <div className="web-rate-form__actions">
                <Button type="submit" disabled={savingRate}>
                  <Save size={16} aria-hidden="true" />
                  {savingRate ? "Guardando…" : "Guardar tasa"}
                </Button>
              </div>
            </form>
            <p className="web-panel__hint">
              Cada actualización conserva la revisión anterior; los documentos históricos no se
              recalculan.
            </p>
          </section>

          <section className="page__panel web-history">
            <div className="page__panel-head">
              <h2>Historial de tasas</h2>
              <Badge tone="neutral">{history.length} registros</Badge>
            </div>
            {history.length === 0 ? (
              <p className="web-empty">Todavía no hay tasas registradas.</p>
            ) : (
              <ul className="web-history__list">
                {history.map((entry) => (
                  <li key={entry.id}>
                    <div>
                      <strong>1 USD = {formatRate(entry.ves_minor_per_usd)} BsF</strong>
                      <span>{entry.source}</span>
                    </div>
                    <time dateTime={entry.effective_at}>{formatDate(entry.effective_at)}</time>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}

      {tab === "publication" ? (
        <div className="web-page__stack" role="tabpanel" aria-label="Publicación">
          <section className="page__panel web-publication-card">
            <div className="page__panel-head">
              <div>
                <h2>Publicación</h2>
                <p className="web-panel__hint">
                  El estado se actualizará cuando exista un proceso de publicación conectado.
                </p>
              </div>
              <ServiceStatusIndicator
                status={statusIndicator(publication.status)}
                label={STATUS_LABELS[publication.status]}
              />
            </div>
            <div className="web-publication-grid">
              <div>
                <span>Productos</span>
                <strong>{publication.products_total}</strong>
              </div>
              <div>
                <span>Visibles</span>
                <strong>{publication.products_visible}</strong>
              </div>
              <div>
                <span>Imágenes</span>
                <strong>{publication.images_total}</strong>
              </div>
              <div>
                <span>Pendientes</span>
                <strong>{publication.pending_changes}</strong>
              </div>
            </div>
            <div className="web-publication-card__setting">
              <Switch
                checked={publication.automatic_publish}
                label="Publicación automática"
                disabled={savingPublication}
                onCheckedChange={onToggleAutomaticPublish}
              />
              <p>
                El interruptor solo guarda la preferencia. La ejecución automática se conectará en
                un corte posterior.
              </p>
            </div>
            <div className="web-publication-card__meta">
              <span>Última ejecución</span>
              <strong>{formatDate(publication.last_published_at)}</strong>
            </div>
          </section>
        </div>
      ) : null}

      {tab === "analytics" ? (
        <AnalyticsPanel
          analytics={data.analytics}
          loading={loadingAnalytics}
          onRangeChange={onAnalyticsRangeChange}
        />
      ) : null}

      {tab === "banners" ? (
        <BannersPanel
          banners={data.banners.banners}
          saving={savingBanners}
          onCreate={onCreateBanner}
          onUpdate={onUpdateBanner}
          onDelete={onDeleteBanner}
          onReorder={onReorderBanners}
          onUpload={onUploadBanner}
          onReplace={onReplaceBanner}
          onRemoveMedia={onRemoveBannerMedia}
        />
      ) : null}
    </div>
  );
}

export function WebPage() {
  const [status, setStatus] = useState<WebPageStatus>("loading");
  const [data, setData] = useState<WebPageData>();
  const [error, setError] = useState<string>();
  const [feedback, setFeedback] = useState<string>();
  const [savingRate, setSavingRate] = useState(false);
  const [savingPublication, setSavingPublication] = useState(false);
  const [savingBanners, setSavingBanners] = useState(false);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingWebConfirmation | null>(
    null,
  );

  const load = useCallback(async (analyticsDays = 7) => {
    setStatus("loading");
    setError(undefined);
    try {
      const next = await loadWebsiteData(analyticsDays);
      setData(next);
      setStatus("ready");
    } catch (cause) {
      setStatus("error");
      setError(
        cause instanceof WebsiteApiError && cause.status === 401
          ? "Tu sesión no está autorizada para consultar la configuración web."
          : "No se pudo cargar la configuración web.",
      );
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const loadAnalytics = useCallback(
    async (days: number) => {
      if (!data || loadingAnalytics) return;
      setLoadingAnalytics(true);
      setError(undefined);
      try {
        const analytics = await getWebsiteAnalytics(days);
        setData((previous) => (previous ? { ...previous, analytics } : previous));
      } catch (cause) {
        setError(
          cause instanceof WebsiteApiError && cause.status === 401
            ? "Tu sesión no está autorizada para consultar las analíticas."
            : "No se pudieron cargar las analíticas.",
        );
      } finally {
        setLoadingAnalytics(false);
      }
    },
    [data, loadingAnalytics],
  );

  const currentRate = useMemo(() => data?.rate.current ?? data?.overview.rate ?? null, [data]);

  const requestSaveRate = useCallback(
    (value: string, source: string) => {
      const numeric = Number(value.replace(",", "."));
      if (savingRate || !Number.isFinite(numeric) || numeric <= 0 || numeric > 10_000_000_000) {
        return;
      }
      setPendingConfirmation({
        kind: "rate",
        numeric,
        source: source.trim() || "manual",
        expectedRevision: currentRate?.revision ?? null,
      });
    },
    [currentRate, savingRate],
  );

  const saveRate = useCallback(
    async (numeric: number, source: string, expectedRevision: number | null) => {
      setSavingRate(true);
      setFeedback(undefined);
      try {
        const nextRate = await putWebsiteRate({
          ves_minor_per_usd: Math.round(numeric * 100),
          source,
          expected_revision: expectedRevision,
        });
        setData((previous) =>
          previous
            ? {
                ...previous,
                rate: nextRate,
                overview: { ...previous.overview, rate: nextRate.current },
              }
            : previous,
        );
        setFeedback("Tasa actualizada correctamente.");
      } catch (cause) {
        setError(
          cause instanceof WebsiteApiError && cause.status === 409
            ? "La tasa cambió antes de guardar. Actualiza y vuelve a intentarlo."
            : mutationErrorMessage(cause, "No se pudo guardar la tasa de cambio."),
        );
      } finally {
        setSavingRate(false);
      }
    },
    [],
  );

  const toggleAutomaticPublish = useCallback(
    async (checked: boolean) => {
      if (!data) return;
      setSavingPublication(true);
      setFeedback(undefined);
      try {
        const next = await putWebsitePublication({
          automatic_publish: checked,
          revision: data.publication.publication.revision,
        });
        setData((previous) =>
          previous
            ? {
                ...previous,
                publication: next,
                overview: { ...previous.overview, publication: next.publication },
              }
            : previous,
        );
        setFeedback("Preferencia de publicación guardada.");
      } catch (cause) {
        setError(
          cause instanceof WebsiteApiError && cause.status === 409
            ? "La configuración cambió antes de guardar. Actualiza y vuelve a intentarlo."
            : mutationErrorMessage(cause, "No se pudo guardar la preferencia de publicación."),
        );
      } finally {
        setSavingPublication(false);
      }
    },
    [data],
  );

  const createBanner = useCallback(async (input: CreateWebsiteBannerRequest) => {
    setSavingBanners(true);
    setFeedback(undefined);
    try {
      const next = await createWebsiteBanner(input);
      setData((previous) =>
        previous
          ? {
              ...previous,
              banners: { ...previous.banners, banners: [...previous.banners.banners, next.banner] },
            }
          : previous,
      );
      setFeedback("Banner creado correctamente.");
    } catch (cause) {
      setError(mutationErrorMessage(cause, "No se pudo crear el banner."));
    } finally {
      setSavingBanners(false);
    }
  }, []);

  const updateBanner = useCallback(
    async (id: string, input: PatchWebsiteBannerRequest, revision: number) => {
      setSavingBanners(true);
      setFeedback(undefined);
      try {
        const next = await patchWebsiteBanner(id, input, revision);
        setData((previous) =>
          previous
            ? {
                ...previous,
                banners: {
                  ...previous.banners,
                  banners: previous.banners.banners.map((banner) =>
                    banner.id === id ? next.banner : banner,
                  ),
                },
              }
            : previous,
        );
        setFeedback("Banner actualizado correctamente.");
      } catch (cause) {
        setError(
          cause instanceof WebsiteApiError && cause.status === 409
            ? "El banner cambió antes de guardar. Actualiza y vuelve a intentarlo."
            : mutationErrorMessage(cause, "No se pudo actualizar el banner."),
        );
      } finally {
        setSavingBanners(false);
      }
    },
    [],
  );

  const requestDeleteBanner = useCallback(
    (id: string, revision: number) => {
      if (savingBanners) return;
      const title =
        data?.banners.banners.find((banner) => banner.id === id)?.title ?? "este banner";
      setPendingConfirmation({ kind: "banner", id, revision, title });
    },
    [data, savingBanners],
  );

  const deleteBanner = useCallback(async (id: string, revision: number) => {
    setSavingBanners(true);
    setFeedback(undefined);
    try {
      await deleteWebsiteBanner(id, revision);
      setData((previous) =>
        previous
          ? {
              ...previous,
              banners: {
                ...previous.banners,
                banners: previous.banners.banners.filter((banner) => banner.id !== id),
              },
            }
          : previous,
      );
      setFeedback("Banner eliminado.");
    } catch (cause) {
      setError(
        cause instanceof WebsiteApiError && cause.status === 409
          ? "El banner cambió antes de eliminarse. Actualiza y vuelve a intentarlo."
          : mutationErrorMessage(cause, "No se pudo eliminar el banner."),
      );
    } finally {
      setSavingBanners(false);
    }
  }, []);

  const confirmPendingAction = useCallback(() => {
    if (!pendingConfirmation) return;
    const target = pendingConfirmation;
    setPendingConfirmation(null);
    if (target.kind === "rate") {
      void saveRate(target.numeric, target.source, target.expectedRevision);
    } else {
      void deleteBanner(target.id, target.revision);
    }
  }, [deleteBanner, pendingConfirmation, saveRate]);

  const reorderBanners = useCallback(async (ids: readonly string[]) => {
    setSavingBanners(true);
    setFeedback(undefined);
    try {
      const next = await reorderWebsiteBanners({ banner_ids: ids });
      setData((previous) =>
        previous
          ? { ...previous, banners: { ...previous.banners, banners: next.banners } }
          : previous,
      );
      setFeedback("Orden de banners actualizado.");
    } catch (cause) {
      setError(mutationErrorMessage(cause, "No se pudo reordenar los banners."));
    } finally {
      setSavingBanners(false);
    }
  }, []);

  const uploadBanner = useCallback(async (id: string, file: File) => {
    setSavingBanners(true);
    setFeedback(undefined);
    try {
      const next = await uploadWebsiteBannerMedia(id, file);
      setData((previous) =>
        previous
          ? {
              ...previous,
              banners: {
                ...previous.banners,
                banners: previous.banners.banners.map((banner) =>
                  banner.id === id ? next.banner : banner,
                ),
              },
            }
          : previous,
      );
      setFeedback("Imagen del banner subida correctamente.");
    } catch (cause) {
      setError(
        cause instanceof WebsiteApiError && cause.status === 409
          ? "El banner ya tiene una imagen o cambió antes de guardar. Actualiza y vuelve a intentarlo."
          : mutationErrorMessage(cause, "No se pudo guardar la imagen del banner."),
      );
    } finally {
      setSavingBanners(false);
    }
  }, []);

  const replaceBanner = useCallback(async (id: string, file: File, revision: number) => {
    setSavingBanners(true);
    setFeedback(undefined);
    try {
      const next = await replaceWebsiteBannerMedia(id, file, revision);
      setData((previous) =>
        previous
          ? {
              ...previous,
              banners: {
                ...previous.banners,
                banners: previous.banners.banners.map((banner) =>
                  banner.id === id ? next.banner : banner,
                ),
              },
            }
          : previous,
      );
      setFeedback("Imagen del banner reemplazada correctamente.");
    } catch (cause) {
      setError(
        cause instanceof WebsiteApiError && cause.status === 409
          ? "El banner cambió antes de reemplazar la imagen. Actualiza y vuelve a intentarlo."
          : mutationErrorMessage(cause, "No se pudo reemplazar la imagen del banner."),
      );
    } finally {
      setSavingBanners(false);
    }
  }, []);

  const removeBannerMedia = useCallback(async (id: string, mediaId: string, revision: number) => {
    setSavingBanners(true);
    setFeedback(undefined);
    try {
      const next = await deleteWebsiteBannerMedia(id, mediaId, revision);
      setData((previous) =>
        previous
          ? {
              ...previous,
              banners: {
                ...previous.banners,
                banners: previous.banners.banners.map((banner) =>
                  banner.id === id ? next.banner : banner,
                ),
              },
            }
          : previous,
      );
      setFeedback("Imagen del banner retirada correctamente.");
    } catch (cause) {
      setError(
        cause instanceof WebsiteApiError && cause.status === 409
          ? "El banner cambió antes de retirar la imagen. Actualiza y vuelve a intentarlo."
          : mutationErrorMessage(cause, "No se pudo retirar la imagen del banner."),
      );
    } finally {
      setSavingBanners(false);
    }
  }, []);

  return (
    <>
      <WebPageView
        status={status}
        data={data}
        savingRate={savingRate}
        savingPublication={savingPublication}
        savingBanners={savingBanners}
        error={error}
        feedback={feedback}
        onRetry={() => void load()}
        loadingAnalytics={loadingAnalytics}
        onAnalyticsRangeChange={(days) => void loadAnalytics(days)}
        onSaveRate={requestSaveRate}
        onToggleAutomaticPublish={(checked) => void toggleAutomaticPublish(checked)}
        onCreateBanner={(input) => void createBanner(input)}
        onUpdateBanner={(id, input, revision) => void updateBanner(id, input, revision)}
        onDeleteBanner={requestDeleteBanner}
        onReorderBanners={(ids) => void reorderBanners(ids)}
        onUploadBanner={(id, file) => void uploadBanner(id, file)}
        onReplaceBanner={(id, file, revision) => void replaceBanner(id, file, revision)}
        onRemoveBannerMedia={(id, mediaId, revision) =>
          void removeBannerMedia(id, mediaId, revision)
        }
      />
      <Modal
        open={pendingConfirmation !== null}
        onClose={() => {
          if (!savingRate && !savingBanners) setPendingConfirmation(null);
        }}
        title={pendingConfirmation?.kind === "rate" ? "Guardar tasa" : "Eliminar banner"}
        className="web-confirm-modal"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setPendingConfirmation(null)}
              disabled={savingRate || savingBanners}
            >
              Cancelar
            </Button>
            <Button
              variant={pendingConfirmation?.kind === "rate" ? "primary" : "danger"}
              onClick={confirmPendingAction}
              disabled={savingRate || savingBanners}
              autoFocus
            >
              {pendingConfirmation?.kind === "rate" ? (
                <Save size={15} aria-hidden="true" />
              ) : (
                <Trash2 size={15} aria-hidden="true" />
              )}
              {pendingConfirmation?.kind === "rate" ? "Guardar tasa" : "Eliminar banner"}
            </Button>
          </>
        }
      >
        <p className="web-confirm-modal__copy">
          {pendingConfirmation?.kind === "rate"
            ? `¿Quieres guardar la tasa 1 USD = ${pendingConfirmation.numeric.toFixed(2)} BsF? La actualización conservará el historial.`
            : pendingConfirmation
              ? `¿Quieres eliminar “${pendingConfirmation.title}”? Podrás recrearlo, pero la eliminación será lógica.`
              : ""}
        </p>
      </Modal>
    </>
  );
}
