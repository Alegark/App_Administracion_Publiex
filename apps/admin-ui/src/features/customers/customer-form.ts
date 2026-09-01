import type {
  CreateCustomerRequest,
  Customer,
  CustomerType,
  PatchCustomerRequest,
} from "@publiex/api-contract";
import { normalizeCustomerPhone } from "@publiex/api-contract";

function customerName(customer: Customer): string {
  return customer.type === "persona"
    ? (customer.name ?? "")
    : (customer.legal_name ?? customer.trade_name ?? customer.name ?? "");
}

export interface CustomerFormValues {
  type: CustomerType;
  primaryName: string;
  phone: string;
  whatsappAvailable: boolean;
  email: string;
  address: string;
}

export interface SubmitCustomerFormOptions {
  mode: "create" | "edit";
  customer?: Customer;
  values: CustomerFormValues;
  create: (input: CreateCustomerRequest) => Promise<Customer>;
  update: (id: string, revision: number, patch: PatchCustomerRequest) => Promise<Customer>;
  onReset: () => void;
  onSaved: (customer: Customer) => void;
}

export async function submitCustomerForm({
  mode,
  customer,
  values,
  create,
  update,
  onReset,
  onSaved,
}: SubmitCustomerFormOptions): Promise<Customer> {
  const phone = values.phone || undefined;
  if (mode === "create") {
    const saved = await create({
      type: values.type,
      name: values.type === "persona" ? values.primaryName.trim() : undefined,
      legal_name: values.type === "empresa" ? values.primaryName.trim() : undefined,
      phone,
      whatsapp_available: Boolean(phone && values.whatsappAvailable),
      email: values.email.trim() || undefined,
      address: values.address.trim() || undefined,
    });
    onReset();
    onSaved(saved);
    return saved;
  }

  if (!customer) {
    throw new Error("No se pudo actualizar el cliente.");
  }

  const saved = await update(customer.id, customer.revision, {
    [values.type === "persona" ? "name" : "legal_name"]: values.primaryName.trim(),
    phone: phone ?? null,
    whatsapp_available: Boolean(phone && values.whatsappAvailable),
    email: values.email.trim() || null,
    address: values.address.trim() || null,
  });
  onSaved(saved);
  return saved;
}

export function getCustomerFormInitialValues(mode: "create", customer?: never): CustomerFormValues;
export function getCustomerFormInitialValues(mode: "edit", customer: Customer): CustomerFormValues;
export function getCustomerFormInitialValues(
  mode: "create" | "edit",
  customer?: Customer,
): CustomerFormValues {
  if (mode === "edit" && customer) {
    return {
      type: customer.type,
      primaryName: customerName(customer),
      phone: normalizeCustomerPhone(customer.phone ?? "") ?? "",
      whatsappAvailable: customer.whatsapp_available,
      email: customer.email ?? "",
      address: customer.address ?? "",
    };
  }

  return {
    type: "persona",
    primaryName: "",
    phone: "",
    whatsappAvailable: true,
    email: "",
    address: "",
  };
}
