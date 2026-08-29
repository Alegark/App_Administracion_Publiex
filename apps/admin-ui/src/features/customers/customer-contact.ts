import type { Customer } from "@publiex/api-contract";

export type WhatsAppAction = { kind: "open"; url: string } | { kind: "message"; message: string };

/**
 * Builds a mailto URL only for an email that satisfies the same basic shape
 * accepted by the customer contract. Keeping this guard at the UI boundary
 * avoids rendering a visible action that cannot perform anything useful when
 * stale or incomplete customer data is present.
 */
export function resolveCustomerEmailHref(email: string | null | undefined): string | null {
  const normalized = email?.trim() ?? "";
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized)) return null;
  return `mailto:${normalized}`;
}

export type CustomerDetailState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ready"; customer: Customer }
  | { status: "error" };

type CustomerDetailLoader = (id: string) => Promise<Customer>;
type CustomerDetailStateListener = (state: CustomerDetailState) => void;

export function createCustomerDetailCoordinator(loader: CustomerDetailLoader) {
  let intent = 0;

  return {
    invalidate() {
      intent += 1;
    },
    load(id: string, onState: CustomerDetailStateListener) {
      const requestIntent = ++intent;
      onState({ status: "loading" });
      return loader(id)
        .then((customer) => {
          if (requestIntent === intent) onState({ status: "ready", customer });
          return customer;
        })
        .catch((error: unknown) => {
          if (requestIntent === intent) onState({ status: "error" });
          throw error;
        });
    },
  };
}

export function resolveWhatsAppAction(
  customer: Pick<Customer, "phone" | "whatsapp_available">,
): WhatsAppAction {
  if (!customer.phone) {
    return {
      kind: "message",
      message: "Este cliente no tiene un número de contacto registrado.",
    };
  }

  if (!customer.whatsapp_available) {
    return {
      kind: "message",
      message: "Este cliente no tiene un número de WhatsApp asociado.",
    };
  }

  return {
    kind: "open",
    url: `https://wa.me/${customer.phone.replace(/^\+/, "")}`,
  };
}

export function executeWhatsAppAction(
  customer: Pick<Customer, "phone" | "whatsapp_available">,
  effects: {
    open: (url: string) => void;
    toast: (message: string, tone: "info") => void;
  },
): WhatsAppAction {
  const action = resolveWhatsAppAction(customer);
  if (action.kind === "open") {
    effects.open(action.url);
  } else {
    effects.toast(action.message, "info");
  }
  return action;
}

export function openWhatsAppWindow(
  url: string,
  open: (url: string, target: string, features: string) => void,
): void {
  open(url, "_blank", "noopener,noreferrer");
}

export function applyCustomerEditResult(
  customer: Customer,
  effects: {
    replace: (customer: Customer) => void;
    reload: () => void;
  },
): Customer {
  effects.replace(customer);
  effects.reload();
  return customer;
}
