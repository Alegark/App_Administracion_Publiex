import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";

import { Badge } from "./Badge";
import { Button } from "./Button";
import { Card } from "./Card";
import { Checkbox } from "./Checkbox";
import { Drawer } from "./Drawer";
import { EmptyState } from "./EmptyState";
import { IconButton } from "./IconButton";
import { Input } from "./Input";
import { Metric } from "./Metric";
import { Modal } from "./Modal";
import { SearchInput } from "./SearchInput";
import { Select } from "./Select";
import { ServiceStatusIndicator } from "./ServiceStatusIndicator";
import { Switch } from "./Switch";
import { Tabs } from "./Tabs";
import { Textarea } from "./Textarea";
import { ToastProvider } from "./Toast";
import { SyncIndicator } from "./SyncIndicator";

describe("primitives base", () => {
  it("Button renderiza la variante primaria por defecto", () => {
    const html = renderToString(<Button>Guardar</Button>);
    expect(html).toContain("publiex-button--primary");
    expect(html).toContain("Guardar");
  });

  it("Button renderiza variantes secundaria, amarilla y destructiva", () => {
    expect(renderToString(<Button variant="secondary">X</Button>)).toContain(
      "publiex-button--secondary",
    );
    expect(renderToString(<Button variant="yellow">X</Button>)).toContain("publiex-button--yellow");
    expect(renderToString(<Button variant="danger">X</Button>)).toContain("publiex-button--danger");
  });

  it("IconButton exige aria-label", () => {
    const html = renderToString(<IconButton aria-label="Cerrar">x</IconButton>);
    expect(html).toContain('aria-label="Cerrar"');
  });

  it("Input asocia label, error y aria", () => {
    const html = renderToString(<Input label="Nombre" error="Requerido" />);
    expect(html).toContain("publiex-field__label");
    expect(html).toContain("publiex-input--error");
    expect(html).toContain('aria-invalid="true"');
  });

  it("SearchInput renderiza campo y lupa", () => {
    const html = renderToString(<SearchInput placeholder="Buscar..." />);
    expect(html).toContain("publiex-search-input__field");
    expect(html).toContain("publiex-search-input__icon");
  });

  it("Select y Textarea renderizan sus labels", () => {
    expect(renderToString(<Select label="Categoria" />)).toContain("Categoria");
    expect(renderToString(<Textarea label="Notas" />)).toContain("Notas");
  });

  it("Checkbox renderiza label y control", () => {
    const html = renderToString(<Checkbox label="Enviar correo" />);
    expect(html).toContain("publiex-checkbox");
    expect(html).toContain("Enviar correo");
  });

  it("Switch expone estado como switch aria-checked", () => {
    const html = renderToString(
      <Switch checked label="Mostrar en web" onCheckedChange={() => undefined} />,
    );
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
  });

  it("Badge aplica el tone pedido", () => {
    expect(renderToString(<Badge tone="success">Pagado</Badge>)).toContain(
      "publiex-badge--success",
    );
  });

  it("Card y Metric renderizan contenido", () => {
    const html = renderToString(
      <Card>
        <Metric label="Ventas del mes" value="$4.860" />
      </Card>,
    );
    expect(html).toContain("publiex-card");
    expect(html).toContain("Ventas del mes");
    expect(html).toContain("$4.860");
  });

  it("Tabs marca la pestana activa", () => {
    const tabs = [
      { id: "resumen", label: "Resumen" },
      { id: "pedidos", label: "Pedidos" },
    ];
    const html = renderToString(
      <Tabs tabs={tabs} value="pedidos" onChange={() => undefined} aria-label="Ficha" />,
    );
    expect(html).toContain('aria-selected="true"');
    expect(html).toContain("publiex-tabs__tab--active");
  });

  it("EmptyState renderiza titulo y accion", () => {
    const html = renderToString(
      <EmptyState title="Todavia no hay cotizaciones" action={<Button>Crear cotizacion</Button>} />,
    );
    expect(html).toContain("Todavia no hay cotizaciones");
    expect(html).toContain("Crear cotizacion");
  });

  it("Modal y Drawer solo renderizan cuando estan abiertos", () => {
    expect(renderToString(<Modal open={false} onClose={() => undefined} title="X" />)).toBe("");
    expect(renderToString(<Drawer open={false} onClose={() => undefined} title="X" />)).toBe("");

    expect(renderToString(<Modal open onClose={() => undefined} title="Eliminar" />)).toContain(
      "Eliminar",
    );
    expect(
      renderToString(<Drawer open onClose={() => undefined} title="Registrar pago" />),
    ).toContain("Registrar pago");
  });

  it("ToastProvider envuelve la app sin fallar", () => {
    const html = renderToString(
      <ToastProvider>
        <span>App</span>
      </ToastProvider>,
    );
    expect(html).toContain("App");
    expect(html).toContain("publiex-toast-region");
  });

  it("SyncIndicator expone estado y etiqueta", () => {
    const html = renderToString(<SyncIndicator status="pending" />);
    expect(html).toContain("publiex-service-status--checking");
    expect(html).toContain("Pendiente");
  });

  it("ServiceStatusIndicator comunica el estado real del servicio", () => {
    const html = renderToString(<ServiceStatusIndicator status="available" />);
    expect(html).toContain("publiex-service-status--available");
    expect(html).toContain("Disponible");
    expect(html).toContain('role="status"');
  });

  it("Button soporta tamaño compacto", () => {
    expect(renderToString(<Button size="sm">Ver</Button>)).toContain("publiex-button--sm");
  });
});
