/* The pure mapping helpers are exported for focused tests alongside this component. */
/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";

import type {
  Category,
  CreateProductRequest,
  PatchProductRequest,
  Product,
  ProductKeywordSuggestion,
  ProductSummary,
  ProductVariantInput,
  QuantityDiscountInput,
} from "@publiex/api-contract";
import {
  isMillimeters,
  normalizeProductKeyword,
  PRODUCT_STRING_LIMITS,
} from "@publiex/api-contract";
import { Badge, Button, Input, Modal, Select, Switch, Textarea } from "@publiex/ui";
import { Plus, Trash2 } from "lucide-react";

import { listCategories } from "./categories-api";
import {
  createProduct,
  getProduct,
  listProductKeywordSuggestions,
  ProductUpdateError,
  updateProduct,
} from "./products-api";
import { ProductMediaManager } from "./ProductMediaManager";
import { uploadProductMedia } from "./product-media-api";
import "./product-editor.css";

export type ProductEditorMode = "create" | "edit" | "detail";

export interface ProductEditorProps {
  readonly open: boolean;
  readonly mode: ProductEditorMode;
  readonly product?: ProductSummary | Product | null;
  readonly onClose: () => void;
  readonly onSaved: (product: Product) => void;
}

interface VariantDraft {
  name: string;
  price: string;
  measurements: string;
  thickness: string;
  color: string;
  is_active: boolean;
}

interface DiscountDraft {
  minimum_quantity: string;
  amount_off: string;
  is_active: boolean;
}

interface ProductFormState {
  name: string;
  slug: string;
  category_id: string;
  description: string;
  keywords: string[];
  base_price: string;
  lead_time_min_days: string;
  lead_time_max_days: string;
  lead_time_basis: Product["lead_time_basis"];
  lead_time_note: string;
  is_active: boolean;
  is_web_visible: boolean;
  web_available_quantity: string;
  variants: VariantDraft[];
  quantity_discounts: DiscountDraft[];
}

const EMPTY_FORM: ProductFormState = {
  name: "",
  slug: "",
  category_id: "",
  description: "",
  keywords: [],
  base_price: "0.00",
  lead_time_min_days: "",
  lead_time_max_days: "",
  lead_time_basis: "unspecified",
  lead_time_note: "",
  is_active: true,
  is_web_visible: false,
  web_available_quantity: "",
  variants: [],
  quantity_discounts: [],
};

function minorToInput(value: number): string {
  return (value / 100).toFixed(2);
}

export function productToForm(product: Product): ProductFormState {
  return {
    name: product.name,
    slug: product.slug,
    category_id: product.category_id,
    description: product.description ?? "",
    keywords: product.keywords.map((keyword) => keyword.value),
    base_price: minorToInput(product.base_price_minor_usd),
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
      name: variant.name,
      price: minorToInput(variant.price_minor_usd),
      measurements: variant.measurements_text ?? "",
      thickness: variant.acrylic_thickness_mm === null ? "" : String(variant.acrylic_thickness_mm),
      color: variant.acrylic_color ?? "",
      is_active: variant.is_active,
    })),
    quantity_discounts: product.quantity_discounts.map((discount) => ({
      minimum_quantity: String(discount.minimum_quantity),
      amount_off: minorToInput(discount.amount_off_minor_usd),
      is_active: discount.is_active,
    })),
  };
}

/** Accepts comma-separated or line-separated input while retaining each value's casing/accents. */
export function parseProductKeywords(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map((keyword) => keyword.trim())
    .filter((keyword) => keyword.length > 0);
}

function parseMinor(value: string, label: string): { value?: number; error?: string } {
  const normalized = value.trim().replace(",", ".");
  if (!normalized) return { error: `${label} es obligatorio.` };
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) {
    return { error: `${label} debe ser un importe válido con hasta dos decimales.` };
  }
  const amount = Number(normalized);
  const minor = Math.round(amount * 100);
  if (!Number.isSafeInteger(minor)) return { error: `${label} es demasiado grande.` };
  return { value: minor };
}

function parseNonNegativeInteger(
  value: string,
  label: string,
): { value?: number | null; error?: string } {
  const trimmed = value.trim();
  if (!trimmed) return { value: null };
  if (!/^\d+$/.test(trimmed)) return { error: `${label} debe ser un número entero no negativo.` };
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed)) return { error: `${label} es demasiado grande.` };
  return { value: parsed };
}

function parseMillimeters(value: string, label: string): { value?: number | null; error?: string } {
  const trimmed = value.trim().replace(",", ".");
  if (!trimmed) return { value: null };
  if (!/^\d+(?:\.\d+)?$/.test(trimmed)) {
    return { error: `${label} debe ser un número válido.` };
  }
  const decimals = trimmed.split(".")[1]?.length ?? 0;
  if (decimals > 3) return { error: `${label} debe tener hasta tres decimales.` };
  const parsed = Number(trimmed);
  if (!isMillimeters(parsed)) return { error: `${label} es demasiado grande.` };
  return { value: parsed };
}

function toVariantInputs(variants: VariantDraft[]): ProductVariantInput[] {
  return variants.map((variant, index) => ({
    sort_order: index + 1,
    name: variant.name.trim(),
    price_minor_usd: parseMinor(variant.price, "El precio de la variante").value ?? 0,
    measurements_text: variant.measurements.trim() || null,
    acrylic_thickness_mm: parseMillimeters(variant.thickness, "El grosor").value ?? null,
    acrylic_color: variant.color.trim() || null,
    is_active: variant.is_active,
  }));
}

function toDiscountInputs(discounts: DiscountDraft[]): QuantityDiscountInput[] {
  return discounts.map((discount, index) => ({
    sort_order: index + 1,
    minimum_quantity: Number(discount.minimum_quantity),
    amount_off_minor_usd: parseMinor(discount.amount_off, "El descuento").value ?? 0,
    is_active: discount.is_active,
  }));
}

export function buildProductRequest(
  form: ProductFormState,
  mode: "create" | "edit",
  product?: Product,
): { input: CreateProductRequest | PatchProductRequest } | { error: string } {
  const name = form.name.trim();
  if (!name) return { error: "El nombre es obligatorio." };
  if (!form.category_id) return { error: "Selecciona una categoría." };
  if (mode === "edit" && !form.slug.trim()) return { error: "El slug no puede quedar vacío." };

  const basePrice = parseMinor(form.base_price, "El precio base");
  if (basePrice.error || basePrice.value === undefined) return { error: basePrice.error! };

  const minDays = parseNonNegativeInteger(form.lead_time_min_days, "La entrega mínima");
  const maxDays = parseNonNegativeInteger(form.lead_time_max_days, "La entrega máxima");
  if (minDays.error) return { error: minDays.error };
  if (maxDays.error) return { error: maxDays.error };
  if (
    typeof minDays.value === "number" &&
    typeof maxDays.value === "number" &&
    minDays.value > maxDays.value
  ) {
    return { error: "La entrega mínima no puede superar la máxima." };
  }

  const available = parseNonNegativeInteger(form.web_available_quantity, "La disponibilidad");
  if (available.error) return { error: available.error };

  for (const [index, variant] of form.variants.entries()) {
    if (!variant.name.trim()) return { error: `La variante ${index + 1} necesita un nombre.` };
    const price = parseMinor(variant.price, `El precio de la variante ${index + 1}`);
    if (price.error) return { error: price.error };
    const thickness = parseMillimeters(variant.thickness, `El grosor de la variante ${index + 1}`);
    if (thickness.error) return { error: thickness.error };
  }

  for (const [index, discount] of form.quantity_discounts.entries()) {
    const minimum = parseNonNegativeInteger(
      discount.minimum_quantity,
      `La cantidad mínima de la oferta ${index + 1}`,
    );
    if (minimum.error || typeof minimum.value !== "number" || minimum.value < 1) {
      return { error: `La cantidad mínima de la oferta ${index + 1} debe ser mayor que cero.` };
    }
    const amount = parseMinor(discount.amount_off, `El descuento de la oferta ${index + 1}`);
    if (amount.error) return { error: amount.error };
  }

  const normalizedKeywords = new Set<string>();
  for (const [index, keyword] of form.keywords.entries()) {
    const value = keyword.trim();
    if (!value) return { error: `La palabra clave ${index + 1} no puede estar vacía.` };
    if (value.length > PRODUCT_STRING_LIMITS.keyword) {
      return {
        error: `La palabra clave ${index + 1} no puede superar ${PRODUCT_STRING_LIMITS.keyword} caracteres.`,
      };
    }
    const normalized = normalizeProductKeyword(value);
    if (!normalized) return { error: `La palabra clave ${index + 1} no es válida.` };
    if (normalizedKeywords.has(normalized)) {
      return { error: `La palabra clave ${index + 1} está duplicada.` };
    }
    normalizedKeywords.add(normalized);
  }

  const minimumQuantities = new Set<number>();
  for (const [index, discount] of form.quantity_discounts.entries()) {
    const minimum = Number(discount.minimum_quantity);
    if (minimumQuantities.has(minimum)) {
      return {
        error: `La cantidad mínima de la oferta ${index + 1} está duplicada. Usa una cantidad diferente.`,
      };
    }
    minimumQuantities.add(minimum);
  }

  const common = {
    name,
    category_id: form.category_id,
    description: form.description.trim() || null,
    keywords: form.keywords.map((keyword) => keyword.trim()),
    base_price_minor_usd: basePrice.value,
    lead_time_min_days: minDays.value,
    lead_time_max_days: maxDays.value,
    lead_time_basis: form.lead_time_basis,
    lead_time_note: form.lead_time_note.trim() || null,
    is_active: form.is_active,
    is_web_visible: form.is_web_visible,
    web_available_quantity: available.value,
    variants: toVariantInputs(form.variants),
    quantity_discounts: toDiscountInputs(form.quantity_discounts),
  };

  if (mode === "create") {
    return {
      input: {
        ...common,
        ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
      },
    };
  }

  if (!product) return { error: "No se encontró el producto para editar." };
  return {
    input: {
      ...common,
      slug: form.slug.trim(),
    },
  };
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

function editorTitle(mode: ProductEditorMode): string {
  if (mode === "create") return "Nuevo producto";
  if (mode === "edit") return "Editar producto";
  return "Detalle del producto";
}

export function ProductEditor({ open, mode, product, onClose, onSaved }: ProductEditorProps) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [loadedProduct, setLoadedProduct] = useState<Product | null>(null);
  const [savedProduct, setSavedProduct] = useState<Product | null>(null);
  const [pendingFiles, setPendingFiles] = useState<readonly File[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keywordInput, setKeywordInput] = useState("");
  const [keywordSuggestions, setKeywordSuggestions] = useState<ProductKeywordSuggestion[]>([]);
  const [keywordLoading, setKeywordLoading] = useState(false);
  const keywordRequestSequence = useRef(0);

  const readOnly = mode === "detail";
  const saveMode: "create" | "edit" = mode === "create" && !savedProduct ? "create" : "edit";
  const effectiveProduct =
    loadedProduct ?? savedProduct ?? (product && "variants" in product ? product : null);
  const selectedCategory = useMemo(
    () => categories.find((category) => category.id === form.category_id),
    [categories, form.category_id],
  );

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(null);
    setStatus("loading");
    setLoadedProduct(null);
    setSavedProduct(null);
    setPendingFiles([]);

    void Promise.all([
      listCategories(),
      mode === "create"
        ? Promise.resolve<Product | null>(null)
        : product && "variants" in product
          ? Promise.resolve<Product>(product)
          : product
            ? getProduct(product.id)
            : Promise.reject(new Error("No se encontró el producto.")),
    ])
      .then(([loadedCategories, loaded]) => {
        if (cancelled) return;
        setCategories(loadedCategories);
        setLoadedProduct(loaded);
        setForm(loaded ? productToForm(loaded) : EMPTY_FORM);
        setKeywordInput("");
        setKeywordSuggestions([]);
        setStatus("ready");
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setStatus("error");
        setError(errorMessage(loadError, "No se pudo cargar el editor."));
      });

    return () => {
      cancelled = true;
    };
  }, [mode, open, product]);

  function update<K extends keyof ProductFormState>(field: K, value: ProductFormState[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  useEffect(() => {
    const query = keywordInput.trim();
    const requestSequence = ++keywordRequestSequence.current;
    if (readOnly || status !== "ready" || query.length < 2) {
      setKeywordSuggestions([]);
      setKeywordLoading(false);
      return;
    }
    setKeywordLoading(true);
    void listProductKeywordSuggestions(query, 8)
      .then((suggestions) => {
        if (requestSequence !== keywordRequestSequence.current) return;
        setKeywordSuggestions(suggestions);
      })
      .catch(() => {
        if (requestSequence !== keywordRequestSequence.current) return;
        setKeywordSuggestions([]);
      })
      .finally(() => {
        if (requestSequence === keywordRequestSequence.current) setKeywordLoading(false);
      });
  }, [keywordInput, readOnly, status]);

  function commitKeywords(value: string) {
    const additions = parseProductKeywords(value);
    if (additions.length === 0) return;
    setForm((current) => {
      const normalized = new Set(
        current.keywords.map((keyword) => normalizeProductKeyword(keyword)),
      );
      const next = [...current.keywords];
      for (const addition of additions) {
        const trimmed = addition.trim();
        const canonical = normalizeProductKeyword(trimmed);
        if (trimmed && canonical && !normalized.has(canonical)) {
          normalized.add(canonical);
          next.push(trimmed);
        }
      }
      return { ...current, keywords: next };
    });
    setKeywordInput("");
    setKeywordSuggestions([]);
  }

  function removeKeyword(index: number) {
    setForm((current) => ({
      ...current,
      keywords: current.keywords.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  function close() {
    if (!saving) onClose();
  }

  async function reloadProduct(): Promise<boolean> {
    if (!effectiveProduct) return false;
    setStatus("loading");
    setError(null);
    try {
      const freshProduct = await getProduct(effectiveProduct.id);
      setLoadedProduct(freshProduct);
      setForm(productToForm(freshProduct));
      setStatus("ready");
      setError(
        "El producto cambió en otra sesión. Se recargaron los datos más recientes; revisa y guarda de nuevo.",
      );
      return true;
    } catch (reloadError: unknown) {
      setStatus("error");
      setError(errorMessage(reloadError, "No se pudo recargar el producto."));
      return false;
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnly || saving) return;
    const result = buildProductRequest(form, saveMode, effectiveProduct ?? undefined);
    if ("error" in result) {
      setError(result.error);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const saved =
        saveMode === "create"
          ? await createProduct(result.input as CreateProductRequest)
          : await updateProduct(
              effectiveProduct!.id,
              effectiveProduct!.revision,
              result.input as PatchProductRequest,
            );
      if (saveMode === "create") {
        setSavedProduct(saved);
        setLoadedProduct(saved);
        setForm(productToForm(saved));
        setStatus("ready");
      } else {
        setLoadedProduct(saved);
      }

      const filesToUpload = [...pendingFiles];
      for (const file of filesToUpload) {
        try {
          await uploadProductMedia(saved.id, file);
          setPendingFiles((current) => current.filter((candidate) => candidate !== file));
        } catch (uploadError: unknown) {
          setError(
            `Producto guardado, pero no se pudo subir “${file.name}”. ${errorMessage(
              uploadError,
              "Puedes reintentar la carga desde esta misma pantalla.",
            )}`,
          );
          return;
        }
      }

      onSaved(saved);
      onClose();
    } catch (saveError: unknown) {
      if (saveError instanceof ProductUpdateError && saveError.code === "REVISION_CONFLICT") {
        await reloadProduct();
      } else {
        setError(errorMessage(saveError, "No se pudo guardar el producto."));
      }
    } finally {
      setSaving(false);
    }
  }

  function addVariant() {
    setForm((current) => ({
      ...current,
      variants: [
        ...current.variants,
        { name: "", price: "0.00", measurements: "", thickness: "", color: "", is_active: true },
      ],
    }));
  }

  function updateVariant(index: number, patch: Partial<VariantDraft>) {
    setForm((current) => ({
      ...current,
      variants: current.variants.map((variant, itemIndex) =>
        itemIndex === index ? { ...variant, ...patch } : variant,
      ),
    }));
  }

  function removeVariant(index: number) {
    setForm((current) => ({
      ...current,
      variants: current.variants.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  function addDiscount() {
    setForm((current) => ({
      ...current,
      quantity_discounts: [
        ...current.quantity_discounts,
        { minimum_quantity: "1", amount_off: "0.00", is_active: true },
      ],
    }));
  }

  function updateDiscount(index: number, patch: Partial<DiscountDraft>) {
    setForm((current) => ({
      ...current,
      quantity_discounts: current.quantity_discounts.map((discount, itemIndex) =>
        itemIndex === index ? { ...discount, ...patch } : discount,
      ),
    }));
  }

  function removeDiscount(index: number) {
    setForm((current) => ({
      ...current,
      quantity_discounts: current.quantity_discounts.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  return (
    <Modal
      open={open}
      onClose={close}
      title={editorTitle(mode)}
      className="product-editor-modal"
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={saving}>
            {readOnly ? "Cerrar" : "Cancelar"}
          </Button>
          {!readOnly ? (
            <Button
              type="submit"
              form="product-editor-form"
              disabled={saving || status !== "ready"}
            >
              {saving ? "Guardando…" : "Guardar producto"}
            </Button>
          ) : null}
        </>
      }
    >
      {status === "loading" ? (
        <p className="product-editor__message" role="status">
          Cargando producto…
        </p>
      ) : status === "error" ? (
        <p className="product-editor__message product-editor__message--error" role="alert">
          {error ?? "No se pudo cargar el editor."}
        </p>
      ) : (
        <form id="product-editor-form" className="product-editor" onSubmit={save}>
          <section className="product-editor__section" aria-labelledby="product-general-title">
            <div className="product-editor__section-head">
              <div>
                <h3 id="product-general-title">Información general</h3>
                <p>Identidad, categoría, precio base y tiempos del producto.</p>
              </div>
              {effectiveProduct ? (
                <Badge tone={effectiveProduct.is_active ? "success" : "neutral"}>
                  {effectiveProduct.is_active ? "Activo" : "Inactivo"}
                </Badge>
              ) : null}
            </div>
            <div className="product-editor__grid product-editor__grid--two">
              <Input
                label="Nombre"
                value={form.name}
                onChange={(event) => update("name", event.target.value)}
                maxLength={200}
                required
                disabled={readOnly}
                autoFocus={!readOnly}
              />
              <Select
                label="Categoría"
                value={form.category_id}
                onChange={(event) => update("category_id", event.target.value)}
                disabled={readOnly}
                required
              >
                <option value="">Selecciona una categoría</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                    {category.is_active ? "" : " (inactiva)"}
                  </option>
                ))}
              </Select>
              <Input
                label="Slug"
                hint={
                  mode === "create" ? "Opcional; se deriva del nombre si queda vacío." : undefined
                }
                value={form.slug}
                onChange={(event) => update("slug", event.target.value)}
                maxLength={200}
                disabled={readOnly}
              />
              <Input
                label="Precio base (USD)"
                hint="Usa 0.00 para un servicio Gratis."
                inputMode="decimal"
                value={form.base_price}
                onChange={(event) => update("base_price", event.target.value)}
                disabled={readOnly}
                required
              />
            </div>
            <Textarea
              label="Descripción"
              value={form.description}
              onChange={(event) => update("description", event.target.value)}
              maxLength={4000}
              rows={4}
              disabled={readOnly}
            />
            <div className="product-editor__keywords">
              <div className="product-editor__keywords-head">
                <div>
                  <h4>Palabras clave</h4>
                  <p>
                    Reutiliza las etiquetas existentes o agrega una nueva para facilitar la
                    búsqueda.
                  </p>
                </div>
                {form.keywords.length > 0 ? (
                  <span className="product-editor__keywords-count">
                    {form.keywords.length} seleccionada{form.keywords.length === 1 ? "" : "s"}
                  </span>
                ) : null}
              </div>
              {form.keywords.length > 0 ? (
                <div
                  className="product-editor__keyword-chips"
                  aria-label="Palabras clave seleccionadas"
                >
                  {form.keywords.map((keyword, index) => (
                    <span
                      className="product-editor__keyword-chip"
                      key={`${normalizeProductKeyword(keyword)}-${index}`}
                    >
                      {keyword}
                      {!readOnly ? (
                        <button
                          type="button"
                          onClick={() => removeKeyword(index)}
                          aria-label={`Quitar palabra clave ${keyword}`}
                        >
                          ×
                        </button>
                      ) : null}
                    </span>
                  ))}
                </div>
              ) : null}
              {!readOnly ? (
                <div className="product-editor__keyword-picker">
                  <Input
                    label="Agregar palabra clave"
                    hint="Escribe al menos dos caracteres y presiona Enter o coma para agregarla."
                    value={keywordInput}
                    onChange={(event) => setKeywordInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === ",") {
                        event.preventDefault();
                        commitKeywords(keywordInput);
                      }
                    }}
                    maxLength={PRODUCT_STRING_LIMITS.keyword}
                    autoComplete="off"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={keywordSuggestions.length > 0}
                  />
                  {keywordLoading ? (
                    <span className="product-editor__keyword-status">Buscando…</span>
                  ) : null}
                  {keywordSuggestions.length > 0 ? (
                    <div
                      className="product-editor__keyword-suggestions"
                      role="listbox"
                      aria-label="Sugerencias de palabras clave"
                    >
                      {keywordSuggestions.map((suggestion) => (
                        <button
                          type="button"
                          role="option"
                          key={suggestion.normalized_value}
                          onClick={() => commitKeywords(suggestion.value)}
                        >
                          <span>{suggestion.value}</span>
                          <small>
                            {suggestion.usage_count} producto
                            {suggestion.usage_count === 1 ? "" : "s"}
                          </small>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
            <div className="product-editor__grid product-editor__grid--four">
              <Input
                label="Entrega mínima (días)"
                type="number"
                min={0}
                step={1}
                value={form.lead_time_min_days}
                onChange={(event) => update("lead_time_min_days", event.target.value)}
                disabled={readOnly}
              />
              <Input
                label="Entrega máxima (días)"
                type="number"
                min={0}
                step={1}
                value={form.lead_time_max_days}
                onChange={(event) => update("lead_time_max_days", event.target.value)}
                disabled={readOnly}
              />
              <Select
                label="Base de días"
                value={form.lead_time_basis}
                onChange={(event) =>
                  update("lead_time_basis", event.target.value as Product["lead_time_basis"])
                }
                disabled={readOnly}
              >
                <option value="unspecified">Sin especificar</option>
                <option value="calendar_days">Días calendario</option>
                <option value="business_days">Días hábiles</option>
              </Select>
              <Input
                label="Nota de entrega"
                value={form.lead_time_note}
                onChange={(event) => update("lead_time_note", event.target.value)}
                maxLength={500}
                disabled={readOnly}
              />
            </div>
          </section>

          <ProductMediaManager
            productId={effectiveProduct?.id ?? null}
            readOnly={readOnly}
            pendingFiles={pendingFiles}
            onPendingFilesChange={setPendingFiles}
          />

          <section className="product-editor__section" aria-labelledby="product-variants-title">
            <div className="product-editor__section-head">
              <div>
                <h3 id="product-variants-title">Variantes y medidas</h3>
                <p>El precio de una variante puede ser 0.00 y se mostrará como Gratis.</p>
              </div>
              {!readOnly ? (
                <Button size="sm" variant="secondary" onClick={addVariant}>
                  <Plus size={15} aria-hidden="true" />
                  Añadir variante
                </Button>
              ) : null}
            </div>
            {form.variants.length === 0 ? (
              <p className="product-editor__empty">Este producto usa solamente el precio base.</p>
            ) : (
              <div className="product-editor__repeat-list">
                {form.variants.map((variant, index) => (
                  <fieldset className="product-editor__repeat-card" key={`variant-${index}`}>
                    <legend>Variante {index + 1}</legend>
                    <div className="product-editor__grid product-editor__grid--two">
                      <Input
                        label="Nombre / etiqueta"
                        value={variant.name}
                        onChange={(event) => updateVariant(index, { name: event.target.value })}
                        disabled={readOnly}
                        required
                      />
                      <Input
                        label="Precio (USD)"
                        inputMode="decimal"
                        value={variant.price}
                        onChange={(event) => updateVariant(index, { price: event.target.value })}
                        disabled={readOnly}
                        required
                      />
                      <Input
                        label="Medidas"
                        hint="Texto libre; no se parsea automáticamente."
                        value={variant.measurements}
                        onChange={(event) =>
                          updateVariant(index, { measurements: event.target.value })
                        }
                        maxLength={500}
                        disabled={readOnly}
                      />
                      <Input
                        label="Grosor (mm)"
                        type="number"
                        min={0}
                        step={0.001}
                        hint="Hasta tres decimales; se conserva exacto."
                        value={variant.thickness}
                        onChange={(event) =>
                          updateVariant(index, { thickness: event.target.value })
                        }
                        disabled={readOnly}
                      />
                      <Input
                        label="Color acrílico"
                        value={variant.color}
                        onChange={(event) => updateVariant(index, { color: event.target.value })}
                        maxLength={100}
                        disabled={readOnly}
                      />
                      <Switch
                        checked={variant.is_active}
                        label={variant.is_active ? "Variante activa" : "Variante inactiva"}
                        onCheckedChange={(checked) => updateVariant(index, { is_active: checked })}
                        disabled={readOnly}
                      />
                    </div>
                    {!readOnly ? (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => removeVariant(index)}
                        aria-label={`Eliminar variante ${index + 1}`}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        Eliminar variante
                      </Button>
                    ) : null}
                  </fieldset>
                ))}
              </div>
            )}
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
                <Button size="sm" variant="secondary" onClick={addDiscount}>
                  <Plus size={15} aria-hidden="true" />
                  Añadir oferta
                </Button>
              ) : null}
            </div>
            {form.quantity_discounts.length === 0 ? (
              <p className="product-editor__empty">No hay ofertas por cantidad.</p>
            ) : (
              <div className="product-editor__repeat-list">
                {form.quantity_discounts.map((discount, index) => (
                  <fieldset
                    className="product-editor__repeat-card product-editor__repeat-card--compact"
                    key={`discount-${index}`}
                  >
                    <legend>Oferta {index + 1}</legend>
                    <div className="product-editor__grid product-editor__grid--four">
                      <Input
                        label="Cantidad mínima"
                        type="number"
                        min={1}
                        step={1}
                        value={discount.minimum_quantity}
                        onChange={(event) =>
                          updateDiscount(index, { minimum_quantity: event.target.value })
                        }
                        disabled={readOnly}
                        required
                      />
                      <Input
                        label="Descuento por unidad (USD)"
                        inputMode="decimal"
                        value={discount.amount_off}
                        onChange={(event) =>
                          updateDiscount(index, { amount_off: event.target.value })
                        }
                        disabled={readOnly}
                        required
                      />
                      <Switch
                        checked={discount.is_active}
                        label={discount.is_active ? "Oferta activa" : "Oferta inactiva"}
                        onCheckedChange={(checked) => updateDiscount(index, { is_active: checked })}
                        disabled={readOnly}
                      />
                      {!readOnly ? (
                        <Button
                          size="sm"
                          variant="danger"
                          className="product-editor__remove-button"
                          onClick={() => removeDiscount(index)}
                          aria-label={`Eliminar oferta ${index + 1}`}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                          Eliminar
                        </Button>
                      ) : null}
                    </div>
                  </fieldset>
                ))}
              </div>
            )}
          </section>

          <section className="product-editor__section" aria-labelledby="product-publish-title">
            <div className="product-editor__section-head">
              <div>
                <h3 id="product-publish-title">Publicación y disponibilidad</h3>
                <p>Activo internamente y visible en web son estados independientes.</p>
              </div>
              {selectedCategory ? <Badge tone="info">{selectedCategory.name}</Badge> : null}
            </div>
            <div className="product-editor__switches">
              <Switch
                checked={form.is_active}
                label={form.is_active ? "Producto activo" : "Producto inactivo"}
                onCheckedChange={(checked) => update("is_active", checked)}
                disabled={readOnly}
              />
              <Switch
                checked={form.is_web_visible}
                label={form.is_web_visible ? "Mostrar en página web" : "Solo interno"}
                onCheckedChange={(checked) => update("is_web_visible", checked)}
                disabled={readOnly}
              />
            </div>
            <Input
              label="Disponibilidad pública (unidades)"
              hint="Déjalo vacío para Por encargo; 0 también se comunica como Por encargo."
              type="number"
              min={0}
              step={1}
              value={form.web_available_quantity}
              onChange={(event) => update("web_available_quantity", event.target.value)}
              disabled={readOnly}
            />
          </section>

          {error ? (
            <p className="product-editor__form-error" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      )}
    </Modal>
  );
}
