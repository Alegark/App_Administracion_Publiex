import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const appStyles = readFileSync("src/app/App.css", "utf8");
const buttonStyles = readFileSync("../../packages/ui/src/primitives/button.css", "utf8");
const productsStyles = readFileSync("src/features/products/products.css", "utf8");
const marketingStyles = readFileSync("src/features/marketing/marketing.css", "utf8");
const customersStyles = readFileSync("src/features/customers/customers.css", "utf8");
const orderDetailStyles = readFileSync("src/features/orders/order-detail.css", "utf8");
const orderPaymentsStyles = readFileSync("src/features/payments/order-payments.css", "utf8");

describe("admin mobile touch targets gate", () => {
  it("reserva scroll y padding bajo el nav móvil", () => {
    expect(appStyles).toContain("--mobile-nav-scroll-inset");
    expect(appStyles).toContain("scroll-padding-bottom: var(--mobile-nav-scroll-inset)");
    expect(appStyles).toContain("calc(var(--mobile-nav-scroll-inset) + var(--space-8))");
  });

  it("eleva el toggle USD/BsF en móvil", () => {
    expect(appStyles).toMatch(
      /@media \(max-width: 900px\)[\s\S]*\.topbar__currency-btn[\s\S]*min-width: 44px[\s\S]*min-height: 44px/,
    );
  });

  it("gana el mínimo táctil sobre publiex-button--sm en móvil", () => {
    expect(buttonStyles).toContain(".publiex-button.publiex-button--sm");
    expect(buttonStyles).toMatch(
      /@media \(max-width: 800px\)[\s\S]*\.publiex-button\.publiex-button--sm[\s\S]*min-height: 44px/,
    );
  });

  it("añade scroll-margin a filas de acciones tapadas por el nav", () => {
    expect(productsStyles).toContain(".product-card__actions");
    expect(productsStyles).toContain("scroll-margin-bottom: var(--mobile-nav-scroll-inset");
    expect(marketingStyles).toContain(".marketing-list__actions");
    expect(marketingStyles).toContain("scroll-margin-bottom: var(--mobile-nav-scroll-inset");
  });

  it("usa 44px en acciones del resumen del pedido en móvil", () => {
    expect(orderDetailStyles).toMatch(
      /@media \(max-width: 900px\)[\s\S]*\.order-detail__summary-actions \.publiex-button[\s\S]*min-height: 44px/,
    );
    expect(orderPaymentsStyles).toMatch(
      /@media \(max-width: 900px\)[\s\S]*\.order-payments__header-actions \.publiex-button[\s\S]*min-height: 44px/,
    );
  });

  it("envuelve las pestañas de importación Google Contacts en móvil", () => {
    expect(customersStyles).toMatch(
      /@media \(max-width: 900px\)[\s\S]*\.google-contacts-import__tabs\.publiex-tabs[\s\S]*flex-wrap: wrap/,
    );
    expect(customersStyles).toContain("overflow-x: visible");
    const panelSource = readFileSync(
      "src/features/customers/GoogleContactsImportPanel.tsx",
      "utf8",
    );
    expect(panelSource).toContain('className="google-contacts-import__tabs"');
  });
});
