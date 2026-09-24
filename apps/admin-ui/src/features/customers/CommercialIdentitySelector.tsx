import { useEffect, useRef, useState } from "react";

import type { Customer, CustomerSummary } from "@publiex/api-contract";
import { Button, Input, Textarea } from "@publiex/ui";

import { getCustomer, listCustomers } from "./customers-api";
import { CustomerFormModal } from "./CustomerFormModal";
import {
  commercialIdentityFromSnapshot,
  customerDisplayName,
  emptyCommercialIdentity,
  type CommercialIdentityMode,
  type CommercialIdentityValue,
} from "./commercial-identity";

import "./commercial-identity.css";

export interface CommercialIdentitySelectorProps {
  readonly value: CommercialIdentityValue;
  readonly onChange: (value: CommercialIdentityValue) => void;
  readonly disabled?: boolean;
}

function customerContact(customer: CustomerSummary): string {
  return customer.phone?.trim() || "Sin teléfono";
}

function modeLabel(mode: CommercialIdentityMode): string {
  if (mode === "existing") return "Cliente existente";
  if (mode === "temporary") return "Contacto temporal";
  return "Sin cliente";
}

export function CommercialIdentitySelector({
  value,
  onChange,
  disabled = false,
}: CommercialIdentitySelectorProps) {
  const [query, setQuery] = useState("");
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const requestSequence = useRef(0);

  useEffect(() => {
    const normalizedQuery = query.trim();
    const requestId = ++requestSequence.current;
    if (normalizedQuery.length < 2 || value.mode !== "existing" || value.customerId) {
      setCustomers([]);
      setLoading(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      void listCustomers({ q: normalizedQuery, limit: 8, offset: 0 })
        .then((result) => {
          if (requestId !== requestSequence.current) return;
          setCustomers(result);
        })
        .catch(() => {
          if (requestId !== requestSequence.current) return;
          setCustomers([]);
          setError("No se pudieron buscar clientes.");
        })
        .finally(() => {
          if (requestId === requestSequence.current) setLoading(false);
        });
    }, 220);

    return () => window.clearTimeout(timer);
  }, [query, value.customerId, value.mode]);

  const selectMode = (mode: CommercialIdentityMode) => {
    if (mode === "none") {
      onChange(
        value.mode === "temporary"
          ? { ...value, mode: "none", customerId: null }
          : emptyCommercialIdentity,
      );
      setQuery("");
      return;
    }
    if (mode === "temporary") {
      onChange({
        ...(value.mode === "existing" ? emptyCommercialIdentity : value),
        mode: "temporary",
        customerId: null,
      });
      setQuery("");
      return;
    }
    onChange({
      ...emptyCommercialIdentity,
      mode: "existing",
    });
    setQuery("");
  };

  const selectCustomer = async (summary: CustomerSummary) => {
    try {
      const customer = await getCustomer(summary.id);
      onChange(identityFromCustomer(customer));
      setQuery("");
      setCustomers([]);
      setError(null);
    } catch {
      setError("No se pudo cargar el cliente seleccionado.");
    }
  };

  const updateTemporary = (
    field: "customerName" | "phone" | "email" | "document" | "address",
    nextValue: string,
  ) => {
    onChange({ ...value, mode: "temporary", customerId: null, [field]: nextValue });
  };

  return (
    <div className="commercial-identity">
      <div className="commercial-identity__modes" role="group" aria-label="Modo de identificación">
        {(["existing", "temporary", "none"] as const).map((mode) => (
          <Button
            key={mode}
            type="button"
            size="sm"
            variant={value.mode === mode ? "primary" : "secondary"}
            onClick={() => selectMode(mode)}
            disabled={disabled}
          >
            {modeLabel(mode)}
          </Button>
        ))}
      </div>

      {value.mode === "existing" ? (
        <div className="commercial-identity__panel">
          {value.customerId ? (
            <div className="commercial-identity__selected">
              <div className="commercial-identity__selected-main">
                <strong>{value.customerName || "Cliente seleccionado"}</strong>
                <span>{value.phone || value.email || "Sin datos de contacto"}</span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => selectMode("existing")}
              >
                Cambiar
              </Button>
            </div>
          ) : (
            <>
              <Input
                label="Buscar cliente existente"
                placeholder="Nombre o teléfono"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                disabled={disabled}
                autoComplete="off"
              />
              {query.trim().length > 0 && query.trim().length < 2 ? (
                <p className="commercial-identity__hint">Escribe al menos 2 caracteres.</p>
              ) : null}
              {loading ? <p className="commercial-identity__hint">Buscando clientes…</p> : null}
              {error ? (
                <p className="commercial-identity__error" role="alert">
                  {error}
                </p>
              ) : null}
              {customers.length > 0 ? (
                <ul className="commercial-identity__results" aria-label="Clientes encontrados">
                  {customers.map((customer) => (
                    <li key={customer.id}>
                      <button
                        type="button"
                        className="commercial-identity__result"
                        onClick={() => void selectCustomer(customer)}
                        disabled={disabled}
                      >
                        <span>
                          <strong>{customerDisplayName(customer) || "Cliente sin nombre"}</strong>
                          <small>{customerContact(customer)}</small>
                        </span>
                        <span aria-hidden="true">Seleccionar</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => setCreateOpen(true)}
                disabled={disabled}
              >
                Crear cliente nuevo
              </Button>
              <p className="commercial-identity__hint">
                Puedes guardar sin contacto o usar un contacto temporal.
              </p>
            </>
          )}
        </div>
      ) : null}

      {value.mode === "temporary" ? (
        <div className="commercial-identity__panel commercial-identity__temporary">
          <p className="commercial-identity__hint">
            Se guardará solo en esta cotización o pedido; no crea un registro en Clientes.
          </p>
          <div className="commercial-identity__fields">
            <Input
              label="Nombre identificable"
              value={value.customerName}
              onChange={(event) => updateTemporary("customerName", event.target.value)}
              disabled={disabled}
              required
            />
            <Input
              label="Teléfono (opcional)"
              value={value.phone}
              onChange={(event) => updateTemporary("phone", event.target.value)}
              disabled={disabled}
            />
            <Input
              label="Email (opcional)"
              type="email"
              value={value.email}
              onChange={(event) => updateTemporary("email", event.target.value)}
              disabled={disabled}
            />
            <Input
              label="Documento (opcional)"
              value={value.document}
              onChange={(event) => updateTemporary("document", event.target.value)}
              disabled={disabled}
            />
            <Textarea
              label="Dirección (opcional)"
              value={value.address}
              onChange={(event) => updateTemporary("address", event.target.value)}
              disabled={disabled}
              rows={2}
            />
          </div>
        </div>
      ) : null}

      {value.mode === "none" ? (
        <p className="commercial-identity__empty">
          Sin cliente asignado. Puedes completar y guardar la cotización o el pedido sin contacto.
        </p>
      ) : null}

      <CustomerFormModal
        mode="create"
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={(customer) => {
          onChange(identityFromCustomer(customer));
          setCreateOpen(false);
          setQuery("");
          setCustomers([]);
        }}
      />
    </div>
  );
}

function identityFromCustomer(customer: Customer): CommercialIdentityValue {
  return commercialIdentityFromSnapshot({
    customerId: customer.id,
    customerName: customerDisplayName(customer),
    phone: customer.phone,
    email: customer.email,
    document: customer.document_number,
    address: customer.address,
  });
}
