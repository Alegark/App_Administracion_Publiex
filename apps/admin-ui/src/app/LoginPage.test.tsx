import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { LoginPage } from "./LoginPage";

describe("LoginPage", () => {
  it("ofrece el acceso Auth0 sin exponer credenciales propias", () => {
    const html = renderToStaticMarkup(<LoginPage />);

    expect(html).toContain("Inicia sesión para continuar");
    expect(html).toContain('href="/auth/login"');
    expect(html).toContain("El registro de usuarios está cerrado.");
    expect(html).not.toContain("password");
  });
});
