import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ImageOff,
  Minus,
  MessageCircle,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import type {
  CatalogProductDetail,
  CatalogProductImage,
  CatalogProductSummary,
} from "@publiex/api-contract";

import logoUrl from "../../assets/logo-publiex.png";
import {
  getPublicCatalogProduct,
  getPublicCatalogRate,
  listPublicCatalogCategories,
  listPublicCatalogProducts,
  PublicCatalogRequestError,
} from "./public-catalog-api";
import {
  activeCatalogDiscount,
  availabilityLabel,
  buildWhatsAppMessage,
  cartItemFromProduct,
  cartLineTotal,
  cartTotal,
  formatCatalogMoney,
  formatCatalogProductPrice,
  leadTimeLabel,
  publicCatalogPath,
  publicCatalogSlug,
  type PublicCartItem,
  type PublicCatalogCurrency,
} from "./public-catalog-state";
import "./public-catalog.css";

const CART_STORAGE_KEY = "publiex.public-catalog.cart";
const CURRENCY_STORAGE_KEY = "publiex.public-catalog.currency";
const PAGE_SIZE = 24;

type AsyncStatus = "idle" | "loading" | "ready" | "error";

function readStoredCurrency(): PublicCatalogCurrency {
  if (typeof window === "undefined") return "USD";
  return window.localStorage.getItem(CURRENCY_STORAGE_KEY) === "VES" ? "VES" : "USD";
}

function readStoredCart(): PublicCartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(CART_STORAGE_KEY) ?? "null");
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((value): PublicCartItem[] => {
      if (!value || typeof value !== "object") return [];
      const candidate = value as Record<string, unknown>;
      const discounts = candidate.quantityDiscounts;
      const unitPriceMinorUsd = candidate.unitPriceMinorUsd;
      const quantity = candidate.quantity;
      if (
        typeof candidate.key !== "string" ||
        typeof candidate.productId !== "string" ||
        typeof candidate.slug !== "string" ||
        typeof candidate.productName !== "string" ||
        (candidate.variantId !== null && typeof candidate.variantId !== "string") ||
        (candidate.variantName !== null && typeof candidate.variantName !== "string") ||
        typeof unitPriceMinorUsd !== "number" ||
        !Number.isSafeInteger(unitPriceMinorUsd) ||
        unitPriceMinorUsd < 0 ||
        typeof quantity !== "number" ||
        !Number.isSafeInteger(quantity) ||
        quantity < 1 ||
        quantity > 99 ||
        !Array.isArray(discounts)
      ) {
        return [];
      }
      const normalizedDiscounts = discounts.flatMap(
        (discount): PublicCartItem["quantityDiscounts"] => {
          if (!discount || typeof discount !== "object") return [];
          const item = discount as Record<string, unknown>;
          const minimumQuantity = item.minimum_quantity;
          const amountOffMinorUsd = item.amount_off_minor_usd;
          if (
            typeof item.id !== "string" ||
            typeof minimumQuantity !== "number" ||
            !Number.isSafeInteger(minimumQuantity) ||
            minimumQuantity < 1 ||
            typeof amountOffMinorUsd !== "number" ||
            !Number.isSafeInteger(amountOffMinorUsd) ||
            amountOffMinorUsd < 0
          ) {
            return [];
          }
          return [
            {
              id: item.id,
              minimum_quantity: minimumQuantity,
              amount_off_minor_usd: amountOffMinorUsd,
            },
          ];
        },
      );
      return [
        {
          key: candidate.key,
          productId: candidate.productId,
          slug: candidate.slug,
          productName: candidate.productName,
          variantId: candidate.variantId as string | null,
          variantName: candidate.variantName as string | null,
          unitPriceMinorUsd,
          quantityDiscounts: normalizedDiscounts,
          quantity,
        },
      ];
    });
  } catch {
    return [];
  }
}

function publicErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof PublicCatalogRequestError)) return fallback;
  if (error.code === "OFFLINE" || error.status === 0) {
    return "No hay conexión. Revisa Internet y vuelve a intentarlo.";
  }
  return error.message || fallback;
}

function imageAlt(image: CatalogProductImage | undefined, productName: string): string {
  return image?.alt_text?.trim() || `Imagen de ${productName}`;
}

function ProductImage({
  image,
  productName,
  className = "",
}: {
  readonly image?: CatalogProductImage;
  readonly productName: string;
  readonly className?: string;
}) {
  if (!image?.url) {
    return (
      <div className={`public-catalog__image-placeholder ${className}`.trim()}>
        <ImageOff size={22} aria-hidden="true" />
        <span>Imagen pendiente</span>
      </div>
    );
  }
  return <img className={className} src={image.url} alt={imageAlt(image, productName)} />;
}

function CurrencyToggle({
  currency,
  rateAvailable,
  onChange,
}: {
  readonly currency: PublicCatalogCurrency;
  readonly rateAvailable: boolean;
  readonly onChange: (currency: PublicCatalogCurrency) => void;
}) {
  return (
    <div className="public-catalog__currency" role="group" aria-label="Moneda del catálogo">
      {(["USD", "VES"] as const).map((option) => (
        <button
          key={option}
          type="button"
          className={currency === option ? "is-active" : ""}
          aria-pressed={currency === option}
          disabled={option === "VES" && !rateAvailable}
          onClick={() => onChange(option)}
        >
          {option === "VES" ? "BsF" : option}
        </button>
      ))}
    </div>
  );
}

function CatalogHeader({
  queryInput,
  cartCount,
  currency,
  rateAvailable,
  onQueryChange,
  onSearch,
  onCurrencyChange,
  onCartOpen,
}: {
  readonly queryInput: string;
  readonly cartCount: number;
  readonly currency: PublicCatalogCurrency;
  readonly rateAvailable: boolean;
  readonly onQueryChange: (value: string) => void;
  readonly onSearch: (event: FormEvent<HTMLFormElement>) => void;
  readonly onCurrencyChange: (currency: PublicCatalogCurrency) => void;
  readonly onCartOpen: () => void;
}) {
  return (
    <header className="public-catalog__header">
      <div className="public-catalog__header-inner">
        <a
          className="public-catalog__brand"
          href="/catalog"
          aria-label="Publiex, inicio del catálogo"
        >
          <img src={logoUrl} alt="Publiex Maracaibo" />
        </a>
        <form className="public-catalog__search" onSubmit={onSearch} role="search">
          <Search size={19} aria-hidden="true" />
          <input
            type="search"
            value={queryInput}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Buscar productos"
            aria-label="Buscar productos"
          />
          <button type="submit">Buscar</button>
        </form>
        <div className="public-catalog__header-actions">
          <CurrencyToggle
            currency={currency}
            rateAvailable={rateAvailable}
            onChange={onCurrencyChange}
          />
          <button
            type="button"
            className="public-catalog__cart-button"
            aria-label={`Abrir carrito, ${cartCount} productos`}
            onClick={onCartOpen}
          >
            <ShoppingBag size={19} aria-hidden="true" />
            <span>Carrito</span>
            {cartCount > 0 ? <strong>{cartCount}</strong> : null}
          </button>
        </div>
      </div>
    </header>
  );
}

function CategoryNav({
  categories,
  activeCategory,
  onChange,
}: {
  readonly categories: readonly { id: string; name: string; slug: string }[];
  readonly activeCategory: string | undefined;
  readonly onChange: (slug: string | undefined) => void;
}) {
  return (
    <nav className="public-catalog__categories" aria-label="Categorías de productos">
      <button
        type="button"
        className={!activeCategory ? "is-active" : ""}
        aria-pressed={!activeCategory}
        onClick={() => onChange(undefined)}
      >
        Todos
      </button>
      {categories.map((category) => (
        <button
          key={category.id}
          type="button"
          className={activeCategory === category.slug ? "is-active" : ""}
          aria-pressed={activeCategory === category.slug}
          onClick={() => onChange(category.slug)}
        >
          {category.name}
        </button>
      ))}
    </nav>
  );
}

function ProductCard({
  product,
  currency,
  rate,
  onOpen,
}: {
  readonly product: CatalogProductSummary;
  readonly currency: PublicCatalogCurrency;
  readonly rate: number | null;
  readonly onOpen: (slug: string) => void;
}) {
  return (
    <article className="public-catalog__product-card">
      <a
        className="public-catalog__product-link"
        href={publicCatalogPath(product.slug)}
        onClick={(event) => {
          event.preventDefault();
          onOpen(product.slug);
        }}
      >
        <ProductImage
          image={
            product.cover_image_url
              ? {
                  id: `${product.id}:cover`,
                  alt_text: `Imagen de ${product.name}`,
                  position: 0,
                  is_cover: true,
                  url: product.cover_image_url,
                }
              : undefined
          }
          productName={product.name}
        />
        <div className="public-catalog__product-content">
          <span className="public-catalog__eyebrow">{product.category_name}</span>
          <h2>{product.name}</h2>
          <p className="public-catalog__product-price">
            {formatCatalogProductPrice(product.base_price_minor_usd, currency, rate)}
          </p>
          <p className="public-catalog__product-meta">
            {availabilityLabel(product.web_available_quantity)}
          </p>
        </div>
      </a>
      <button
        type="button"
        className="public-catalog__outline-button"
        onClick={() => onOpen(product.slug)}
      >
        Ver producto
      </button>
    </article>
  );
}

function ProductGrid({
  products,
  currency,
  rate,
  onOpen,
}: {
  readonly products: readonly CatalogProductSummary[];
  readonly currency: PublicCatalogCurrency;
  readonly rate: number | null;
  readonly onOpen: (slug: string) => void;
}) {
  return (
    <div className="public-catalog__product-grid">
      {products.map((product) => (
        <ProductCard
          key={product.id}
          product={product}
          currency={currency}
          rate={rate}
          onOpen={onOpen}
        />
      ))}
    </div>
  );
}

function ProductDetailView({
  product,
  currency,
  rate,
  onBack,
  onAdd,
  onWhatsApp,
}: {
  readonly product: CatalogProductDetail;
  readonly currency: PublicCatalogCurrency;
  readonly rate: number | null;
  readonly onBack: () => void;
  readonly onAdd: (variantId: string | null, quantity: number) => void;
  readonly onWhatsApp: (variantId: string | null, quantity: number) => void;
}) {
  const [variantId, setVariantId] = useState<string | null>(product.variants[0]?.id ?? null);
  const [quantity, setQuantity] = useState(1);
  const variant = product.variants.find((candidate) => candidate.id === variantId) ?? null;
  const unitPrice = variant?.price_minor_usd ?? product.base_price_minor_usd;
  const discount = activeCatalogDiscount(product.quantity_discounts, quantity);
  const lineTotal = Math.max(0, unitPrice - (discount?.amount_off_minor_usd ?? 0)) * quantity;
  const cover = product.images.find((image) => image.is_cover) ?? product.images[0];

  useEffect(() => {
    setVariantId(product.variants[0]?.id ?? null);
    setQuantity(1);
  }, [product.id, product.variants]);

  return (
    <section className="public-catalog__detail" aria-labelledby="public-product-title">
      <button type="button" className="public-catalog__back-button" onClick={onBack}>
        <ArrowLeft size={17} aria-hidden="true" />
        Volver al catálogo
      </button>
      <div className="public-catalog__detail-grid">
        <div className="public-catalog__gallery">
          <ProductImage
            image={cover}
            productName={product.name}
            className="public-catalog__hero-image"
          />
          {product.images.length > 1 ? (
            <div className="public-catalog__thumbnail-row" aria-label="Imágenes del producto">
              {product.images.map((image) => (
                <ProductImage key={image.id} image={image} productName={product.name} />
              ))}
            </div>
          ) : null}
        </div>
        <div className="public-catalog__detail-copy">
          <span className="public-catalog__eyebrow">{product.category_name}</span>
          <h1 id="public-product-title">{product.name}</h1>
          <p className="public-catalog__detail-price">
            {formatCatalogProductPrice(unitPrice, currency, rate)}
          </p>
          <p className="public-catalog__detail-availability">
            {availabilityLabel(product.web_available_quantity)}
          </p>
          {product.description ? (
            <p className="public-catalog__description">{product.description}</p>
          ) : null}
          <dl className="public-catalog__specs">
            <div>
              <dt>Entrega</dt>
              <dd>
                {leadTimeLabel(
                  product.lead_time_min_days,
                  product.lead_time_max_days,
                  product.lead_time_basis,
                )}
              </dd>
            </div>
            {variant?.measurements_text ? (
              <div>
                <dt>Medidas</dt>
                <dd>{variant.measurements_text}</dd>
              </div>
            ) : null}
            {variant?.acrylic_color ? (
              <div>
                <dt>Color</dt>
                <dd>{variant.acrylic_color}</dd>
              </div>
            ) : null}
            {variant?.acrylic_thickness_mm !== null &&
            variant?.acrylic_thickness_mm !== undefined ? (
              <div>
                <dt>Grosor</dt>
                <dd>{variant.acrylic_thickness_mm} mm</dd>
              </div>
            ) : null}
          </dl>
          {product.variants.length > 0 ? (
            <label className="public-catalog__field">
              <span>Presentación</span>
              <span className="public-catalog__select-wrap">
                <select
                  value={variantId ?? ""}
                  onChange={(event) => setVariantId(event.target.value)}
                >
                  {product.variants.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.name} ·{" "}
                      {formatCatalogProductPrice(candidate.price_minor_usd, currency, rate)}
                    </option>
                  ))}
                </select>
                <ChevronDown size={17} aria-hidden="true" />
              </span>
            </label>
          ) : null}
          {product.quantity_discounts.length > 0 ? (
            <div className="public-catalog__discounts">
              <strong>Descuentos por cantidad</strong>
              <ul>
                {product.quantity_discounts.map((candidate) => (
                  <li key={candidate.id}>
                    Desde {candidate.minimum_quantity}: -
                    {formatCatalogMoney(candidate.amount_off_minor_usd, currency, rate)} por unidad
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="public-catalog__purchase-row">
            <div className="public-catalog__stepper" aria-label="Cantidad">
              <button
                type="button"
                aria-label="Disminuir cantidad"
                disabled={quantity <= 1}
                onClick={() => setQuantity((current) => Math.max(1, current - 1))}
              >
                <Minus size={16} aria-hidden="true" />
              </button>
              <output aria-live="polite">{quantity}</output>
              <button
                type="button"
                aria-label="Aumentar cantidad"
                disabled={quantity >= 99}
                onClick={() => setQuantity((current) => Math.min(99, current + 1))}
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="public-catalog__line-total">
              <span>Total estimado</span>
              <strong>{formatCatalogMoney(lineTotal, currency, rate)}</strong>
            </div>
          </div>
          {discount ? (
            <p className="public-catalog__discount-note">
              Se aplicó el descuento de {discount.minimum_quantity} unidades.
            </p>
          ) : null}
          <div className="public-catalog__detail-actions">
            <button
              type="button"
              className="public-catalog__primary-button"
              onClick={() => onAdd(variantId, quantity)}
            >
              <ShoppingBag size={18} aria-hidden="true" />
              Agregar al carrito
            </button>
            <button
              type="button"
              className="public-catalog__whatsapp-button"
              onClick={() => onWhatsApp(variantId, quantity)}
            >
              <MessageCircle size={18} aria-hidden="true" />
              Consultar por WhatsApp
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function CartPanel({
  items,
  currency,
  rate,
  onClose,
  onChangeQuantity,
  onRemove,
  onWhatsApp,
}: {
  readonly items: readonly PublicCartItem[];
  readonly currency: PublicCatalogCurrency;
  readonly rate: number | null;
  readonly onClose: () => void;
  readonly onChangeQuantity: (key: string, quantity: number) => void;
  readonly onRemove: (key: string) => void;
  readonly onWhatsApp: () => void;
}) {
  const total = cartTotal(items);
  return (
    <div
      className="public-catalog__cart-layer"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        className="public-catalog__cart-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="public-cart-title"
      >
        <div className="public-catalog__cart-head">
          <div>
            <span className="public-catalog__eyebrow">Tu selección</span>
            <h2 id="public-cart-title">Carrito</h2>
          </div>
          <button
            type="button"
            className="public-catalog__icon-button"
            aria-label="Cerrar carrito"
            onClick={onClose}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </div>
        {items.length === 0 ? (
          <div className="public-catalog__empty-state">
            <ShoppingBag size={28} aria-hidden="true" />
            <h3>Tu carrito está vacío</h3>
            <p>Agrega productos para preparar una consulta por WhatsApp.</p>
          </div>
        ) : (
          <>
            <ul className="public-catalog__cart-list">
              {items.map((item) => (
                <li key={item.key}>
                  <div className="public-catalog__cart-item-copy">
                    <strong>{item.productName}</strong>
                    {item.variantName ? <span>{item.variantName}</span> : null}
                    <small>{formatCatalogMoney(cartLineTotal(item), currency, rate)}</small>
                  </div>
                  <div className="public-catalog__cart-item-actions">
                    <div
                      className="public-catalog__stepper public-catalog__stepper--small"
                      aria-label={`Cantidad de ${item.productName}`}
                    >
                      <button
                        type="button"
                        aria-label={`Disminuir ${item.productName}`}
                        disabled={item.quantity <= 1}
                        onClick={() => onChangeQuantity(item.key, item.quantity - 1)}
                      >
                        <Minus size={14} aria-hidden="true" />
                      </button>
                      <output>{item.quantity}</output>
                      <button
                        type="button"
                        aria-label={`Aumentar ${item.productName}`}
                        disabled={item.quantity >= 99}
                        onClick={() => onChangeQuantity(item.key, item.quantity + 1)}
                      >
                        <Plus size={14} aria-hidden="true" />
                      </button>
                    </div>
                    <button
                      type="button"
                      className="public-catalog__remove-button"
                      onClick={() => onRemove(item.key)}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      <span>Quitar</span>
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="public-catalog__cart-total">
              <span>Total estimado</span>
              <strong>{formatCatalogMoney(total, currency, rate)}</strong>
            </div>
            <button type="button" className="public-catalog__primary-button" onClick={onWhatsApp}>
              <MessageCircle size={18} aria-hidden="true" />
              Enviar consulta por WhatsApp
            </button>
            <p className="public-catalog__cart-note">
              El pedido se confirma manualmente por WhatsApp.
            </p>
          </>
        )}
      </aside>
    </div>
  );
}

function LoadingGrid() {
  return (
    <div className="public-catalog__product-grid" aria-label="Cargando productos" aria-busy="true">
      {Array.from({ length: 6 }, (_, index) => (
        <div className="public-catalog__skeleton-card" key={index}>
          <div />
          <span />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

function PublicFooter() {
  return (
    <footer className="public-catalog__footer">
      <span>Publiex Maracaibo</span>
      <span>Fabricación y soluciones en acrílico</span>
    </footer>
  );
}

export function PublicCatalogApp() {
  const [currency, setCurrency] = useState<PublicCatalogCurrency>(readStoredCurrency);
  const [rate, setRate] = useState<number | null>(null);
  const [categories, setCategories] = useState<
    readonly { id: string; name: string; slug: string }[]
  >([]);
  const [categoriesStatus, setCategoriesStatus] = useState<AsyncStatus>("loading");
  const [categoriesError, setCategoriesError] = useState<string | undefined>();
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string | undefined>();
  const [products, setProducts] = useState<readonly CatalogProductSummary[]>([]);
  const [productTotal, setProductTotal] = useState(0);
  const [productsStatus, setProductsStatus] = useState<AsyncStatus>("loading");
  const [productsError, setProductsError] = useState<string | undefined>();
  const [productsRetryKey, setProductsRetryKey] = useState(0);
  const [nextOffset, setNextOffset] = useState(PAGE_SIZE);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(() =>
    typeof window === "undefined" ? null : publicCatalogSlug(window.location.pathname),
  );
  const [detail, setDetail] = useState<CatalogProductDetail | null>(null);
  const [detailStatus, setDetailStatus] = useState<AsyncStatus>("idle");
  const [detailError, setDetailError] = useState<string | undefined>();
  const [cart, setCart] = useState<PublicCartItem[]>(readStoredCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | undefined>();

  useEffect(() => {
    try {
      window.localStorage.setItem(CURRENCY_STORAGE_KEY, currency);
    } catch {
      // Storage is an enhancement; the catalog remains usable without it.
    }
  }, [currency]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Storage is an enhancement; the current cart remains in memory.
    }
  }, [cart]);

  useEffect(() => {
    let cancelled = false;
    setCategoriesStatus("loading");
    setCategoriesError(undefined);
    void listPublicCatalogCategories()
      .then((value) => {
        if (cancelled) return;
        setCategories(value);
        setCategoriesStatus("ready");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setCategoriesStatus("error");
        setCategoriesError(publicErrorMessage(error, "No se pudieron cargar las categorías."));
      });
    void getPublicCatalogRate()
      .then((value) => {
        if (!cancelled) setRate(value?.ves_minor_per_usd ?? null);
      })
      .catch(() => {
        if (!cancelled) setRate(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setProductsStatus("loading");
    setProductsError(undefined);
    setNextOffset(PAGE_SIZE);
    void listPublicCatalogProducts({
      q: query || undefined,
      category: activeCategory,
      limit: PAGE_SIZE,
      offset: 0,
    })
      .then((page) => {
        if (cancelled) return;
        setProducts(page.products);
        setProductTotal(page.total);
        setNextOffset(page.offset + page.limit);
        setProductsStatus("ready");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setProductsStatus("error");
        setProductsError(publicErrorMessage(error, "No se pudieron cargar los productos."));
      });
    return () => {
      cancelled = true;
    };
  }, [activeCategory, query, productsRetryKey]);

  useEffect(() => {
    if (!selectedSlug) {
      setDetail(null);
      setDetailStatus("idle");
      setDetailError(undefined);
      return;
    }
    let cancelled = false;
    setDetailStatus("loading");
    setDetailError(undefined);
    void getPublicCatalogProduct(selectedSlug)
      .then((value) => {
        if (cancelled) return;
        setDetail(value);
        setDetailStatus("ready");
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setDetail(null);
        setDetailStatus("error");
        setDetailError(
          error instanceof PublicCatalogRequestError && error.status === 404
            ? "No encontramos este producto."
            : publicErrorMessage(error, "No se pudo cargar el producto."),
        );
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSlug]);

  useEffect(() => {
    const handlePopState = () => {
      setSelectedSlug(publicCatalogSlug(window.location.pathname));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (!cartOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCartOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cartOpen]);

  const cartCount = useMemo(() => cart.reduce((total, item) => total + item.quantity, 0), [cart]);

  const navigateHome = useCallback(() => {
    window.history.pushState({}, "", "/catalog");
    setSelectedSlug(null);
  }, []);

  const navigateProduct = useCallback((slug: string) => {
    window.history.pushState({}, "", publicCatalogPath(slug));
    setSelectedSlug(slug);
  }, []);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQuery(queryInput.trim());
    if (selectedSlug) navigateHome();
  };

  const handleCategoryChange = (slug: string | undefined) => {
    setActiveCategory(slug);
    if (selectedSlug) navigateHome();
  };

  const loadMore = () => {
    if (loadingMore || nextOffset >= productTotal) return;
    setLoadingMore(true);
    void listPublicCatalogProducts({
      q: query || undefined,
      category: activeCategory,
      limit: PAGE_SIZE,
      offset: nextOffset,
    })
      .then((page) => {
        setProducts((current) => [...current, ...page.products]);
        setNextOffset(page.offset + page.limit);
      })
      .catch((error: unknown) =>
        setFeedback(publicErrorMessage(error, "No se pudieron cargar más productos.")),
      )
      .finally(() => setLoadingMore(false));
  };

  const addToCart = (product: CatalogProductDetail, variantId: string | null, quantity: number) => {
    const item = cartItemFromProduct(product, variantId, quantity);
    setCart((current) => {
      const existing = current.find((candidate) => candidate.key === item.key);
      if (!existing) return [...current, item];
      return current.map((candidate) =>
        candidate.key === item.key
          ? { ...candidate, quantity: Math.min(99, candidate.quantity + item.quantity) }
          : candidate,
      );
    });
    setFeedback(`${product.name} se agregó al carrito.`);
  };

  const openWhatsApp = (items: readonly PublicCartItem[]) => {
    if (items.length === 0) return;
    const message = buildWhatsAppMessage(items, cartTotal(items), currency, rate);
    const configuredPhone = String(import.meta.env.VITE_PUBLIC_WHATSAPP_PHONE ?? "").replace(
      /\D/g,
      "",
    );
    const target = configuredPhone
      ? `https://wa.me/${configuredPhone}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(target, "_blank", "noopener,noreferrer");
  };

  const renderMain = (): ReactNode => {
    if (selectedSlug) {
      if (detailStatus === "loading") {
        return (
          <div className="public-catalog__loading-detail" aria-busy="true">
            Cargando producto…
          </div>
        );
      }
      if (detailStatus === "error" || !detail) {
        return (
          <div className="public-catalog__state-panel" role="alert">
            <ImageOff size={24} aria-hidden="true" />
            <h1>{detailError ?? "Producto no disponible"}</h1>
            <p>El enlace puede haber cambiado o el producto no está publicado.</p>
            <button type="button" className="public-catalog__primary-button" onClick={navigateHome}>
              Volver al catálogo
            </button>
          </div>
        );
      }
      return (
        <ProductDetailView
          product={detail}
          currency={currency}
          rate={rate}
          onBack={navigateHome}
          onAdd={(variantId, quantity) => addToCart(detail, variantId, quantity)}
          onWhatsApp={(variantId, quantity) =>
            openWhatsApp([cartItemFromProduct(detail, variantId, quantity)])
          }
        />
      );
    }

    return (
      <>
        <section className="public-catalog__hero" aria-labelledby="public-catalog-title">
          <div>
            <span className="public-catalog__eyebrow">Publiex Maracaibo</span>
            <h1 id="public-catalog-title">Soluciones en acrílico hechas para tu negocio</h1>
            <p>Explora productos, elige una presentación y prepara tu consulta en pocos pasos.</p>
          </div>
          <div className="public-catalog__hero-mark" aria-hidden="true">
            <img src={logoUrl} alt="" />
          </div>
        </section>
        {categoriesStatus === "error" ? (
          <div className="public-catalog__inline-error" role="alert">
            {categoriesError}
            <button type="button" onClick={() => window.location.reload()}>
              Reintentar
            </button>
          </div>
        ) : null}
        <CategoryNav
          categories={categories}
          activeCategory={activeCategory}
          onChange={handleCategoryChange}
        />
        <section className="public-catalog__listing" aria-labelledby="public-products-title">
          <div className="public-catalog__section-head">
            <div>
              <span className="public-catalog__eyebrow">Catálogo</span>
              <h2 id="public-products-title">
                {activeCategory
                  ? (categories.find((category) => category.slug === activeCategory)?.name ??
                    "Productos")
                  : query
                    ? `Resultados para “${query}”`
                    : "Productos destacados"}
              </h2>
            </div>
            {productTotal > 0 ? (
              <span className="public-catalog__result-count">{productTotal} productos</span>
            ) : null}
          </div>
          {productsStatus === "loading" ? <LoadingGrid /> : null}
          {productsStatus === "error" ? (
            <div className="public-catalog__state-panel" role="alert">
              <h3>No pudimos cargar los productos</h3>
              <p>{productsError}</p>
              <button
                type="button"
                className="public-catalog__primary-button"
                onClick={() => setProductsRetryKey((value) => value + 1)}
              >
                Reintentar
              </button>
            </div>
          ) : null}
          {productsStatus === "ready" && products.length === 0 ? (
            <div className="public-catalog__state-panel">
              <Search size={24} aria-hidden="true" />
              <h3>No encontramos productos</h3>
              <p>Prueba con otra búsqueda o revisa todas las categorías.</p>
              <button
                type="button"
                className="public-catalog__outline-button"
                onClick={() => {
                  setQueryInput("");
                  setQuery("");
                  setActiveCategory(undefined);
                }}
              >
                Ver todos
              </button>
            </div>
          ) : null}
          {productsStatus === "ready" && products.length > 0 ? (
            <>
              <ProductGrid
                products={products}
                currency={currency}
                rate={rate}
                onOpen={navigateProduct}
              />
              {nextOffset < productTotal ? (
                <button
                  type="button"
                  className="public-catalog__load-more"
                  disabled={loadingMore}
                  onClick={loadMore}
                >
                  {loadingMore ? "Cargando…" : "Mostrar más productos"}
                </button>
              ) : null}
            </>
          ) : null}
        </section>
      </>
    );
  };

  return (
    <div className="public-catalog">
      <CatalogHeader
        queryInput={queryInput}
        cartCount={cartCount}
        currency={currency}
        rateAvailable={rate !== null}
        onQueryChange={setQueryInput}
        onSearch={submitSearch}
        onCurrencyChange={setCurrency}
        onCartOpen={() => setCartOpen(true)}
      />
      <main className="public-catalog__main">{renderMain()}</main>
      <PublicFooter />
      <div className="public-catalog__live-region" aria-live="polite" aria-atomic="true">
        {feedback}
      </div>
      {cartOpen ? (
        <CartPanel
          items={cart}
          currency={currency}
          rate={rate}
          onClose={() => setCartOpen(false)}
          onChangeQuantity={(key, quantity) =>
            setCart((current) =>
              current.map((item) => (item.key === key ? { ...item, quantity } : item)),
            )
          }
          onRemove={(key) => setCart((current) => current.filter((item) => item.key !== key))}
          onWhatsApp={() => openWhatsApp(cart)}
        />
      ) : null}
    </div>
  );
}
