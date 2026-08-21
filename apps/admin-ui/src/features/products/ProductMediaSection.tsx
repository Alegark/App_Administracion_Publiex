import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";

import type { MediaObject } from "@publiex/api-contract";
import { Badge, Button } from "@publiex/ui";
import { ArrowDown, ArrowUp, ImagePlus, Star, Trash2 } from "lucide-react";

import {
  deleteProductMedia,
  listProductMedia,
  patchProductMedia,
  uploadProductMedia,
} from "./product-media-api";

interface ProductMediaSectionProps {
  productId: string | null;
  readOnly: boolean;
}

export function ProductMediaSection({ productId, readOnly }: ProductMediaSectionProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [media, setMedia] = useState<MediaObject[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "uploading" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!productId) {
      setMedia([]);
      return;
    }
    setStatus("loading");
    void listProductMedia(productId)
      .then((items) => {
        if (!cancelled) {
          setMedia(items);
          setStatus("idle");
        }
      })
      .catch((loadError) => {
        if (!cancelled) {
          setError(
            loadError instanceof Error ? loadError.message : "No se pudieron cargar las imágenes.",
          );
          setStatus("error");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !productId || readOnly) return;
    setError(null);
    setStatus("uploading");
    try {
      const uploaded = await uploadProductMedia(productId, file);
      setMedia((current) => [
        ...current,
        { ...uploaded, sort_order: current.length, is_cover: current.length === 0 },
      ]);
      setStatus("idle");
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "No se pudo subir la imagen.");
      setStatus("error");
    }
  }

  async function patch(mediaId: string, change: Parameters<typeof patchProductMedia>[2]) {
    if (!productId) return;
    try {
      setError(null);
      setMedia(await patchProductMedia(productId, mediaId, change));
    } catch (patchError) {
      setError(
        patchError instanceof Error ? patchError.message : "No se pudo actualizar la imagen.",
      );
    }
  }

  async function remove(item: MediaObject) {
    if (!productId || !window.confirm(`¿Eliminar la imagen “${item.original_filename}”?`)) return;
    try {
      setError(null);
      await deleteProductMedia(productId, item.id);
      setMedia((current) =>
        current
          .filter((candidate) => candidate.id !== item.id)
          .map((candidate, index) => ({ ...candidate, sort_order: index, is_cover: index === 0 })),
      );
    } catch (removeError) {
      setError(
        removeError instanceof Error ? removeError.message : "No se pudo eliminar la imagen.",
      );
    }
  }

  return (
    <section className="product-editor__section" aria-labelledby="product-media-title">
      <div className="product-editor__section-head">
        <div>
          <h3 id="product-media-title">Imágenes del producto</h3>
          <p>
            La primera imagen es la portada. Puedes moverla, cambiarla o eliminarla sin guardar
            Base64.
          </p>
        </div>
        {!readOnly && productId ? (
          <>
            <input
              ref={inputRef}
              className="product-media__input"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
              onChange={onFileChange}
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => inputRef.current?.click()}
              disabled={status === "uploading"}
            >
              <ImagePlus size={14} aria-hidden="true" />
              {status === "uploading" ? "Subiendo…" : "Subir imagen"}
            </Button>
          </>
        ) : null}
      </div>
      {!productId ? (
        <p className="product-editor__empty">Guarda el producto para añadir imágenes.</p>
      ) : null}
      {status === "loading" ? <p className="product-editor__empty">Cargando imágenes…</p> : null}
      {error ? (
        <p className="product-editor__error" role="alert">
          {error}
        </p>
      ) : null}
      {productId && status !== "loading" && media.length === 0 ? (
        <p className="product-editor__empty">Todavía no hay imágenes.</p>
      ) : null}
      {media.length > 0 ? (
        <div className="product-media__grid">
          {media.map((item, index) => (
            <article className="product-media__card" key={item.id}>
              <div className="product-media__preview">
                <img src={item.url} alt={item.alt_text ?? item.original_filename} loading="lazy" />
                {item.is_cover ? (
                  <Badge tone="brand">
                    <Star size={12} aria-hidden="true" /> Portada
                  </Badge>
                ) : null}
              </div>
              <div className="product-media__body">
                <strong title={item.original_filename}>{item.original_filename}</strong>
                <span>
                  {Math.ceil(item.size_bytes / 1024)} KB · {item.mime_type.replace("image/", "")}
                </span>
                <div className="product-media__actions">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => void patch(item.id, { sort_order: Math.max(0, index - 1) })}
                    disabled={readOnly || index === 0}
                    aria-label="Mover imagen arriba"
                  >
                    <ArrowUp size={14} />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void patch(item.id, { sort_order: Math.min(media.length - 1, index + 1) })
                    }
                    disabled={readOnly || index === media.length - 1}
                    aria-label="Mover imagen abajo"
                  >
                    <ArrowDown size={14} />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => void patch(item.id, { is_cover: true })}
                    disabled={readOnly || item.is_cover}
                  >
                    <Star size={14} /> Portada
                  </Button>
                  {!readOnly ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="product-media__delete"
                      onClick={() => void remove(item)}
                      aria-label="Eliminar imagen"
                    >
                      <Trash2 size={14} />
                    </Button>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
