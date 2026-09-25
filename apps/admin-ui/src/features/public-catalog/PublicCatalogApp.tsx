import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
  CatalogBanner,
  CatalogProductDetail,
  CatalogProductImage,
  CatalogProductSummary,
  CreateCatalogAnalyticsEventRequest,
} from "@publiex/api-contract";

import logoUrl from "../../assets/logo-publiex.png";
import {
  getPublicCatalogProduct,
  getPublicCatalogRate,
  listPublicCatalogBanners,
  listPublicCatalogCategories,
  listPublicCatalogProducts,
  PublicCatalogRequestError,
  recordPublicCatalogEvent,
} from "./public-catalog-api";
import {
  applyCatalogDocument,
  catalogListingDocument,
  catalogProductDocument,
} from "./public-catalog-document";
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
  shouldHandleCatalogLinkClick,
  type PublicCartItem,
  type PublicCatalogCurrency,
} from "./public-catalog-state";
import "./public-catalog.css";

const CART_STORAGE_KEY = "publiex.public-catalog.cart";
const CURRENCY_STORAGE_KEY = "publiex.public-catalog.currency";
const COOKIE_CONSENT_KEY = "publiex.public-catalog.cookie-consent";
const PAGE_SIZE = 24;
const SWIPE_DISTANCE_PX = 40;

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
  priority = false,
}: {
  readonly image?: CatalogProductImage;
  readonly productName: string;
  readonly className?: string;
  readonly priority?: boolean;
}) {
  if (!image?.url) {
    return (
      <div className={`public-catalog__image-placeholder ${className}`.trim()}>
        <ImageOff size={22} aria-hidden="true" />
        <span>Imagen pendiente</span>
      </div>
    );
  }
  return (
    <img
      className={className}
      src={image.url}
      alt={imageAlt(image, productName)}
      width={800}
      height={600}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      fetchPriority={priority ? "high" : "low"}
    />
  );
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
  currency,
  rateAvailable,
  onCurrencyChange,
}: {
  readonly currency: PublicCatalogCurrency;
  readonly rateAvailable: boolean;
  readonly onCurrencyChange: (currency: PublicCatalogCurrency) => void;
}) {
  return (
    <header className="public-catalog__header">
      <div className="public-catalog__header-inner">
        <a
          className="public-catalog__brand"
          href="/catalog"
          aria-label="Publiex, inicio del catálogo"
        >
          <img
            src={logoUrl}
            alt="Publiex Maracaibo"
            width={34}
            height={40}
            decoding="async"
            fetchPriority="high"
          />
          <span className="public-catalog__brand-copy">
            <strong>Publiex</strong>
            <small>Maracaibo</small>
          </span>
        </a>
        <div className="public-catalog__header-actions">
          <CurrencyToggle
            currency={currency}
            rateAvailable={rateAvailable}
            onChange={onCurrencyChange}
          />
        </div>
      </div>
    </header>
  );
}

function CatalogToolbar({
  queryInput,
  categories,
  activeCategory,
  onQueryChange,
  onSearch,
  onCategoryChange,
}: {
  readonly queryInput: string;
  readonly categories: readonly { id: string; name: string; slug: string }[];
  readonly activeCategory: string | undefined;
  readonly onQueryChange: (value: string) => void;
  readonly onSearch: (event: FormEvent<HTMLFormElement>) => void;
  readonly onCategoryChange: (slug: string | undefined) => void;
}) {
  return (
    <section className="public-catalog__toolbar" aria-label="Buscar y filtrar productos">
      <form className="public-catalog__search" onSubmit={onSearch} role="search">
        <Search size={19} aria-hidden="true" />
        <input
          type="search"
          value={queryInput}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Buscar producto, categoría o palabra clave"
          aria-label="Buscar productos"
        />
        <button type="submit">Buscar</button>
      </form>
      <CategoryNav
        categories={categories}
        activeCategory={activeCategory}
        onChange={onCategoryChange}
      />
    </section>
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

type CatalogPromotion = {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly imageUrl: string | null;
  readonly productSlug?: string;
  readonly linkUrl?: string;
};

function CatalogPromotionCarousel({
  banners,
  products,
  onOpen,
}: {
  readonly banners: readonly CatalogBanner[];
  readonly products: readonly CatalogProductSummary[];
  readonly onOpen: (slug: string) => void;
}) {
  const promotions = useMemo<readonly CatalogPromotion[]>(() => {
    const productsBySlug = new Map(products.map((product) => [product.slug, product]));
    const bannerPromotions = banners.map((banner) => {
      const product = banner.product_slug ? productsBySlug.get(banner.product_slug) : undefined;
      return {
        id: `banner:${banner.id}`,
        title: banner.title,
        subtitle:
          banner.subtitle?.trim() ||
          (product
            ? `${product.category_name} · ${availabilityLabel(product.web_available_quantity)}`
            : "Descubre nuestras soluciones para tu negocio."),
        imageUrl: banner.image_url ?? product?.cover_image_url ?? null,
        productSlug: banner.product_slug ?? undefined,
        linkUrl: banner.link_url ?? undefined,
      } satisfies CatalogPromotion;
    });
    if (bannerPromotions.length > 0) return bannerPromotions;

    const productPromotions = products
      .filter((product) => Boolean(product.cover_image_url))
      .slice(0, 3)
      .map((product) => ({
        id: product.id,
        title: product.name,
        subtitle: `${product.category_name} · ${availabilityLabel(product.web_available_quantity)}`,
        imageUrl: product.cover_image_url,
        productSlug: product.slug,
      }));
    return productPromotions.length > 0
      ? productPromotions
      : [
          {
            id: "publiex-intro",
            title: "Soluciones en acrílico hechas para tu negocio",
            subtitle: "Explora el catálogo, elige una presentación y prepara tu consulta.",
            imageUrl: null,
          },
        ];
  }, [banners, products]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    setActiveIndex((current) => Math.min(current, Math.max(0, promotions.length - 1)));
  }, [promotions.length]);

  useEffect(() => {
    if (promotions.length < 2 || isPaused || reducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % promotions.length);
    }, 5_000);
    return () => window.clearInterval(timer);
  }, [isPaused, promotions.length, reducedMotion]);

  const move = (delta: number) => {
    setActiveIndex((current) => (current + delta + promotions.length) % promotions.length);
  };

  const activePromotion = promotions[activeIndex] ?? promotions[0];
  if (!activePromotion) return null;

  return (
    <section
      className="public-catalog__promotions"
      aria-label="Promociones y productos destacados"
      aria-roledescription="carrusel"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsPaused(false);
      }}
      onTouchStart={(event) => {
        touchStartX.current = event.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(event) => {
        if (touchStartX.current === null) return;
        const distance =
          (event.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(distance) < SWIPE_DISTANCE_PX || promotions.length < 2) return;
        move(distance < 0 ? 1 : -1);
      }}
    >
      <div className="public-catalog__promotion-frame">
        {activePromotion.imageUrl ? (
          <img
            src={activePromotion.imageUrl}
            alt={`Producto destacado: ${activePromotion.title}`}
            className="public-catalog__promotion-image"
            width={760}
            height={200}
            draggable={false}
            decoding="async"
            loading="eager"
            fetchPriority="high"
          />
        ) : null}
        <div className="public-catalog__promotion-overlay" aria-live="polite">
          <span className="public-catalog__eyebrow">Publiex Maracaibo</span>
          <h2 id="public-catalog-title">{activePromotion.title}</h2>
          <p>{activePromotion.subtitle}</p>
          {activePromotion.productSlug ? (
            <button
              type="button"
              className="public-catalog__promotion-link"
              onClick={() => onOpen(activePromotion.productSlug ?? "")}
            >
              Ver producto
              <ArrowLeft size={16} aria-hidden="true" className="is-forward" />
            </button>
          ) : activePromotion.linkUrl ? (
            <a
              className="public-catalog__promotion-link"
              href={activePromotion.linkUrl}
              target={activePromotion.linkUrl.startsWith("/") ? undefined : "_blank"}
              rel={activePromotion.linkUrl.startsWith("/") ? undefined : "noreferrer"}
            >
              Conocer más
              <ArrowLeft size={16} aria-hidden="true" className="is-forward" />
            </a>
          ) : null}
        </div>
        {promotions.length > 1 ? (
          <>
            <button
              type="button"
              className="public-catalog__carousel-control public-catalog__carousel-control--prev"
              aria-label="Promoción anterior"
              onClick={() => move(-1)}
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="public-catalog__carousel-control public-catalog__carousel-control--next"
              aria-label="Promoción siguiente"
              onClick={() => move(1)}
            >
              <ChevronRight size={18} aria-hidden="true" />
            </button>
            <div className="public-catalog__carousel-dots" aria-label="Seleccionar promoción">
              {promotions.map((promotion, index) => (
                <button
                  key={promotion.id}
                  type="button"
                  aria-label={`Mostrar promoción ${index + 1}`}
                  aria-current={index === activeIndex ? "true" : undefined}
                  className={index === activeIndex ? "is-active" : ""}
                  onClick={() => setActiveIndex(index)}
                />
              ))}
            </div>
          </>
        ) : null}
      </div>
    </section>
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
          if (!shouldHandleCatalogLinkClick(event)) return;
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
  const [selectedImageId, setSelectedImageId] = useState<string | null>(
    product.images.find((image) => image.is_cover)?.id ?? product.images[0]?.id ?? null,
  );
  const [viewerOpen, setViewerOpen] = useState(false);
  const variant = product.variants.find((candidate) => candidate.id === variantId) ?? null;
  const unitPrice = variant?.price_minor_usd ?? product.base_price_minor_usd;
  const discount = activeCatalogDiscount(product.quantity_discounts, quantity);
  const lineTotal = Math.max(0, unitPrice - (discount?.amount_off_minor_usd ?? 0)) * quantity;
  const cover =
    product.images.find((image) => image.id === selectedImageId) ??
    product.images.find((image) => image.is_cover) ??
    product.images[0];

  useEffect(() => {
    setVariantId(product.variants[0]?.id ?? null);
    setQuantity(1);
    setSelectedImageId(
      product.images.find((image) => image.is_cover)?.id ?? product.images[0]?.id ?? null,
    );
    setViewerOpen(false);
  }, [product.id, product.images, product.variants]);

  useEffect(() => {
    if (!viewerOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setViewerOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [viewerOpen]);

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
            priority
          />
          {product.images.length > 1 ? (
            <div className="public-catalog__thumbnail-row" aria-label="Imágenes del producto">
              {product.images.map((image) => (
                <button
                  key={image.id}
                  type="button"
                  className={image.id === cover?.id ? "is-active" : ""}
                  aria-label={`Ver imagen ${image.position + 1} de ${product.name}`}
                  aria-pressed={image.id === cover?.id}
                  onClick={() => setSelectedImageId(image.id)}
                >
                  <ProductImage image={image} productName={product.name} />
                </button>
              ))}
            </div>
          ) : null}
          {cover?.url ? (
            <button
              type="button"
              className="public-catalog__gallery-viewer-trigger"
              onClick={() => setViewerOpen(true)}
            >
              Ampliar imagen
            </button>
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
      {viewerOpen && cover?.url ? (
        <div
          className="public-catalog__image-viewer"
          role="dialog"
          aria-modal="true"
          aria-label={`Imagen ampliada de ${product.name}`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setViewerOpen(false);
          }}
        >
          <button
            type="button"
            className="public-catalog__image-viewer-close"
            aria-label="Cerrar imagen ampliada"
            onClick={() => setViewerOpen(false)}
          >
            <X size={20} aria-hidden="true" />
          </button>
          <img
            src={cover.url}
            alt={imageAlt(cover, product.name)}
            width={1200}
            height={900}
            decoding="async"
          />
        </div>
      ) : null}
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
  onClear,
  onWhatsApp,
}: {
  readonly items: readonly PublicCartItem[];
  readonly currency: PublicCatalogCurrency;
  readonly rate: number | null;
  readonly onClose: () => void;
  readonly onChangeQuantity: (key: string, quantity: number) => void;
  readonly onRemove: (key: string) => void;
  readonly onClear: () => void;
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
            <h2 id="public-cart-title">Carrito ({items.length})</h2>
          </div>
          <div className="public-catalog__cart-head-actions">
            {items.length > 0 ? (
              <button type="button" className="public-catalog__text-button" onClick={onClear}>
                Vaciar
              </button>
            ) : null}
            <button
              type="button"
              className="public-catalog__icon-button"
              aria-label="Cerrar carrito"
              onClick={onClose}
            >
              <X size={19} aria-hidden="true" />
            </button>
          </div>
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
      <div>
        <strong>Publiex Maracaibo</strong>
        <span>Soluciones en acrílico para tu negocio.</span>
      </div>
      <div>
        <span>© {new Date().getFullYear()} Publiex Maracaibo.</span>
        <span>Fabricación y soluciones en acrílico</span>
      </div>
    </footer>
  );
}

function FloatingCartButton({
  count,
  onOpen,
}: {
  readonly count: number;
  readonly onOpen: () => void;
}) {
  const [showFeedback, setShowFeedback] = useState(false);
  const previousCount = useRef(count);

  useEffect(() => {
    if (count > previousCount.current) {
      setShowFeedback(true);
      const timer = window.setTimeout(() => setShowFeedback(false), 2_200);
      previousCount.current = count;
      return () => window.clearTimeout(timer);
    }
    previousCount.current = count;
    return undefined;
  }, [count]);

  return (
    <div className="public-catalog__floating-cart">
      {showFeedback ? (
        <div className="public-catalog__cart-feedback" role="status">
          <Check size={16} aria-hidden="true" />
          Producto agregado al carrito
        </div>
      ) : null}
      <button
        type="button"
        className="public-catalog__floating-cart-button"
        aria-label={count > 0 ? `Abrir carrito, ${count} productos` : "Abrir carrito vacío"}
        onClick={onOpen}
      >
        <ShoppingBag size={22} aria-hidden="true" />
        {count > 0 ? <strong>{count > 99 ? "99+" : count}</strong> : null}
      </button>
    </div>
  );
}

function CookieConsent() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      setVisible(window.localStorage.getItem(COOKIE_CONSENT_KEY) !== "accepted");
    } catch {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;
  return (
    <aside className="public-catalog__cookie" role="dialog" aria-label="Aviso de cookies">
      <strong>Usamos cookies técnicas</strong>
      <p>
        Guardamos tus preferencias y el carrito en este dispositivo para que puedas continuar tu
        consulta.
      </p>
      <button
        type="button"
        className="public-catalog__primary-button"
        onClick={() => {
          try {
            window.localStorage.setItem(COOKIE_CONSENT_KEY, "accepted");
          } catch {
            // El aviso se puede cerrar aunque el almacenamiento esté bloqueado.
          }
          setVisible(false);
        }}
      >
        Entendido
      </button>
    </aside>
  );
}

export function PublicCatalogApp() {
  const [currency, setCurrency] = useState<PublicCatalogCurrency>(readStoredCurrency);
  const [rate, setRate] = useState<number | null>(null);
  const [banners, setBanners] = useState<readonly CatalogBanner[]>([]);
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

  const trackAnalytics = useCallback(
    (input: Omit<CreateCatalogAnalyticsEventRequest, "event_id">) => {
      void recordPublicCatalogEvent(input);
    },
    [],
  );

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
    void listPublicCatalogBanners()
      .then((value) => {
        if (cancelled) return;
        setBanners(value);
      })
      .catch(() => {
        if (!cancelled) {
          setBanners([]);
        }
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
    if (detailStatus !== "ready" || !detail) return;
    trackAnalytics({
      event_type: "product_view",
      source: "product_detail",
      product_slug: detail.slug,
      amount_usd_minor: 0,
    });
  }, [detail, detailStatus, trackAnalytics]);

  useEffect(() => {
    const origin = window.location.origin;
    const head =
      detail && selectedSlug
        ? catalogProductDocument(detail, origin)
        : catalogListingDocument(products, origin);
    return applyCatalogDocument(head);
  }, [detail, products, selectedSlug]);

  useEffect(() => {
    const handlePopState = () => {
      setSelectedSlug(publicCatalogSlug(window.location.pathname));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (!cartOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCartOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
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
    trackAnalytics({
      event_type: "add_to_cart",
      source: "catalog",
      product_slug: product.slug,
      variant_name: item.variantName,
      quantity: item.quantity,
      amount_usd_minor: cartLineTotal(item),
    });
    setFeedback(`${product.name} se agregó al carrito.`);
  };

  const openWhatsApp = (items: readonly PublicCartItem[]) => {
    if (items.length === 0) return;
    const totalMinorUsd = cartTotal(items);
    trackAnalytics({
      event_type: "whatsapp_checkout",
      source: "catalog",
      item_count: items.reduce((total, item) => total + item.quantity, 0),
      amount_usd_minor: totalMinorUsd,
    });
    const message = buildWhatsAppMessage(items, totalMinorUsd, currency, rate);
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
        <CatalogPromotionCarousel banners={banners} products={products} onOpen={navigateProduct} />
        <CatalogToolbar
          queryInput={queryInput}
          categories={categories}
          activeCategory={activeCategory}
          onQueryChange={setQueryInput}
          onSearch={submitSearch}
          onCategoryChange={handleCategoryChange}
        />
        {categoriesStatus === "error" ? (
          <div className="public-catalog__inline-error" role="alert">
            {categoriesError}
            <button type="button" onClick={() => window.location.reload()}>
              Reintentar
            </button>
          </div>
        ) : null}
        <section className="public-catalog__listing" aria-labelledby="public-products-title">
          <div className="public-catalog__section-head">
            <div>
              <span className="public-catalog__eyebrow">Catálogo</span>
              <h1 id="public-products-title">
                {activeCategory
                  ? (categories.find((category) => category.slug === activeCategory)?.name ??
                    "Productos")
                  : query
                    ? `Resultados para “${query}”`
                    : "Productos destacados"}
              </h1>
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
        currency={currency}
        rateAvailable={rate !== null}
        onCurrencyChange={setCurrency}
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
          onClear={() => setCart([])}
          onWhatsApp={() => openWhatsApp(cart)}
        />
      ) : null}
      {!cartOpen ? <FloatingCartButton count={cartCount} onOpen={() => setCartOpen(true)} /> : null}
      <CookieConsent />
    </div>
  );
}
