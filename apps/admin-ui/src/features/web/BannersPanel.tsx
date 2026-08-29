import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

import { Badge, Button, Input, Switch, Textarea } from "@publiex/ui";
import type {
  CreateWebsiteBannerRequest,
  PatchWebsiteBannerRequest,
  WebsiteBanner,
} from "@publiex/api-contract";
import { ChevronDown, ChevronUp, ImageOff, Pencil, Plus, Trash2 } from "lucide-react";

interface BannerDraft {
  title: string;
  subtitle: string;
  product_id: string;
  link_url: string;
  position: string;
  is_active: boolean;
}

export interface BannersPanelProps {
  readonly banners: readonly WebsiteBanner[];
  readonly saving?: boolean;
  readonly onCreate: (input: CreateWebsiteBannerRequest) => void;
  readonly onUpdate: (id: string, input: PatchWebsiteBannerRequest, revision: number) => void;
  readonly onDelete: (id: string, revision: number) => void;
  readonly onReorder: (ids: readonly string[]) => void;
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

export function BannersPanel({
  banners,
  saving = false,
  onCreate,
  onUpdate,
  onDelete,
  onReorder,
}: BannersPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<BannerDraft>(() => emptyDraft(banners.length));

  const editingBanner = useMemo(
    () => banners.find((banner) => banner.id === editingId) ?? null,
    [banners, editingId],
  );

  useEffect(() => {
    if (editingBanner) setDraft(draftFromBanner(editingBanner));
  }, [editingBanner]);

  function openCreate() {
    setEditingId(null);
    setEditorOpen(true);
    setDraft(emptyDraft(banners.length));
  }

  function openEdit(banner: WebsiteBanner) {
    setEditingId(banner.id);
    setEditorOpen(true);
    setDraft(draftFromBanner(banner));
  }

  function closeEditor() {
    setEditingId(null);
    setEditorOpen(false);
    setDraft(emptyDraft(banners.length));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = draft.title.trim();
    if (!title) return;
    const parsedPosition = Number(draft.position);
    const position =
      Number.isSafeInteger(parsedPosition) && parsedPosition >= 0 ? parsedPosition : 0;
    const common = {
      title,
      subtitle: normalizeNullable(draft.subtitle),
      product_id: normalizeNullable(draft.product_id),
      link_url: normalizeNullable(draft.link_url),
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

  return (
    <section className="page__panel web-banners" role="tabpanel" aria-label="Banners">
      <div className="page__panel-head web-banners__header">
        <div>
          <h2>Banners</h2>
          <p className="web-panel__hint">
            Administra el contenido y el orden. La imagen se enlazará desde R2 en el corte online.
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
                Los campos de imagen quedan pendientes de la integración R2.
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
            <Input
              label="Producto (ID opcional)"
              value={draft.product_id}
              onChange={(event) =>
                setDraft((current) => ({ ...current, product_id: event.target.value }))
              }
              maxLength={200}
              hint="Se mostrará el nombre cuando el producto exista."
            />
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
              label="Enlace seguro (opcional)"
              value={draft.link_url}
              onChange={(event) =>
                setDraft((current) => ({ ...current, link_url: event.target.value }))
              }
              maxLength={500}
              placeholder="/productos o https://…"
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
              <div className="web-banner-card__media" aria-label="Imagen pendiente de R2">
                <ImageOff size={20} aria-hidden="true" />
                <span>Imagen pendiente</span>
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
              <div className="web-banner-card__actions" aria-label={`Acciones de ${banner.title}`}>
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
                  onClick={() => onDelete(banner.id, banner.revision)}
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
  );
}
