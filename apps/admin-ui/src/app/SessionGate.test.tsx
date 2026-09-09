// @vitest-environment happy-dom

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";

import { SessionGate } from "./SessionGate";

describe("SessionGate", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "http://localhost:3000/");
    window.sessionStorage.clear();
  });

  it("no pinta el shell mientras comprueba la sesión", () => {
    const html = renderToStaticMarkup(<SessionGate status="checking" />);

    expect(html).toContain("auth-checking");
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("Comprobando sesión…");
    expect(html).not.toContain("app-shell");
    expect(html).not.toContain("Contenido administrativo");
  });

  it("envía al login cuando la sesión no está autorizada", () => {
    const html = renderToStaticMarkup(<SessionGate status="unauthorized" />);

    expect(html).toContain("login-redirect");
    expect(html).toContain("Abriendo el acceso seguro…");
    expect(html).not.toContain("app-shell");
    expect(html).not.toContain("Contenido administrativo");
  });
});
