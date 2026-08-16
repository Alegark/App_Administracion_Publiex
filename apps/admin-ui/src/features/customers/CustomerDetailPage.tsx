import { useState } from "react";

import { Badge, Button, Tabs, useToast } from "@publiex/ui";
import type { Customer } from "@publiex/api-contract";
import { ArrowLeft, FileText, Mail, MessageCircle, PackagePlus, Phone } from "lucide-react";

import { customerDisplayName } from "./useCustomers";
import "./customer-detail.css";

interface CustomerDetailPageProps {
  customer: Customer;
  onBack: () => void;
  onNavigate: (module: string) => void;
}

type CustomerTab = "resumen" | "pedidos" | "cotizaciones" | "pagos" | "datos" | "notas";

const TABS = [
  { id: "resumen", label: "Resumen" },
  { id: "pedidos", label: "Pedidos" },
  { id: "cotizaciones", label: "Cotizaciones" },
  { id: "pagos", label: "Pagos" },
  { id: "datos", label: "Datos" },
  { id: "notas", label: "Notas" },
] as const;

function typeLabel(customer: Customer): string {
  return customer.type === "empresa" ? "Empresa" : "Persona";
}

export function CustomerDetailPage({ customer, onBack, onNavigate }: CustomerDetailPageProps) {
  const { toast } = useToast();
  const [tab, setTab] = useState<CustomerTab>("datos");
  const displayName = customerDisplayName(customer);

  const emptyTab = (message: string) => (
    <section className="page__panel" aria-label={message}>
      <p className="customer-detail__empty">{message}</p>
    </section>
  );

  return (
    <div className="page customer-detail">
      <div className="customer-detail__top">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeft size={15} aria-hidden="true" />
          Volver
        </Button>
        <Badge tone={customer.type === "empresa" ? "info" : "neutral"}>{typeLabel(customer)}</Badge>
      </div>

      <header className="customer-detail__header">
        <div className="customer-detail__identity">
          <div className="customer-detail__avatar" aria-hidden="true">
            {displayName.charAt(0)}
          </div>
          <div className="page__heading">
            <h1>{displayName}</h1>
            <p>{customer.phone ?? "Sin teléfono"}</p>
          </div>
        </div>
        <div className="customer-detail__actions">
          <Button size="sm" onClick={() => onNavigate("Nuevo pedido")}>
            <PackagePlus size={15} aria-hidden="true" />
            Nuevo pedido
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onNavigate("Nueva cotizacion")}>
            <FileText size={15} aria-hidden="true" />
            Cotización
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => toast(`Abriendo WhatsApp con ${displayName} (demo local).`, "info")}
          >
            <MessageCircle size={15} aria-hidden="true" />
            WhatsApp
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => toast(`Abriendo correo para ${displayName} (demo local).`, "info")}
          >
            <Mail size={15} aria-hidden="true" />
            Correo
          </Button>
        </div>
      </header>

      <section className="customer-detail__metrics" aria-label="Métricas del cliente">
        <div>
          <span>Comprado</span>
          <strong>—</strong>
        </div>
        <div>
          <span>Pedidos</span>
          <strong>0</strong>
        </div>
        <div>
          <span>Saldo</span>
          <strong className="customer-detail__ok">Sin saldo</strong>
        </div>
        <div>
          <span>Última compra</span>
          <strong>—</strong>
        </div>
      </section>

      <Tabs
        tabs={TABS}
        value={tab}
        onChange={(id) => setTab(id as CustomerTab)}
        aria-label="Secciones del cliente"
      />

      <div className="customer-detail__tab">
        {tab === "resumen" ? (
          emptyTab("Aún no hay actividad para este cliente.")
        ) : tab === "pedidos" ? (
          emptyTab("Aún no hay pedidos para este cliente.")
        ) : tab === "cotizaciones" ? (
          emptyTab("Aún no hay cotizaciones para este cliente.")
        ) : tab === "pagos" ? (
          emptyTab("Aún no hay pagos para este cliente.")
        ) : tab === "datos" ? (
          <section className="page__panel" aria-label="Datos del cliente">
            <div className="page__panel-head">
              <h2>Datos de contacto</h2>
            </div>
            <dl className="customer-detail__data">
              <div>
                <dt>{customer.type === "empresa" ? "Razón social" : "Nombre"}</dt>
                <dd>{displayName}</dd>
              </div>
              <div>
                <dt>Tipo</dt>
                <dd>{typeLabel(customer)}</dd>
              </div>
              {customer.document_number ? (
                <div>
                  <dt>Documento</dt>
                  <dd>{customer.document_number}</dd>
                </div>
              ) : null}
              <div>
                <dt>Teléfono</dt>
                <dd>
                  <Phone size={14} aria-hidden="true" />
                  {customer.phone ?? "Sin teléfono"}
                </dd>
              </div>
              {customer.whatsapp_phone ? (
                <div>
                  <dt>WhatsApp</dt>
                  <dd>{customer.whatsapp_phone}</dd>
                </div>
              ) : null}
              {customer.email ? (
                <div>
                  <dt>Correo</dt>
                  <dd>{customer.email}</dd>
                </div>
              ) : null}
              {customer.city ? (
                <div>
                  <dt>Ciudad</dt>
                  <dd>{customer.city}</dd>
                </div>
              ) : null}
            </dl>
          </section>
        ) : (
          <section className="page__panel" aria-label="Notas del cliente">
            <div className="page__panel-head">
              <h2>Notas</h2>
              <Button size="sm" variant="secondary">
                Agregar nota
              </Button>
            </div>
            <p className="customer-detail__empty">Todavía no hay notas para este cliente.</p>
          </section>
        )}
      </div>
    </div>
  );
}
