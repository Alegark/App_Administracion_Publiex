// @vitest-environment happy-dom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { WebsiteBanner } from "@publiex/api-contract";

import { BannersPanel } from "./BannersPanel";

vi.mock("./web-api", () => ({
  websiteBannerMediaContentUrl: (bannerId: string, mediaId: string) =>
    `/api/v1/web/banners/${encodeURIComponent(bannerId)}/media/${encodeURIComponent(mediaId)}/content`,
}));

const banner: WebsiteBanner = {
  id: "banner-1",
  title: "Hero principal",
  subtitle: "Una promoción",
  product_id: null,
  product_name: null,
  media_id: "media-1",
  link_url: "/productos",
  position: 0,
  is_active: true,
  revision: 2,
  created_at: "2026-08-27T12:00:00.000Z",
  updated_at: "2026-08-27T12:01:00.000Z",
};

const reactGlobal = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };

beforeAll(() => {
  reactGlobal.IS_REACT_ACT_ENVIRONMENT = true;
});

afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

function renderPanel(onDelete: () => void, onRemoveMedia: () => void) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const noop = () => undefined;
  act(() => {
    root.render(
      <BannersPanel
        banners={[banner]}
        onCreate={noop}
        onUpdate={noop}
        onDelete={onDelete}
        onReorder={noop}
        onUpload={noop}
        onReplace={noop}
        onRemoveMedia={onRemoveMedia}
      />,
    );
  });
  return { container, root };
}

describe("BannersPanel confirmations", () => {
  it("usa el diálogo propio para retirar media y eliminar un banner", () => {
    const onDelete = vi.fn();
    const onRemoveMedia = vi.fn();
    const nativeConfirm = vi.fn();
    vi.stubGlobal("confirm", nativeConfirm);
    const { container, root } = renderPanel(onDelete, onRemoveMedia);

    const removeMediaButton = [...container.querySelectorAll("button")].find(
      (button) => button.textContent?.trim() === "Quitar",
    ) as HTMLButtonElement | undefined;
    expect(removeMediaButton).toBeDefined();

    act(() => removeMediaButton?.click());
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain("Hero principal");
    expect(nativeConfirm).not.toHaveBeenCalled();
    const cancelButton = [...container.querySelectorAll('[role="dialog"] button')].find(
      (button) => button.textContent?.trim() === "Cancelar",
    ) as HTMLButtonElement | undefined;
    act(() => cancelButton?.click());
    expect(onRemoveMedia).not.toHaveBeenCalled();

    act(() => removeMediaButton?.click());
    const removeMediaConfirm = [...container.querySelectorAll('[role="dialog"] button')].find(
      (button) => button.textContent?.trim() === "Retirar imagen",
    ) as HTMLButtonElement | undefined;
    act(() => removeMediaConfirm?.click());
    expect(onRemoveMedia).toHaveBeenCalledWith("banner-1", "media-1", 2);

    act(() =>
      [...container.querySelectorAll("button")]
        .find((button) => button.textContent?.trim() === "Eliminar")
        ?.click(),
    );
    const deleteConfirm = [...container.querySelectorAll('[role="dialog"] button')].find(
      (button) => button.textContent?.trim() === "Eliminar banner",
    ) as HTMLButtonElement | undefined;
    act(() => deleteConfirm?.click());
    expect(onDelete).toHaveBeenCalledWith("banner-1", 2);

    root.unmount();
    container.remove();
  });
});
