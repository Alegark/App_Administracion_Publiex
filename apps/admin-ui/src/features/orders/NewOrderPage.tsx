import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button, Input, SearchInput, useToast } from "@publiex/ui";
import { calculateQuote } from "@publiex/domain";
import { ArrowLeft, Minus, PackagePlus, Plus, RefreshCw, Trash2 } from "lucide-react";
import type { Product, ProductSummary } from "@publiex/api-contract";

import { CommercialIdentitySelector } from "../customers/CommercialIdentitySelector";
import {
  commercialIdentityFromSnapshot,
  emptyCommercialIdentity,
  type CommercialIdentityValue,
} from "../customers/commercial-identity";
import { businessDateIso } from "../../app/business-date";
import { getProduct, listProducts } from "../products/products-api";
import { resolveQuantityDiscountPerUnit, type QuantityDiscountTier } from "../quotes/quote-state";
import { getDocumentSettings } from "../settings/settings-api";
import { createOrder, getOrder, OrderMutationError, updateOrder } from "./orders-api";
import { formatOrderMoney, formatOrderPrice, isValidOrderQuantity } from "./orders-data";
import "./new-order.css";

interface NewOrderPageProps {
  readonly mode: "pedido";
  readonly orderId?: string;
  readonly onBack: () => void;
  readonly onSaved: () => void;
}

interface OrderLineDraft {
  readonly id: string;
  readonly productId: string | null;
  readonly variantId: string | null;
  readonly productName: string;
  readonly categoryName: string;
  readonly variantName: string;
  readonly quantity: string;
  readonly listedPrice: string;
  readonly appliedPrice: string;
  readonly discount: string;
  readonly custom: boolean;
  readonly quantityDiscountTiers: QuantityDiscountTier[];
  readonly quantityDiscountPerUnitMinor: number;
}

function decimalToMinor(value: string): number {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new Error("Los importes deben usar hasta dos decimales.");
  }
  const [whole = "0", cents = ""] = normalized.split(".");
  const result = Number(`${whole}${cents.padEnd(2, "0")}`);
  if (!Number.isSafeInteger(result)) throw new Error("El importe excede el rango permitido.");
  return result;
}

function minorToDecimal(value: number): string {
  return (value / 100).toFixed(2);
}

function basisPointsToPercent(value: number): string {
  return (value / 100).toFixed(2);
}

function percentToBasisPoints(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const percent = Number(normalized);
  if (percent < 0 || percent > 100) return null;
  return Math.round(percent * 100);
}

function productLine(product: ProductSummary, detail?: Product): OrderLineDraft {
  const activeVariant = detail?.variants.find((variant) => variant.is_active) ?? null;
  const tiers =
    detail?.quantity_discounts.map((tier) => ({
      minimum_quantity: tier.minimum_quantity,
      amount_off_minor_usd: tier.amount_off_minor_usd,
      is_active: tier.is_active,
    })) ?? [];
  return {
    id: crypto.randomUUID(),
    productId: product.id,
    variantId: activeVariant?.id ?? null,
    productName: product.name,
    categoryName: "",
    variantName: activeVariant?.name ?? "",
    quantity: "1",
    listedPrice: minorToDecimal(activeVariant?.price_minor_usd ?? product.base_price_minor_usd),
    appliedPrice: minorToDecimal(activeVariant?.price_minor_usd ?? product.base_price_minor_usd),
    discount: "0.00",
    custom: false,
    quantityDiscountTiers: tiers,
    quantityDiscountPerUnitMinor: 0,
  };
}

export function NewOrderPage({ orderId, onBack, onSaved }: NewOrderPageProps) {
  const { toast } = useToast();
  const editMode = Boolean(orderId);
  const [hydrating, setHydrating] = useState(editMode);
  const [loading, setLoading] = useState(true);
  const [resourceError, setResourceError] = useState<string | null>(null);
  const [hydrationError, setHydrationError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [revisionConflict, setRevisionConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState<number | null>(null);
  const [identity, setIdentity] = useState<CommercialIdentityValue>(emptyCommercialIdentity);
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [productDetails, setProductDetails] = useState<Record<string, Product>>({});
  const [productQuery, setProductQuery] = useState("");
  const [productPickerOpen, setProductPickerOpen] = useState(false);
  const [lines, setLines] = useState<OrderLineDraft[]>([]);
  const [customOpen, setCustomOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("0.00");
  const [customQuantity, setCustomQuantity] = useState("1");
  const [generalDiscount, setGeneralDiscount] = useState("0.00");
  const [tax, setTax] = useState({ enabled: false, rateBasisPoints: 0 });
  const [taxRateInput, setTaxRateInput] = useState("0.00");
  const [businessDate, setBusinessDate] = useState(() => businessDateIso());
  const hydrationSequence = useRef(0);

  const loadResources = useCallback(async () => {
    setLoading(true);
    setResourceError(null);
    try {
      const [result] = await Promise.all([
        listProducts({ is_active: true, limit: 50 }),
        !orderId
          ? getDocumentSettings()
              .then((settings) => {
                setTax({
                  enabled: settings.tax_enabled,
                  rateBasisPoints: settings.tax_rate_basis_points,
                });
                setTaxRateInput(basisPointsToPercent(settings.tax_rate_basis_points));
              })
              .catch(() => undefined)
          : Promise.resolve(),
      ]);
      setProducts(result.products);
    } catch {
      setResourceError("No se pudieron cargar los productos.");
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void loadResources();
  }, [loadResources]);

  const loadOrderForEdit = useCallback(async () => {
    if (!orderId) return;
    const requestId = ++hydrationSequence.current;
    setHydrating(true);
    setHydrationError(null);
    try {
      const order = await getOrder(orderId);
      const ids = [
        ...new Set(order.items.map((item) => item.product_id).filter(Boolean)),
      ] as string[];
      const details = await Promise.all(ids.map((id) => getProduct(id)));
      if (requestId !== hydrationSequence.current) return;
      setRevision(order.revision);
      setBusinessDate(order.business_date);
      setGeneralDiscount(minorToDecimal(order.general_discount_minor));
      setTax({ enabled: order.tax_enabled, rateBasisPoints: order.tax_rate_basis_points });
      setTaxRateInput(basisPointsToPercent(order.tax_rate_basis_points));
      setIdentity(
        commercialIdentityFromSnapshot({
          customerId: order.customer_id,
          customerName: order.customer_name_snapshot,
          phone: order.contact_phone_snapshot,
          email: order.contact_email_snapshot,
          document: order.document_snapshot,
          address: order.address_snapshot,
        }),
      );
      setLines(
        order.items.map((item) => {
          const detail = item.product_id
            ? details.find((product) => product.id === item.product_id)
            : undefined;
          return {
            id: item.id,
            productId: item.product_id,
            variantId: item.product_variant_id,
            productName: item.product_name_snapshot,
            categoryName: item.category_name_snapshot,
            variantName: item.variant_name_snapshot ?? "",
            quantity: String(item.quantity),
            listedPrice: minorToDecimal(item.listed_unit_price_minor),
            appliedPrice: minorToDecimal(item.applied_unit_price_minor),
            discount: minorToDecimal(item.manual_line_discount_minor),
            custom: item.is_custom,
            quantityDiscountTiers:
              detail?.quantity_discounts.map((tier) => ({
                minimum_quantity: tier.minimum_quantity,
                amount_off_minor_usd: tier.amount_off_minor_usd,
                is_active: tier.is_active,
              })) ?? [],
            quantityDiscountPerUnitMinor: item.quantity_discount_per_unit_minor,
          };
        }),
      );
      setProductDetails(Object.fromEntries(details.map((detail) => [detail.id, detail])));
    } catch {
      if (requestId === hydrationSequence.current)
        setHydrationError("No se pudo cargar el pedido para editar.");
    } finally {
      if (requestId === hydrationSequence.current) setHydrating(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (orderId) void loadOrderForEdit();
    return () => {
      hydrationSequence.current += 1;
    };
  }, [loadOrderForEdit, orderId]);

  const productResults = useMemo(() => {
    const query = productQuery.trim().toLowerCase();
    return products
      .filter((product) => !query || product.name.toLowerCase().includes(query))
      .slice(0, 8);
  }, [products, productQuery]);

  const { subtotal, generalDiscountMinor, taxMinor, total } = useMemo(() => {
    const linesForCalc = lines.flatMap((line, index) => {
      try {
        const quantity = Number(line.quantity);
        if (!Number.isSafeInteger(quantity) || quantity <= 0) return [];
        return [
          {
            sort_order: index,
            listed_unit_price_minor: decimalToMinor(line.listedPrice),
            applied_unit_price_minor: decimalToMinor(line.appliedPrice),
            quantity,
            quantity_discount_per_unit_minor: resolveQuantityDiscountPerUnit(
              line.quantityDiscountTiers,
              quantity,
              line.quantityDiscountPerUnitMinor,
            ),
            manual_line_discount_minor: decimalToMinor(line.discount),
          },
        ];
      } catch {
        return [];
      }
    });
    if (linesForCalc.length === 0) {
      return { subtotal: 0, generalDiscountMinor: 0, taxMinor: 0, total: 0 };
    }
    try {
      const general = (() => {
        try {
          return decimalToMinor(generalDiscount);
        } catch {
          return 0;
        }
      })();
      const result = calculateQuote({
        lines: linesForCalc,
        general_discount_minor: general,
        tax_enabled: tax.enabled,
        tax_rate_basis_points: tax.rateBasisPoints,
      });
      return {
        subtotal: result.items_subtotal_minor,
        generalDiscountMinor: result.general_discount_minor,
        taxMinor: result.tax_minor,
        total: result.total_minor,
      };
    } catch {
      return { subtotal: 0, generalDiscountMinor: 0, taxMinor: 0, total: 0 };
    }
  }, [generalDiscount, lines, tax.enabled, tax.rateBasisPoints]);

  const updateLine = (id: string, patch: Partial<OrderLineDraft>) =>
    setLines((current) => current.map((line) => (line.id === id ? { ...line, ...patch } : line)));

  const addProduct = async (product: ProductSummary) => {
    let detail = productDetails[product.id];
    if (!detail) {
      try {
        detail = await getProduct(product.id);
        setProductDetails((current) => ({ ...current, [product.id]: detail! }));
      } catch {
        toast("No se pudo cargar el producto.", "warning");
        return;
      }
    }
    setLines((current) => [...current, productLine(product, detail)]);
    setProductQuery("");
    setProductPickerOpen(false);
  };

  const addCustom = () => {
    if (!customName.trim()) {
      toast("Escribe el nombre del producto personalizado.", "warning");
      return;
    }
    setLines((current) => [
      ...current,
      {
        id: crypto.randomUUID(),
        productId: null,
        variantId: null,
        productName: customName.trim(),
        categoryName: "Personalizado",
        variantName: "",
        quantity: customQuantity || "1",
        listedPrice: customPrice || "0.00",
        appliedPrice: customPrice || "0.00",
        discount: "0.00",
        custom: true,
        quantityDiscountTiers: [],
        quantityDiscountPerUnitMinor: 0,
      },
    ]);
    setCustomName("");
    setCustomPrice("0.00");
    setCustomQuantity("1");
    setCustomOpen(false);
  };

  const save = async () => {
    if (identity.mode === "existing" && !identity.customerId) {
      toast("Selecciona un cliente existente o elige otra forma de identificación.", "warning");
      return;
    }
    if (identity.mode === "temporary" && !identity.customerName.trim()) {
      toast("El contacto temporal necesita un nombre identificable.", "warning");
      return;
    }
    if (lines.length === 0) {
      toast("Agrega al menos un producto.", "warning");
      return;
    }
    const invalidQuantity = lines.find((line) => !isValidOrderQuantity(line.quantity));
    if (invalidQuantity) {
      setValidationError(
        `La cantidad de ${invalidQuantity.productName} debe ser un entero seguro de al menos 1.`,
      );
      return;
    }
    if (tax.enabled) {
      const rateBasisPoints = percentToBasisPoints(taxRateInput);
      if (rateBasisPoints === null) {
        setValidationError("La tasa de IVA debe estar entre 0% y 100%.");
        return;
      }
      if (rateBasisPoints !== tax.rateBasisPoints) {
        setTax((current) => ({ ...current, rateBasisPoints }));
      }
    }
    setValidationError(null);
    const taxRateBasisPoints = tax.enabled
      ? (percentToBasisPoints(taxRateInput) ?? tax.rateBasisPoints)
      : tax.rateBasisPoints;
    try {
      const input = {
        currency: "USD" as const,
        business_date: businessDate,
        expires_at: null,
        customer_id: identity.mode === "none" ? null : identity.customerId,
        customer_name_snapshot:
          identity.mode === "none" ? null : identity.customerName.trim() || null,
        contact_phone_snapshot: identity.mode === "none" ? null : identity.phone.trim() || null,
        contact_email_snapshot: identity.mode === "none" ? null : identity.email.trim() || null,
        document_snapshot: identity.mode === "none" ? null : identity.document.trim() || null,
        address_snapshot: identity.mode === "none" ? null : identity.address.trim() || null,
        payment_terms_snapshot: null,
        delivery_terms_snapshot: null,
        conditions_snapshot: null,
        notes: null,
        general_discount_minor: generalDiscountMinor,
        tax_enabled: tax.enabled,
        tax_rate_basis_points: taxRateBasisPoints,
        items: lines.map((line, sort_order) => ({
          sort_order,
          product_id: line.custom ? null : line.productId,
          product_variant_id: line.custom ? null : line.variantId,
          category_name_snapshot: line.custom ? line.categoryName : null,
          product_name_snapshot: line.custom ? line.productName : null,
          variant_name_snapshot: line.custom ? null : line.variantName || null,
          quantity: Number(line.quantity),
          listed_unit_price_minor: decimalToMinor(line.listedPrice),
          applied_unit_price_minor: decimalToMinor(line.appliedPrice),
          manual_line_discount_minor: decimalToMinor(line.discount),
          is_custom: line.custom,
        })),
      };
      setSaving(true);
      const saved =
        editMode && orderId && revision !== null
          ? await updateOrder(orderId, revision, input)
          : await createOrder(input);
      setRevision(saved.revision);
      toast(editMode ? "Pedido actualizado." : "Pedido guardado.", "success");
      onSaved();
    } catch (value) {
      const isConflict =
        value instanceof OrderMutationError &&
        (value.code === "REVISION_CONFLICT" || value.status === 409 || value.status === 412);
      if (isConflict) setRevisionConflict(true);
      toast(
        isConflict
          ? "El pedido cambió. Recarga la versión vigente antes de guardar."
          : value instanceof Error
            ? value.message
            : "No se pudo guardar el pedido.",
        "warning",
      );
    } finally {
      setSaving(false);
    }
  };

  if (hydrating || (loading && editMode)) {
    return (
      <div className="page order-flow">
        <section className="page__panel orders-state" role="status">
          Cargando editor…
        </section>
      </div>
    );
  }
  if (hydrationError && editMode) {
    return (
      <div className="page order-flow">
        <section className="page__panel orders-state" role="alert">
          <p>{hydrationError}</p>
          <div className="order-flow__error-actions">
            <Button onClick={() => void loadOrderForEdit()}>
              <RefreshCw size={16} aria-hidden="true" /> Reintentar carga del pedido
            </Button>
            <Button variant="secondary" onClick={onBack}>
              Cancelar
            </Button>
          </div>
        </section>
      </div>
    );
  }
  if (resourceError) {
    return (
      <div className="page order-flow">
        <section className="page__panel orders-state" role="alert">
          <p>{resourceError}</p>
          <Button
            onClick={() => {
              setResourceError(null);
              void loadResources();
            }}
          >
            <RefreshCw size={16} aria-hidden="true" /> Reintentar
          </Button>
        </section>
      </div>
    );
  }

  return (
    <div className="page order-flow">
      <header className="page__header">
        <div className="page__heading">
          <h1>{editMode ? "Editar pedido" : "Nuevo pedido"}</h1>
          <p>Cliente, productos y total en una sola vista</p>
        </div>
        <div className="page__actions order-flow__header-actions">
          <Button variant="secondary" onClick={onBack} disabled={saving}>
            <ArrowLeft size={15} aria-hidden="true" /> Cancelar
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? "Guardando…" : "Guardar pedido"}
          </Button>
        </div>
      </header>
      {revisionConflict ? (
        <section className="orders-inline-status order-flow__conflict" role="alert">
          <p>
            El pedido cambió. Conservamos tus cambios; recarga la versión vigente para continuar.
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              setRevisionConflict(false);
              void loadOrderForEdit();
            }}
          >
            <RefreshCw size={16} aria-hidden="true" /> Recargar versión
          </Button>
        </section>
      ) : null}
      {validationError ? (
        <section className="orders-inline-status" role="alert">
          {validationError}
        </section>
      ) : null}

      <div className="order-flow__grid">
        <div className="order-flow__main">
          <section className="page__panel order-section" aria-label="Cliente">
            <div className="page__panel-head">
              <h2>Cliente</h2>
            </div>
            <CommercialIdentitySelector
              value={identity}
              onChange={setIdentity}
              disabled={hydrating || saving}
            />
          </section>

          <section className="page__panel order-section" aria-label="Productos">
            <div className="page__panel-head">
              <h2>Productos</h2>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setCustomOpen((value) => !value)}
              >
                <PackagePlus size={14} aria-hidden="true" /> Personalizado
              </Button>
            </div>
            <SearchInput
              aria-label="Buscar producto"
              aria-controls="order-product-picker"
              placeholder="Buscar producto…"
              value={productQuery}
              aria-expanded={productPickerOpen}
              onFocus={() => setProductPickerOpen(true)}
              onChange={(event) => {
                setProductQuery(event.target.value);
                setProductPickerOpen(true);
              }}
              onClear={() => {
                setProductQuery("");
                setProductPickerOpen(false);
              }}
            />
            {productPickerOpen ? (
              <div
                id="order-product-picker"
                className="order-picker__accordion"
                role="region"
                aria-label="Sugerencias de productos"
              >
                <div className="order-picker__accordion-head">
                  <span>
                    {productQuery.trim() ? "Coincidencias del catálogo" : "Productos del catálogo"}
                  </span>
                  <button
                    type="button"
                    className="order-picker__collapse"
                    onClick={() => setProductPickerOpen(false)}
                  >
                    Ocultar
                  </button>
                </div>
                {productResults.length > 0 ? (
                  <ul className="order-picker__results">
                    {productResults.map((product) => (
                      <li key={product.id}>
                        <button
                          type="button"
                          className="order-picker__result"
                          onClick={() => void addProduct(product)}
                        >
                          <span className="data-row__main">
                            <strong>{product.name}</strong>
                          </span>
                          <span className="order-picker__price">
                            {formatOrderPrice(product.base_price_minor_usd)}
                          </span>
                          <Plus size={16} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="order-flow__empty">No hay productos que coincidan.</p>
                )}
              </div>
            ) : null}
            {customOpen ? (
              <div className="order-custom">
                <Input
                  label="Nombre"
                  value={customName}
                  onChange={(event) => setCustomName(event.target.value)}
                />
                <div className="order-custom__row">
                  <Input
                    label="Precio USD"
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
                  Agregar línea
                </Button>
              </div>
            ) : null}
            {lines.length > 0 ? (
              <ul className="order-lines">
                {lines.map((line) => (
                  <li key={line.id} className="order-line">
                    <div className="order-line__head">
                      <div className="data-row__main order-line__info">
                        <strong>{line.productName}</strong>
                        {line.categoryName || line.variantName ? (
                          <span>
                            {[line.categoryName, line.variantName].filter(Boolean).join(" · ")}
                          </span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        className="order-line__remove"
                        aria-label={`Quitar ${line.productName}`}
                        onClick={() =>
                          setLines((current) => current.filter((item) => item.id !== line.id))
                        }
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                    <div className="order-line__controls">
                      <div className="order-line__field">
                        <span className="order-line__caption">Cantidad</span>
                        <div className="order-line__qty">
                          <button
                            type="button"
                            className="order-line__qty-btn"
                            aria-label={`Quitar uno a ${line.productName}`}
                            onClick={() =>
                              updateLine(line.id, {
                                quantity: String(Math.max(1, Number(line.quantity) - 1)),
                              })
                            }
                          >
                            <Minus size={14} aria-hidden="true" />
                          </button>
                          <input
                            className="order-line__qty-input"
                            type="number"
                            min="1"
                            step="1"
                            value={line.quantity}
                            aria-invalid={!isValidOrderQuantity(line.quantity)}
                            onChange={(event) =>
                              updateLine(line.id, { quantity: event.target.value })
                            }
                            aria-label={`Cantidad de ${line.productName}`}
                          />
                          <button
                            type="button"
                            className="order-line__qty-btn"
                            aria-label={`Agregar uno a ${line.productName}`}
                            onClick={() =>
                              updateLine(line.id, {
                                quantity: String(Number(line.quantity || 0) + 1),
                              })
                            }
                          >
                            <Plus size={14} aria-hidden="true" />
                          </button>
                        </div>
                        {!isValidOrderQuantity(line.quantity) ? (
                          <span className="order-inline-error">
                            Usa un entero seguro de al menos 1.
                          </span>
                        ) : null}
                      </div>
                      <Input
                        label="Precio aplicado USD"
                        inputMode="decimal"
                        value={line.appliedPrice}
                        onChange={(event) =>
                          updateLine(line.id, { appliedPrice: event.target.value })
                        }
                      />
                      <Input
                        label="Descuento línea USD"
                        inputMode="decimal"
                        value={line.discount}
                        onChange={(event) => updateLine(line.id, { discount: event.target.value })}
                      />
                      <div className="order-line__field order-line__field--total">
                        <span className="order-line__caption">Total estimado</span>
                        <strong className="order-line__amount">
                          {formatOrderMoney(
                            (() => {
                              try {
                                const quantity = Number(line.quantity);
                                if (!Number.isSafeInteger(quantity) || quantity <= 0) return 0;
                                const applied = decimalToMinor(line.appliedPrice);
                                const qtyDiscount = resolveQuantityDiscountPerUnit(
                                  line.quantityDiscountTiers,
                                  quantity,
                                  line.quantityDiscountPerUnitMinor,
                                );
                                const result = calculateQuote({
                                  lines: [
                                    {
                                      sort_order: 0,
                                      listed_unit_price_minor: decimalToMinor(line.listedPrice),
                                      applied_unit_price_minor: applied,
                                      quantity,
                                      quantity_discount_per_unit_minor: qtyDiscount,
                                      manual_line_discount_minor: decimalToMinor(line.discount),
                                    },
                                  ],
                                  general_discount_minor: 0,
                                  tax_enabled: false,
                                  tax_rate_basis_points: 0,
                                });
                                return result.items_subtotal_minor;
                              } catch {
                                return 0;
                              }
                            })(),
                          )}
                        </strong>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="order-flow__empty">
                Agrega un producto enlazado o una línea personalizada.
              </p>
            )}
          </section>
        </div>

        <aside className="order-flow__summary" aria-label="Resumen">
          <section className="page__panel order-summary">
            <h2>Resumen</h2>
            <dl className="order-summary__list">
              <div>
                <dt>Subtotal</dt>
                <dd>{formatOrderMoney(subtotal)}</dd>
              </div>
              <div>
                <dt>Descuento general</dt>
                <dd>
                  <Input
                    className="order-summary__discount"
                    inputMode="decimal"
                    aria-label="Descuento general en USD"
                    value={generalDiscount}
                    onChange={(event) => setGeneralDiscount(event.target.value)}
                  />
                </dd>
              </div>
              <div className="order-summary__tax-row">
                <dt id="order-summary-tax-label" className="order-summary__tax-label">
                  IVA
                </dt>
                <dd className="order-summary__tax-controls">
                  <label className="order-summary__toggle">
                    <input
                      type="checkbox"
                      aria-labelledby="order-summary-tax-label"
                      checked={tax.enabled}
                      onChange={(event) =>
                        setTax((current) => ({ ...current, enabled: event.target.checked }))
                      }
                    />
                  </label>
                  {tax.enabled ? (
                    <Input
                      className="order-summary__tax-rate"
                      label="Tasa IVA (%)"
                      inputMode="decimal"
                      value={taxRateInput}
                      onChange={(event) => {
                        const next = event.target.value.replace(",", ".");
                        setTaxRateInput(next);
                        const basisPoints = percentToBasisPoints(next);
                        if (basisPoints !== null) {
                          setTax((current) => ({ ...current, rateBasisPoints: basisPoints }));
                        }
                      }}
                    />
                  ) : null}
                </dd>
              </div>
              {tax.enabled ? (
                <div>
                  <dt>IVA estimado</dt>
                  <dd>{formatOrderMoney(taxMinor)}</dd>
                </div>
              ) : null}
              <div className="order-summary__total">
                <dt>Total estimado</dt>
                <dd>{formatOrderMoney(total)}</dd>
              </div>
            </dl>
            <Button className="order-summary__save" onClick={() => void save()} disabled={saving}>
              {saving ? "Guardando…" : "Guardar pedido"}
            </Button>
          </section>
        </aside>
      </div>
      {loading ? (
        <div className="orders-inline-status" role="status">
          Cargando productos…
        </div>
      ) : null}
    </div>
  );
}
