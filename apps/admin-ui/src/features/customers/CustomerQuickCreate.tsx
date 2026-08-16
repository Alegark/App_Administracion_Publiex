import { useState } from "react";
import type { FormEvent } from "react";

import { Button, Input, Modal } from "@publiex/ui";
import type { CreateCustomerRequest, CustomerType } from "@publiex/api-contract";

import { createCustomer } from "./customers-api";

interface CustomerQuickCreateProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export function CustomerQuickCreate({ open, onClose, onCreated }: CustomerQuickCreateProps) {
  const [type, setType] = useState<CustomerType>("persona");
  const [name, setName] = useState("");
  const [legalName, setLegalName] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const primaryLabel = type === "persona" ? "Nombre" : "Razón social";
  const primaryValue = type === "persona" ? name : legalName;
  const primaryValid = primaryValue.trim().length > 0;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!primaryValid) {
      setError(`${primaryLabel} es obligatorio.`);
      return;
    }

    setSaving(true);
    setError(null);

    const input: CreateCustomerRequest = {
      type,
      name: type === "persona" ? name : undefined,
      legal_name: type === "empresa" ? legalName : undefined,
      phone: phone || undefined,
      whatsapp_phone: whatsapp || undefined,
      email: email || undefined,
    };

    try {
      await createCustomer(input);
      setName("");
      setLegalName("");
      setPhone("");
      setWhatsapp("");
      setEmail("");
      onCreated();
      onClose();
    } catch {
      setError("No se pudo guardar el cliente. Reintenta.");
    } finally {
      setSaving(false);
    }
  }

  function selectType(next: CustomerType) {
    setType(next);
    setError(null);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nuevo cliente"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="customer-quick-create" disabled={saving || !primaryValid}>
            {saving ? "Guardando…" : "Guardar"}
          </Button>
        </>
      }
    >
      <form id="customer-quick-create" onSubmit={handleSubmit} className="quick-create">
        <div className="quick-create__type" role="group" aria-label="Tipo de cliente">
          <Button
            type="button"
            variant={type === "persona" ? "primary" : "secondary"}
            size="sm"
            onClick={() => selectType("persona")}
          >
            Persona
          </Button>
          <Button
            type="button"
            variant={type === "empresa" ? "primary" : "secondary"}
            size="sm"
            onClick={() => selectType("empresa")}
          >
            Empresa
          </Button>
        </div>

        <Input
          label={primaryLabel}
          value={primaryValue}
          onChange={(event) =>
            type === "persona" ? setName(event.target.value) : setLegalName(event.target.value)
          }
          autoFocus
          required
        />
        <Input label="Teléfono" value={phone} onChange={(event) => setPhone(event.target.value)} />
        <Input
          label="WhatsApp"
          value={whatsapp}
          onChange={(event) => setWhatsapp(event.target.value)}
        />
        <Input
          label="Correo"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        {error ? (
          <p className="quick-create__error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
