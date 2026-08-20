import { useCallback, useEffect, useState } from "react";

import type { Category, Product, ProductListQuery, ProductSummary } from "@publiex/api-contract";
import { Badge, Button, SearchInput, Switch, Tabs } from "@publiex/ui";
import { Boxes, Eye, Pencil, Plus, RefreshCw } from "lucide-react";

import { CategoriesPanel } from "./CategoriesPanel";
import { listCategories } from "./categories-api";
import { ProductEditor } from "./ProductEditor";
import { getProduct, listProducts, updateProduct } from "./products-api";
import { MoneyText } from "../../app/currency";
import "./products.css";

type ProductFilter = "todos" | "web" | "interno" | "encargo";
type CatalogSection = "products" | "categories";
type LoadState = "loading" | "ready" | "error";
type ProductEditorMode = "create" | "edit" | "view";

const CATALOG_SECTIONS = [
  { id: "products", label: "Productos" },
  { id: "categories", label: "Categorías" },
] as const;

const FILTERS = [
  { id: "todos", label: "Todos" },
  { id: "web", label: "En web" },
  { id: "interno", label: "Solo interno" },
  { id: "encargo", label: "Por encargo" },
] as const;

function summaryFromProduct(product: Product): ProductSummary {
  return {
    id: product.id,
    legacy_id: product.legacy_id,
    category_id: product.category_id,
    category_name: product.category_name,
    name: product.name,
    slug: product.slug,
    base_price_minor_usd: product.base_price_minor_usd,
    is_active: product.is_active,
    is_web_visible: product.is_web_visible,
    web_available_quantity: product.web_available_quantity,
    variant_count: product.variant_count,
    keyword_count: product.keyword_count,
    quantity_discount_count: product.quantity_discount_count,
    revision: product.revision,
    created_at: product.created_at,
    updated_at: product.updated_at,
  };
}

function availabilityLabel(product: ProductSummary): string {
  return product.web_available_quantity && product.web_available_quantity > 0
    ? String(product.web_available_quantity) + " disponibles"
    : "Por encargo";
}

function visibilityForFilter(filter: ProductFilter): ProductListQuery["visibility"] {
  if (filter === "web") return "web";
  if (filter === "interno") return "internal";
  return "all";
}

export function ProductsPage() {
  const [section, setSection] = useState<CatalogSection>("products");
  const [filter, setFilter] = useState<ProductFilter>("todos");
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [webTotal, setWebTotal] = useState(0);
  const [status, setStatus] = useState<LoadState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorMode, setEditorMode] = useState<ProductEditorMode>("create");
  const [editorProduct, setEditorProduct] = useState<Product | null>(null);

  const loadProducts = useCallback(async () => {
    setStatus("loading");
    setError(null);
    const query: ProductListQuery = {
      q: search.trim() || undefined,
      visibility: visibilityForFilter(filter),
      availability: filter === "encargo" ? "encargo" : "all",
      limit: 100,
      offset: 0,
    };
    try {
      const [result, webResult] = await Promise.all([
        listProducts(query),
        listProducts({ ...query, visibility: "web", availability: "all" }),
      ]);
      setProducts(result.products);
      setTotal(result.total);
      setWebTotal(webResult.total);
      setStatus("ready");
    } catch (loadError) {
      setStatus("error");
      setError(
        loadError instanceof Error ? loadError.message : "No se pudieron cargar los productos.",
      );
    }
  }, [filter, search]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    void listCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  async function openEditor(summary: ProductSummary | null, mode: ProductEditorMode) {
    setEditorMode(mode);
    setEditorOpen(true);
    setEditorProduct(null);
    if (!summary) return;
    try {
      setEditorProduct(await getProduct(summary.id));
    } catch (loadError) {
      setEditorOpen(false);
      setError(loadError instanceof Error ? loadError.message : "No se pudo cargar el producto.");
    }
  }

  function closeEditor() {
    setEditorOpen(false);
    setEditorProduct(null);
  }

  async function handleSaved() {
    closeEditor();
    await loadProducts();
  }

  async function toggleProduct(product: ProductSummary, field: "is_active" | "is_web_visible") {
    setError(null);
    try {
      const updated = await updateProduct(product.id, product.revision, {
        [field]: !product[field],
      });
      const summary = summaryFromProduct(updated);
      setProducts((current) => current.map((item) => (item.id === summary.id ? summary : item)));
      if (field === "is_web_visible") {
        setWebTotal((current) => current + (summary.is_web_visible ? 1 : -1));
      }
    } catch (toggleError) {
      setError(
        toggleError instanceof Error ? toggleError.message : "No se pudo actualizar el producto.",
      );
      await loadProducts();
    }
  }

  return (
    <div className="page">
      <Tabs
        tabs={CATALOG_SECTIONS}
        value={section}
        onChange={(id) => setSection(id as CatalogSection)}
        aria-label="Sección de catálogo"
      />

      {section === "categories" ? (
        <CategoriesPanel />
      ) : (
        <>
          <header className="page__header">
            <div className="page__heading">
              <h1>Productos</h1>
              <p>
                {total} productos · {webTotal} visibles en web
              </p>
            </div>
            <div className="page__actions">
              <Button onClick={() => void openEditor(null, "create")}>
                <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
                Nuevo producto
              </Button>
            </div>
          </header>

          <div className="products-toolbar">
            <SearchInput
              value={search}
              placeholder="Buscar por producto, slug o categoría…"
              aria-label="Buscar productos"
              onChange={(event) => setSearch(event.target.value)}
              onClear={() => setSearch("")}
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void loadProducts()}
              disabled={status === "loading"}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Actualizar
            </Button>
          </div>

          <Tabs
            tabs={FILTERS}
            value={filter}
            onChange={(id) => setFilter(id as ProductFilter)}
            aria-label="Filtrar productos"
          />

          {error ? (
            <div className="products-message products-message--error" role="alert">
              <span>{error}</span>
              <Button size="sm" variant="secondary" onClick={() => void loadProducts()}>
                Reintentar
              </Button>
            </div>
          ) : null}

          {status === "loading" ? (
            <section className="page__panel products-message" role="status">
              Cargando productos…
            </section>
          ) : status === "ready" && products.length === 0 ? (
            <section className="page__panel products-message" role="status">
              No hay productos que coincidan con el filtro. Crea el primero o cambia la búsqueda.
            </section>
          ) : (
            <div className="product-grid" aria-live="polite">
              {products.map((product) => (
                <article
                  key={product.id}
                  className={"product-card " + (product.is_active ? "" : "product-card--inactive")}
                >
                  <div className="product-card__media" aria-hidden="true">
                    <Boxes size={28} strokeWidth={1.6} />
                    <span>Imagen pendiente</span>
                  </div>
                  <div className="product-card__body">
                    <div className="product-card__badges">
                      <Badge tone={product.is_web_visible ? "success" : "neutral"}>
                        {product.is_web_visible ? "En web" : "Solo interno"}
                      </Badge>
                      <Badge tone={availabilityLabel(product) === "Por encargo" ? "info" : "brand"}>
                        {availabilityLabel(product)}
                      </Badge>
                      {!product.is_active ? <Badge tone="warning">Inactivo</Badge> : null}
                    </div>
                    <h2>{product.name}</h2>
                    <p>{product.category_name}</p>
                    <div className="product-card__switches">
                      <Switch
                        label="Mostrar en web"
                        checked={product.is_web_visible}
                        onCheckedChange={() => void toggleProduct(product, "is_web_visible")}
                      />
                      <Switch
                        label="Producto activo"
                        checked={product.is_active}
                        onCheckedChange={() => void toggleProduct(product, "is_active")}
                      />
                    </div>
                    <div className="product-card__footer">
                      <strong
                        className={product.base_price_minor_usd === 0 ? "product-card__free" : ""}
                      >
                        <MoneyText value={product.base_price_minor_usd / 100} variant="price" />
                      </strong>
                      <span>
                        {product.variant_count === 0
                          ? "Precio base"
                          : String(product.variant_count) +
                            " " +
                            (product.variant_count === 1 ? "variante" : "variantes")}
                      </span>
                    </div>
                    <div className="product-card__actions">
                      <Button
                        size="sm"
                        variant="secondary"
                        className="product-card__button"
                        onClick={() => void openEditor(product, "edit")}
                      >
                        <Pencil size={14} aria-hidden="true" />
                        Editar
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="product-card__button"
                        onClick={() => void openEditor(product, "view")}
                      >
                        <Eye size={14} aria-hidden="true" />
                        Ver
                      </Button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      <ProductEditor
        open={editorOpen}
        mode={editorMode}
        product={editorProduct}
        categories={categories}
        onClose={closeEditor}
        onSaved={() => void handleSaved()}
      />
    </div>
  );
}
