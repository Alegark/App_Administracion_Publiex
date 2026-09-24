import type { Customer, CustomerSummary } from "@publiex/api-contract";

export type CommercialIdentityMode = "existing" | "temporary" | "none";

export interface CommercialIdentityValue {
  readonly mode: CommercialIdentityMode;
  readonly customerId: string | null;
  readonly customerName: string;
  readonly phone: string;
  readonly email: string;
  readonly document: string;
  readonly address: string;
}

export function customerDisplayName(customer: Customer | CustomerSummary): string {
  return customer.name?.trim() || customer.legal_name?.trim() || customer.trade_name?.trim() || "";
}

export function commercialIdentityFromSnapshot(input: {
  readonly customerId: string | null;
  readonly customerName: string | null | undefined;
  readonly phone?: string | null;
  readonly email?: string | null;
  readonly document?: string | null;
  readonly address?: string | null;
}): CommercialIdentityValue {
  const customerName = input.customerName ?? "";
  const phone = input.phone ?? "";
  const email = input.email ?? "";
  const document = input.document ?? "";
  const address = input.address ?? "";
  const hasTemporarySnapshot = Boolean(
    customerName.trim() || phone.trim() || email.trim() || document.trim() || address.trim(),
  );
  return {
    mode: input.customerId ? "existing" : hasTemporarySnapshot ? "temporary" : "none",
    customerId: input.customerId,
    customerName,
    phone,
    email,
    document,
    address,
  };
}

export const emptyCommercialIdentity: CommercialIdentityValue = {
  mode: "none",
  customerId: null,
  customerName: "",
  phone: "",
  email: "",
  document: "",
  address: "",
};
