import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { GoogleContactsSettings } from "./GoogleContactsSettings";

describe("GoogleContactsSettings", () => {
  it("does not expose connection controls without the owner permission", () => {
    const html = renderToStaticMarkup(
      <GoogleContactsSettings
        session={{
          status: "authorized",
          user: { display_name: "Admin", roles: ["admin"], permissions: ["admin.access"] },
        }}
      />,
    );
    expect(html).toBe("");
  });

  it("shows readonly policy and owner controls without contacting Google during SSR", () => {
    const html = renderToStaticMarkup(
      <GoogleContactsSettings
        session={{
          status: "authorized",
          user: {
            display_name: "Propietario",
            roles: ["owner_admin"],
            permissions: ["admin.access", "customers.contacts.manage"],
          },
        }}
      />,
    );
    expect(html).toContain("Contactos de Google");
    expect(html).toContain("Consultando conexión");
    expect(html).toContain("contacts.readonly");
  });
});
