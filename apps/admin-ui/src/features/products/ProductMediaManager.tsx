import { useEffect, useState } from "react";

import type { ProductMedia } from "@publiex/api-contract";
import { Badge, Button, Input, Modal, useToast } from "@publiex/ui";
import { ArrowDown, ArrowUp, ImageOff, Save, Star, Trash2, Upload } from "lucide-react";

import {
  deleteProductMedia,
  listProductMedia,
  productMediaContentUrl,
  ProductMediaUpdateError,
  reorderProductMedia,
  setProductMediaCover,
  uploadProductMedia,
  updateProductMediaAltText,
} from "./product-media-api";

interface ProductMediaManagerProps {
  readonly productId: string | null;
  readonly readOnly: boolean;
}

type MediaStatus = "idle" | "loading" | "ready" | "error";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function mediaTitle(item: ProductMedia): string {
  return item.media.original_filename || `Imagen ${item.sort_order + 1}`;
}

interface ProductMediaPreviewProps {
  readonly productId: string;
  readonly item: ProductMedia;
}

export function ProductMediaPreview({ productId, item }: ProductMediaPreviewProps) {
  const [failed, setFailed] = useState(false);
  const title = mediaTitle(item);
  const alt = item.alt_text?.trim() || `Vista previa de ${title}`;

  return (
    <div className={`product-media__preview${failed ? " product-media__preview--error" : ""}`}>
      {failed ? (
        <span role="img" aria-label={`No se pudo mostrar ${title}`}>
          <ImageOff size={24} aria-hidden="true" />
        </span>
      ) : (
        <img
          src={productMediaContentUrl(productId, item.media_id)}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

export function ProductMediaManager({ productId, readOnly }: ProductMediaManagerProps) {
  const [media, setMedia] = useState<readonly ProductMedia[]>([]);
  const [status, setStatus] = useState<MediaStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [altDrafts, setAltDrafts] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<ProductMedia | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (!productId) {
      setMedia([]);
      setStatus("ready");
      setError(null);
      setAltDrafts({});
      setDeleteTarget(null);
      return;
    }
    let cancelled = false;
    setDeleteTarget(null);
    setStatus("loading");
    setError(null);
    void listProductMedia(productId)
      .then((items) => {
        if (cancelled) return;
        setMedia(items);
        setAltDrafts(Object.fromEntries(items.map((item) => [item.media_id, item.alt_text ?? ""])));
        setStatus("ready");
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setStatus("error");
        setError(
          loadError instanceof Error ? loadError.message : "No se pudieron cargar las imágenes.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  async function runMutation(
    key: string,
    action: () => Promise<readonly ProductMedia[]>,
    successMessage: string,
  ) {
    if (!productId || readOnly || busy) return;
    setBusy(key);
    setError(null);
    try {
      const next = await action();
      setMedia(next);
      setAltDrafts((current) => {
        const merged = { ...current };
        for (const item of next) merged[item.media_id] = item.alt_text ?? "";
        return merged;
      });
      toast(successMessage, "success");
    } catch (mutationError: unknown) {
      if (
        mutationError instanceof ProductMediaUpdateError &&
        mutationError.code === "REVISION_CONFLICT"
      ) {
        toast("Las imágenes cambiaron en otra sesión. Vuelve a cargar el producto.", "warning");
      }
      setError(
        mutationError instanceof Error
          ? mutationError.message
          : "No se pudo actualizar la gestión de imágenes.",
      );
    } finally {
      setBusy(null);
    }
  }

  function move(item: ProductMedia, direction: -1 | 1) {
    const index = media.findIndex((candidate) => candidate.media_id === item.media_id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= media.length) return;
    const next = [...media];
    const [removed] = next.splice(index, 1);
    if (!removed) return;
    next.splice(target, 0, removed);
    void runMutation(
      `move:${item.media_id}`,
      () =>
        reorderProductMedia(
          productId!,
          next.map((candidate) => candidate.media_id),
        ),
      "Orden de imágenes actualizado.",
    );
  }

  function saveAltText(item: ProductMedia) {
    const value = altDrafts[item.media_id] ?? "";
    void runMutation(
      `alt:${item.media_id}`,
      () => updateProductMediaAltText(productId!, item.media_id, value.trim() || null),
      "Texto alternativo guardado.",
    );
  }

  function remove(item: ProductMedia) {
    setDeleteTarget(item);
  }

  function confirmRemove() {
    if (!deleteTarget) return;
    const item = deleteTarget;
    setDeleteTarget(null);
    void runMutation(
      `delete:${item.media_id}`,
      () => deleteProductMedia(productId!, item.media_id),
      "Imagen eliminada del producto.",
    );
  }

  function uploadSelectedFile() {
    if (!productId || !selectedFile || readOnly || busy) return;
    void runMutation(
      "upload",
      () => uploadProductMedia(productId, selectedFile),
      "Imagen subida y asociada al producto.",
    );
    setSelectedFile(null);
  }

  return (
    <>
      <section
        className="product-editor__section product-media"
        aria-labelledby="product-media-title"
      >
        <div className="product-editor__section-head">
          <div>
            <h3 id="product-media-title">Imágenes</h3>
            <p>La portada, el orden y el texto alternativo se guardan junto al archivo en R2.</p>
          </div>
          {!readOnly && productId ? (
            <div className="product-media__upload">
              <label className="publiex-button publiex-button--secondary publiex-button--sm">
                <Upload size={15} aria-hidden="true" />
                Elegir imagen
                <input
                  type="file"
                  accept="image/avif,image/gif,image/jpeg,image/png,image/webp"
                  onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
                  disabled={Boolean(busy)}
                />
              </label>
              {selectedFile ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={uploadSelectedFile}
                  disabled={Boolean(busy)}
                >
                  Subir {selectedFile.name}
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>

        {!productId ? (
          <p className="product-editor__empty">Guarda el producto para administrar sus imágenes.</p>
        ) : status === "loading" ? (
          <p className="product-editor__message" role="status">
            Cargando imágenes…
          </p>
        ) : status === "error" ? (
          <p className="product-editor__message product-editor__message--error" role="alert">
            {error ?? "No se pudieron cargar las imágenes."}
          </p>
        ) : media.length === 0 ? (
          <div className="product-media__empty" role="status">
            <ImageOff size={24} aria-hidden="true" />
            <p>Aún no hay imágenes asociadas.</p>
            <small>Formatos permitidos: AVIF, GIF, JPEG, PNG y WebP. Tamaño máximo: 5 MiB.</small>
          </div>
        ) : (
          <ol className="product-media__list" aria-label="Imágenes del producto">
            {media.map((item, index) => {
              const isBusy = busy?.endsWith(item.media_id) || busy === `move:${item.media_id}`;
              return (
                <li className="product-media__item" key={item.media_id}>
                  <ProductMediaPreview productId={productId} item={item} />
                  <div className="product-media__content">
                    <div className="product-media__heading">
                      <div>
                        <strong>{mediaTitle(item)}</strong>
                        <span>
                          {item.media.width} × {item.media.height} ·{" "}
                          {formatBytes(item.media.size_bytes)}
                        </span>
                      </div>
                      {item.is_cover ? (
                        <Badge tone="brand">
                          <Star size={13} aria-hidden="true" /> Portada
                        </Badge>
                      ) : null}
                    </div>
                    <div className="product-media__controls">
                      <Input
                        label="Texto alternativo"
                        value={altDrafts[item.media_id] ?? ""}
                        onChange={(event) =>
                          setAltDrafts((current) => ({
                            ...current,
                            [item.media_id]: event.target.value,
                          }))
                        }
                        maxLength={1000}
                        disabled={readOnly || Boolean(busy)}
                      />
                      {!readOnly ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => saveAltText(item)}
                          disabled={Boolean(busy)}
                        >
                          <Save size={15} aria-hidden="true" />
                          Guardar ALT
                        </Button>
                      ) : null}
                    </div>
                    <div className="product-media__actions">
                      {!readOnly && !item.is_cover ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            void runMutation(
                              `cover:${item.media_id}`,
                              () => setProductMediaCover(productId, item.media_id),
                              "Portada actualizada.",
                            )
                          }
                          disabled={Boolean(busy)}
                        >
                          <Star size={15} aria-hidden="true" /> Portada
                        </Button>
                      ) : null}
                      {!readOnly ? (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => move(item, -1)}
                            disabled={Boolean(busy) || index === 0}
                            aria-label={`Mover ${mediaTitle(item)} arriba`}
                          >
                            <ArrowUp size={15} aria-hidden="true" />
                            Arriba
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => move(item, 1)}
                            disabled={Boolean(busy) || index === media.length - 1}
                            aria-label={`Mover ${mediaTitle(item)} abajo`}
                          >
                            <ArrowDown size={15} aria-hidden="true" />
                            Abajo
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => remove(item)}
                            disabled={Boolean(busy)}
                          >
                            <Trash2 size={15} aria-hidden="true" />
                            Eliminar
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                  {isBusy ? (
                    <span className="product-media__busy" role="status">
                      Guardando…
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
        {error && status === "ready" ? (
          <p className="product-editor__form-error" role="alert">
            {error}
          </p>
        ) : null}
      </section>
      <Modal
        open={deleteTarget !== null}
        onClose={() => {
          if (!busy) setDeleteTarget(null);
        }}
        title="Eliminar imagen"
        className="product-media-confirm-modal"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setDeleteTarget(null)}
              disabled={Boolean(busy)}
            >
              Cancelar
            </Button>
            <Button variant="danger" onClick={confirmRemove} disabled={Boolean(busy)} autoFocus>
              <Trash2 size={15} aria-hidden="true" />
              {busy ? "Eliminando…" : "Eliminar imagen"}
            </Button>
          </>
        }
      >
        <p className="product-media__confirm-copy">
          {deleteTarget
            ? `¿Quieres quitar “${mediaTitle(deleteTarget)}” de este producto? El archivo dejará de estar disponible en la aplicación.`
            : ""}
        </p>
      </Modal>
    </>
  );
}
