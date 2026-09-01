import { describe, expect, it } from "vitest";

import { adminModuleFromPath, adminPathForModule, isPublicCatalogPath } from "./app-routes";

describe("rutas del shell administrativo", () => {
  it("resuelve módulos desde rutas directas y rutas anidadas", () => {
    expect(adminModuleFromPath("/")).toBe("Dashboard");
    expect(adminModuleFromPath("/products")).toBe("Productos");
    expect(adminModuleFromPath("/products/product-1")).toBe("Productos");
    expect(adminModuleFromPath("/orders/new")).toBe("Nuevo pedido");
    expect(adminModuleFromPath("/quotes/new/")).toBe("Nueva cotizacion");
    expect(adminModuleFromPath("/settings")).toBe("Configuración");
  });

  it("usa Inicio como fallback seguro para rutas administrativas desconocidas", () => {
    expect(adminModuleFromPath("/unknown")).toBe("Dashboard");
    expect(adminModuleFromPath("/catalog")).toBe("Dashboard");
  });

  it("mantiene un path estable para cada módulo navegable", () => {
    expect(adminPathForModule("Dashboard")).toBe("/");
    expect(adminPathForModule("Productos")).toBe("/products");
    expect(adminPathForModule("Nueva cotizacion")).toBe("/quotes/new");
    expect(adminPathForModule("módulo inexistente")).toBe("/");
  });

  it("reserva las rutas públicas sin confundirlas con módulos administrativos", () => {
    expect(isPublicCatalogPath("/catalog")).toBe(true);
    expect(isPublicCatalogPath("/catalog/producto/soporte")).toBe(true);
    expect(isPublicCatalogPath("/products")).toBe(false);
  });
});
