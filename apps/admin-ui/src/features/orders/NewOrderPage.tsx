import { useMemo, useState } from "react";

import { Badge, Button, Checkbox, Input, SearchInput, useToast } from "@publiex/ui";
import {
  Image as ImageIcon,
  Minus,
  PackagePlus,
  Plus,
  Trash2,
  Upload,
  UserPlus,
} from "lucide-react";

import { customers } from "../customers/customers-data";
import type { CustomerRow } from "../customers/customers-data";
import { products } from "../products/products-data";
import { MoneyText } from "../../app/currency";
import { useCurrency } from "../../app/currency-utils";
import "./new-order.css";

interface NewOrderPageProps {
  mode: "pedido" | "cotizacion";
  onBack: () => void;
  onSaved: () => void;
}

interface OrderLine {
  id: string;
  name: string;
  category: string;
  unitPrice: number;
  quantity: number;
  custom: boolean;
  image: string | null;
}

type PaymentMode = "completo" | "parcial" | "ninguno";

const PAYMENT_OPTIONS: Array<{ id: PaymentMode; label: string }> = [
  { id: "completo", label: "Completo" },
  { id: "parcial", label: "Parcial" },
  { id: "ninguno", label: "Sin pago" },
];

const UPLOADED_IMAGES = ["foto-1", "foto-2", "foto-3"] as const;

function productPrice(product: (typeof products)[number]): number {
  if (product.price === "Gratis") {
    return 0;
  }
  const parsed = Number.parseFloat(product.price.replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function NewOrderPage({ mode, onBack, onSaved }: NewOrderPageProps) {
  const { toast } = useToast();
  const { format, formatMoney } = useCurrency();

  const [customerQuery, setCustomerQuery] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRow | null>(null);
  const [allowNoCustomer, setAllowNoCustomer] = useState(false);

  const [productQuery, setProductQuery] = useState("");
  const [lines, setLines] = useState<OrderLine[]>([]);
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [customQuantity, setCustomQuantity] = useState("1");

  const [generalDiscount, setGeneralDiscount] = useState("");
  const [payment, setPayment] = useState<PaymentMode>("ninguno");
  const [paidAmount, setPaidAmount] = useState("");

  const title = mode === "pedido" ? "Nuevo pedido" : "Nueva cotización";

  const customerResults = useMemo(() => {
    const query = customerQuery.trim().toLowerCase();
    if (!query) {
      return [];
    }
    return customers
      .filter((customer) => {
        const haystack = `${customer.name} ${customer.phone}`.toLowerCase();
        return haystack.includes(query);
      })
      .slice(0, 6);
  }, [customerQuery]);

  const productResults = useMemo(() => {
    const query = productQuery.trim().toLowerCase();
    if (!query) {
      return products.slice(0, 4);
    }
    return products
      .filter((product) => `${product.name} ${product.category}`.toLowerCase().includes(query))
      .slice(0, 6);
  }, [productQuery]);

  const subtotal = lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const discount = Math.max(0, Number.parseFloat(generalDiscount) || 0);
  const total = Math.max(0, subtotal - discount);
  const paid =
    payment === "completo"
      ? total
      : payment === "parcial"
        ? Math.max(0, Number.parseFloat(paidAmount) || 0)
        : 0;
  const balance = Math.max(0, total - paid);

  const addProduct = (productId: string) => {
    const product = products.find((item) => item.id === productId);
    if (!product) {
      return;
    }
    const existing = lines.find((line) => !line.custom && line.name === product.name);
    if (existing) {
      setLines((current) =>
        current.map((line) =>
          line.id === existing.id ? { ...line, quantity: line.quantity + 1 } : line,
        ),
      );
    } else {
      setLines((current) => [
        ...current,
        {
          id: `line-${Date.now()}`,
          name: product.name,
          category: product.category,
          unitPrice: productPrice(product),
          quantity: 1,
          custom: false,
          image: null,
        },
      ]);
    }
    setProductQuery("");
  };

  const addCustom = () => {
    const name = customName.trim();
    const price = Math.max(0, Number.parseFloat(customPrice) || 0);
    const quantity = Math.max(1, Number.parseInt(customQuantity, 10) || 1);
    if (!name) {
      toast("Escribe una descripción para el producto personalizado.", "warning");
      return;
    }
    setLines((current) => [
      ...current,
      {
        id: `custom-${Date.now()}`,
        name,
        category: "Personalizado",
        unitPrice: price,
        quantity,
        custom: true,
        image: null,
      },
    ]);
    setCustomName("");
    setCustomPrice("");
    setCustomQuantity("1");
    setCustomOpen(false);
  };

  const updateLine = (id: string, patch: Partial<OrderLine>) => {
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  };

  const removeLine = (id: string) => {
    setLines((current) => current.filter((line) => line.id !== id));
  };

  const selectLineImage = (id: string, source: string | null, file?: File | null) => {
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === "string" ? reader.result : null;
        updateLine(id, { image: dataUrl });
      };
      reader.readAsDataURL(file);
      return;
    }
    updateLine(id, { image: source });
  };

  const handleSave = () => {
    if (lines.length === 0) {
      toast("Agrega al menos un producto.", "warning");
      return;
    }
    if (!selectedCustomer && !allowNoCustomer) {
      toast("Selecciona un cliente o marca que es sin cliente.", "warning");
      return;
    }
    toast(`${title} guardado por ${formatMoney(total)} (demo local).`, "success");
    onSaved();
  };

  return (
    <div className="page order-flow">
      <header className="page__header">
        <div className="page__heading">
          <h1>{title}</h1>
          <p>Cliente, productos y total en una sola vista</p>
        </div>
        <div className="page__actions order-flow__header-actions">
          <Button variant="secondary" onClick={onBack}>
            Cancelar
          </Button>
          <Button onClick={handleSave}>
            Guardar {mode === "pedido" ? "pedido" : "cotización"}
          </Button>
        </div>
      </header>

      <div className="order-flow__grid">
        <div className="order-flow__main">
          <section className="page__panel order-section" aria-label="Cliente">
            <div className="page__panel-head">
              <h2>Cliente</h2>
              {selectedCustomer ? (
                <Button size="sm" variant="secondary" onClick={() => setSelectedCustomer(null)}>
                  Cambiar
                </Button>
              ) : null}
            </div>

            {selectedCustomer ? (
              <div className="order-client__selected">
                <div className="order-client__avatar" aria-hidden="true">
                  <UserPlus size={16} />
                </div>
                <div className="data-row__main">
                  <strong>{selectedCustomer.name}</strong>
                  <span>
                    {selectedCustomer.type} · {selectedCustomer.phone}
                  </span>
                </div>
                <Badge tone="neutral">Saldo {selectedCustomer.balance}</Badge>
              </div>
            ) : (
              <>
                <SearchInput
                  placeholder="Buscar cliente por nombre o teléfono..."
                  value={customerQuery}
                  onChange={(event) => setCustomerQuery(event.target.value)}
                  aria-label="Buscar cliente"
                />
                {customerResults.length > 0 ? (
                  <ul className="order-picker__results">
                    {customerResults.map((customer) => (
                      <li key={customer.name}>
                        <button
                          type="button"
                          className="order-picker__result"
                          onClick={() => setSelectedCustomer(customer)}
                        >
                          <span className="data-row__main">
                            <strong>{customer.name}</strong>
                            <span>
                              {customer.type} · {customer.phone}
                            </span>
                          </span>
                          <Plus size={16} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : customerQuery ? (
                  <p className="order-flow__empty">
                    Sin coincidencias. Puedes continuar sin cliente.
                  </p>
                ) : null}
                <Checkbox
                  label={mode === "pedido" ? "Pedido sin cliente" : "Cotización sin cliente"}
                  checked={allowNoCustomer}
                  onChange={(event) => setAllowNoCustomer(event.target.checked)}
                />
              </>
            )}
          </section>

          <section className="page__panel order-section" aria-label="Productos">
            <div className="page__panel-head">
              <h2>Productos</h2>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setCustomOpen((value) => !value)}
              >
                <PackagePlus size={14} aria-hidden="true" />
                Personalizado
              </Button>
            </div>

            <SearchInput
              placeholder="Buscar producto..."
              value={productQuery}
              onChange={(event) => setProductQuery(event.target.value)}
              aria-label="Buscar producto"
            />

            <ul className="order-picker__results">
              {productResults.map((product) => (
                <li key={product.id}>
                  <button
                    type="button"
                    className="order-picker__result"
                    onClick={() => addProduct(product.id)}
                  >
                    <span className="data-row__main">
                      <strong>{product.name}</strong>
                      <span>{product.category}</span>
                    </span>
                    <span className="order-picker__price">
                      <MoneyText value={product.price} variant="price" />
                    </span>
                    <Plus size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>

            {customOpen ? (
              <div className="order-custom">
                <Input
                  label="Descripción"
                  placeholder="Ej. Reparación de lona 3x2"
                  value={customName}
                  onChange={(event) => setCustomName(event.target.value)}
                />
                <div className="order-custom__row">
                  <Input
                    label="Precio USD"
                    placeholder="0.00"
                    inputMode="decimal"
                    value={customPrice}
                    onChange={(event) => setCustomPrice(event.target.value)}
                  />
                  <Input
                    label="Cantidad"
                    inputMode="numeric"
                    value={customQuantity}
                    onChange={(event) => setCustomQuantity(event.target.value)}
                  />
                </div>
                <Button size="sm" onClick={addCustom}>
                  Agregar producto
                </Button>
              </div>
            ) : null}

            {lines.length > 0 ? (
              <div className="order-lines-section">
                <div className="order-lines-section__head">
                  <h3>Productos en la orden</h3>
                  <Badge tone="neutral">
                    {lines.length} {lines.length === 1 ? "producto" : "productos"}
                  </Badge>
                </div>
                <ul className="order-lines">
                  {lines.map((line) => (
                    <li key={line.id} className="order-line">
                      <div className="order-line__head">
                        <div className="data-row__main order-line__info">
                          <strong>{line.name}</strong>
                          <span>{line.category}</span>
                        </div>
                        <button
                          type="button"
                          className="order-line__remove"
                          aria-label={`Quitar ${line.name}`}
                          onClick={() => removeLine(line.id)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                      <div className="order-line__images">
                        <span className="order-line__images-label">Imagen para el PDF</span>
                        <div className="order-line__images-row">
                          {UPLOADED_IMAGES.map((source) => (
                            <button
                              key={source}
                              type="button"
                              className={`order-line__image-tile ${
                                line.image === source ? "order-line__image-tile--active" : ""
                              }`.trim()}
                              aria-pressed={line.image === source}
                              aria-label={`Usar ${source} como imagen del PDF`}
                              onClick={() => selectLineImage(line.id, source)}
                            >
                              <ImageIcon size={15} aria-hidden="true" />
                              <span>{source.replace("foto-", "Foto ")}</span>
                            </button>
                          ))}
                          <label className="order-line__image-tile order-line__image-tile--device">
                            <input
                              type="file"
                              accept="image/*"
                              className="order-line__file"
                              aria-label="Elegir imagen del equipo"
                              onChange={(event) =>
                                selectLineImage(line.id, null, event.target.files?.[0] ?? null)
                              }
                            />
                            <Upload size={15} aria-hidden="true" />
                            <span>Del equipo</span>
                          </label>
                        </div>
                        {line.image && line.image.startsWith("data:") ? (
                          <img
                            className="order-line__image-preview"
                            src={line.image}
                            alt={`Imagen seleccionada para ${line.name}`}
                          />
                        ) : null}
                      </div>
                      <div className="order-line__controls">
                        <div className="order-line__field">
                          <span className="order-line__caption">Cantidad</span>
                          <div className="order-line__qty">
                            <button
                              type="button"
                              className="order-line__qty-btn"
                              aria-label={`Quitar uno a ${line.name}`}
                              onClick={() =>
                                updateLine(line.id, {
                                  quantity: Math.max(1, line.quantity - 1),
                                })
                              }
                            >
                              <Minus size={14} aria-hidden="true" />
                            </button>
                            <input
                              className="order-line__qty-input"
                              type="number"
                              min="1"
                              value={line.quantity}
                              aria-label={`Cantidad de ${line.name}`}
                              onChange={(event) =>
                                updateLine(line.id, {
                                  quantity: Math.max(
                                    1,
                                    Number.parseInt(event.target.value, 10) || 1,
                                  ),
                                })
                              }
                            />
                            <button
                              type="button"
                              className="order-line__qty-btn"
                              aria-label={`Agregar uno a ${line.name}`}
                              onClick={() => updateLine(line.id, { quantity: line.quantity + 1 })}
                            >
                              <Plus size={14} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                        <div className="order-line__field">
                          <span className="order-line__caption">Precio</span>
                          <Input
                            className="order-line__price"
                            inputMode="decimal"
                            value={line.unitPrice === 0 ? "" : String(line.unitPrice)}
                            placeholder="0.00"
                            aria-label={`Precio de ${line.name}`}
                            onChange={(event) => {
                              const value = Number.parseFloat(event.target.value);
                              updateLine(line.id, {
                                unitPrice: Number.isFinite(value) ? Math.max(0, value) : 0,
                              });
                            }}
                          />
                        </div>
                        <div className="order-line__field order-line__field--total">
                          <span className="order-line__caption">Total</span>
                          <strong className="order-line__amount">
                            {line.unitPrice * line.quantity === 0
                              ? "Gratis"
                              : format(line.unitPrice * line.quantity)}
                          </strong>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>
        </div>

        <aside className="order-flow__summary" aria-label="Resumen">
          <section className="page__panel order-summary">
            <h2>Resumen</h2>
            <dl className="order-summary__list">
              <div>
                <dt>Subtotal</dt>
                <dd>{formatMoney(subtotal)}</dd>
              </div>
              <div>
                <dt>Descuento general</dt>
                <dd>
                  <Input
                    className="order-summary__discount"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={generalDiscount}
                    onChange={(event) => setGeneralDiscount(event.target.value)}
                    aria-label="Descuento general en USD"
                  />
                </dd>
              </div>
              <div className="order-summary__total">
                <dt>Total</dt>
                <dd>{formatMoney(total)}</dd>
              </div>
            </dl>

            {mode === "pedido" ? (
              <div className="order-pay">
                <span className="order-pay__label">Pago</span>
                <div className="order-pay__seg" role="group" aria-label="Tipo de pago">
                  {PAYMENT_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className={`order-pay__seg-btn ${
                        payment === option.id ? "order-pay__seg-btn--active" : ""
                      }`.trim()}
                      aria-pressed={payment === option.id}
                      onClick={() => setPayment(option.id)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                {payment === "parcial" ? (
                  <Input
                    label="Monto recibido"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={paidAmount}
                    onChange={(event) => setPaidAmount(event.target.value)}
                  />
                ) : null}
                <dl className="order-summary__list order-summary__list--pay">
                  <div>
                    <dt>Recibido</dt>
                    <dd>{formatMoney(paid)}</dd>
                  </div>
                  <div>
                    <dt>Saldo</dt>
                    <dd>{formatMoney(balance)}</dd>
                  </div>
                </dl>
              </div>
            ) : null}

            <Button className="order-summary__save" onClick={handleSave}>
              Guardar {mode === "pedido" ? "pedido" : "cotización"}
            </Button>
          </section>
        </aside>
      </div>
    </div>
  );
}
