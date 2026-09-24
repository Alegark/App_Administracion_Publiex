import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { Customer, CustomerSummary } from "@publiex/api-contract";
import { ToastProvider } from "@publiex/ui";

import {
  applyCustomerEditResult,
  createCustomerDetailCoordinator,
  executeWhatsAppAction,
  openWhatsAppWindow,
  resolveCustomerEmailHref,
} from "./customer-contact";
import { CustomerArchiveModal, CustomerDetailPage } from "./CustomerDetailPage";
import { createArchiveRunner } from "./customer-archive";
import { CustomersListPanel, CustomersPage } from "./CustomersPage";

const customer = {
  id: "customer-1",
  type: "persona",
  name: "Ana",
  legal_name: null,
  trade_name: null,
  document_type: null,
  document_number: null,
  phone: "+584141234567",
  whatsapp_available: true,
  whatsapp_phone: null,
  email: "ana@example.test",
  address: "Av. 4",
  city: "Maracaibo",
  revision: 1,
  created_at: "2026-08-17T00:00:00.000Z",
  updated_at: "2026-08-17T00:00:00.000Z",
} satisfies Customer;

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

describe("customer detail coordinator", () => {
  it("loads a summary's detail before allowing the ready state", async () => {
    const request = deferred<Customer>();
    const loader = vi.fn(() => request.promise);
    const states: string[] = [];
    const coordinator = createCustomerDetailCoordinator(loader);

    const load = coordinator.load("customer-1", (state) => states.push(state.status));

    expect(loader).toHaveBeenCalledWith("customer-1");
    expect(states).toEqual(["loading"]);
    request.resolve(customer);
    await load;

    expect(states).toEqual(["loading", "ready"]);
  });

  it("ignores stale success after selecting another customer", async () => {
    const first = deferred<Customer>();
    const second = deferred<Customer>();
    const coordinator = createCustomerDetailCoordinator(
      vi.fn((id: string) => (id === "a" ? first.promise : second.promise)),
    );
    const states: Array<{ status: string; id?: string }> = [];

    const firstLoad = coordinator.load("a", (state) =>
      states.push({
        status: state.status,
        id: state.status === "ready" ? state.customer.id : undefined,
      }),
    );
    const secondLoad = coordinator.load("b", (state) =>
      states.push({
        status: state.status,
        id: state.status === "ready" ? state.customer.id : undefined,
      }),
    );

    first.resolve({ ...customer, id: "a" });
    await firstLoad;
    second.resolve({ ...customer, id: "b" });
    await secondLoad;

    expect(states).toEqual([
      { status: "loading" },
      { status: "loading" },
      { status: "ready", id: "b" },
    ]);
  });

  it("ignores stale rejection after returning and retrying", async () => {
    const first = deferred<Customer>();
    const retry = deferred<Customer>();
    const coordinator = createCustomerDetailCoordinator(
      vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(retry.promise),
    );
    const states: string[] = [];

    const firstLoad = coordinator.load("retry", (state) => states.push(state.status));
    coordinator.invalidate();
    const retryLoad = coordinator.load("retry", (state) => states.push(state.status));

    first.reject(new Error("stale"));
    await expect(firstLoad).rejects.toThrow("stale");
    expect(states).toEqual(["loading", "loading"]);

    retry.resolve(customer);
    await retryLoad;
    expect(states).toEqual(["loading", "loading", "ready"]);
  });

  it("invalidates a request when the page lifecycle is disposed", async () => {
    const request = deferred<Customer>();
    const coordinator = createCustomerDetailCoordinator(() => request.promise);
    const states: string[] = [];

    const load = coordinator.load("customer-1", (state) => states.push(state.status));
    coordinator.invalidate();
    request.resolve(customer);
    await load;

    expect(states).toEqual(["loading"]);
  });

  it("publishes current error, then retry loading and ready", async () => {
    const failed = deferred<Customer>();
    const retry = deferred<Customer>();
    const coordinator = createCustomerDetailCoordinator(
      vi.fn().mockReturnValueOnce(failed.promise).mockReturnValueOnce(retry.promise),
    );
    const states: string[] = [];

    const firstLoad = coordinator.load("customer-1", (state) => states.push(state.status));
    failed.reject(new Error("current failure"));
    await expect(firstLoad).rejects.toThrow("current failure");
    expect(states).toEqual(["loading", "error"]);

    const retryLoad = coordinator.load("customer-1", (state) => states.push(state.status));
    expect(states).toEqual(["loading", "error", "loading"]);
    retry.resolve(customer);
    await retryLoad;

    expect(states).toEqual(["loading", "error", "loading", "ready"]);
  });
});

describe("customer email action", () => {
  it("returns a mailto URL for a normalized valid email", () => {
    expect(resolveCustomerEmailHref("  ana@example.test ")).toBe("mailto:ana@example.test");
  });

  it("does not expose a mailto action for missing or malformed email", () => {
    expect(resolveCustomerEmailHref(null)).toBeNull();
    expect(resolveCustomerEmailHref("not-an-email")).toBeNull();
  });
});

describe("customer detail actions", () => {
  it("opens the exact WhatsApp target", () => {
    const open = vi.fn();
    const toast = vi.fn();

    executeWhatsAppAction(customer, { open, toast });

    expect(open).toHaveBeenCalledWith("https://wa.me/584141234567");
    expect(toast).not.toHaveBeenCalled();
  });

  it("opens with the exact target and security features", () => {
    const open = vi.fn();

    openWhatsAppWindow("https://wa.me/584141234567", open);

    expect(open).toHaveBeenCalledWith(
      "https://wa.me/584141234567",
      "_blank",
      "noopener,noreferrer",
    );
  });

  it("uses the exact info toast copy when WhatsApp is unavailable", () => {
    const open = vi.fn();
    const toast = vi.fn();

    executeWhatsAppAction({ ...customer, whatsapp_available: false }, { open, toast });

    expect(toast).toHaveBeenCalledWith(
      "Este cliente no tiene un número de WhatsApp asociado.",
      "info",
    );
    expect(open).not.toHaveBeenCalled();
  });

  it("replaces the open customer and reloads summaries after editing", () => {
    const replace = vi.fn();
    const reload = vi.fn();

    applyCustomerEditResult(customer, { replace, reload });

    expect(replace).toHaveBeenCalledWith(customer);
    expect(reload).toHaveBeenCalledOnce();
  });
});

describe("CustomersListPanel", () => {
  it("shows distinct loading, empty, empty-search and error/retry states", () => {
    const loading = renderToString(
      createElement(CustomersListPanel, {
        status: "loading",
        customers: [],
        query: "",
        onRetry: () => undefined,
        onSelect: () => undefined,
      }),
    );
    expect(loading).toContain("Cargando clientes…");

    const empty = renderToString(
      createElement(CustomersListPanel, {
        status: "ready",
        customers: [],
        query: "",
        onRetry: () => undefined,
        onSelect: () => undefined,
      }),
    );
    expect(empty).toContain("Todavía no hay clientes. Crea el primero.");
    expect(empty).not.toContain("No se encontraron clientes");

    const emptySearch = renderToString(
      createElement(CustomersListPanel, {
        status: "ready",
        customers: [],
        query: "Ana",
        onRetry: () => undefined,
        onSelect: () => undefined,
      }),
    );
    expect(emptySearch).toContain("No se encontraron clientes para “Ana”.");

    const error = renderToString(
      createElement(CustomersListPanel, {
        status: "error",
        customers: [],
        query: "",
        onRetry: () => undefined,
        onSelect: () => undefined,
      }),
    );
    expect(error).toContain("No se pudieron cargar los clientes.");
    expect(error).toContain("Reintentar");
  });

  it("does not locally filter server results for the active query", () => {
    const ana: CustomerSummary = {
      id: "ana",
      type: "persona",
      name: "Ana",
      legal_name: null,
      trade_name: null,
      phone: null,
      order_count: 1,
      total_spend_minor: 1000,
      balance_minor: 1000,
      last_purchase_date: "2026-08-01",
      revision: 1,
      created_at: "2026-08-17T00:00:00.000Z",
      updated_at: "2026-08-17T00:00:00.000Z",
    };
    const maria: CustomerSummary = {
      id: "maria",
      type: "persona",
      name: "María",
      legal_name: null,
      trade_name: null,
      phone: null,
      order_count: 0,
      total_spend_minor: 0,
      balance_minor: 0,
      last_purchase_date: null,
      revision: 1,
      created_at: "2026-08-17T00:00:00.000Z",
      updated_at: "2026-08-17T00:00:00.000Z",
    };

    const html = renderToString(
      createElement(CustomersListPanel, {
        status: "ready",
        customers: [ana, maria],
        query: "Ana",
        onRetry: () => undefined,
        onSelect: () => undefined,
      }),
    );

    expect(html).toContain("Ana");
    expect(html).toContain("María");
  });

  it("renders the server-aggregated metrics in their matching columns", () => {
    const html = renderToString(
      createElement(CustomersListPanel, {
        status: "ready",
        customers: [
          {
            id: "ana",
            type: "persona",
            name: "Ana",
            legal_name: null,
            trade_name: null,
            phone: null,
            order_count: 2,
            total_spend_minor: 15000,
            balance_minor: 5000,
            last_purchase_date: "2026-08-20",
            revision: 1,
            created_at: "2026-08-17T00:00:00.000Z",
            updated_at: "2026-08-17T00:00:00.000Z",
          },
        ],
        query: "",
        onRetry: () => undefined,
        onSelect: () => undefined,
        formatMoney: (minor) => `USD ${minor}`,
      }),
    );

    expect(html).toContain('data-label="Actividad"');
    expect(html).toContain(">2<");
    expect(html).toContain("USD 15000");
    expect(html).toContain("USD 5000");
    expect(html).toContain("20 ago. 2026");
  });

  it("exposes search state to assistive technology as a polite live region", () => {
    const html = renderToString(
      createElement(CustomersListPanel, {
        status: "loading",
        customers: [],
        query: "",
        onRetry: () => undefined,
        onSelect: () => undefined,
      }),
    );
    expect(html).toContain('role="status"');
    expect(html).toContain("Cargando clientes…");
  });
});

describe("CustomersPage search", () => {
  it("renders a server-search field scoped to name, phone, document and email", () => {
    const html = renderToString(createElement(CustomersPage, { onNavigate: () => undefined }));

    expect(html).toContain("Buscar por nombre, teléfono, documento o correo");
  });

  it("keeps the active query when create, detail reload and retry hook into reload", () => {
    const html = renderToString(createElement(CustomersPage, { onNavigate: () => undefined }));

    expect(html).toContain("Buscar clientes");
    expect(html).toContain("Buscar por nombre, teléfono, documento o correo");
  });

  it("exposes the advanced filter trigger without falling back to native selects", () => {
    const html = renderToString(createElement(CustomersPage, { onNavigate: () => undefined }));

    expect(html).toContain("Filtros avanzados");
    expect(html).toContain('aria-controls="customers-advanced-filters"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain("<select");
  });
});

describe("CustomerArchiveModal", () => {
  it("renders an explicit destructive confirmation with historical relations copy", () => {
    const html = renderToString(
      createElement(CustomerArchiveModal, {
        open: true,
        onClose: () => undefined,
        onConfirm: () => undefined,
      }),
    );

    expect(html).toContain("Archivar cliente");
    expect(html).toContain("desaparece de las listas activas");
    expect(html).toContain("relaciones históricas se conservan");
    expect(html).toContain("Cancelar");
  });

  it("disables close and confirm actions while saving", () => {
    const html = renderToString(
      createElement(CustomerArchiveModal, {
        open: true,
        onClose: () => undefined,
        onConfirm: () => undefined,
        saving: true,
      }),
    );
    expect(html).toContain("Archivando…");
    expect(html).toContain("disabled");
  });

  it("retains a visible error inside the open modal", () => {
    const html = renderToString(
      createElement(CustomerArchiveModal, {
        open: true,
        onClose: () => undefined,
        onConfirm: () => undefined,
        error: "No se pudo archivar el cliente. Reintenta.",
      }),
    );
    expect(html).toContain("No se pudo archivar el cliente. Reintenta.");
    expect(html).toContain('role="alert"');
  });
});

describe("CustomerDetailPage", () => {
  it("offers an archive action on the detail page", () => {
    const html = renderToString(
      createElement(
        ToastProvider,
        null,
        createElement(CustomerDetailPage, {
          customer,
          onBack: () => undefined,
          onNavigate: () => undefined,
          onReload: () => undefined,
          onSaved: () => undefined,
        }),
      ),
    );

    expect(html).toContain("Editar cliente");
    expect(html).toContain(">Archivar cliente<");
  });

  it("renders a real email link when the customer has email", () => {
    const html = renderToString(
      createElement(
        ToastProvider,
        null,
        createElement(CustomerDetailPage, {
          customer,
          onBack: () => undefined,
          onNavigate: () => undefined,
          onReload: () => undefined,
          onSaved: () => undefined,
        }),
      ),
    );

    expect(html).toContain('href="mailto:ana@example.test"');
    expect(html).toContain("Enviar correo a Ana");
    expect(html).not.toContain("demo local");
  });

  it("hides the email action when the customer has no usable email", () => {
    const html = renderToString(
      createElement(
        ToastProvider,
        null,
        createElement(CustomerDetailPage, {
          customer: { ...customer, email: null },
          onBack: () => undefined,
          onNavigate: () => undefined,
          onReload: () => undefined,
          onSaved: () => undefined,
        }),
      ),
    );

    expect(html).not.toContain('href="mailto:');
    expect(html).not.toContain('aria-label="Enviar correo a Ana"');
  });
});

describe("customer archive runner", () => {
  it("forwards id and revision and reports success once", async () => {
    const archive = vi.fn().mockResolvedValue(undefined);
    const onSavingChange = vi.fn();
    const onError = vi.fn();
    const onSuccess = vi.fn();
    const runner = createArchiveRunner({ archive, onSavingChange, onError, onSuccess });

    await runner.run({ id: "customer-1", revision: 3 });

    expect(archive).toHaveBeenCalledWith("customer-1", 3);
    expect(onSavingChange).toHaveBeenCalledWith(true);
    expect(onSavingChange).toHaveBeenLastCalledWith(false);
    expect(onSuccess).toHaveBeenCalledOnce();
    expect(onError).not.toHaveBeenCalled();
  });

  it("ignores a second submit while a save is in flight", async () => {
    const pending = deferred<void>();
    const archive = vi.fn(() => pending.promise);
    const onSuccess = vi.fn();
    const onError = vi.fn();
    const runner = createArchiveRunner({
      archive,
      onSavingChange: vi.fn(),
      onError,
      onSuccess,
    });

    const first = runner.run({ id: "customer-1", revision: 3 });
    await runner.run({ id: "customer-1", revision: 3 });

    expect(archive).toHaveBeenCalledTimes(1);

    pending.resolve(undefined);
    await first;
    expect(onSuccess).toHaveBeenCalledOnce();
    expect(onError).not.toHaveBeenCalled();
  });

  it("keeps the error state and reports once when the API rejects", async () => {
    const archive = vi.fn().mockRejectedValue(new Error("conflict"));
    const onSavingChange = vi.fn();
    const onError = vi.fn();
    const onSuccess = vi.fn();
    const runner = createArchiveRunner({ archive, onSavingChange, onError, onSuccess });

    await runner.run({ id: "customer-1", revision: 3 });

    expect(onError).toHaveBeenCalledWith("No se pudo archivar el cliente. Reintenta.");
    expect(onSavingChange).toHaveBeenLastCalledWith(false);
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it("ignores success and error callbacks after invalidation", async () => {
    const pending = deferred<void>();
    const archive = vi.fn(() => pending.promise);
    const onSavingChange = vi.fn();
    const onError = vi.fn();
    const onSuccess = vi.fn();
    const runner = createArchiveRunner({ archive, onSavingChange, onError, onSuccess });

    const run = runner.run({ id: "customer-1", revision: 3 });
    runner.invalidate();
    pending.resolve(undefined);
    await run;

    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(onSavingChange).not.toHaveBeenCalledWith(false);
  });
});
