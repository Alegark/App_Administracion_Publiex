// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OrderDoneReminderDialog } from "./OrderDoneReminderDialog";

describe("OrderDoneReminderDialog", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  it("muestra las dos decisiones del aviso y mantiene Enviar ahora bloqueado", () => {
    const html = renderToStaticMarkup(
      <OrderDoneReminderDialog
        open
        orderLabel="#PED-00001"
        onSendNow={() => undefined}
        onNowNo={() => undefined}
        onCancel={() => undefined}
      />,
    );

    expect(html).toContain("¿Enviar aviso por correo ahora?");
    expect(html).toContain("Enviar ahora");
    expect(html).toContain("Ahora no");
    expect(html).toContain("El envío de correo aún no está habilitado");
    expect(html).toContain("disabled");
    expect(html).toContain("PED-00001");
  });

  it("deja cancelar el diálogo o confirmar Ahora no sin llamar un proveedor", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const onSendNow = vi.fn();
    const onNowNo = vi.fn();
    const onCancel = vi.fn();

    await act(async () => {
      root.render(
        <OrderDoneReminderDialog
          open
          orderLabel="#PED-00001"
          onSendNow={onSendNow}
          onNowNo={onNowNo}
          onCancel={onCancel}
        />,
      );
    });

    const send = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Enviar ahora",
    ) as HTMLButtonElement;
    const nowNo = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Ahora no",
    ) as HTMLButtonElement;
    const cancel = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Cancelar",
    ) as HTMLButtonElement;

    expect(send.disabled).toBe(true);
    await act(async () => nowNo.click());
    await act(async () => cancel.click());
    expect(onNowNo).toHaveBeenCalledOnce();
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onSendNow).not.toHaveBeenCalled();
    root.unmount();
  });

  it("mantiene el diálogo abierto con el teclado mientras guarda", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const onCancel = vi.fn();

    await act(async () => {
      root.render(
        <OrderDoneReminderDialog
          open
          orderLabel="#PED-00001"
          saving
          onSendNow={vi.fn()}
          onNowNo={vi.fn()}
          onCancel={onCancel}
        />,
      );
    });

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });

    expect(onCancel).not.toHaveBeenCalled();
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    root.unmount();
  });
});
