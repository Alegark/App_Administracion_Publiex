import { BarChart3, Eye, MousePointerClick, Send, ShoppingCart } from "lucide-react";
import { Badge, Select } from "@publiex/ui";
import type { WebsiteAnalyticsResponse } from "@publiex/api-contract";
import type { CSSProperties, ReactNode } from "react";

interface AnalyticsPanelProps {
  readonly analytics: WebsiteAnalyticsResponse;
  readonly loading?: boolean;
  readonly onRangeChange?: (days: number) => void;
}

function metricValue(value: number | null): string {
  return value === null ? "No disponible" : new Intl.NumberFormat("es-VE").format(value);
}

function formatCount(value: number): string {
  return new Intl.NumberFormat("es-VE").format(value);
}

function formatUsdMinor(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value / 100);
}

function conversionRate(addToCartEvents: number, whatsappIntents: number): string {
  if (addToCartEvents === 0) return whatsappIntents === 0 ? "0%" : "Sin base";
  return `${Math.round((whatsappIntents / addToCartEvents) * 100)}%`;
}

function currentMonthDays(): number {
  return new Date().getUTCDate();
}

function AnalyticsMetric({
  label,
  value,
  hint,
  icon,
}: {
  readonly label: string;
  readonly value: string;
  readonly hint: string;
  readonly icon: ReactNode;
}) {
  return (
    <div className="web-analytics__metric">
      <div className="web-analytics__metric-icon" aria-hidden="true">
        {icon}
      </div>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{hint}</small>
    </div>
  );
}

export function AnalyticsPanel({ analytics, loading = false, onRangeChange }: AnalyticsPanelProps) {
  const monthDays = currentMonthDays();
  const periodPresets = [
    { key: "today", label: "Hoy", days: 1 },
    { key: "three", label: "3 días", days: 3 },
    { key: "seven", label: "7 días", days: 7 },
    { key: "thirty", label: "30 días", days: 30 },
    { key: "month", label: "Mes actual", days: monthDays },
  ];
  const presetDays = new Set(periodPresets.map((preset) => preset.days));
  const isCustomPeriod = !presetDays.has(analytics.range.days);
  const isPeriodActive = (preset: (typeof periodPresets)[number]): boolean => {
    if (analytics.range.days !== preset.days) return false;
    return !(
      preset.key === "month" &&
      periodPresets.some((other) => other.key !== "month" && other.days === preset.days)
    );
  };
  const hasTraffic = analytics.traffic.status === "ok" && analytics.traffic.daily.length > 0;
  const chartPoints = hasTraffic
    ? analytics.traffic.daily.map((point) => ({
        date: point.date,
        value: point.visitors,
        detail: `${formatCount(point.visitors)} visitas; ${formatCount(point.pageviews)} vistas de página`,
      }))
    : analytics.commerce.daily.map((point) => ({
        date: point.date,
        value: (point.product_view ?? 0) + point.add_to_cart,
        detail: `${formatCount((point.product_view ?? 0) + point.add_to_cart)} eventos; ${formatCount(point.product_view ?? 0)} vistas de producto; ${formatCount(point.add_to_cart)} clics en Agregar`,
      }));
  const chartDays = Math.max(chartPoints.length, 1);
  const maxValue = Math.max(1, ...chartPoints.map((point) => point.value));
  const middleValue = maxValue > 1 ? Math.ceil(maxValue / 2) : 0;
  const hasChartActivity = chartPoints.some((point) => point.value > 0);

  return (
    <div className="web-page__stack web-analytics" role="tabpanel" aria-label="Analíticas web">
      <section className="page__panel web-analytics__header">
        <div>
          <div className="web-analytics__eyebrow">
            <BarChart3 size={16} aria-hidden="true" />
            <span>Analíticas confirmadas</span>
          </div>
          <h2>Actividad del catálogo</h2>
          <p className="web-panel__hint">
            {hasTraffic
              ? "Visitas y vistas de página confirmadas por Cloudflare; los eventos comerciales se conservan por separado en Turso."
              : "Eventos comerciales propios almacenados en Turso. Las visitas se muestran solo cuando la fuente técnica está conectada."}
          </p>
        </div>
      </section>

      <div className="web-analytics__periods" role="group" aria-label="Periodo de analíticas">
        {periodPresets.map((preset) => (
          <button
            className={`web-analytics__period-button${isPeriodActive(preset) ? " web-analytics__period-button--active" : ""}`}
            type="button"
            key={preset.key}
            aria-pressed={isPeriodActive(preset)}
            disabled={loading}
            onClick={() => onRangeChange?.(preset.days)}
          >
            {preset.label}
          </button>
        ))}
        <div className="web-analytics__custom-period">
          <Select
            label="Personalizado"
            value={isCustomPeriod ? String(analytics.range.days) : ""}
            disabled={loading}
            onChange={(event) => onRangeChange?.(Number(event.target.value))}
          >
            <option value="" disabled>
              Personalizado
            </option>
            {Array.from({ length: 31 }, (_, index) => index + 1).map((days) => (
              <option value={String(days)} key={days}>
                {days} días
              </option>
            ))}
          </Select>
        </div>
      </div>

      {analytics.warnings.length > 0 ? (
        <div className="web-analytics__notice" role="status">
          <Eye size={16} aria-hidden="true" />
          <span>{analytics.warnings[0]}</span>
        </div>
      ) : null}

      <section className="page__panel web-analytics__metrics" aria-label="Métricas del periodo">
        <AnalyticsMetric
          label="Visitas"
          value={metricValue(analytics.traffic.visitors)}
          hint="Web Analytics"
          icon={<Eye size={18} />}
        />
        <AnalyticsMetric
          label="Vistas de página"
          value={metricValue(analytics.traffic.pageviews)}
          hint="Web Analytics"
          icon={<BarChart3 size={18} />}
        />
        <AnalyticsMetric
          label="Clics en Agregar"
          value={metricValue(analytics.commerce.add_to_cart_events)}
          hint={`${metricValue(analytics.commerce.units_added)} unidades`}
          icon={<ShoppingCart size={18} />}
        />
        <AnalyticsMetric
          label="Vistas de producto"
          value={metricValue(analytics.commerce.product_view_events ?? 0)}
          hint="Detalle abierto desde el catálogo"
          icon={<MousePointerClick size={18} />}
        />
        <AnalyticsMetric
          label="Clics a WhatsApp"
          value={metricValue(analytics.commerce.whatsapp_intents)}
          hint="Pedidos iniciados"
          icon={<Send size={18} />}
        />
      </section>

      <section
        className="page__panel web-analytics__commerce-summary"
        aria-label="Resumen comercial"
      >
        <div className="page__panel-head">
          <div>
            <h2>Resumen comercial</h2>
            <p className="web-panel__hint">Indicadores de intención, no ventas confirmadas.</p>
          </div>
          <Badge tone="neutral">Sin PII</Badge>
        </div>
        <div className="web-analytics__commerce-grid">
          <div>
            <span>Unidades agregadas</span>
            <strong>{formatCount(analytics.commerce.units_added)}</strong>
          </div>
          <div>
            <span>Valor potencial estimado</span>
            <strong>{formatUsdMinor(analytics.commerce.potential_value_usd_minor)}</strong>
          </div>
          <div>
            <span>WhatsApp / agregar</span>
            <strong>
              {conversionRate(
                analytics.commerce.add_to_cart_events,
                analytics.commerce.whatsapp_intents,
              )}
            </strong>
            <small>{formatCount(analytics.commerce.whatsapp_intents)} clics de WhatsApp</small>
          </div>
        </div>
        <p className="web-analytics__privacy-note">
          El valor es orientativo: se calcula con los carritos enviados a WhatsApp y no identifica
          individualmente a los visitantes.
        </p>
      </section>

      <section className="page__panel web-analytics__daily-card" aria-label="Potencial por día">
        <div className="page__panel-head">
          <div>
            <h2>Potencial por día</h2>
            <p className="web-panel__hint">
              Valor de los carritos enviados a WhatsApp en cada fecha.
            </p>
          </div>
          <Badge tone="neutral">USD</Badge>
        </div>
        <div className="web-analytics__table-wrap">
          <table className="web-analytics__daily-table">
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Clics WhatsApp</th>
                <th scope="col">Valor potencial</th>
              </tr>
            </thead>
            <tbody>
              {analytics.commerce.daily.map((point) => (
                <tr key={point.date}>
                  <th scope="row">{point.date}</th>
                  <td>{formatCount(point.whatsapp_checkout)}</td>
                  <td>{formatUsdMinor(point.amount_usd_minor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="page__panel web-analytics__chart-card">
        <div className="page__panel-head">
          <div>
            <h2>{hasTraffic ? "Visitas por día" : "Actividad diaria"}</h2>
            <p className="web-panel__hint">
              {hasTraffic
                ? "Visitas confirmadas por Cloudflare Web Analytics en el periodo seleccionado."
                : "Eventos comerciales confirmados por día; las visitas diarias aparecerán al conectar Cloudflare Web Analytics."}
            </p>
          </div>
          <Badge tone={hasChartActivity ? "success" : "neutral"}>
            {hasChartActivity
              ? hasTraffic
                ? "Tráfico confirmado"
                : "Con actividad"
              : "Sin actividad"}
          </Badge>
        </div>
        <div className="web-analytics__chart-meta" aria-live="polite">
          <span className="web-analytics__legend-swatch" aria-hidden="true" />
          <span>{hasTraffic ? "Visitas" : "Eventos comerciales"}</span>
          <span className="web-analytics__chart-meta-hint">
            Día en horizontal · cantidad en vertical
          </span>
        </div>
        <div className="web-analytics__chart-shell">
          <div
            className="web-analytics__axis-y"
            data-axis-label={hasTraffic ? "Visitas" : "Eventos"}
            aria-hidden="true"
          >
            <span>{formatCount(maxValue)}</span>
            <span>{formatCount(middleValue)}</span>
            <span>0</span>
          </div>
          <div
            className="web-analytics__chart-viewport"
            tabIndex={0}
            aria-label={hasTraffic ? "Visitas por día" : "Actividad comercial por día"}
          >
            <div
              className="web-analytics__chart"
              data-chart-days={chartPoints.length}
              data-chart-source={hasTraffic ? "cloudflare" : "commerce"}
              style={{ "--analytics-days": chartDays } as CSSProperties}
            >
              {chartPoints.map((point) => {
                const height =
                  point.value === 0 ? 0 : Math.max(8, Math.round((point.value / maxValue) * 100));
                const label = `${point.date}: ${point.detail}`;
                return (
                  <div
                    className="web-analytics__bar-column"
                    key={point.date}
                    title={label}
                    aria-label={label}
                  >
                    <span className="web-analytics__bar-value">{point.value || ""}</span>
                    <div className="web-analytics__bar-track">
                      <div className="web-analytics__bar" style={{ height: `${height}%` }} />
                    </div>
                    <time dateTime={point.date}>{point.date.slice(8)}</time>
                  </div>
                );
              })}
            </div>
          </div>
          <span className="web-analytics__axis-x-title" aria-hidden="true">
            Día
          </span>
        </div>
        {!hasChartActivity ? (
          <p className="web-analytics__chart-empty" role="status">
            {hasTraffic
              ? "Todavía no hay visitas en este periodo."
              : "Todavía no hay eventos comerciales en este periodo."}
          </p>
        ) : null}
      </section>

      <div className="web-analytics__lower-grid">
        <section className="page__panel web-analytics__list-card">
          <div className="page__panel-head">
            <div>
              <h2>Productos con interés</h2>
              <p className="web-panel__hint">Vistas de producto y añadidos al carrito</p>
            </div>
            <MousePointerClick size={18} aria-hidden="true" className="web-analytics__accent" />
          </div>
          {analytics.commerce.top_products.length === 0 ? (
            <p className="web-empty">Sin productos registrados.</p>
          ) : (
            <ul className="web-analytics__rank-list">
              {analytics.commerce.top_products.map((product) => (
                <li key={product.product_slug}>
                  <div>
                    <strong>{product.product_name}</strong>
                    <span>{product.product_slug}</span>
                  </div>
                  <b>
                    {product.product_views ?? 0} vistas · {product.units_added} uds.
                  </b>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="page__panel web-analytics__list-card">
          <div className="page__panel-head">
            <div>
              <h2>Fuentes</h2>
              <p className="web-panel__hint">Origen declarado por el catálogo</p>
            </div>
            <Badge tone="neutral">Sin PII</Badge>
          </div>
          {analytics.commerce.sources.length === 0 ? (
            <p className="web-empty">Sin fuentes registradas.</p>
          ) : (
            <ul className="web-analytics__rank-list">
              {analytics.commerce.sources.map((source) => (
                <li key={source.source}>
                  <div>
                    <strong>{source.source}</strong>
                    <span>
                      {source.product_view ?? 0} vistas · {source.add_to_cart} añadidos ·{" "}
                      {source.whatsapp_checkout} WhatsApp
                    </span>
                  </div>
                  <b>{(source.product_view ?? 0) + source.add_to_cart} eventos</b>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
