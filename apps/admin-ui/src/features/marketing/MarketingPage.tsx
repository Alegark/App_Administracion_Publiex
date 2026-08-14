import { Badge, Button } from "@publiex/ui";
import { MailPlus, MessageSquareReply, ShoppingCart, TrendingUp } from "lucide-react";

import { useCurrency } from "../../app/currency-utils";
import { campaignStatusLabel, campaignStatusTone, campaigns } from "./marketing-data";
import "./marketing.css";

export function MarketingPage() {
  const { format } = useCurrency();
  const sent = campaigns.filter((campaign) => campaign.status === "enviada");
  const sentCount = sent.reduce((sum, campaign) => sum + campaign.recipientCount, 0);
  const respondedCount = sent.reduce((sum, campaign) => sum + campaign.responded, 0);
  const convertedCount = sent.reduce((sum, campaign) => sum + campaign.converted, 0);
  const revenue = sent.reduce((sum, campaign) => sum + campaign.revenue, 0);
  const responseRate = sentCount > 0 ? Math.round((respondedCount / sentCount) * 100) : 0;
  const conversionRate = sentCount > 0 ? Math.round((convertedCount / sentCount) * 100) : 0;

  return (
    <div className="page">
      <header className="page__header">
        <div className="page__heading">
          <h1>Marketing</h1>
          <p>3 campañas · 1 en cola</p>
        </div>
        <div className="page__actions">
          <Button>
            <MailPlus size={16} strokeWidth={2.4} aria-hidden="true" />
            Nueva campaña
          </Button>
        </div>
      </header>

      {sent.length > 0 ? (
        <section className="page__panel" aria-label="Índice de éxito">
          <div className="page__panel-head">
            <h2>Índice de éxito</h2>
            <Badge tone="brand">Campañas enviadas</Badge>
          </div>
          <div className="marketing-stats">
            <div className="marketing-stat">
              <span className="marketing-stat__icon" aria-hidden="true">
                <MessageSquareReply size={16} />
              </span>
              <div className="data-row__main">
                <strong>{responseRate}%</strong>
                <span>
                  Respondieron ({respondedCount} de {sentCount})
                </span>
              </div>
            </div>
            <div className="marketing-stat">
              <span className="marketing-stat__icon" aria-hidden="true">
                <ShoppingCart size={16} />
              </span>
              <div className="data-row__main">
                <strong>{conversionRate}%</strong>
                <span>
                  Compraron ({convertedCount} de {sentCount})
                </span>
              </div>
            </div>
            <div className="marketing-stat">
              <span className="marketing-stat__icon" aria-hidden="true">
                <TrendingUp size={16} />
              </span>
              <div className="data-row__main">
                <strong>{format(revenue)}</strong>
                <span>Ganancia atribuida</span>
              </div>
            </div>
          </div>
          <div className="marketing-chart">
            {sent.map((campaign) => {
              const respondPct =
                campaign.recipientCount > 0
                  ? Math.round((campaign.responded / campaign.recipientCount) * 100)
                  : 0;
              const convertPct =
                campaign.recipientCount > 0
                  ? Math.round((campaign.converted / campaign.recipientCount) * 100)
                  : 0;
              return (
                <div key={campaign.id} className="marketing-chart__row">
                  <span className="marketing-chart__name">{campaign.name}</span>
                  <div className="marketing-chart__bars" aria-hidden="true">
                    <span
                      className="marketing-chart__bar marketing-chart__bar--respond"
                      style={{ width: `${respondPct}%` }}
                      title={`${respondPct}% respondió`}
                    />
                    <span
                      className="marketing-chart__bar marketing-chart__bar--convert"
                      style={{ width: `${convertPct}%` }}
                      title={`${convertPct}% compró`}
                    />
                  </div>
                  <span className="marketing-chart__value">{convertPct}%</span>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <section className="page__panel" aria-label="Lista de campañas">
        <div className="data-list__head marketing-list__row" aria-hidden="true">
          <span>Campaña</span>
          <span>Estado</span>
          <span>Destinatarios</span>
          <span>Actualización</span>
          <span>Acciones</span>
        </div>
        <ul className="data-list">
          {campaigns.map((campaign) => (
            <li key={campaign.id} className="data-list__row marketing-list__row">
              <div className="data-row__main">
                <strong>{campaign.name}</strong>
                <span className="data-row__hint">{campaign.id}</span>
              </div>
              <div className="data-row__cell" data-label="Estado">
                <Badge tone={campaignStatusTone[campaign.status]}>
                  {campaignStatusLabel[campaign.status]}
                </Badge>
              </div>
              <div className="data-row__cell" data-label="Destinatarios">
                {campaign.recipients}
              </div>
              <div className="data-row__cell" data-label="Actualización">
                <span className="data-row__hint">{campaign.updated}</span>
              </div>
              <div className="data-row__actions">
                {campaign.status === "borrador" ? (
                  <Button size="sm" variant="secondary">
                    Editar
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary">
                    Ver
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
