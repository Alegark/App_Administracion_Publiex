// @vitest-environment happy-dom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  AUTH_LOGIN_PATH,
  clearLogoutIntent,
  hasLogoutIntent,
  rememberLogoutIntent,
  redirectToAuthLogin,
} from "./auth-navigation";
import { LoginPage } from "./LoginPage";

describe("LoginPage", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "http://localhost:3000/");
    window.sessionStorage.clear();
  });

  it("redirige directamente al acceso Auth0 cuando no hay error", () => {
    const html = renderToStaticMarkup(<LoginPage />);

    expect(html).toContain("Abriendo el acceso seguro…");
    expect(html).toContain(`href="${AUTH_LOGIN_PATH}"`);
    expect(html).not.toContain("Inicia sesión con tu correo y contraseña");
  });

  it("ejecuta la redirección automáticamente al montarse", async () => {
    const replace = vi.spyOn(window.location, "replace").mockImplementation(() => undefined);
    const container = document.createElement("div");
    const root = createRoot(container);

    await act(async () => {
      root.render(<LoginPage />);
    });

    expect(replace).toHaveBeenCalledWith(AUTH_LOGIN_PATH);

    await act(async () => {
      root.unmount();
    });
    replace.mockRestore();
  });

  it("usa replace para no dejar la pantalla intermedia en el historial", () => {
    const replace = vi.fn();

    redirectToAuthLogin({ replace });

    expect(replace).toHaveBeenCalledOnce();
    expect(replace).toHaveBeenCalledWith(AUTH_LOGIN_PATH);
  });

  it("conserva una pantalla recuperable cuando Auth0 devuelve un error", () => {
    window.history.replaceState({}, "", "http://localhost:3000/?auth_error=invalid_callback");
    const html = renderToStaticMarkup(<LoginPage />);

    expect(html).toContain("La sesión no pudo validarse. Intenta de nuevo.");
    expect(html).toContain("Inicia sesión con tu correo y contraseña");
    expect(html).toContain(`href="${AUTH_LOGIN_PATH}"`);
    expect(html).not.toContain("Abriendo el acceso seguro…");
    expect(html).toContain("Solo puede acceder la cuenta propietaria.");
    expect(html).toContain("El registro de usuarios está cerrado.");
    expect(html).not.toContain("password");
  });

  it("mantiene al usuario fuera del login automático después de cerrar sesión", () => {
    rememberLogoutIntent();
    expect(hasLogoutIntent()).toBe(true);

    const html = renderToStaticMarkup(<LoginPage />);

    expect(html).toContain("Sesión cerrada correctamente.");
    expect(html).not.toContain("Abriendo el acceso seguro…");
    clearLogoutIntent();
    expect(hasLogoutIntent()).toBe(false);
  });
});
