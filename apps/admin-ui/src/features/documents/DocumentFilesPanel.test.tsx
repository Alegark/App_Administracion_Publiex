// @vitest-environment happy-dom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@publiex/ui";

import { DocumentFilesPanel } from "./DocumentFilesPanel";

const file = {
  id: "file-1",
  document_type: "receipt" as const,
  document_id: "receipt-1",
  original_filename: "recibo-00001.pdf",
  mime_type: "application/pdf" as const,
  size_bytes: 2048,
  checksum_sha256: "a".repeat(64),
  status: "ready" as const,
  created_by: "owner",
  created_at: "2026-08-31T12:00:00.000Z",
  updated_at: "2026-08-31T12:00:00.000Z",
  deleted_at: null,
};

const reactGlobal = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

beforeAll(() => {
  reactGlobal.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("DocumentFilesPanel", () => {
  it("no monta el panel mientras el preview está cerrado", () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    act(() => {
      root.render(
        <ToastProvider>
          <DocumentFilesPanel open={false} type="receipt" documentId="receipt-1" />
        </ToastProvider>,
      );
    });
    expect(container.querySelector(".document-files-panel")).toBeNull();
    root.unmount();
    container.remove();
  });

  it("lista, abre y retira un PDF con confirmación propia de la aplicación", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ files: [file], request_id: "list-1" }))
      .mockResolvedValueOnce(response({ files: [], request_id: "delete-1" }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("confirm", vi.fn());
    vi.stubGlobal("crypto", { randomUUID: () => "11111111-1111-4111-8111-111111111111" });

    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    act(() => {
      root.render(
        <ToastProvider>
          <DocumentFilesPanel open type="receipt" documentId="receipt-1" allowDelete />
        </ToastProvider>,
      );
    });
    await settle();

    expect(container.textContent).toContain("recibo-00001.pdf");
    expect(
      container.querySelector('a[href="/api/v1/documents/receipt/receipt-1/files/file-1/content"]'),
    ).not.toBeNull();

    const remove = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Retirar",
    ) as HTMLButtonElement | undefined;
    expect(remove).toBeDefined();
    act(() => remove?.click());
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain("recibo-00001.pdf");
    expect(vi.mocked(globalThis.confirm)).not.toHaveBeenCalled();

    const cancel = [...container.querySelectorAll('[role="dialog"] button')].find(
      (button) => button.textContent?.trim() === "Cancelar",
    ) as HTMLButtonElement | undefined;
    act(() => cancel?.click());
    expect(fetchMock).toHaveBeenCalledTimes(1);

    act(() => remove?.click());
    const confirm = [...container.querySelectorAll('[role="dialog"] button')].find(
      (button) => button.textContent?.trim() === "Retirar documento",
    ) as HTMLButtonElement | undefined;
    act(() => confirm?.click());
    await settle();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("Todavía no hay PDFs guardados");

    root.unmount();
    container.remove();
  });
});
