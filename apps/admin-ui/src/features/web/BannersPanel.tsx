import { useEffect, useMemo, useState, type FormEvent } from "react";

import { Badge, Button, Input, Modal, Switch, Textarea } from "@publiex/ui";
import type {
  CreateWebsiteBannerRequest,
  PatchWebsiteBannerRequest,
  ProductSummary,
  WebsiteBanner,
} from "@publiex/api-contract";
import { ChevronDown, ChevronUp, ImageOff, Pencil, Plus, Trash2, Upload } from "lucide-react";

import { listProducts } from "../products/products-api";
import { websiteBannerMediaContentUrl } from "./web-api";

interface BannerDraft {
  title: string;
  subtitle: string;
  product_id: string;
  link_url: string;
  position: string;
  is_active: boolean;
}

type PendingBannerConfirmation = {
  readonly kind: "banner";
  readonly id: string;
  readonly revision: number;
  readonly title: string;
};

export interface BannersPanelProps {
  readonly banners: readonly WebsiteBanner[];
  readonly saving?: boolean;
  readonly onCreate: (input: CreateWebsiteBannerRequest) => void;
  readonly onUpdate: (id: string, input: PatchWebsiteBannerRequest, revision: number) => void;
  readonly onDelete: (id: string, revision: number) => void;
  readonly onReorder: (ids: readonly string[]) => void;
  readonly onUpload?: (id: string, file: File) => void;
  readonly onReplace?: (id: string, file: File, revision: number) => void;
}

const emptyDraft = (position = 0): BannerDraft => ({
  title: "",
  subtitle: "",
  product_id: "",
  link_url: "",
  position: String(position),
  is_active: true,
});

function draftFromBanner(banner: WebsiteBanner): BannerDraft {
  return {
    title: banner.title,
    subtitle: banner.subtitle ?? "",
    product_id: banner.product_id ?? "",
    link_url: banner.link_url ?? "",
    position: String(banner.position),
    is_active: banner.is_active,
  };
}

function normalizeNullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function BannerMediaPreview({
  banner,
  saving,
  onUpload,
  onReplace,
}: {
  readonly banner: WebsiteBanner;
  readonly saving: boolean;
  readonly onUpload: (id: string, file: File) => void;
  readonly onReplace: (id: string, file: File, revision: number) => void;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [banner.media_id]);

  const picker = (replace: boolean) => (
    <label
      className={replace ? "web-banner-card__media-button" : "web-banner-card__upload"}
      aria-label={`${replace ? "Reemplazar" : "Subir"} imagen de ${banner.title}`}
    >
      {replace ? <Upload size={14} aria-hidden="true" /> : <Upload size={18} aria-hidden="true" />}
      <span>{replace ? "Reemplazar" : "Subir imagen"}</span>
      <input
        className="web-banner-card__upload-input"
        type="file"
        accept="image/avif,image/gif,image/jpeg,image/png,image/webp"
        disabled={saving}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!file) return;
          if (replace) onReplace(banner.id, file, banner.revision);
          else onUpload(banner.id, file);
        }}
      />
    </label>
  );

  if (!banner.media_id) return picker(false);

  return (
    <>
      {failed ? (
        <div className="web-banner-card__media-fallback">
          <ImageOff size={20} aria-hidden="true" />
          <span>Imagen no disponible</span>
        </div>
      ) : (
        <img
          src={websiteBannerMediaContentUrl(banner.id, banner.media_id)}
          alt={banner.title}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      )}
      <div className="web-banner-card__media-controls">{picker(true)}</div>
    </>
  );
}

export function BannersPanel({
  banners,
  saving = false,
  onCreate,
  onUpdate,
  onDelete,
  onReorder,
  onUpload = () => undefined,
  onReplace = () => undefined,
}: BannersPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<BannerDraft>(() => emptyDraft(banners.length));
  const [productSearch, setProductSearch] = useState("");
  const [productSuggestions, setProductSuggestions] = useState<ProductSummary[]>([]);
  const [productLoading, setProductLoading] = useState(false);
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingBannerConfirmation | null>(
    null,
  );

  const editingBanner = useMemo(
    () => banners.find((banner) => banner.id === editingId) ?? null,
    [banners, editingId],
  );

  useEffect(() => {
    if (editingBanner) setDraft(draftFromBanner(editingBanner));
  }, [editingBanner]);

  useEffect(() => {
    const query = productSearch.trim();
    if (!editorOpen || draft.product_id || query.length < 2) {
      setProductSuggestions([]);
      setProductLoading(false);
      return;
    }
    let cancelled = false;
    setProductLoading(true);
    void listProducts({
      q: query,
      is_active: true,
      is_web_visible: true,
      limit: 12,
      offset: 0,
    })
      .then((result) => {
        if (!cancelled) setProductSuggestions(result.products);
      })
      .catch(() => {
        if (!cancelled) setProductSuggestions([]);
      })
      .finally(() => {
        if (!cancelled) setProductLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [draft.product_id, editorOpen, productSearch]);

  function openCreate() {
    setEditingId(null);
    setEditorOpen(true);
    setDraft(emptyDraft(banners.length));
    setProductSearch("");
    setProductSuggestions([]);
  }

  function openEdit(banner: WebsiteBanner) {
    setEditingId(banner.id);
    setEditorOpen(true);
    setDraft(draftFromBanner(banner));
    setProductSearch(banner.product_name ?? "");
    setProductSuggestions([]);
  }

  function closeEditor() {
    setEditingId(null);
    setEditorOpen(false);
    setDraft(emptyDraft(banners.length));
    setProductSearch("");
    setProductSuggestions([]);
  }

  function chooseProduct(product: ProductSummary) {
    setDraft((current) => ({ ...current, product_id: product.id, link_url: "" }));
    setProductSearch(product.name);
    setProductSuggestions([]);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = draft.title.trim();
    if (!title) return;
    const parsedPosition = Number(draft.position);
    const position =
      Number.isSafeInteger(parsedPosition) && parsedPosition >= 0 ? parsedPosition : 0;
    const productId = normalizeNullable(draft.product_id);
    const common = {
      title,
      subtitle: normalizeNullable(draft.subtitle),
      product_id: productId,
      link_url: productId ? null : normalizeNullable(draft.link_url),
      position,
      is_active: draft.is_active,
    };
    if (editingBanner) {
      onUpdate(editingBanner.id, common, editingBanner.revision);
    } else {
      onCreate(common);
    }
    closeEditor();
  }

  function move(index: number, direction: -1 | 1) {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= banners.length) return;
    const ids = banners.map((banner) => banner.id);
    const current = ids[index];
    ids[index] = ids[nextIndex] as string;
    ids[nextIndex] = current as string;
    onReorder(ids);
  }

  function requestDeleteBanner(banner: WebsiteBanner) {
    setPendingConfirmation({
      kind: "banner",
      id: banner.id,
      revision: banner.revision,
      title: banner.title,
    });
  }

  function confirmPendingAction() {
    if (!pendingConfirmation) return;
    const target = pendingConfirmation;
    setPendingConfirmation(null);
    onDelete(target.id, target.revision);
  }

  return (
    <>
      <section className="page__panel web-banners" role="tabpanel" aria-label="Banners">
        <div className="page__panel-head web-banners__header">
          <div>
            <h2>Banners</h2>
            <p className="web-panel__hint">
              Administra contenido, imágenes y orden. Las imágenes se guardan en R2 privado.
            </p>
          </div>
          <Button size="sm" onClick={openCreate} disabled={saving}>
            <Plus size={15} aria-hidden="true" />
            Nuevo banner
          </Button>
        </div>

        {editorOpen ? (
          <form
            className={`web-banner-editor ${editingId === null ? "web-banner-editor--new" : ""}`}
            onSubmit={submit}
          >
            <div className="web-banner-editor__heading">
              <div>
                <h3>{editingBanner ? "Editar banner" : "Nuevo banner"}</h3>
                <p className="web-panel__hint">
                  Guarda primero el banner y después añade su imagen desde R2.
                </p>
              </div>
              <Button size="sm" variant="secondary" type="button" onClick={closeEditor}>
                Cancelar
              </Button>
            </div>
            <div className="web-banner-editor__grid">
              <Input
                label="Título"
                value={draft.title}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, title: event.target.value }))
                }
                maxLength={160}
                required
              />
              <div className="web-banner-editor__product-picker">
                <Input
                  label="Producto destino (opcional)"
                  value={productSearch}
                  onChange={(event) => {
                    setProductSearch(event.target.value);
                    setDraft((current) => ({ ...current, product_id: "", link_url: "" }));
                  }}
                  placeholder="Buscar por nombre"
                  maxLength={200}
                  hint="Escribe al menos dos caracteres para seleccionar un producto."
                  autoComplete="off"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={productSuggestions.length > 0}
                />
                {productLoading ? (
                  <span className="web-banner-editor__product-status">Buscando…</span>
                ) : null}
                {productSuggestions.length > 0 ? (
                  <div
                    className="web-banner-editor__product-suggestions"
                    role="listbox"
                    aria-label="Productos sugeridos"
                  >
                    {productSuggestions.map((product) => (
                      <button
                        type="button"
                        role="option"
                        key={product.id}
                        onClick={() => chooseProduct(product)}
                      >
                        <span>{product.name}</span>
                        <small>
                          {product.variant_count > 0
                            ? `${product.variant_count} variante${product.variant_count === 1 ? "" : "s"}`
                            : "Precio base"}
                        </small>
                      </button>
                    ))}
                  </div>
                ) : null}
                {draft.product_id ? (
                  <div className="web-banner-editor__selected-product">
                    <span>Destino seleccionado</span>
                    <strong>
                      {productSearch || editingBanner?.product_name || draft.product_id}
                    </strong>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((current) => ({ ...current, product_id: "", link_url: "" }))
                      }
                    >
                      Quitar selección
                    </button>
                  </div>
                ) : null}
                {draft.link_url && !draft.product_id ? (
                  <p className="web-banner-editor__legacy-link">
                    Este banner conserva un enlace existente: <code>{draft.link_url}</code>. Se
                    mantendrá mientras no selecciones un producto.
                  </p>
                ) : null}
                {!draft.product_id ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    type="button"
                    onClick={() => {
                      setProductSearch("");
                      setProductSuggestions([]);
                      setDraft((current) => ({ ...current, product_id: "", link_url: "" }));
                    }}
                  >
                    Sin destino
                  </Button>
                ) : null}
              </div>
              <Textarea
                className="web-banner-editor__wide"
                label="Subtítulo"
                value={draft.subtitle}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, subtitle: event.target.value }))
                }
                maxLength={300}
                rows={2}
              />
              <Input
                label="Posición"
                type="number"
                min={0}
                max={99}
                value={draft.position}
                onChange={(event) =>
                  setDraft((current) => ({ ...current, position: event.target.value }))
                }
                inputMode="numeric"
              />
            </div>
            <div className="web-banner-editor__footer">
              <Switch
                checked={draft.is_active}
                label="Visible en el sitio"
                onCheckedChange={(checked) =>
                  setDraft((current) => ({ ...current, is_active: checked }))
                }
                disabled={saving}
              />
              <Button type="submit" disabled={saving || !draft.title.trim()}>
                {saving ? "Guardando…" : editingBanner ? "Guardar cambios" : "Crear banner"}
              </Button>
            </div>
          </form>
        ) : null}

        {banners.length === 0 ? (
          <div className="web-banners__empty">
            <ImageOff size={22} aria-hidden="true" />
            <strong>Aún no hay banners</strong>
            <p>Agrega el primer banner para preparar la portada del sitio público.</p>
          </div>
        ) : (
          <ol className="web-banners__list" aria-label="Banners configurados">
            {banners.map((banner, index) => (
              <li className="web-banner-card" key={banner.id}>
                <div
                  className={`web-banner-card__media ${banner.media_id ? "web-banner-card__media--image" : ""}`}
                  aria-label={banner.media_id ? `Imagen de ${banner.title}` : undefined}
                >
                  <BannerMediaPreview
                    banner={banner}
                    saving={saving}
                    onUpload={onUpload}
                    onReplace={onReplace}
                  />
                </div>
                <div className="web-banner-card__content">
                  <div className="web-banner-card__title-row">
                    <div>
                      <h3>{banner.title}</h3>
                      {banner.subtitle ? <p>{banner.subtitle}</p> : null}
                    </div>
                    <Badge tone={banner.is_active ? "success" : "neutral"}>
                      {banner.is_active ? "Activo" : "Oculto"}
                    </Badge>
                  </div>
                  <dl className="web-banner-card__meta">
                    <div>
                      <dt>Producto/enlace</dt>
                      <dd>{banner.product_name ?? banner.link_url ?? "Sin destino"}</dd>
                    </div>
                    <div>
                      <dt>Posición</dt>
                      <dd>{banner.position + 1}</dd>
                    </div>
                  </dl>
                </div>
                <div
                  className="web-banner-card__actions"
                  aria-label={`Acciones de ${banner.title}`}
                >
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => move(index, -1)}
                    disabled={saving || index === 0}
                    aria-label="Subir banner"
                  >
                    <ChevronUp size={15} aria-hidden="true" />
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => move(index, 1)}
                    disabled={saving || index === banners.length - 1}
                    aria-label="Bajar banner"
                  >
                    <ChevronDown size={15} aria-hidden="true" />
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openEdit(banner)}
                    disabled={saving}
                  >
                    <Pencil size={15} aria-hidden="true" />
                    Editar
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      onUpdate(banner.id, { is_active: !banner.is_active }, banner.revision)
                    }
                    disabled={saving}
                  >
                    {banner.is_active ? "Ocultar" : "Activar"}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => requestDeleteBanner(banner)}
                    disabled={saving}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    Eliminar
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
      <Modal
        open={pendingConfirmation !== null}
        onClose={() => {
          if (!saving) setPendingConfirmation(null);
        }}
        title="Eliminar banner"
        className="web-confirm-modal"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setPendingConfirmation(null)}
              disabled={saving}
            >
              Cancelar
            </Button>
            <Button variant="danger" onClick={confirmPendingAction} disabled={saving} autoFocus>
              <Trash2 size={15} aria-hidden="true" />
              Eliminar banner
            </Button>
          </>
        }
      >
        <p className="web-confirm-modal__copy">
          {pendingConfirmation
            ? `¿Quieres eliminar “${pendingConfirmation.title}”? Podrás recrearlo, pero la eliminación será lógica.`
            : ""}
        </p>
      </Modal>
    </>
  );
}
