import { useCallback, useEffect, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";

import type {
  Banner,
  CreateBannerRequest,
  MediaObject,
  PatchBannerRequest,
} from "@publiex/api-contract";
import { Badge, Button, Input, Modal, Select, ServiceStatusIndicator, Switch } from "@publiex/ui";
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Image as ImageIcon,
  Pencil,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  TrendingUp,
  Upload,
} from "lucide-react";

import { listProducts } from "../products/products-api";
import {
  createBanner,
  deleteBanner,
  deleteBannerMedia,
  listBanners,
  patchBannerMedia,
  updateBanner,
  uploadBannerMedia,
} from "./banners-api";
import { exchangeRate, publication } from "./web-data";
import "./web.css";

type LoadState = "loading" | "ready" | "error";

interface BannerFormState {
  title: string;
  productId: string;
  linkUrl: string;
  position: string;
  isActive: boolean;
}

const EMPTY_FORM: BannerFormState = {
  title: "",
  productId: "",
  linkUrl: "",
  position: "0",
  isActive: true,
};

function formFromBanner(banner: Banner): BannerFormState {
  return {
    title: banner.title,
    productId: banner.product_id ?? "",
    linkUrl: banner.link_url ?? "",
    position: String(banner.position),
    isActive: banner.is_active,
  };
}

function replaceBanner(current: Banner[], next: Banner): Banner[] {
  return current.map((banner) => (banner.id === next.id ? next : banner));
}

function replaceBannerMedia(current: Banner[], id: string, media: MediaObject[]): Banner[] {
  return current.map((banner) => (banner.id === id ? { ...banner, media } : banner));
}

export function WebPage() {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [status, setStatus] = useState<LoadState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Banner | null>(null);
  const [form, setForm] = useState<BannerFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [productOptions, setProductOptions] = useState<Array<{ value: string; label: string }>>([]);

  const loadBanners = useCallback(async () => {
    setStatus("loading");
    setError(null);
    try {
      setBanners(await listBanners());
      setStatus("ready");
    } catch (loadError) {
      setStatus("error");
      setError(
        loadError instanceof Error ? loadError.message : "No se pudieron cargar los banners.",
      );
    }
  }, []);

  useEffect(() => {
    void loadBanners();
    void listProducts({ visibility: "all", availability: "all", limit: 100, offset: 0 })
      .then((result) =>
        setProductOptions(
          result.products.map((product) => ({ value: product.id, label: product.name })),
        ),
      )
      .catch(() => setProductOptions([]));
  }, [loadBanners]);

  function openCreate() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(banner: Banner) {
    setEditing(banner);
    setForm(formFromBanner(banner));
    setFormError(null);
    setFormOpen(true);
  }

  function closeForm() {
    if (!saving) {
      setFormOpen(false);
      setEditing(null);
      setFormError(null);
    }
  }

  async function saveBanner(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = form.title.trim();
    const position = Number(form.position);
    if (!title) {
      setFormError("El título es obligatorio.");
      return;
    }
    if (!Number.isSafeInteger(position) || position < 0) {
      setFormError("La posición debe ser un número entero igual o mayor que cero.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        const patch: PatchBannerRequest = {
          title,
          product_id: form.productId || null,
          link_url: form.linkUrl.trim() || null,
          position,
          is_active: form.isActive,
        };
        const updated = await updateBanner(editing.id, editing.revision, patch);
        setBanners((current) => replaceBanner(current, updated));
      } else {
        const input: CreateBannerRequest = {
          title,
          ...(form.productId ? { product_id: form.productId } : {}),
          ...(form.linkUrl.trim() ? { link_url: form.linkUrl.trim() } : {}),
          position,
          is_active: form.isActive,
        };
        const created = await createBanner(input);
        setBanners((current) => [...current, created].sort((a, b) => a.position - b.position));
      }
      closeForm();
    } catch (saveError) {
      setFormError(
        saveError instanceof Error ? saveError.message : "No se pudo guardar el banner.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function removeBanner(banner: Banner) {
    if (!window.confirm(`¿Eliminar el banner “${banner.title}”?`)) return;
    setBusyKey(`delete:${banner.id}`);
    setError(null);
    try {
      await deleteBanner(banner.id, banner.revision);
      setBanners((current) => current.filter((item) => item.id !== banner.id));
    } catch (removeError) {
      setError(
        removeError instanceof Error ? removeError.message : "No se pudo eliminar el banner.",
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function uploadMedia(bannerId: string, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusyKey(`upload:${bannerId}`);
    setError(null);
    try {
      const media = await uploadBannerMedia(bannerId, file);
      setBanners((current) =>
        current.map((banner) =>
          banner.id === bannerId ? { ...banner, media: [...banner.media, media] } : banner,
        ),
      );
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "No se pudo subir la imagen.");
    } finally {
      setBusyKey(null);
    }
  }

  async function updateMedia(
    banner: Banner,
    mediaId: string,
    patch: Parameters<typeof patchBannerMedia>[2],
  ) {
    setBusyKey(`${banner.id}:${mediaId}`);
    setError(null);
    try {
      const media = await patchBannerMedia(banner.id, mediaId, patch);
      setBanners((current) => replaceBannerMedia(current, banner.id, media));
    } catch (mediaError) {
      setError(
        mediaError instanceof Error ? mediaError.message : "No se pudo actualizar la imagen.",
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function removeMedia(banner: Banner, media: MediaObject) {
    if (!window.confirm(`¿Eliminar la imagen “${media.original_filename}”?`)) return;
    setBusyKey(`${banner.id}:${media.id}`);
    setError(null);
    try {
      await deleteBannerMedia(banner.id, media.id);
      setBanners((current) =>
        replaceBannerMedia(
          current,
          banner.id,
          banner.media.filter((item) => item.id !== media.id),
        ),
      );
    } catch (mediaError) {
      setError(mediaError instanceof Error ? mediaError.message : "No se pudo eliminar la imagen.");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="page">
      <header className="page__header">
        <div className="page__heading">
          <h1>Página web</h1>
          <p>Catálogo público, tasa y banners</p>
        </div>
        <div className="page__actions">
          <Button variant="secondary">
            <ExternalLink size={16} aria-hidden="true" />
            Abrir sitio
          </Button>
        </div>
      </header>

      <div className="page__summary web-summary">
        <section className="page__panel web-rate">
          <div className="page__panel-head">
            <h2>Tasa de cambio</h2>
            <Badge tone="neutral">Actualizada {exchangeRate.updated}</Badge>
          </div>
          <div className="web-rate__value">
            <TrendingUp size={20} aria-hidden="true" />
            <strong>{exchangeRate.usd}</strong>
            <span>=</span>
            <strong>{exchangeRate.bs}</strong>
          </div>
          <Button size="sm" variant="secondary">
            <RefreshCw size={14} aria-hidden="true" />
            Actualizar
          </Button>
        </section>

        <section className="page__panel">
          <div className="page__panel-head">
            <h2>Publicación</h2>
            <ServiceStatusIndicator status="degraded" label="Error" />
          </div>
          <dl className="web-publication">
            <div>
              <dt>Productos</dt>
              <dd>{publication.products}</dd>
            </div>
            <div>
              <dt>Visibles</dt>
              <dd>{publication.visible}</dd>
            </div>
            <div>
              <dt>Imágenes</dt>
              <dd>{publication.images}</dd>
            </div>
          </dl>
          <Button size="sm" variant="secondary">
            Configurar publicación
          </Button>
        </section>
      </div>

      <section className="page__panel web-banners" aria-label="Banners" aria-live="polite">
        <div className="page__panel-head">
          <div>
            <h2>Banners</h2>
            <p className="web-banners__hint">
              Imágenes privadas en R2; el orden se publica desde este panel.
            </p>
          </div>
          <div className="web-banners__head-actions">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void loadBanners()}
              disabled={status === "loading"}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Actualizar
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus size={15} aria-hidden="true" />
              Agregar banner
            </Button>
          </div>
        </div>

        {error ? (
          <div className="web-banners__message" role="alert">
            <p>{error}</p>
            <Button size="sm" variant="secondary" onClick={() => void loadBanners()}>
              Reintentar
            </Button>
          </div>
        ) : status === "loading" ? (
          <p className="web-banners__message" role="status">
            Cargando banners…
          </p>
        ) : banners.length === 0 ? (
          <div className="web-banners__message" role="status">
            <ImageIcon size={20} aria-hidden="true" />
            <p>Aún no hay banners. Agrega el primero para preparar la portada pública.</p>
          </div>
        ) : (
          <ul className="data-list web-banners__list">
            {banners.map((banner) => {
              const inputId = `banner-upload-${banner.id}`;
              const productName = productOptions.find(
                (option) => option.value === banner.product_id,
              )?.label;
              return (
                <li key={banner.id} className="data-list__row web-banners__row">
                  <div className="web-banners__media" aria-hidden={banner.media.length > 0}>
                    {banner.media[0] ? (
                      <img src={banner.media[0].url} alt="" />
                    ) : (
                      <ImageIcon size={18} />
                    )}
                  </div>
                  <div className="data-row__main web-banners__main">
                    <div className="web-banners__title-line">
                      <strong>{banner.title}</strong>
                      <Badge tone={banner.is_active ? "success" : "neutral"}>
                        {banner.is_active ? "Activo" : "Inactivo"}
                      </Badge>
                    </div>
                    <span>
                      {productName ??
                        (banner.product_id
                          ? `Producto ${banner.product_id}`
                          : "Sin producto asociado")}
                    </span>
                    {banner.link_url ? <a href={banner.link_url}>{banner.link_url}</a> : null}
                    <div className="web-banners__media-list">
                      {banner.media.map((media, index) => (
                        <div key={media.id} className="web-banners__media-item">
                          <span>{media.original_filename}</span>
                          {media.is_cover ? (
                            <Badge tone="brand">
                              <Star size={12} /> Portada
                            </Badge>
                          ) : null}
                          <div className="web-banners__media-actions">
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busyKey !== null}
                              aria-label="Marcar como portada"
                              onClick={() => void updateMedia(banner, media.id, { is_cover: true })}
                            >
                              <Star size={13} aria-hidden="true" />
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busyKey !== null || index === 0}
                              aria-label="Mover imagen arriba"
                              onClick={() =>
                                void updateMedia(banner, media.id, {
                                  sort_order: Math.max(0, media.sort_order - 1),
                                })
                              }
                            >
                              <ArrowUp size={13} aria-hidden="true" />
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busyKey !== null || index === banner.media.length - 1}
                              aria-label="Mover imagen abajo"
                              onClick={() =>
                                void updateMedia(banner, media.id, {
                                  sort_order: media.sort_order + 1,
                                })
                              }
                            >
                              <ArrowDown size={13} aria-hidden="true" />
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busyKey !== null}
                              aria-label="Eliminar imagen"
                              onClick={() => void removeMedia(banner, media)}
                            >
                              <Trash2 size={13} aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <Badge tone="neutral">Posición {banner.position + 1}</Badge>
                  <div className="data-row__actions web-banners__actions">
                    <input
                      id={inputId}
                      className="web-banners__input"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
                      onChange={(event) => void uploadMedia(banner.id, event)}
                    />
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busyKey !== null}
                      onClick={() => document.getElementById(inputId)?.click()}
                    >
                      <Upload size={14} aria-hidden="true" />
                      Subir imagen
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => openEdit(banner)}>
                      <Pencil size={14} aria-hidden="true" />
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="web-banners__delete"
                      disabled={busyKey === `delete:${banner.id}`}
                      onClick={() => void removeBanner(banner)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      Eliminar
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Modal
        open={formOpen}
        onClose={closeForm}
        title={editing ? "Editar banner" : "Agregar banner"}
        className="web-banner-modal"
        footer={
          <>
            <Button variant="secondary" onClick={closeForm} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" form="banner-form" disabled={saving}>
              {saving ? "Guardando…" : "Guardar banner"}
            </Button>
          </>
        }
      >
        <form id="banner-form" className="web-banner-form" onSubmit={saveBanner}>
          <Input
            label="Título"
            value={form.title}
            onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
            maxLength={200}
            autoFocus
            error={formError ?? undefined}
          />
          <Select
            label="Producto asociado (opcional)"
            value={form.productId}
            onChange={(event) =>
              setForm((current) => ({ ...current, productId: event.target.value }))
            }
            options={[{ value: "", label: "Sin producto asociado" }, ...productOptions]}
          />
          <Input
            label="Enlace (opcional)"
            type="url"
            value={form.linkUrl}
            onChange={(event) =>
              setForm((current) => ({ ...current, linkUrl: event.target.value }))
            }
            maxLength={1000}
          />
          <Input
            label="Posición"
            type="number"
            min={0}
            step={1}
            value={form.position}
            onChange={(event) =>
              setForm((current) => ({ ...current, position: event.target.value }))
            }
            hint="El primer banner usa la posición 0."
          />
          <Switch
            checked={form.isActive}
            label={form.isActive ? "Banner activo" : "Banner inactivo"}
            onCheckedChange={(checked) => setForm((current) => ({ ...current, isActive: checked }))}
            disabled={saving}
          />
        </form>
      </Modal>
    </div>
  );
}
