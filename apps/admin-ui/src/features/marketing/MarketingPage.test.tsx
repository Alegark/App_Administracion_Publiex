import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type {
  Customer,
  MarketingCampaignSummary,
  MarketingEmailConsent,
  MarketingEmailDispatch,
} from "@publiex/api-contract";
import { ToastProvider } from "@publiex/ui";

import {
  MarketingAudiencePreview,
  MarketingCampaignEditor,
  MarketingCampaignList,
  type MarketingCampaignEditorProps,
} from "./MarketingPage";
import { MarketingTemplatesPanel } from "./MarketingTemplatesPanel";
import { createEmptyMarketingDraft } from "./marketing-state";

const summary: MarketingCampaignSummary = {
  id: "campaign-1",
  name: "Reactivación",
  subject: "Novedades",
  channel: "email",
  status: "draft",
  selection: "all",
  recipient_count: 4,
  revision: 1,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-20T00:00:00.000Z",
  updated_at: "2026-08-20T00:00:00.000Z",
};

const customer: Customer = {
  id: "customer-1",
  type: "persona",
  name: "Carlos Pérez",
  legal_name: null,
  trade_name: null,
  document_type: null,
  document_number: null,
  phone: null,
  whatsapp_available: false,
  whatsapp_phone: null,
  email: "carlos@example.com",
  address: null,
  city: null,
  revision: 1,
  created_at: "2026-08-20T00:00:00.000Z",
  updated_at: "2026-08-20T00:00:00.000Z",
};

const snapshot = {
  campaign_id: "campaign-1",
  customer_id: "customer-2",
  name_snapshot: "Cliente archivado",
  email_snapshot: "archivado@example.com",
  status: "draft" as const,
  error: null,
};

const snapshotConsent: MarketingEmailConsent = {
  customer_id: snapshot.customer_id,
  status: "subscribed",
  source: "admin",
  recorded_at: "2026-08-28T12:00:00.000Z",
  updated_at: "2026-08-28T12:00:00.000Z",
};

const armedDispatch: MarketingEmailDispatch = {
  campaign_id: "campaign-1",
  state: "armed",
  eligible_count: 4,
  attempts_used: 0,
  attempt_limit: 100,
  updated_at: "2026-08-28T12:00:00.000Z",
  paused_reason: null,
};

function renderList(
  status: "loading" | "error" | "ready",
  campaigns: MarketingCampaignSummary[] = [],
) {
  return renderToString(
    <MarketingCampaignList
      status={status}
      campaigns={campaigns}
      onRetry={vi.fn()}
      onCreate={vi.fn()}
      onEdit={vi.fn()}
    />,
  );
}

function editorProps(
  overrides: Partial<MarketingCampaignEditorProps> = {},
): MarketingCampaignEditorProps {
  return {
    mode: "create",
    draft: {
      ...createEmptyMarketingDraft(),
      name: "Nueva campaña",
      subject: "Asunto",
      message: "Mensaje de prueba",
    },
    customers: [customer],
    customerStatus: "ready",
    customerQuery: "",
    saving: false,
    error: undefined,
    onClose: vi.fn(),
    onSave: vi.fn(),
    onDraftChange: vi.fn(),
    onSelectionChange: vi.fn(),
    onCustomerQueryChange: vi.fn(),
    onCustomerToggle: vi.fn(),
    onRetryCustomers: vi.fn(),
    ...overrides,
  };
}

describe("MarketingPage UI", () => {
  it("expone el apartado de plantillas sin proveedor ni envío y con estado de carga", () => {
    const html = renderToString(
      <ToastProvider>
        <MarketingTemplatesPanel load={vi.fn()} />
      </ToastProvider>,
    );
    expect(html).toContain("Plantillas");
    expect(html).toContain("Nueva plantilla");
    expect(html).toContain("Cargando plantillas…");
    expect(html).toContain("Aquí no se envía ningún correo");
    expect(html).not.toContain("<select");
  });

  it("renderiza la vista previa de audiencia con filtros accesibles y sin select nativo", () => {
    const html = renderToString(<MarketingAudiencePreview load={vi.fn()} />);

    expect(html).toContain("Vista previa de audiencia");
    expect(html).toContain("Segmento de inactividad");
    expect(html).toContain("3 meses");
    expect(html).toContain("Gasto mínimo (USD)");
    expect(html).toContain("Calculando audiencia…");
    expect(html).not.toContain("<select");
  });

  it("expone carga, error/reintento, vacío y lista responsive sin métricas mock", () => {
    expect(renderList("loading")).toContain("Cargando campañas…");
    expect(renderList("error")).toContain("Reintentar");
    expect(renderList("ready")).toContain("Todavía no hay borradores");
    const html = renderList("ready", [summary]);
    expect(html).toContain("Reactivación");
    expect(html).toContain("4 destinatarios");
    expect(html).toContain("Borrador");
    expect(html).not.toContain("Índice de éxito");
    expect(html).not.toContain("Enviada");
    expect(html).not.toContain("En cola");

    const withPrepare = renderToString(
      <MarketingCampaignList
        status="ready"
        campaigns={[summary]}
        onRetry={vi.fn()}
        onCreate={vi.fn()}
        onEdit={vi.fn()}
        onPrepare={vi.fn()}
      />,
    );
    expect(withPrepare).toContain("Preparar correo");

    const withResults = renderToString(
      <MarketingCampaignList
        status="ready"
        campaigns={[summary]}
        onRetry={vi.fn()}
        onCreate={vi.fn()}
        onEdit={vi.fn()}
        onResults={vi.fn()}
      />,
    );
    expect(withResults).toContain("Ver resultados");

    const withDispatch = renderToString(
      <MarketingCampaignList
        status="ready"
        campaigns={[summary]}
        onRetry={vi.fn()}
        onCreate={vi.fn()}
        onEdit={vi.fn()}
        onDispatch={vi.fn()}
        preparedCounts={{ [summary.id]: 4 }}
      />,
    );
    expect(withDispatch).toContain("Activar envío");

    const withPause = renderToString(
      <MarketingCampaignList
        status="ready"
        campaigns={[summary]}
        onRetry={vi.fn()}
        onCreate={vi.fn()}
        onEdit={vi.fn()}
        onPause={vi.fn()}
        dispatches={{ [summary.id]: armedDispatch }}
      />,
    );
    expect(withPause).toContain("Pausar envío");
  });

  it("renderiza alta y edición con preview, selector accesible y sin envío", () => {
    const createHtml = renderToString(<MarketingCampaignEditor {...editorProps()} />);
    expect(createHtml).toContain("Nueva campaña");
    expect(createHtml).toContain("Previsualización");
    expect(createHtml).toContain("El total se confirmará al guardar con la API.");
    expect(createHtml).toContain('aria-pressed="true"');
    expect(createHtml).toContain("Guardar borrador");
    expect(createHtml).not.toContain("Enviar");
    expect(createHtml).not.toContain("<select");

    const editHtml = renderToString(
      <MarketingCampaignEditor
        {...editorProps({
          mode: "edit",
          draft: { ...editorProps().draft, selection: "manual", customer_ids: [customer.id] },
        })}
      />,
    );
    expect(editHtml).toContain("Editar borrador");
    expect(editHtml).toContain("Carlos Pérez");
    expect(editHtml).toContain("1 seleccionado");

    const snapshotHtml = renderToString(
      <MarketingCampaignEditor
        {...editorProps({
          mode: "edit",
          draft: {
            ...editorProps().draft,
            selection: "manual",
            customer_ids: [snapshot.customer_id],
          },
          snapshots: [snapshot],
          consents: { [snapshot.customer_id]: snapshotConsent },
          consentStatus: "ready",
          onConsentChange: vi.fn(),
          onPrepare: vi.fn(),
          prepareMessage: "Preparación local completada: 1 destinatario preparado.",
        })}
      />,
    );
    expect(snapshotHtml).toContain("Cliente archivado");
    expect(snapshotHtml).toContain("archivado@example.com");
    expect(snapshotHtml).toContain("Quitar");
    expect(snapshotHtml).toContain("Consentimiento de correo");
    expect(snapshotHtml).toContain("Suscrito");
    expect(snapshotHtml).toContain("Preparar correo");
    expect(snapshotHtml).toContain("Preparación local completada");
    expect(snapshotHtml).toContain('aria-pressed="true"');

    const emptyConsentHtml = renderToString(<MarketingCampaignEditor {...editorProps()} />);
    expect(emptyConsentHtml).toContain(
      "Guarda la campaña para congelar destinatarios y gestionar su consentimiento.",
    );

    const segmentHtml = renderToString(
      <MarketingCampaignEditor
        {...editorProps({
          draft: {
            ...editorProps().draft,
            selection: "segment",
            audience_filter: {
              segment: "inactive_custom",
              inactive_days: 90,
              min_spend_minor: 1000,
              min_orders: 1,
            },
          },
          snapshots: [snapshot],
        })}
      />,
    );
    expect(segmentHtml).toContain("Segmento");
    expect(segmentHtml).toContain("sin comprar 90 días");
    expect(segmentHtml).toContain("1 destinatario congelado");
    expect(segmentHtml).not.toContain("<select");
  });

  it("mantiene la selección manual y muestra conflicto sin perder el formulario", () => {
    const html = renderToString(
      <MarketingCampaignEditor
        {...editorProps({
          draft: {
            ...editorProps().draft,
            selection: "manual",
            customer_ids: [customer.id],
          },
          error:
            "La campaña cambió en el servidor. Recuperando la revisión actual; tus cambios se conservarán.",
        })}
      />,
    );
    expect(html).toContain("La campaña cambió en el servidor");
    expect(html).toContain("Carlos Pérez");
    expect(html).toContain("1 seleccionado");
    expect(html).toContain('aria-live="assertive"');
  });
});
