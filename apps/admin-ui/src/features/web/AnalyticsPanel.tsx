import { BarChart3, Eye, MousePointerClick, MessageCircle, ShoppingCart } from "lucide-react";
import { Badge, Select } from "@publiex/ui";
import type { WebsiteAnalyticsResponse } from "@publiex/api-contract";

interface AnalyticsPanelProps {
  readonly analytics: WebsiteAnalyticsResponse;
  readonly loading?: boolean;
  readonly onRangeChange?: (days: number) => void;
}

function formatUsdMinor(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(value / 100);
}

function metricValue(value: number | null): string {
  return value === null ? "No disponible" : new Intl.NumberFormat("es-VE").format(value);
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
  readonly icon: React.ReactNode;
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
  const maxEvents = Math.max(
    1,
    ...analytics.commerce.daily.map((point) => point.add_to_cart + point.whatsapp_checkout),
  );
  const hasCommerce =
    analytics.commerce.add_to_cart_events > 0 || analytics.commerce.whatsapp_intents > 0;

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
            Eventos comerciales propios almacenados en Turso. Las visitas se muestran solo cuando la
            fuente técnica está conectada.
          </p>
        </div>
        <Select
          label="Periodo"
          value={String(analytics.range.days)}
          disabled={loading}
          onChange={(event) => onRangeChange?.(Number(event.target.value))}
        >
          <option value="7">Últimos 7 días</option>
          <option value="14">Últimos 14 días</option>
          <option value="31">Últimos 31 días</option>
        </Select>
      </section>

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
          label="Añadidos al carrito"
          value={metricValue(analytics.commerce.add_to_cart_events)}
          hint={`${metricValue(analytics.commerce.units_added)} unidades`}
          icon={<ShoppingCart size={18} />}
        />
        <AnalyticsMetric
          label="Consultas WhatsApp"
          value={metricValue(analytics.commerce.whatsapp_intents)}
          hint={formatUsdMinor(analytics.commerce.potential_value_usd_minor)}
          icon={<MessageCircle size={18} />}
        />
      </section>

      <section className="page__panel web-analytics__chart-card">
        <div className="page__panel-head">
          <div>
            <h2>Eventos por día</h2>
            <p className="web-panel__hint">
              Añadidos al carrito y consultas iniciadas por WhatsApp
            </p>
          </div>
          <Badge tone={hasCommerce ? "success" : "neutral"}>
            {hasCommerce ? "Con actividad" : "Sin actividad"}
          </Badge>
        </div>
        {hasCommerce ? (
          <div className="web-analytics__chart" aria-label="Eventos comerciales por día">
            {analytics.commerce.daily.map((point) => {
              const total = point.add_to_cart + point.whatsapp_checkout;
              const height = total === 0 ? 0 : Math.max(8, Math.round((total / maxEvents) * 100));
              return (
                <div
                  className="web-analytics__bar-column"
                  key={point.date}
                  title={`${point.date}: ${total}`}
                >
                  <span className="web-analytics__bar-value">{total || ""}</span>
                  <div className="web-analytics__bar-track">
                    <div className="web-analytics__bar" style={{ height: `${height}%` }} />
                  </div>
                  <time dateTime={point.date}>{point.date.slice(8)}</time>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="web-empty">Todavía no hay eventos comerciales en este periodo.</p>
        )}
      </section>

      <div className="web-analytics__lower-grid">
        <section className="page__panel web-analytics__list-card">
          <div className="page__panel-head">
            <div>
              <h2>Productos con interés</h2>
              <p className="web-panel__hint">Eventos de añadido al carrito</p>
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
                  <b>{product.units_added} uds.</b>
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
                    <span>{source.add_to_cart} carritos</span>
                  </div>
                  <b>{source.whatsapp_checkout} WhatsApp</b>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
