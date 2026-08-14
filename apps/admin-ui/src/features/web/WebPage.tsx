import { Badge, Button, ServiceStatusIndicator } from "@publiex/ui";
import { ExternalLink, Image as ImageIcon, RefreshCw, TrendingUp } from "lucide-react";

import { banners, exchangeRate, publication } from "./web-data";
import "./web.css";

export function WebPage() {
  return (
    <div className="page">
      <header className="page__header">
        <div className="page__heading">
          <h1>Página web</h1>
          <p>Catálogo público, tasa y banners</p>
        </div>
        <div className="page__actions">
          <Button variant="secondary">
            <ExternalLink size={16} aria-hidden="true" />
            Abrir sitio
          </Button>
        </div>
      </header>

      <div className="page__summary web-summary">
        <section className="page__panel web-rate">
          <div className="page__panel-head">
            <h2>Tasa de cambio</h2>
            <Badge tone="neutral">Actualizada {exchangeRate.updated}</Badge>
          </div>
          <div className="web-rate__value">
            <TrendingUp size={20} aria-hidden="true" />
            <strong>{exchangeRate.usd}</strong>
            <span>=</span>
            <strong>{exchangeRate.bs}</strong>
          </div>
          <Button size="sm" variant="secondary">
            <RefreshCw size={14} aria-hidden="true" />
            Actualizar
          </Button>
        </section>

        <section className="page__panel">
          <div className="page__panel-head">
            <h2>Publicación</h2>
            <ServiceStatusIndicator status="degraded" label="Error" />
          </div>
          <dl className="web-publication">
            <div>
              <dt>Productos</dt>
              <dd>{publication.products}</dd>
            </div>
            <div>
              <dt>Visibles</dt>
              <dd>{publication.visible}</dd>
            </div>
            <div>
              <dt>Imágenes</dt>
              <dd>{publication.images}</dd>
            </div>
          </dl>
          <Button size="sm" variant="secondary">
            Configurar publicación
          </Button>
        </section>
      </div>

      <section className="page__panel" aria-label="Banners">
        <div className="page__panel-head">
          <h2>Banners</h2>
          <Button size="sm" variant="secondary">
            Agregar banner
          </Button>
        </div>
        <ul className="data-list">
          {banners.map((banner) => (
            <li key={banner.id} className="data-list__row web-banners__row">
              <div className="web-banners__media" aria-hidden="true">
                <ImageIcon size={18} />
              </div>
              <div className="data-row__main">
                <strong>{banner.title}</strong>
                <span>{banner.product}</span>
              </div>
              <Badge tone="neutral">Posición {banner.position}</Badge>
              <div className="data-row__actions">
                <Button size="sm" variant="secondary">
                  Editar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
