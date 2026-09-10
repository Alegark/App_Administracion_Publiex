import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { WebsiteBanner } from "@publiex/api-contract";
import { BannersPanel } from "./BannersPanel";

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

const props = {
  saving: false,
  onCreate: () => undefined,
  onUpdate: () => undefined,
  onDelete: () => undefined,
  onReorder: () => undefined,
  onUpload: () => undefined,
};

describe("BannersPanel", () => {
  it("muestra la imagen privada cuando el banner tiene media asociada", () => {
    const html = renderToStaticMarkup(<BannersPanel {...props} banners={[banner]} />);

    expect(html).toContain('src="/api/v1/web/banners/banner-1/media/media-1/content"');
    expect(html).toContain('alt="Hero principal"');
    expect(html).not.toContain("Imagen pendiente");
  });

  it("ofrece una carga accesible cuando el banner aún no tiene imagen", () => {
    const html = renderToStaticMarkup(
      <BannersPanel {...props} banners={[{ ...banner, media_id: null }]} />,
    );

    expect(html).toContain("Subir imagen");
    expect(html).toContain('type="file"');
    expect(html).toContain("image/png");
  });

  it("muestra controles compactos para reemplazar una imagen existente", () => {
    const html = renderToStaticMarkup(<BannersPanel {...props} banners={[banner]} />);

    expect(html).toContain("Reemplazar");
    expect(html).not.toContain("Quitar imagen");
    expect(html).toContain('aria-label="Reemplazar imagen de Hero principal"');
  });
});
