import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import type {
  Category,
  CreateProductRequest,
  PatchProductRequest,
  Product,
  ProductLeadTimeBasis,
  ProductVariantInput,
  QuantityDiscountInput,
} from "@publiex/api-contract";
import { Button, Input, Modal, Select, Switch, Textarea } from "@publiex/ui";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";

import { createProduct, updateProduct } from "./products-api";
import { ProductMediaSection } from "./ProductMediaSection";
import "./product-editor.css";

type ProductEditorMode = "create" | "edit" | "view";

interface ProductEditorProps {
  open: boolean;
  mode: ProductEditorMode;
  product: Product | null;
  categories: readonly Category[];
  onClose: () => void;
  onSaved: (product: Product) => void;
}

interface VariantForm extends Omit<ProductVariantInput, "price_minor_usd"> {
  price: string;
}

interface DiscountForm extends Omit<QuantityDiscountInput, "amount_off_minor_usd"> {
  amount_off: string;
}

interface ProductFormState {
  category_id: string;
  name: string;
  slug: string;
  description: string;
  base_price: string;
  lead_time_min_days: string;
  lead_time_max_days: string;
  lead_time_basis: ProductLeadTimeBasis;
  lead_time_note: string;
  is_active: boolean;
  is_web_visible: boolean;
  web_available_quantity: string;
  variants: VariantForm[];
  keywords: string;
  quantity_discounts: DiscountForm[];
}

const EMPTY_VARIANT: VariantForm = {
  name: "",
  price: "0.00",
  measurements_text: "",
  acrylic_thickness_mm: null,
  acrylic_color: "",
  is_active: true,
};

const EMPTY_DISCOUNT: DiscountForm = {
  minimum_quantity: 1,
  amount_off: "0.00",
  is_active: true,
};

function emptyForm(categories: readonly Category[]): ProductFormState {
  return {
    category_id: categories[0]?.id ?? "",
    name: "",
    slug: "",
    description: "",
    base_price: "0.00",
    lead_time_min_days: "",
    lead_time_max_days: "",
    lead_time_basis: "unspecified",
    lead_time_note: "",
    is_active: true,
    is_web_visible: false,
    web_available_quantity: "",
    variants: [],
    keywords: "",
    quantity_discounts: [],
  };
}

function moneyInput(minor: number): string {
  return (minor / 100).toFixed(2);
}

function formFromProduct(product: Product): ProductFormState {
  return {
    category_id: product.category_id,
    name: product.name,
    slug: product.slug,
    description: product.description ?? "",
    base_price: moneyInput(product.base_price_minor_usd),
    lead_time_min_days:
      product.lead_time_min_days === null ? "" : String(product.lead_time_min_days),
    lead_time_max_days:
      product.lead_time_max_days === null ? "" : String(product.lead_time_max_days),
    lead_time_basis: product.lead_time_basis,
    lead_time_note: product.lead_time_note ?? "",
    is_active: product.is_active,
    is_web_visible: product.is_web_visible,
    web_available_quantity:
      product.web_available_quantity === null ? "" : String(product.web_available_quantity),
    variants: product.variants.map((variant) => ({
      id: variant.id,
      name: variant.name,
      price: moneyInput(variant.price_minor_usd),
      measurements_text: variant.measurements_text ?? "",
      acrylic_thickness_mm: variant.acrylic_thickness_mm,
      acrylic_color: variant.acrylic_color ?? "",
      is_active: variant.is_active,
    })),
    keywords: product.keywords.map((keyword) => keyword.value).join("\n"),
    quantity_discounts: product.quantity_discounts.map((discount) => ({
      id: discount.id,
      minimum_quantity: discount.minimum_quantity,
      amount_off: moneyInput(discount.amount_off_minor_usd),
      is_active: discount.is_active,
    })),
  };
}

function parseMinorUnits(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(amount) ? amount : null;
}

function parseOptionalInteger(value: string): number | null {
  if (!value.trim()) return null;
  if (!/^\d+$/.test(value.trim())) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
}

function keywordValues(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map((keyword) => keyword.trim())
    .filter(Boolean);
}

export function ProductEditor({
  open,
  mode,
  product,
  categories,
  onClose,
  onSaved,
}: ProductEditorProps) {
  const readOnly = mode === "view";
  const [form, setForm] = useState<ProductFormState>(() =>
    product ? formFromProduct(product) : emptyForm(categories),
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(product ? formFromProduct(product) : emptyForm(categories));
    setFormError(null);
  }, [categories, open, product]);

  function updateForm<K extends keyof ProductFormState>(field: K, value: ProductFormState[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateVariant(index: number, patch: Partial<VariantForm>) {
    setForm((current) => ({
      ...current,
      variants: current.variants.map((variant, itemIndex) =>
        itemIndex === index ? { ...variant, ...patch } : variant,
      ),
    }));
  }

  function moveVariant(index: number, direction: -1 | 1) {
    setForm((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.variants.length) return current;
      const variants = [...current.variants];
      const [item] = variants.splice(index, 1);
      if (item) variants.splice(target, 0, item);
      return { ...current, variants };
    });
  }

  function updateDiscount(index: number, patch: Partial<DiscountForm>) {
    setForm((current) => ({
      ...current,
      quantity_discounts: current.quantity_discounts.map((discount, itemIndex) =>
        itemIndex === index ? { ...discount, ...patch } : discount,
      ),
    }));
  }

  function validateAndBuild(): CreateProductRequest | PatchProductRequest | null {
    const name = form.name.trim();
    const categoryId = form.category_id.trim();
    const basePrice = parseMinorUnits(form.base_price);
    if (!categoryId || !name) {
      setFormError("Nombre y categoría son obligatorios.");
      return null;
    }
    if (basePrice === null) {
      setFormError("El precio base debe usar hasta dos decimales, por ejemplo 10.50.");
      return null;
    }

    const minDays = parseOptionalInteger(form.lead_time_min_days);
    const maxDays = parseOptionalInteger(form.lead_time_max_days);
    if (form.lead_time_min_days.trim() && minDays === null) {
      setFormError("El mínimo de entrega debe ser un número entero.");
      return null;
    }
    if (form.lead_time_max_days.trim() && maxDays === null) {
      setFormError("El máximo de entrega debe ser un número entero.");
      return null;
    }
    if (minDays !== null && maxDays !== null && maxDays < minDays) {
      setFormError("El máximo de entrega no puede ser menor que el mínimo.");
      return null;
    }

    const variants: ProductVariantInput[] = [];
    for (const variant of form.variants) {
      const price = parseMinorUnits(variant.price);
      if (!variant.name.trim() || price === null) {
        setFormError("Cada variante necesita nombre y precio válido.");
        return null;
      }
      const thickness =
        variant.acrylic_thickness_mm === null || variant.acrylic_thickness_mm === undefined
          ? null
          : parseOptionalInteger(String(variant.acrylic_thickness_mm));
      if (variant.acrylic_thickness_mm !== null && thickness === null) {
        setFormError("El grosor acrílico debe ser un número entero no negativo.");
        return null;
      }
      variants.push({
        ...(variant.id ? { id: variant.id } : {}),
        name: variant.name.trim(),
        price_minor_usd: price,
        measurements_text: variant.measurements_text?.trim() || null,
        acrylic_thickness_mm: thickness,
        acrylic_color: variant.acrylic_color?.trim() || null,
        is_active: variant.is_active ?? true,
      });
    }

    const discounts: QuantityDiscountInput[] = [];
    for (const discount of form.quantity_discounts) {
      const amount = parseMinorUnits(discount.amount_off);
      const minimum = Number(discount.minimum_quantity);
      if (!Number.isSafeInteger(minimum) || minimum < 1 || amount === null) {
        setFormError("Cada oferta necesita cantidad mínima y descuento válido.");
        return null;
      }
      discounts.push({
        ...(discount.id ? { id: discount.id } : {}),
        minimum_quantity: minimum,
        amount_off_minor_usd: amount,
        is_active: discount.is_active ?? true,
      });
    }

    const webQuantity = form.web_available_quantity.trim();
    const availableQuantity = webQuantity ? parseOptionalInteger(webQuantity) : null;
    if (webQuantity && availableQuantity === null) {
      setFormError("La disponibilidad pública debe ser un entero o quedar vacía para Por encargo.");
      return null;
    }

    const description = form.description.trim();
    const leadTimeNote = form.lead_time_note.trim();

    return {
      category_id: categoryId,
      name,
      ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
      ...(description ? { description } : product ? { description: null } : {}),
      base_price_minor_usd: basePrice,
      lead_time_min_days: minDays,
      lead_time_max_days: maxDays,
      lead_time_basis: form.lead_time_basis,
      ...(leadTimeNote
        ? { lead_time_note: leadTimeNote }
        : product
          ? { lead_time_note: null }
          : {}),
      is_active: form.is_active,
      is_web_visible: form.is_web_visible,
      web_available_quantity: availableQuantity,
      variants,
      keywords: keywordValues(form.keywords),
      quantity_discounts: discounts,
    };
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly || saving) return;
    const payload = validateAndBuild();
    if (!payload) return;

    setSaving(true);
    setFormError(null);
    try {
      const saved = product
        ? await updateProduct(product.id, product.revision, payload as PatchProductRequest)
        : await createProduct(payload as CreateProductRequest);
      onSaved(saved);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "No se pudo guardar el producto.");
    } finally {
      setSaving(false);
    }
  }

  if (mode !== "create" && !product) {
    return (
      <Modal open={open} onClose={onClose} title="Producto">
        <p className="product-editor__loading">Cargando producto…</p>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title={
        mode === "create" ? "Nuevo producto" : mode === "edit" ? "Editar producto" : "Ver producto"
      }
      className="product-editor-modal"
      footer={
        readOnly ? (
          <Button variant="secondary" onClick={onClose}>
            Cerrar
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" form="product-editor-form" disabled={saving}>
              {saving ? "Guardando…" : "Guardar producto"}
            </Button>
          </>
        )
      }
    >
      <form id="product-editor-form" className="product-editor" onSubmit={save}>
        {formError ? (
          <p className="product-editor__error" role="alert">
            {formError}
          </p>
        ) : null}

        <section className="product-editor__section" aria-labelledby="product-general-title">
          <div className="product-editor__section-head">
            <div>
              <h3 id="product-general-title">Información general</h3>
              <p>Identidad, categoría, precio base y tiempos del producto.</p>
            </div>
          </div>
          <fieldset disabled={readOnly}>
            <div className="product-editor__grid product-editor__grid--two">
              <Input
                label="Nombre"
                value={form.name}
                onChange={(event) => updateForm("name", event.target.value)}
                required
              />
              <Select
                label="Categoría"
                value={form.category_id}
                onChange={(event) => updateForm("category_id", event.target.value)}
                required
              >
                <option value="">Selecciona una categoría</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </Select>
              <Input
                label="Slug"
                value={form.slug}
                hint="Si queda vacío se deriva del nombre."
                onChange={(event) => updateForm("slug", event.target.value)}
              />
              <Input
                label="Precio base (USD)"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={form.base_price}
                hint="0.00 se muestra como Gratis."
                onChange={(event) => updateForm("base_price", event.target.value)}
                required
              />
            </div>
            <Textarea
              label="Descripción"
              value={form.description}
              rows={3}
              onChange={(event) => updateForm("description", event.target.value)}
            />
            <div className="product-editor__grid product-editor__grid--four">
              <Input
                label="Entrega mínima (días)"
                type="number"
                min="0"
                step="1"
                value={form.lead_time_min_days}
                onChange={(event) => updateForm("lead_time_min_days", event.target.value)}
              />
              <Input
                label="Entrega máxima (días)"
                type="number"
                min="0"
                step="1"
                value={form.lead_time_max_days}
                onChange={(event) => updateForm("lead_time_max_days", event.target.value)}
              />
              <Select
                label="Base de días"
                value={form.lead_time_basis}
                onChange={(event) =>
                  updateForm("lead_time_basis", event.target.value as ProductLeadTimeBasis)
                }
              >
                <option value="unspecified">Sin especificar</option>
                <option value="calendar_days">Días calendario</option>
                <option value="business_days">Días hábiles</option>
              </Select>
              <Input
                label="Nota de entrega"
                value={form.lead_time_note}
                onChange={(event) => updateForm("lead_time_note", event.target.value)}
              />
            </div>
          </fieldset>
        </section>

        <ProductMediaSection productId={product?.id ?? null} readOnly={readOnly} />

        <section className="product-editor__section" aria-labelledby="product-variants-title">
          <div className="product-editor__section-head">
            <div>
              <h3 id="product-variants-title">Variantes</h3>
              <p>Orden, nombre, precio y especificaciones de cada opción.</p>
            </div>
            {!readOnly ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => updateForm("variants", [...form.variants, { ...EMPTY_VARIANT }])}
              >
                <Plus size={14} aria-hidden="true" />
                Añadir variante
              </Button>
            ) : null}
          </div>
          <fieldset disabled={readOnly}>
            {form.variants.length === 0 ? (
              <p className="product-editor__empty">Sin variantes. Se usará el precio base.</p>
            ) : (
              <div className="product-editor__repeat-list">
                {form.variants.map((variant, index) => (
                  <div
                    className="product-editor__repeat-card"
                    key={String(variant.id ?? "new") + "-" + index}
                  >
                    <div className="product-editor__repeat-head">
                      <strong>Variante {index + 1}</strong>
                      <div className="product-editor__inline-actions">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => moveVariant(index, -1)}
                          disabled={index === 0}
                          aria-label="Subir variante"
                        >
                          <ArrowUp size={14} aria-hidden="true" />
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => moveVariant(index, 1)}
                          disabled={index === form.variants.length - 1}
                          aria-label="Bajar variante"
                        >
                          <ArrowDown size={14} aria-hidden="true" />
                        </Button>
                        {!readOnly ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                              updateForm(
                                "variants",
                                form.variants.filter((_, itemIndex) => itemIndex !== index),
                              )
                            }
                            aria-label="Eliminar variante"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </Button>
                        ) : null}
                      </div>
                    </div>
                    <div className="product-editor__grid product-editor__grid--four">
                      <Input
                        label="Nombre"
                        value={variant.name}
                        onChange={(event) => updateVariant(index, { name: event.target.value })}
                        required
                      />
                      <Input
                        label="Precio (USD)"
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={variant.price}
                        onChange={(event) => updateVariant(index, { price: event.target.value })}
                        required
                      />
                      <Input
                        label="Medidas"
                        value={variant.measurements_text ?? ""}
                        onChange={(event) =>
                          updateVariant(index, { measurements_text: event.target.value })
                        }
                      />
                      <Input
                        label="Grosor acrílico (mm)"
                        type="number"
                        min="0"
                        step="1"
                        value={variant.acrylic_thickness_mm ?? ""}
                        onChange={(event) =>
                          updateVariant(index, {
                            acrylic_thickness_mm:
                              event.target.value === "" ? null : Number(event.target.value),
                          })
                        }
                      />
                      <Input
                        label="Color acrílico"
                        value={variant.acrylic_color ?? ""}
                        onChange={(event) =>
                          updateVariant(index, { acrylic_color: event.target.value })
                        }
                      />
                      <Switch
                        label="Variante activa"
                        checked={variant.is_active ?? true}
                        onCheckedChange={(checked) => updateVariant(index, { is_active: checked })}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </fieldset>
        </section>

        <section className="product-editor__section" aria-labelledby="product-keywords-title">
          <div className="product-editor__section-head">
            <div>
              <h3 id="product-keywords-title">Palabras clave</h3>
              <p>Una por línea o separadas por coma. Se normalizan para búsqueda.</p>
            </div>
          </div>
          <fieldset disabled={readOnly}>
            <Textarea
              label="Keywords"
              rows={3}
              value={form.keywords}
              onChange={(event) => updateForm("keywords", event.target.value)}
            />
          </fieldset>
        </section>

        <section className="product-editor__section" aria-labelledby="product-discounts-title">
          <div className="product-editor__section-head">
            <div>
              <h3 id="product-discounts-title">Ofertas por cantidad</h3>
              <p>
                Descuento fijo por unidad; se aplica el tramo activo de mayor cantidad alcanzada.
              </p>
            </div>
            {!readOnly ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  updateForm("quantity_discounts", [
                    ...form.quantity_discounts,
                    { ...EMPTY_DISCOUNT },
                  ])
                }
              >
                <Plus size={14} aria-hidden="true" />
                Añadir oferta
              </Button>
            ) : null}
          </div>
          <fieldset disabled={readOnly}>
            {form.quantity_discounts.length === 0 ? (
              <p className="product-editor__empty">Sin ofertas por cantidad.</p>
            ) : (
              <div className="product-editor__repeat-list">
                {form.quantity_discounts.map((discount, index) => (
                  <div
                    className="product-editor__repeat-card product-editor__repeat-card--compact"
                    key={String(discount.id ?? "new") + "-" + index}
                  >
                    <div className="product-editor__grid product-editor__grid--four">
                      <Input
                        label="Cantidad mínima"
                        type="number"
                        min="1"
                        step="1"
                        value={discount.minimum_quantity}
                        onChange={(event) =>
                          updateDiscount(index, { minimum_quantity: Number(event.target.value) })
                        }
                      />
                      <Input
                        label="Descuento por unidad (USD)"
                        type="number"
                        min="0"
                        step="0.01"
                        inputMode="decimal"
                        value={discount.amount_off}
                        onChange={(event) =>
                          updateDiscount(index, { amount_off: event.target.value })
                        }
                      />
                      <Switch
                        label="Oferta activa"
                        checked={discount.is_active ?? true}
                        onCheckedChange={(checked) => updateDiscount(index, { is_active: checked })}
                      />
                      {!readOnly ? (
                        <div className="product-editor__discount-actions">
                          <Button
                            size="sm"
                            variant="secondary"
                            className="product-editor__remove-control"
                            onClick={() =>
                              updateForm(
                                "quantity_discounts",
                                form.quantity_discounts.filter(
                                  (_, itemIndex) => itemIndex !== index,
                                ),
                              )
                            }
                            aria-label="Eliminar oferta"
                            title="Eliminar oferta"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            <span>Eliminar</span>
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </fieldset>
        </section>

        <section className="product-editor__section" aria-labelledby="product-publication-title">
          <div className="product-editor__section-head">
            <div>
              <h3 id="product-publication-title">Publicación y disponibilidad</h3>
              <p>Activo y visible en web son estados independientes.</p>
            </div>
          </div>
          <fieldset disabled={readOnly} className="product-editor__publication">
            <Switch
              label="Producto activo"
              checked={form.is_active}
              onCheckedChange={(checked) => updateForm("is_active", checked)}
            />
            <Switch
              label="Mostrar en página web"
              checked={form.is_web_visible}
              onCheckedChange={(checked) => updateForm("is_web_visible", checked)}
            />
            <Input
              label="Disponibilidad pública"
              type="number"
              min="0"
              step="1"
              value={form.web_available_quantity}
              hint="Vacío o 0 = Por encargo."
              onChange={(event) => updateForm("web_available_quantity", event.target.value)}
            />
          </fieldset>
        </section>

        {product ? (
          <section className="product-editor__meta" aria-label="Metadatos del producto">
            <span>ID: {product.id}</span>
            <span>Revisión: {product.revision}</span>
            {product.legacy_id !== null ? <span>Legacy: {product.legacy_id}</span> : null}
            <span>Actualizado: {product.updated_at}</span>
          </section>
        ) : null}
      </form>
    </Modal>
  );
}
