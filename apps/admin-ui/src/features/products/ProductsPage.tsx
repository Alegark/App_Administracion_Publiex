import { useEffect, useState } from "react";

import type { Product, ProductSummary } from "@publiex/api-contract";
import { Badge, Button, SearchInput, Switch, Tabs, useToast } from "@publiex/ui";
import { Boxes, ImageOff, Plus } from "lucide-react";

import { CategoriesPanel } from "./CategoriesPanel";
import { MoneyText } from "../../app/currency";
import { mutationErrorMessage } from "../../app/mutation-guard";
import { availabilityLabel, toggleProductWebVisibility, toProductSummary } from "./product-publish";
import { productMediaContentUrl } from "./product-media-api";
import { getProduct, updateProduct } from "./products-api";
import { ProductEditor, type ProductEditorMode } from "./ProductEditor";
import type { ProductNavigationIntent } from "./product-navigation";
import { useProducts, PRODUCT_SEARCH_MAX_LENGTH, type ProductListFilter } from "./useProducts";
import "./products.css";

type CatalogSection = "products" | "categories";

export interface ProductsPageProps {
  readonly initialIntent?: ProductNavigationIntent | null;
  readonly initialProductId?: string | null;
  readonly onIntentConsumed?: () => void;
}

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

interface ProductCardMediaProps {
  readonly product: ProductSummary;
}

function ProductCardMedia({ product }: ProductCardMediaProps) {
  const [failed, setFailed] = useState(false);
  const cover = product.cover_media;
  const coverMediaId = cover?.media_id ?? null;

  useEffect(() => {
    // Permite volver a intentar la portada cuando el producto recibe otra imagen
    // sin desmontar la tarjeta (por ejemplo, después de editarla).
    setFailed(false);
  }, [coverMediaId]);

  return (
    <div className={`product-card__media${failed ? " product-card__media--error" : ""}`}>
      {cover && !failed ? (
        <img
          src={productMediaContentUrl(product.id, cover.media_id)}
          alt={cover.alt_text?.trim() || `Portada de ${product.name}`}
          loading="lazy"
          decoding="async"
          width={cover.width}
          height={cover.height}
          onError={() => setFailed(true)}
        />
      ) : (
        <span
          className="product-card__media-fallback"
          role="img"
          aria-label={
            failed
              ? `No se pudo mostrar la portada de ${product.name}`
              : `Producto sin imagen de portada: ${product.name}`
          }
        >
          {failed ? (
            <ImageOff size={28} strokeWidth={1.6} aria-hidden="true" />
          ) : (
            <Boxes size={28} strokeWidth={1.6} aria-hidden="true" />
          )}
        </span>
      )}
    </div>
  );
}

export function ProductsPage({
  initialIntent = null,
  initialProductId = null,
  onIntentConsumed,
}: ProductsPageProps = {}) {
  const [section, setSection] = useState<CatalogSection>("products");
  const [publishingIds, setPublishingIds] = useState<Record<string, boolean>>({});
  const [activeIds, setActiveIds] = useState<Record<string, boolean>>({});
  const [editor, setEditor] = useState<{
    mode: ProductEditorMode;
    product: ProductSummary | Product | null;
  } | null>(null);
  const { toast } = useToast();
  const {
    status,
    products,
    total,
    limit,
    offset,
    query,
    visibility,
    search,
    clearSearch,
    goToOffset,
    changeVisibility,
    retry,
    replaceProduct,
  } = useProducts();

  const pageCount = Math.max(1, Math.ceil(total / limit));
  const currentPage = Math.floor(offset / limit) + 1;

  useEffect(() => {
    if (initialIntent !== "create-product") return;
    setSection("products");
    setEditor({ mode: "create", product: null });
    onIntentConsumed?.();
  }, [initialIntent, onIntentConsumed]);

  useEffect(() => {
    if (!initialProductId) return;
    let cancelled = false;
    setSection("products");
    void getProduct(initialProductId)
      .then((product) => {
        if (!cancelled) setEditor({ mode: "edit", product });
      })
      .catch(() => {
        if (!cancelled) toast("No se pudo cargar el producto solicitado.", "warning");
      });
    return () => {
      cancelled = true;
    };
  }, [initialProductId, toast]);

  async function toggleWeb(product: ProductSummary, checked: boolean) {
    setPublishingIds((current) => ({ ...current, [product.id]: true }));
    try {
      await toggleProductWebVisibility(product, checked, {
        update: updateProduct,
        reload: () => retry(),
        replace: (updated) => replaceProduct({ ...updated, cover_media: product.cover_media }),
        notify: toast,
      });
    } finally {
      setPublishingIds((current) => {
        const next = { ...current };
        delete next[product.id];
        return next;
      });
    }
  }

  async function toggleActive(product: ProductSummary, checked: boolean) {
    setActiveIds((current) => ({ ...current, [product.id]: true }));
    try {
      const updated = await updateProduct(product.id, product.revision, { is_active: checked });
      replaceProduct({ ...toProductSummary(updated), cover_media: product.cover_media });
      toast(
        checked ? `“${product.name}” quedó activo.` : `“${product.name}” quedó inactivo.`,
        "success",
      );
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "REVISION_CONFLICT") {
        toast(`“${product.name}” cambió en el servidor. Se recargó la lista.`, "warning");
        await retry();
      } else {
        toast(
          mutationErrorMessage(error, `No se pudo actualizar el estado de “${product.name}”.`),
          "danger",
        );
      }
    } finally {
      setActiveIds((current) => {
        const next = { ...current };
        delete next[product.id];
        return next;
      });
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
              <p>{total} productos</p>
            </div>
            <div className="page__actions">
              <Button onClick={() => setEditor({ mode: "create", product: null })}>
                <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
                Nuevo producto
              </Button>
            </div>
          </header>

          <Tabs
            tabs={FILTERS}
            value={visibility}
            onChange={(id) => void changeVisibility(id as ProductListFilter)}
            aria-label="Filtrar productos"
          />

          <div className="products-search" role="search">
            <SearchInput
              placeholder="Buscar por nombre"
              value={query}
              onChange={(event) => search(event.target.value)}
              onClear={clearSearch}
              maxLength={PRODUCT_SEARCH_MAX_LENGTH}
              aria-label="Buscar productos"
            />
          </div>

          {status === "loading" ? (
            <p className="products-status" role="status">
              Cargando productos…
            </p>
          ) : status === "error" ? (
            <div className="products-status">
              <p role="status">No se pudieron cargar los productos.</p>
              <div className="products-status__retry">
                <Button variant="secondary" onClick={() => void retry()}>
                  Reintentar
                </Button>
              </div>
            </div>
          ) : products.length === 0 ? (
            <p className="products-status" role="status">
              {query.trim()
                ? `No se encontraron productos para “${query.trim()}”.`
                : visibility === "encargo"
                  ? "No hay productos por encargo."
                  : "Todavía no hay productos. Crea el primero."}
            </p>
          ) : (
            <div className="product-grid" aria-label="Productos" aria-live="polite">
              {products.map((product) => {
                const shown = product.is_web_visible;
                return (
                  <article
                    key={product.id}
                    className={`product-card${product.is_active ? "" : " product-card--inactive"}`}
                  >
                    <ProductCardMedia product={product} />
                    <div className="product-card__body">
                      <div className="product-card__badges">
                        <Badge tone={shown ? "success" : "neutral"}>
                          {shown ? "En web" : "Solo interno"}
                        </Badge>
                        <Badge
                          tone={
                            product.web_available_quantity !== null &&
                            product.web_available_quantity > 0
                              ? "brand"
                              : "info"
                          }
                        >
                          {availabilityLabel(product.web_available_quantity)}
                        </Badge>
                      </div>
                      <h2>{product.name}</h2>
                      <dl className="product-card__details">
                        <div>
                          <dt>Precio</dt>
                          <dd>
                            <strong
                              className={
                                product.base_price_minor_usd === 0
                                  ? "product-card__free"
                                  : undefined
                              }
                            >
                              <MoneyText
                                value={product.base_price_minor_usd / 100}
                                variant="price"
                              />
                            </strong>
                          </dd>
                        </div>
                        <div>
                          <dt>Variantes</dt>
                          <dd>
                            {product.variant_count === 0
                              ? "Solo base"
                              : `${product.variant_count} ${product.variant_count === 1 ? "variante" : "variantes"}`}
                          </dd>
                        </div>
                        <div>
                          <dt>Estado</dt>
                          <dd>
                            <Badge tone={product.is_active ? "success" : "neutral"}>
                              {product.is_active ? "Activo" : "Inactivo"}
                            </Badge>
                          </dd>
                        </div>
                      </dl>
                      <div className="product-card__switches">
                        <Switch
                          label="Activo"
                          aria-label={
                            product.is_active
                              ? `Desactivar “${product.name}”`
                              : `Activar “${product.name}”`
                          }
                          checked={product.is_active}
                          disabled={Boolean(activeIds[product.id])}
                          onCheckedChange={(checked) => void toggleActive(product, checked)}
                        />
                        <Switch
                          label="Web"
                          aria-label={`Mostrar “${product.name}” en la web`}
                          checked={shown}
                          disabled={Boolean(publishingIds[product.id])}
                          onCheckedChange={(checked) => void toggleWeb(product, checked)}
                        />
                      </div>
                      <div className="product-card__actions">
                        <Button
                          size="sm"
                          variant="secondary"
                          className="product-card__button"
                          onClick={() => setEditor({ mode: "edit", product })}
                        >
                          Editar
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          className="product-card__button"
                          onClick={() => setEditor({ mode: "detail", product })}
                        >
                          Ver
                        </Button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {status === "ready" && total > limit ? (
            <nav className="products-pagination" aria-label="Paginación de productos">
              <Button
                size="sm"
                variant="secondary"
                className="products-pagination__button"
                disabled={offset === 0}
                onClick={() => void goToOffset(offset - limit)}
              >
                Anterior
              </Button>
              <span>
                Página {currentPage} de {pageCount} · {total} productos
              </span>
              <Button
                size="sm"
                variant="secondary"
                className="products-pagination__button"
                disabled={offset + limit >= total}
                onClick={() => void goToOffset(offset + limit)}
              >
                Siguiente
              </Button>
            </nav>
          ) : null}
        </>
      )}
      <ProductEditor
        open={editor !== null}
        mode={editor?.mode ?? "create"}
        product={editor?.product}
        onClose={() => setEditor(null)}
        onSaved={(saved) => {
          replaceProduct(toProductSummary(saved));
          void retry();
        }}
      />
    </div>
  );
}
