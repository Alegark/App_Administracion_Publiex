import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";

import type {
  CreateMarketingTemplateRequest,
  MarketingTemplate,
  PatchMarketingTemplateRequest,
} from "@publiex/api-contract";
import { Badge, Button, Input, Modal, Switch, Textarea, useToast } from "@publiex/ui";
import { Archive, FileText, Pencil, Plus, RefreshCw, Sparkles } from "lucide-react";

import { mutationErrorMessage } from "../../app/mutation-guard";
import {
  archiveMarketingTemplate,
  createMarketingTemplate,
  listMarketingTemplates,
  MarketingTemplateUpdateError,
  updateMarketingTemplate,
} from "./marketing-api";

type TemplatesStatus = "loading" | "ready" | "error";

interface TemplateDraft {
  readonly name: string;
  readonly subject_template: string;
  readonly body_template: string;
  readonly is_active: boolean;
}

export interface MarketingTemplatesPanelProps {
  readonly load?: () => Promise<MarketingTemplate[]>;
  readonly create?: (input: CreateMarketingTemplateRequest) => Promise<MarketingTemplate>;
  readonly update?: (
    id: string,
    revision: number,
    patch: PatchMarketingTemplateRequest,
  ) => Promise<MarketingTemplate>;
  readonly archive?: (id: string, revision: number) => Promise<MarketingTemplate>;
  readonly onUse?: (template: MarketingTemplate) => void;
}

const emptyDraft = (): TemplateDraft => ({
  name: "",
  subject_template: "",
  body_template: "",
  is_active: true,
});

function draftFromTemplate(template: MarketingTemplate): TemplateDraft {
  return {
    name: template.name,
    subject_template: template.subject_template,
    body_template: template.body_template,
    is_active: template.is_active,
  };
}

function templateDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sin fecha";
  return new Intl.DateTimeFormat("es-VE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function MarketingTemplatesPanel({
  load = listMarketingTemplates,
  create = createMarketingTemplate,
  update = updateMarketingTemplate,
  archive = archiveMarketingTemplate,
  onUse,
}: MarketingTemplatesPanelProps) {
  const { toast } = useToast();
  const [status, setStatus] = useState<TemplatesStatus>("loading");
  const [templates, setTemplates] = useState<MarketingTemplate[]>([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<MarketingTemplate | null>(null);
  const [draft, setDraft] = useState<TemplateDraft>(() => emptyDraft());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | undefined>();
  const [archiveTarget, setArchiveTarget] = useState<MarketingTemplate | null>(null);

  const loadTemplates = useCallback(async () => {
    setStatus("loading");
    setError(undefined);
    try {
      setTemplates(await load());
      setStatus("ready");
    } catch {
      setTemplates([]);
      setStatus("error");
      setError("No se pudieron cargar las plantillas.");
    }
  }, [load]);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  const sortedTemplates = useMemo(
    () =>
      [...templates].sort((left, right) => {
        if (left.is_active !== right.is_active) return left.is_active ? -1 : 1;
        return right.updated_at.localeCompare(left.updated_at) || left.id.localeCompare(right.id);
      }),
    [templates],
  );

  function openCreate() {
    setEditingTemplate(null);
    setDraft(emptyDraft());
    setFormError(undefined);
    setEditorOpen(true);
  }

  function openEdit(template: MarketingTemplate) {
    setEditingTemplate(template);
    setDraft(draftFromTemplate(template));
    setFormError(undefined);
    setEditorOpen(true);
  }

  function closeEditor(force = false) {
    if (saving && !force) return;
    setEditorOpen(false);
    setEditingTemplate(null);
    setDraft(emptyDraft());
    setFormError(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = draft.name.trim();
    const subjectTemplate = draft.subject_template.trim();
    const bodyTemplate = draft.body_template.trim();
    if (!name || !subjectTemplate || !bodyTemplate) {
      setFormError("Completa el nombre, el asunto y el cuerpo de la plantilla.");
      return;
    }
    setSaving(true);
    setFormError(undefined);
    try {
      const saved = editingTemplate
        ? await update(editingTemplate.id, editingTemplate.revision, {
            name,
            subject_template: subjectTemplate,
            body_template: bodyTemplate,
            is_active: draft.is_active,
          })
        : await create({
            name,
            subject_template: subjectTemplate,
            body_template: bodyTemplate,
            is_active: draft.is_active,
          });
      setTemplates((current) => {
        const withoutSaved = current.filter((template) => template.id !== saved.id);
        return [saved, ...withoutSaved];
      });
      closeEditor(true);
      toast(editingTemplate ? "Plantilla actualizada." : "Plantilla creada.", "success");
    } catch (mutationError) {
      if (
        mutationError instanceof MarketingTemplateUpdateError &&
        (mutationError.status === 409 || mutationError.code === "REVISION_CONFLICT")
      ) {
        setFormError("La plantilla cambió en otra sesión. Recarga la lista y vuelve a intentarlo.");
        return;
      }
      setFormError(
        mutationErrorMessage(mutationError, "No se pudo guardar la plantilla. Inténtalo de nuevo."),
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(template: MarketingTemplate) {
    if (saving) return;
    setSaving(true);
    try {
      const updated = await update(template.id, template.revision, {
        is_active: !template.is_active,
      });
      setTemplates((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      toast(updated.is_active ? "Plantilla activada." : "Plantilla desactivada.", "success");
    } catch (mutationError) {
      toast(
        mutationErrorMessage(mutationError, "No se pudo cambiar el estado de la plantilla."),
        "warning",
      );
    } finally {
      setSaving(false);
    }
  }

  async function confirmArchive() {
    if (!archiveTarget || saving) return;
    const target = archiveTarget;
    setSaving(true);
    try {
      await archive(target.id, target.revision);
      setTemplates((current) => current.filter((template) => template.id !== target.id));
      setArchiveTarget(null);
      toast("Plantilla archivada.", "success");
    } catch (mutationError) {
      toast(mutationErrorMessage(mutationError, "No se pudo archivar la plantilla."), "warning");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <section
        className="page__panel marketing-templates"
        aria-labelledby="marketing-templates-title"
      >
        <div className="page__panel-head marketing-templates__header">
          <div>
            <h2 id="marketing-templates-title">Plantillas</h2>
            <p className="marketing-panel__hint">
              Guarda asuntos y mensajes reutilizables para tus campañas. Aquí no se envía ningún
              correo.
            </p>
          </div>
          <Button size="sm" onClick={openCreate} disabled={saving}>
            <Plus size={15} aria-hidden="true" />
            Nueva plantilla
          </Button>
        </div>

        {status === "loading" ? (
          <p className="marketing-templates__state" role="status" aria-live="polite">
            <RefreshCw size={16} aria-hidden="true" />
            Cargando plantillas…
          </p>
        ) : status === "error" ? (
          <div
            className="marketing-templates__state marketing-templates__state--error"
            role="alert"
          >
            <p>{error ?? "No se pudieron cargar las plantillas."}</p>
            <Button size="sm" variant="secondary" onClick={() => void loadTemplates()}>
              <RefreshCw size={15} aria-hidden="true" />
              Reintentar
            </Button>
          </div>
        ) : sortedTemplates.length === 0 ? (
          <div className="marketing-templates__empty">
            <FileText size={22} aria-hidden="true" />
            <div>
              <strong>Aún no hay plantillas guardadas</strong>
              <p>Crea una para reutilizar mensajes sin copiar y pegar contenido.</p>
            </div>
          </div>
        ) : (
          <div className="marketing-templates__list">
            {sortedTemplates.map((template) => (
              <article className="marketing-template-card" key={template.id}>
                <div className="marketing-template-card__content">
                  <div className="marketing-template-card__heading">
                    <div>
                      <h3>{template.name}</h3>
                      <p>Actualizada el {templateDate(template.updated_at)}</p>
                    </div>
                    <Badge tone={template.is_active ? "success" : "neutral"}>
                      {template.is_active ? "Activa" : "Inactiva"}
                    </Badge>
                  </div>
                  <dl className="marketing-template-card__details">
                    <div>
                      <dt>Asunto</dt>
                      <dd>{template.subject_template}</dd>
                    </div>
                    <div>
                      <dt>Mensaje</dt>
                      <dd>{template.body_template}</dd>
                    </div>
                  </dl>
                </div>
                <div
                  className="marketing-template-card__actions"
                  aria-label={`Acciones para ${template.name}`}
                >
                  {onUse ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onUse(template)}
                      disabled={saving}
                    >
                      <Sparkles size={14} aria-hidden="true" />
                      Usar en campaña
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => openEdit(template)}
                    disabled={saving}
                  >
                    <Pencil size={14} aria-hidden="true" />
                    Editar
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void toggleActive(template)}
                    disabled={saving}
                  >
                    {template.is_active ? "Desactivar" : "Activar"}
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setArchiveTarget(template)}
                    disabled={saving}
                  >
                    <Archive size={14} aria-hidden="true" />
                    Archivar
                  </Button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={editorOpen}
        onClose={closeEditor}
        title={editingTemplate ? "Editar plantilla" : "Nueva plantilla"}
        className="marketing-template-modal"
        footer={
          <>
            <Button variant="secondary" onClick={() => closeEditor()} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" form="marketing-template-form" disabled={saving}>
              {saving ? "Guardando…" : editingTemplate ? "Guardar cambios" : "Crear plantilla"}
            </Button>
          </>
        }
      >
        <form id="marketing-template-form" className="marketing-template-form" onSubmit={submit}>
          {formError ? (
            <p className="marketing-templates__form-error" role="alert" aria-live="assertive">
              {formError}
            </p>
          ) : null}
          <Input
            label="Nombre interno"
            value={draft.name}
            maxLength={160}
            onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
            placeholder="Ej. Reactivación de clientes"
            required
          />
          <Input
            label="Asunto de correo"
            value={draft.subject_template}
            maxLength={200}
            onChange={(event) =>
              setDraft((current) => ({ ...current, subject_template: event.target.value }))
            }
            placeholder="Hola {{nombre}}, tenemos novedades"
            hint="Puedes dejar variables como {{nombre}} para resolverlas al preparar la campaña."
            required
          />
          <Textarea
            label="Cuerpo del mensaje"
            value={draft.body_template}
            maxLength={20_000}
            rows={9}
            onChange={(event) =>
              setDraft((current) => ({ ...current, body_template: event.target.value }))
            }
            placeholder="Escribe el mensaje que reutilizarás en tus campañas…"
            hint="El texto se guarda como plantilla. El envío y el proveedor se configuran en otro corte."
            required
          />
          <Switch
            checked={draft.is_active}
            label="Disponible para usar en campañas"
            onCheckedChange={(checked) =>
              setDraft((current) => ({ ...current, is_active: checked }))
            }
            disabled={saving}
          />
        </form>
      </Modal>

      <Modal
        open={Boolean(archiveTarget)}
        onClose={() => {
          if (!saving) setArchiveTarget(null);
        }}
        title="Archivar plantilla"
        className="marketing-template-confirm-modal"
        footer={
          <>
            <Button variant="secondary" onClick={() => setArchiveTarget(null)} disabled={saving}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={() => void confirmArchive()} disabled={saving}>
              {saving ? "Archivando…" : "Archivar plantilla"}
            </Button>
          </>
        }
      >
        <p className="marketing-template-confirm">
          {archiveTarget
            ? `“${archiveTarget.name}” dejará de aparecer en la lista y no podrá usarse en nuevas campañas.`
            : ""}
        </p>
      </Modal>
    </>
  );
}
