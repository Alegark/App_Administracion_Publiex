// @vitest-environment happy-dom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { MarketingTemplate } from "@publiex/api-contract";
import { ToastProvider } from "@publiex/ui";

import { MarketingTemplatesPanel } from "./MarketingTemplatesPanel";

const template: MarketingTemplate = {
  id: "template-1",
  name: "Reactivación",
  subject_template: "Hola {{nombre}}",
  body_template: "Mensaje de prueba",
  is_active: true,
  revision: 1,
  created_at: "2026-08-28T12:00:00.000Z",
  updated_at: "2026-08-28T12:00:00.000Z",
  archived_at: null,
};

describe("MarketingTemplatesPanel", () => {
  let root: ReturnType<typeof createRoot> | undefined;
  let container: HTMLDivElement | undefined;

  afterEach(() => {
    if (root) root.unmount();
    container?.remove();
    root = undefined;
    container = undefined;
  });

  it("carga una plantilla, abre el editor y permite archivarla con confirmación", async () => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    const load = vi.fn().mockResolvedValue([template]);
    const update = vi.fn().mockResolvedValue({ ...template, is_active: false, revision: 2 });
    const archive = vi.fn().mockResolvedValue({
      ...template,
      is_active: false,
      revision: 2,
      archived_at: "2026-08-28T12:00:00.000Z",
    });

    await act(async () => {
      root!.render(
        <ToastProvider>
          <MarketingTemplatesPanel load={load} update={update} archive={archive} />
        </ToastProvider>,
      );
    });
    await act(async () => undefined);

    expect(container.textContent).toContain("Reactivación");
    expect(container.textContent).toContain("Hola {{nombre}}");

    const edit = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Editar"),
    );
    await act(async () => edit?.click());
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain("Editar plantilla");

    const cancel = [...document.body.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Cancelar",
    );
    await act(async () => cancel?.click());
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    const archiveButton = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Archivar"),
    );
    await act(async () => archiveButton?.click());
    expect(document.body.textContent).toContain("dejará de aparecer en la lista");
    const confirm = [...document.body.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Archivar plantilla",
    );
    await act(async () => confirm?.click());
    await act(async () => undefined);
    expect(archive).toHaveBeenCalledWith(template.id, template.revision);
    expect(container.textContent).toContain("Aún no hay plantillas guardadas");
    expect(update).not.toHaveBeenCalled();
  });
});
