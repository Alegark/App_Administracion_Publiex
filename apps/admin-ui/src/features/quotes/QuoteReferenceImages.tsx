import { useEffect, useRef, useState } from "react";

import type { ProductMedia, Quote } from "@publiex/api-contract";
import { Badge } from "@publiex/ui";
import { ImageOff, Upload } from "lucide-react";

import { listProductMedia, productMediaContentUrl } from "../products/product-media-api";

const MAX_REFERENCE_IMAGES = 4;
const MAX_LOCAL_IMAGE_BYTES = 5 * 1024 * 1024;
const LOCAL_IMAGE_TYPES = new Set([
  "image/avif",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export interface QuoteReferenceImageSelection {
  readonly key: string;
  readonly url: string;
  readonly label: string;
  readonly altText?: string;
  readonly width: number;
  readonly height: number;
}

interface QuoteReferenceImagesProps {
  readonly open: boolean;
  readonly items: readonly Quote["items"][number][];
  readonly selected: readonly QuoteReferenceImageSelection[];
  readonly onSelectionChange: (images: readonly QuoteReferenceImageSelection[]) => void;
}

type LoadState = "idle" | "loading" | "ready";

interface ProductMediaResult {
  readonly productId: string;
  readonly media: readonly ProductMedia[];
  readonly failed: boolean;
}

function productIdsForItems(items: readonly Quote["items"][number][]): readonly string[] {
  return Array.from(
    new Set(
      items
        .filter((item) => item.product_id && !item.is_custom)
        .map((item) => item.product_id as string),
    ),
  );
}

function productNamesForItems(
  items: readonly Quote["items"][number][],
): ReadonlyMap<string, string> {
  return new Map(
    items
      .filter((item) => item.product_id && !item.is_custom)
      .map((item) => [item.product_id as string, item.product_name_snapshot] as const),
  );
}

function mediaLabel(productName: string | undefined, item: ProductMedia): string {
  const filename = item.media.original_filename || `Imagen ${item.sort_order + 1}`;
  return productName ? `${productName} · ${filename}` : filename;
}

function mediaToSelection(
  productName: string | undefined,
  item: ProductMedia,
): QuoteReferenceImageSelection {
  const label = mediaLabel(productName, item);
  return {
    key: `${item.product_id}:${item.media_id}`,
    url: productMediaContentUrl(item.product_id, item.media_id),
    label,
    altText: item.alt_text?.trim() || `Referencia visual de ${productName ?? "producto"}`,
    width: item.media.width,
    height: item.media.height,
  };
}

export function QuoteReferenceImages({
  open,
  items,
  selected,
  onSelectionChange,
}: QuoteReferenceImagesProps) {
  const [state, setState] = useState<LoadState>("idle");
  const [options, setOptions] = useState<readonly QuoteReferenceImageSelection[]>([]);
  const [localOptions, setLocalOptions] = useState<readonly QuoteReferenceImageSelection[]>([]);
  const [failedProducts, setFailedProducts] = useState(0);
  const [previewFailures, setPreviewFailures] = useState<ReadonlySet<string>>(new Set());
  const [limitMessage, setLimitMessage] = useState<string | null>(null);
  const localUrls = useRef(new Map<string, string>());

  function revokeLocalUrls() {
    if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      for (const url of localUrls.current.values()) URL.revokeObjectURL(url);
    }
    localUrls.current.clear();
  }

  useEffect(() => {
    return () => revokeLocalUrls();
  }, []);

  useEffect(() => {
    if (!open) {
      setState("idle");
      setOptions([]);
      setLocalOptions([]);
      setFailedProducts(0);
      setPreviewFailures(new Set());
      setLimitMessage(null);
      revokeLocalUrls();
      return;
    }
    const productIds = productIdsForItems(items);
    if (productIds.length === 0) {
      setState("ready");
      setOptions([]);
      setFailedProducts(0);
      return;
    }
    let cancelled = false;
    setState("loading");
    setOptions([]);
    setLocalOptions([]);
    setFailedProducts(0);
    setPreviewFailures(new Set());
    setLimitMessage(null);
    const names = productNamesForItems(items);
    void Promise.all(
      productIds.map(async (productId): Promise<ProductMediaResult> => {
        try {
          return { productId, media: await listProductMedia(productId), failed: false };
        } catch {
          return { productId, media: [], failed: true };
        }
      }),
    ).then((results) => {
      if (cancelled) return;
      const nextOptions = results.flatMap((result) =>
        [...result.media]
          .filter(
            (item) => item.media.status === "ready" && item.media.mime_type.startsWith("image/"),
          )
          .sort(
            (left, right) =>
              Number(right.is_cover) - Number(left.is_cover) || left.sort_order - right.sort_order,
          )
          .map((item) => mediaToSelection(names.get(result.productId), item)),
      );
      setOptions(nextOptions);
      setFailedProducts(results.filter((result) => result.failed).length);
      setState("ready");
    });
    return () => {
      cancelled = true;
    };
  }, [items, open]);

  if (!open) return null;

  const allOptions = [...localOptions, ...options];
  const selectedKeys = new Set(selected.map((image) => image.key));
  const toggle = (option: QuoteReferenceImageSelection) => {
    if (selectedKeys.has(option.key)) {
      onSelectionChange(selected.filter((image) => image.key !== option.key));
      setLimitMessage(null);
      return;
    }
    if (selected.length >= MAX_REFERENCE_IMAGES) {
      setLimitMessage(`Puedes incluir hasta ${MAX_REFERENCE_IMAGES} imágenes por presupuesto.`);
      return;
    }
    onSelectionChange([...selected, option]);
    setLimitMessage(null);
  };

  function addLocalImage(file: File | undefined) {
    if (!file) return;
    if (!LOCAL_IMAGE_TYPES.has(file.type) || file.size > MAX_LOCAL_IMAGE_BYTES) {
      setLimitMessage(
        "La imagen adjunta debe ser AVIF, GIF, JPEG, PNG o WebP y pesar hasta 5 MiB.",
      );
      return;
    }
    if (selected.length >= MAX_REFERENCE_IMAGES) {
      setLimitMessage(`Puedes incluir hasta ${MAX_REFERENCE_IMAGES} imágenes por presupuesto.`);
      return;
    }
    if (typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
      setLimitMessage("Este navegador no permite adjuntar una imagen temporal.");
      return;
    }
    const key = `local:${
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${Date.now()}-${file.name}`
    }`;
    const url = URL.createObjectURL(file);
    const selection: QuoteReferenceImageSelection = {
      key,
      url,
      label: file.name,
      altText: `Referencia adjunta ${file.name}`,
      width: 1200,
      height: 800,
    };
    localUrls.current.set(key, url);
    setLocalOptions((current) => [...current, selection]);
    onSelectionChange([...selected, selection]);
    setLimitMessage(null);
  }

  return (
    <section className="quote-reference-images" aria-labelledby="quote-reference-images-title">
      <div className="quote-reference-images__head">
        <div>
          <h3 id="quote-reference-images-title">Imágenes de referencia</h3>
          <p>Opcional. Las seleccionadas se añadirán en una segunda página del PDF.</p>
        </div>
        <Badge tone="neutral">
          {selected.length}/{MAX_REFERENCE_IMAGES}
        </Badge>
      </div>
      <div className="quote-reference-images__upload">
        <label className="publiex-button publiex-button--secondary publiex-button--sm">
          <Upload size={15} aria-hidden="true" />
          Adjuntar imagen
          <input
            type="file"
            accept="image/avif,image/gif,image/jpeg,image/png,image/webp"
            onChange={(event) => {
              addLocalImage(event.target.files?.[0]);
              event.currentTarget.value = "";
            }}
            disabled={selected.length >= MAX_REFERENCE_IMAGES}
          />
        </label>
        <span>Solo se usa en este PDF y no se guarda como imagen del catálogo.</span>
      </div>
      {state === "loading" ? (
        <p className="quote-reference-images__message" role="status">
          Cargando imágenes disponibles…
        </p>
      ) : allOptions.length === 0 ? (
        <p className="quote-reference-images__message" role="status">
          No hay imágenes listas para los productos de este presupuesto.
        </p>
      ) : (
        <div
          className="quote-reference-images__grid"
          role="group"
          aria-label="Imágenes disponibles"
        >
          {allOptions.map((option) => {
            const isSelected = selectedKeys.has(option.key);
            const previewFailed = previewFailures.has(option.key);
            return (
              <label
                className={`quote-reference-images__option${isSelected ? " is-selected" : ""}`}
                key={option.key}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => toggle(option)}
                  disabled={!isSelected && selected.length >= MAX_REFERENCE_IMAGES}
                  aria-label={`Incluir ${option.label}`}
                />
                <span className="quote-reference-images__preview">
                  {previewFailed ? (
                    <span role="img" aria-label={`No se pudo mostrar ${option.label}`}>
                      <ImageOff size={20} aria-hidden="true" />
                    </span>
                  ) : (
                    <img
                      src={option.url}
                      alt={option.altText ?? option.label}
                      loading="lazy"
                      decoding="async"
                      onError={() =>
                        setPreviewFailures((current) => new Set([...current, option.key]))
                      }
                    />
                  )}
                </span>
                <span className="quote-reference-images__copy">
                  <strong>{option.label}</strong>
                  <small>
                    {option.width} × {option.height}
                  </small>
                </span>
              </label>
            );
          })}
        </div>
      )}
      {failedProducts > 0 ? (
        <p className="quote-reference-images__hint" role="status">
          No se pudieron consultar las imágenes de {failedProducts} producto(s); el presupuesto
          sigue disponible sin esas referencias.
        </p>
      ) : null}
      {limitMessage ? (
        <p className="quote-reference-images__hint" role="alert">
          {limitMessage}
        </p>
      ) : null}
    </section>
  );
}
