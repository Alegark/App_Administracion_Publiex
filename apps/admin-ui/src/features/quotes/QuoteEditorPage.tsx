import { useEffect, useMemo, useRef, useState } from "react";
import type { Product, ProductSummary } from "@publiex/api-contract";
import type { Customer, CustomerSummary, Quote } from "@publiex/api-contract";
import { Button, Input, Select, Textarea, useToast } from "@publiex/ui";
import { ArrowLeft, Plus, Save, Search, Trash2 } from "lucide-react";

import { listCustomers, getCustomer } from "../customers/customers-api";
import { listProducts, getProduct } from "../products/products-api";
import { createQuote, getQuote, QuoteMutationError, updateQuote } from "./quotes-api";
import {
  buildQuoteRequest,
  createEmptyDraft,
  draftFromQuote,
  estimateQuoteTotals,
  formatMinor,
  formatPriceMinor,
  isLatestRequest,
  validateQuoteDraft,
  type QuoteEditorDraft,
  type QuoteEditorLineDraft,
} from "./quote-state";
import "./quote-editor.css";

export interface QuoteEditorPageProps {
  readonly mode: "create" | "edit";
  readonly quoteId?: string;
  readonly onBack: () => void;
  readonly onSaved: (quote: Quote) => void;
  readonly initialDraft?: QuoteEditorDraft;
}

const emptyLine = (sortOrder: number): QuoteEditorLineDraft => ({
  sortOrder,
  productId: null,
  variantId: null,
  categoryName: "",
  productName: "",
  variantName: "",
  description: "",
  quantity: "1",
  listedPrice: "0.00",
  appliedPrice: "0.00",
  manualDiscount: "0.00",
  custom: true,
});

function updateLine(
  draft: QuoteEditorDraft,
  index: number,
  patch: Partial<QuoteEditorLineDraft>,
): QuoteEditorDraft {
  return {
    ...draft,
    items: draft.items.map((item, itemIndex) =>
      itemIndex === index ? { ...item, ...patch } : item,
    ),
  };
}

export function QuoteEditorPage({
  mode,
  quoteId,
  onBack,
  onSaved,
  initialDraft,
}: QuoteEditorPageProps) {
  const { toast } = useToast();
  const [draft, setDraft] = useState<QuoteEditorDraft>(initialDraft ?? createEmptyDraft);
  const [revision, setRevision] = useState<number | null>(null);
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [productDetails, setProductDetails] = useState<Record<string, Product>>({});
  const [customerQuery, setCustomerQuery] = useState("");
  const [productQuery, setProductQuery] = useState("");
  const [searchError, setSearchError] = useState<string | null>(null);
  const [resourceError, setResourceError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [hydrating, setHydrating] = useState(mode === "edit" && !initialDraft);
  const [resourceRetry, setResourceRetry] = useState(0);
  const [conflictPending, setConflictPending] = useState(false);
  const [reloadingConflict, setReloadingConflict] = useState(false);
  const customerRequestSequence = useRef(0);
  const productRequestSequence = useRef(0);
  const [customOpen, setCustomOpen] = useState(false);
  const [customLine, setCustomLine] = useState(emptyLine(0));

  useEffect(() => {
    let active = true;
    setResourceError(null);
    const canUseInitialDraft = mode !== "edit" || Boolean(initialDraft);
    setHydrating(!canUseInitialDraft);
    const load = async () => {
      try {
        const quote = mode === "edit" && quoteId ? await getQuote(quoteId) : null;
        if (!active) return;
        if (quote) {
          setDraft(draftFromQuote(quote));
          setRevision(quote.revision);
          const linkedIds = [
            ...new Set(
              quote.items
                .filter((item) => !item.is_custom && item.product_id)
                .map((item) => item.product_id as string),
            ),
          ];
          const detailResults = await Promise.all(
            linkedIds.map(async (id) => {
              try {
                return await getProduct(id);
              } catch {
                return null;
              }
            }),
          );
          if (!active) return;
          const details = detailResults.filter((product): product is Product => product !== null);
          setProductDetails(Object.fromEntries(details.map((product) => [product.id, product])));
          if (details.length !== linkedIds.length)
            toast(
              "Algunos productos no pudieron actualizar sus variantes; se conservaron los snapshots.",
              "warning",
            );
        }
        setHydrating(false);
      } catch {
        if (active) {
          setResourceError("No se pudieron cargar clientes y productos.");
          if (mode === "edit" && !initialDraft) setHydrating(true);
        }
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [mode, quoteId, resourceRetry, initialDraft, toast]);

  useEffect(() => {
    const query = customerQuery.trim();
    const requestId = customerRequestSequence.current + 1;
    customerRequestSequence.current = requestId;
    if (query.length < 2) {
      setCustomers([]);
      return;
    }
    let active = true;
    setSearchError(null);
    void listCustomers({ q: query, limit: 8, offset: 0 })
      .then((result) => {
        if (active && requestId === customerRequestSequence.current) setCustomers(result);
      })
      .catch(() => {
        if (active && requestId === customerRequestSequence.current) {
          setCustomers([]);
          setSearchError("No se pudieron buscar clientes.");
        }
      });
    return () => {
      active = false;
    };
  }, [customerQuery]);

  useEffect(() => {
    const query = productQuery.trim();
    const requestId = productRequestSequence.current + 1;
    productRequestSequence.current = requestId;
    if (query.length < 2) {
      setProducts([]);
      return;
    }
    let active = true;
    setSearchError(null);
    void listProducts({ q: query, is_active: true, limit: 8, offset: 0 })
      .then((result) => {
        if (active && requestId === productRequestSequence.current) setProducts(result.products);
      })
      .catch(() => {
        if (active && requestId === productRequestSequence.current) {
          setProducts([]);
          setSearchError("No se pudieron buscar productos.");
        }
      });
    return () => {
      active = false;
    };
  }, [productQuery]);

  const customerResults = useMemo(() => {
    return customers.slice(0, 8);
  }, [customers]);
  const productResults = useMemo(() => products.slice(0, 8), [products]);

  const estimate = estimateQuoteTotals(draft);
  const subtotal = estimate.subtotal;
  const generalDiscount = estimate.generalDiscount;
  const estimatedTax = estimate.tax;
  const estimatedTotal = estimate.total;

  const chooseCustomer = async (summary: CustomerSummary) => {
    const requestId = customerRequestSequence.current + 1;
    customerRequestSequence.current = requestId;
    setDraft((current) => ({
      ...current,
      customerId: summary.id,
      customerName: summary.name ?? "",
      phone: summary.phone ?? "",
    }));
    setCustomerQuery("");
    setCustomers([]);
    try {
      const customer: Customer = await getCustomer(summary.id);
      if (!isLatestRequest(requestId, customerRequestSequence.current)) return;
      setDraft((current) => ({
        ...current,
        customerId: customer.id,
        customerName: customer.name ?? customer.legal_name ?? customer.trade_name ?? "",
        phone: customer.phone ?? "",
        email: customer.email ?? "",
        document: customer.document_number ?? "",
        address: customer.address ?? "",
      }));
    } catch {
      if (isLatestRequest(requestId, customerRequestSequence.current))
        toast("No se pudo completar el snapshot del cliente.", "warning");
    }
  };

  const addProduct = async (summary: ProductSummary) => {
    try {
      const product = await getProduct(summary.id);
      setProductDetails((current) => ({ ...current, [product.id]: product }));
      const activeVariants = product.variants.filter((variant) => variant.is_active);
      const variant = activeVariants.length === 1 ? activeVariants[0] : undefined;
      setDraft((current) => ({
        ...current,
        items: [
          ...current.items,
          {
            sortOrder: current.items.length,
            productId: product.id,
            variantId: variant?.id ?? null,
            categoryName: "",
            productName: product.name,
            variantName: variant?.name ?? "",
            description: product.description ?? "",
            quantity: "1",
            listedPrice: ((variant?.price_minor_usd ?? product.base_price_minor_usd) / 100).toFixed(
              2,
            ),
            appliedPrice: (
              (variant?.price_minor_usd ?? product.base_price_minor_usd) / 100
            ).toFixed(2),
            manualDiscount: "0.00",
            custom: false,
          },
        ],
      }));
      setProductQuery("");
      setProducts([]);
    } catch {
      toast("No se pudo cargar el producto.", "warning");
    }
  };

  const addCustom = () => {
    if (!customLine.productName.trim() || !customLine.categoryName.trim()) {
      setFieldErrors(["El producto personalizado requiere nombre y categoría."]);
      return;
    }
    setDraft((current) => ({
      ...current,
      items: [...current.items, { ...customLine, sortOrder: current.items.length }],
    }));
    setCustomLine(emptyLine(draft.items.length + 1));
    setCustomOpen(false);
    setFieldErrors([]);
  };

  const reloadCurrentVersion = async () => {
    if (!quoteId) return;
    setReloadingConflict(true);
    try {
      const current = await getQuote(quoteId);
      setRevision(current.revision);
      setDraft(draftFromQuote(current));
      setConflictPending(false);
      toast("Versión vigente cargada.", "success");
    } catch {
      toast("No se pudo cargar la versión vigente.", "warning");
    } finally {
      setReloadingConflict(false);
    }
  };

  const save = async () => {
    const errors = validateQuoteDraft(draft);
    const variantError = draft.items.some((item) => {
      if (item.custom || !item.productId) return false;
      const detail = productDetails[item.productId];
      return Boolean(
        detail && detail.variants.some((variant) => variant.is_active) && !item.variantId,
      );
    });
    if (variantError) errors.push("Elige una variante activa para cada producto que la tenga.");
    setFieldErrors(errors);
    if (errors.length > 0) return;
    setSaving(true);
    try {
      const input = buildQuoteRequest(draft);
      const result =
        mode === "create"
          ? await createQuote(input)
          : revision === null || !quoteId
            ? (() => {
                throw new Error("No se pudo identificar la cotización.");
              })()
            : await updateQuote(quoteId, revision, input);
      onSaved(result);
    } catch (value) {
      if (value instanceof QuoteMutationError && value.code === "REVISION_CONFLICT" && quoteId) {
        setConflictPending(true);
        toast(
          "La cotización cambió. Tus cambios siguen en el formulario; decide cuándo cargar la versión vigente.",
          "warning",
        );
      } else {
        toast(
          value instanceof Error ? value.message : "No se pudo guardar la cotización.",
          "warning",
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page quote-editor">
      <header className="page__header quote-editor__header">
        <div className="page__heading">
          <h1>{mode === "create" ? "Nueva cotización" : "Editar cotización"}</h1>
          <p>USD · importes exactos en centavos</p>
        </div>
        <div className="page__actions">
          <Button variant="secondary" onClick={onBack} disabled={saving}>
            <ArrowLeft size={15} aria-hidden="true" /> Cancelar
          </Button>
          <Button onClick={() => void save()} disabled={saving || hydrating}>
            <Save size={15} aria-hidden="true" />{" "}
            {saving ? "Guardando…" : mode === "create" ? "Guardar cotización" : "Guardar cambios"}
          </Button>
        </div>
      </header>

      {resourceError ? (
        <section className="page__panel quote-editor__error" role="alert">
          <p>{resourceError}</p>
          <Button onClick={() => setResourceRetry((value) => value + 1)}>Reintentar carga</Button>
        </section>
      ) : null}
      {hydrating ? (
        <section className="page__panel quote-editor__error" role="status">
          Cargando la cotización para editar…
        </section>
      ) : null}
      {conflictPending ? (
        <section className="page__panel quote-editor__error" role="alert">
          <p>La cotización cambió en otra sesión. Tus cambios siguen aquí.</p>
          <Button onClick={() => void reloadCurrentVersion()} disabled={reloadingConflict}>
            {reloadingConflict ? "Cargando versión…" : "Cargar versión vigente"}
          </Button>
        </section>
      ) : null}
      {fieldErrors.length > 0 ? (
        <section className="page__panel quote-editor__error" role="alert">
          <strong>Revisa estos campos:</strong>
          <ul>
            {fieldErrors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </section>
      ) : null}
      {searchError ? (
        <p className="quote-editor__search-error" role="status">
          {searchError}
        </p>
      ) : null}

      <fieldset className="quote-editor__form" disabled={hydrating || saving}>
        <div className="quote-editor__layout">
          <div className="quote-editor__main" role="region" aria-label="Formulario de cotización">
            <section
              className="page__panel quote-editor__section"
              aria-labelledby="quote-customer-title"
            >
              <h2 id="quote-customer-title">Cliente</h2>
              <Input
                label="Buscar cliente"
                value={customerQuery}
                onChange={(event) => setCustomerQuery(event.target.value)}
                placeholder="Nombre o teléfono"
              />
              {customerQuery.trim() ? (
                <div
                  className="quote-editor__picker"
                  role="listbox"
                  aria-label="Sugerencias de clientes"
                >
                  {customerQuery.trim().length < 2 ? (
                    <p className="quote-editor__search-hint">Escribe al menos 2 caracteres.</p>
                  ) : customerResults.length > 0 ? (
                    customerResults.map((customer) => (
                      <Button
                        key={customer.id}
                        className="quote-editor__suggestion"
                        size="sm"
                        variant={draft.customerId === customer.id ? "primary" : "secondary"}
                        role="option"
                        aria-selected={draft.customerId === customer.id}
                        onClick={() => void chooseCustomer(customer)}
                      >
                        <span>{customer.name ?? customer.legal_name ?? customer.id}</span>
                        {customer.phone ? <small>{customer.phone}</small> : null}
                      </Button>
                    ))
                  ) : (
                    <p className="quote-editor__search-hint">No hay clientes que coincidan.</p>
                  )}
                </div>
              ) : null}
              <div className="quote-editor__selected">
                <strong>{draft.customerName || "Contacto personalizado"}</strong>
                {draft.customerId ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setDraft((current) => ({ ...current, customerId: null }))}
                  >
                    Usar contacto personalizado
                  </Button>
                ) : null}
              </div>
              <div className="quote-editor__fields quote-editor__fields--two">
                <Input
                  label="Nombre identificable"
                  value={draft.customerName}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, customerName: event.target.value }))
                  }
                />
                <Input
                  label="Teléfono"
                  value={draft.phone}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, phone: event.target.value }))
                  }
                />
                <Input
                  label="Email"
                  type="email"
                  value={draft.email}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, email: event.target.value }))
                  }
                />
                <Input
                  label="Documento"
                  value={draft.document}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, document: event.target.value }))
                  }
                />
                <Input
                  label="Dirección"
                  value={draft.address}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, address: event.target.value }))
                  }
                />
              </div>
            </section>

            <section
              className="page__panel quote-editor__section"
              aria-labelledby="quote-products-title"
            >
              <div className="page__panel-head">
                <h2 id="quote-products-title">Productos</h2>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setCustomOpen((open) => !open)}
                >
                  <Plus size={15} aria-hidden="true" /> Personalizado
                </Button>
              </div>
              <Input
                label="Buscar producto"
                value={productQuery}
                onChange={(event) => setProductQuery(event.target.value)}
                placeholder="Nombre de producto"
              />
              {productQuery.trim() ? (
                <div
                  className="quote-editor__picker"
                  role="listbox"
                  aria-label="Sugerencias de productos"
                >
                  {productQuery.trim().length < 2 ? (
                    <p className="quote-editor__search-hint">Escribe al menos 2 caracteres.</p>
                  ) : productResults.length > 0 ? (
                    productResults.map((product) => (
                      <Button
                        key={product.id}
                        className="quote-editor__suggestion"
                        size="sm"
                        variant="secondary"
                        role="option"
                        onClick={() => void addProduct(product)}
                      >
                        <Search size={13} aria-hidden="true" /> {product.name}
                      </Button>
                    ))
                  ) : (
                    <p className="quote-editor__search-hint">No hay productos que coincidan.</p>
                  )}
                </div>
              ) : null}
              {customOpen ? (
                <div className="quote-editor__custom">
                  <div className="quote-editor__fields quote-editor__fields--two">
                    <Input
                      label="Nombre personalizado"
                      value={customLine.productName}
                      onChange={(event) =>
                        setCustomLine((line) => ({ ...line, productName: event.target.value }))
                      }
                    />
                    <Input
                      label="Categoría"
                      value={customLine.categoryName}
                      onChange={(event) =>
                        setCustomLine((line) => ({ ...line, categoryName: event.target.value }))
                      }
                    />
                    <Input
                      label="Cantidad"
                      inputMode="numeric"
                      value={customLine.quantity}
                      onChange={(event) =>
                        setCustomLine((line) => ({ ...line, quantity: event.target.value }))
                      }
                    />
                    <Input
                      label="Precio unitario USD"
                      inputMode="decimal"
                      value={customLine.listedPrice}
                      onChange={(event) =>
                        setCustomLine((line) => ({
                          ...line,
                          listedPrice: event.target.value,
                          appliedPrice: event.target.value,
                        }))
                      }
                    />
                    <Input
                      label="Descuento de línea USD"
                      inputMode="decimal"
                      value={customLine.manualDiscount}
                      onChange={(event) =>
                        setCustomLine((line) => ({ ...line, manualDiscount: event.target.value }))
                      }
                    />
                  </div>
                  <Button onClick={addCustom}>Agregar personalizado</Button>
                </div>
              ) : null}
              <div className="quote-editor__lines">
                {draft.items.map((item, index) => {
                  const detail = item.productId ? productDetails[item.productId] : undefined;
                  const variants = detail?.variants.filter((variant) => variant.is_active) ?? [];
                  return (
                    <article
                      className="quote-editor__line"
                      key={`${item.sortOrder}-${item.productId ?? "custom"}`}
                    >
                      <div className="quote-editor__line-head">
                        <div>
                          <strong>{item.productName || "Producto pendiente"}</strong>
                          <span>
                            {item.custom
                              ? "Personalizado"
                              : item.variantName || "Producto enlazado"}
                          </span>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          aria-label={`Eliminar ${item.productName}`}
                          onClick={() =>
                            setDraft((current) => ({
                              ...current,
                              items: current.items
                                .filter((_, itemIndex) => itemIndex !== index)
                                .map((line, sortOrder) => ({ ...line, sortOrder })),
                            }))
                          }
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </Button>
                      </div>
                      {variants.length > 0 ? (
                        <Select
                          label="Tipo o tamaño"
                          value={item.variantId ?? ""}
                          onChange={(event) => {
                            const variant = variants.find(
                              (candidate) => candidate.id === event.target.value,
                            );
                            if (!variant) return;
                            setDraft((current) =>
                              updateLine(current, index, {
                                variantId: variant.id,
                                variantName: variant.name,
                                listedPrice: (variant.price_minor_usd / 100).toFixed(2),
                                appliedPrice: (variant.price_minor_usd / 100).toFixed(2),
                              }),
                            );
                          }}
                        >
                          <option value="">Selecciona una opción</option>
                          {variants.map((variant) => (
                            <option key={variant.id} value={variant.id}>
                              {variant.name} · {formatPriceMinor(variant.price_minor_usd)}
                            </option>
                          ))}
                        </Select>
                      ) : null}
                      <div className="quote-editor__fields quote-editor__fields--line">
                        <Input
                          label="Cantidad"
                          inputMode="numeric"
                          value={item.quantity}
                          onChange={(event) =>
                            setDraft((current) =>
                              updateLine(current, index, { quantity: event.target.value }),
                            )
                          }
                        />
                        <Input
                          label="Precio unitario USD"
                          inputMode="decimal"
                          value={item.appliedPrice}
                          onChange={(event) =>
                            setDraft((current) =>
                              updateLine(current, index, { appliedPrice: event.target.value }),
                            )
                          }
                        />
                        <Input
                          label="Descuento de línea USD"
                          inputMode="decimal"
                          value={item.manualDiscount}
                          onChange={(event) =>
                            setDraft((current) =>
                              updateLine(current, index, { manualDiscount: event.target.value }),
                            )
                          }
                        />
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            <section
              className="page__panel quote-editor__section"
              aria-labelledby="quote-terms-title"
            >
              <h2 id="quote-terms-title">Condiciones</h2>
              <div className="quote-editor__fields quote-editor__fields--two">
                <Input
                  label="Fecha de negocio"
                  type="date"
                  value={draft.businessDate}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, businessDate: event.target.value }))
                  }
                />
                <Input
                  label="Vencimiento (opcional)"
                  type="date"
                  value={draft.expiresAt}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, expiresAt: event.target.value }))
                  }
                />
                <Input
                  label="Descuento general USD"
                  inputMode="decimal"
                  value={draft.generalDiscount}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, generalDiscount: event.target.value }))
                  }
                />
                <label className="quote-editor__toggle">
                  <input
                    type="checkbox"
                    checked={draft.taxEnabled}
                    onChange={(event) =>
                      setDraft((current) => ({ ...current, taxEnabled: event.target.checked }))
                    }
                  />{" "}
                  IVA
                </label>
                {draft.taxEnabled ? (
                  <Input
                    label="Tasa IVA (%)"
                    inputMode="decimal"
                    value={(Number(draft.taxRateBasisPoints) / 100).toFixed(2)}
                    onChange={(event) =>
                      setDraft((current) => ({
                        ...current,
                        taxRateBasisPoints: String(
                          Math.round((Number(event.target.value.replace(",", ".")) || 0) * 100),
                        ),
                      }))
                    }
                  />
                ) : null}
                <Input
                  label="Términos de pago"
                  value={draft.paymentTerms}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, paymentTerms: event.target.value }))
                  }
                />
                <Input
                  label="Términos de entrega"
                  value={draft.deliveryTerms}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, deliveryTerms: event.target.value }))
                  }
                />
              </div>
              <Textarea
                label="Condiciones"
                value={draft.conditions}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, conditions: event.target.value }))
                }
              />
              <Textarea
                label="Notas"
                value={draft.notes}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, notes: event.target.value }))
                }
              />
            </section>
          </div>
          <aside className="quote-editor__summary page__panel" aria-label="Resumen">
            <h2>Resumen</h2>
            <dl>
              <div>
                <dt>Productos</dt>
                <dd>{draft.items.length}</dd>
              </div>
              <div>
                <dt>Subtotal estimado</dt>
                <dd>{formatMinor(subtotal, { zeroLabel: "money" })}</dd>
              </div>
              <div>
                <dt>Descuento general</dt>
                <dd>{formatMinor(generalDiscount, { zeroLabel: "money" })}</dd>
              </div>
              <div>
                <dt>IVA estimado</dt>
                <dd>{formatMinor(estimatedTax, { zeroLabel: "money" })}</dd>
              </div>
              <div className="quote-editor__total">
                <dt>Total estimado</dt>
                <dd>{formatMinor(estimatedTotal, { zeroLabel: "money" })}</dd>
              </div>
            </dl>
            <p>El servidor calculará y confirmará los importes al guardar.</p>
          </aside>
        </div>
      </fieldset>
    </div>
  );
}
