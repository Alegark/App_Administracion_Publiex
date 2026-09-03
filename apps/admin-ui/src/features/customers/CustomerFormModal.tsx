import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { Badge, Button, Input, Modal, Switch, Textarea } from "@publiex/ui";
import type { Customer, CustomerType } from "@publiex/api-contract";
import { normalizeCustomerPhone } from "@publiex/api-contract";

import { mutationErrorMessage } from "../../app/mutation-guard";
import { createCustomer, updateCustomer } from "./customers-api";
import { getCustomerFormInitialValues, submitCustomerForm } from "./customer-form";

import "./customers.css";

export type CustomerFormModalProps =
  | {
      mode: "create";
      open: boolean;
      onClose: () => void;
      onSaved: (customer: Customer) => void;
    }
  | {
      mode: "edit";
      open: boolean;
      customer: Customer;
      onClose: () => void;
      onSaved: (customer: Customer) => void;
    };

export function CustomerFormModal(props: CustomerFormModalProps) {
  const { mode, open, onClose, onSaved } = props;
  const editCustomer = props.mode === "edit" ? props.customer : undefined;
  const initialValues = editCustomer
    ? getCustomerFormInitialValues("edit", editCustomer)
    : getCustomerFormInitialValues("create");
  const [type, setType] = useState<CustomerType>(initialValues.type);
  const [primaryName, setPrimaryName] = useState(initialValues.primaryName);
  const [phone, setPhone] = useState(initialValues.phone);
  const [whatsappAvailable, setWhatsappAvailable] = useState(initialValues.whatsappAvailable);
  const [email, setEmail] = useState(initialValues.email);
  const [address, setAddress] = useState(initialValues.address);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (mode === "edit" && editCustomer) {
      const values = getCustomerFormInitialValues("edit", editCustomer);
      setType(values.type);
      setPrimaryName(values.primaryName);
      setPhone(values.phone);
      setWhatsappAvailable(values.whatsappAvailable);
      setEmail(values.email);
      setAddress(values.address);
      setError(null);
      return;
    }
    const values = getCustomerFormInitialValues("create");
    setType(values.type);
    setPrimaryName(values.primaryName);
    setPhone(values.phone);
    setWhatsappAvailable(values.whatsappAvailable);
    setEmail(values.email);
    setAddress(values.address);
    setError(null);
  }, [editCustomer, mode, open]);

  const primaryLabel = type === "persona" ? "Nombre" : "Razón social";
  const primaryValid = primaryName.trim().length > 0;
  const title = mode === "create" ? "Nuevo cliente" : "Editar cliente";

  function selectType(next: CustomerType) {
    if (mode === "edit") return;
    setType(next);
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!primaryValid) {
      setError(`${primaryLabel} es obligatorio.`);
      return;
    }

    const trimmedPhone = phone.trim();
    const canonicalPhone = trimmedPhone ? normalizeCustomerPhone(trimmedPhone) : undefined;
    if (trimmedPhone && !canonicalPhone) {
      setError("Introduce un teléfono válido con código de país.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await submitCustomerForm({
        mode,
        customer: editCustomer,
        values: {
          type,
          primaryName,
          phone: canonicalPhone ?? "",
          whatsappAvailable,
          email,
          address,
        },
        create: createCustomer,
        update: updateCustomer,
        onReset: () => {
          const reset = getCustomerFormInitialValues("create");
          setType(reset.type);
          setPrimaryName(reset.primaryName);
          setPhone(reset.phone);
          setWhatsappAvailable(reset.whatsappAvailable);
          setEmail(reset.email);
          setAddress(reset.address);
        },
        onSaved,
      });
      onClose();
    } catch (error) {
      setError(mutationErrorMessage(error, "No se pudo guardar el cliente. Reintenta."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title={title}
      className="customer-form-modal"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="customer-form" disabled={saving || !primaryValid}>
            {saving ? "Guardando…" : "Guardar"}
          </Button>
        </>
      }
    >
      <form id="customer-form" onSubmit={handleSubmit} className="customer-form">
        {mode === "create" ? (
          <div className="customer-form__type" role="group" aria-label="Tipo de cliente">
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
        ) : (
          <div className="customer-form__type-readonly">
            <span>Tipo de cliente</span>
            <Badge tone={type === "empresa" ? "info" : "neutral"}>
              {type === "empresa" ? "Empresa" : "Persona"}
            </Badge>
          </div>
        )}

        <Input
          label={primaryLabel}
          value={primaryName}
          onChange={(event) => setPrimaryName(event.target.value)}
          autoFocus
          required
        />
        <Input
          label="Teléfono / WhatsApp"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          hint="Incluye el código de país."
        />
        <Switch
          checked={whatsappAvailable}
          label="Este número tiene WhatsApp"
          onCheckedChange={setWhatsappAvailable}
          disabled={saving}
        />
        <Input
          label="Correo"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Textarea
          label="Dirección (opcional)"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          rows={3}
        />
        {error ? (
          <p className="customer-form__error" role="alert">
            {error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
