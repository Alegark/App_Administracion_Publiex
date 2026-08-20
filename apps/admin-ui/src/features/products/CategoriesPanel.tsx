import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";

import type { Category, CreateCategoryRequest, PatchCategoryRequest } from "@publiex/api-contract";
import { Badge, Button, Input, Modal, Switch } from "@publiex/ui";
import { Pencil, Plus, RefreshCw } from "lucide-react";

import { createCategory, listCategories, updateCategory } from "./categories-api";
import "./categories.css";

type LoadState = "loading" | "ready" | "error";

interface CategoryFormState {
  name: string;
  slug: string;
  is_active: boolean;
}

const EMPTY_FORM: CategoryFormState = { name: "", slug: "", is_active: true };

function toForm(category: Category | null): CategoryFormState {
  return category
    ? { name: category.name, slug: category.slug, is_active: category.is_active }
    : EMPTY_FORM;
}

export function CategoriesPanel() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [status, setStatus] = useState<LoadState>("loading");
  const [error, setError] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setStatus("loading");
    setError(null);
    try {
      setCategories(await listCategories());
      setStatus("ready");
    } catch (loadError) {
      setStatus("error");
      setError(
        loadError instanceof Error ? loadError.message : "No se pudieron cargar las categorias.",
      );
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openCreate() {
    setFormOpen(true);
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError(null);
  }

  function openEdit(category: Category) {
    setFormOpen(true);
    setEditing(category);
    setForm(toForm(category));
    setFormError(null);
  }

  function closeForm() {
    if (!saving) {
      setFormOpen(false);
      setEditing(null);
      setFormError(null);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = form.name.trim();
    if (!name) {
      setFormError("El nombre es obligatorio.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        const patch: PatchCategoryRequest = {
          name,
          ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
          is_active: form.is_active,
        };
        await updateCategory(editing.id, editing.revision, patch);
      } else {
        const input: CreateCategoryRequest = {
          name,
          ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
        };
        await createCategory(input);
      }
      setFormOpen(false);
      setEditing(null);
      await load();
    } catch (saveError) {
      setFormError(
        saveError instanceof Error ? saveError.message : "No se pudo guardar la categoria.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(category: Category) {
    try {
      const updated = await updateCategory(category.id, category.revision, {
        is_active: !category.is_active,
      });
      setCategories((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch (toggleError) {
      setError(
        toggleError instanceof Error ? toggleError.message : "No se pudo actualizar la categoria.",
      );
    }
  }

  return (
    <div className="categories-panel">
      <header className="page__header">
        <div className="page__heading">
          <h1>Categorías</h1>
          <p>Taxonomía del catálogo · {categories.length} registradas</p>
        </div>
        <div className="page__actions">
          <Button onClick={openCreate}>
            <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
            Nueva categoría
          </Button>
        </div>
      </header>

      <section className="page__panel" aria-label="Lista de categorías" aria-live="polite">
        <div className="page__panel-head categories-panel__head">
          <h2>Categorías del catálogo</h2>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void load()}
            disabled={status === "loading"}
            aria-label="Actualizar categorías"
          >
            <RefreshCw size={15} aria-hidden="true" />
            Actualizar
          </Button>
        </div>

        {status === "loading" ? (
          <p className="categories-panel__message" role="status">
            Cargando categorías…
          </p>
        ) : status === "error" ? (
          <div className="categories-panel__message" role="alert">
            <p>{error ?? "No se pudieron cargar las categorías."}</p>
            <Button variant="secondary" onClick={() => void load()}>
              Reintentar
            </Button>
          </div>
        ) : categories.length === 0 ? (
          <p className="categories-panel__message" role="status">
            Todavía no hay categorías. Crea la primera para organizar los productos.
          </p>
        ) : (
          <ul className="categories-list">
            {categories.map((category) => (
              <li key={category.id} className="categories-list__row">
                <div className="categories-list__main">
                  <strong>{category.name}</strong>
                  <code>{category.slug}</code>
                </div>
                <Badge tone={category.is_active ? "success" : "neutral"}>
                  {category.is_active ? "Activa" : "Inactiva"}
                </Badge>
                <div className="categories-list__actions">
                  <Button size="sm" variant="secondary" onClick={() => openEdit(category)}>
                    <Pencil size={14} aria-hidden="true" />
                    Editar
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => void toggleActive(category)}>
                    {category.is_active ? "Desactivar" : "Activar"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Modal
        open={formOpen}
        onClose={closeForm}
        title={editing ? "Editar categoría" : "Nueva categoría"}
        className="categories-modal"
        footer={
          <>
            <Button variant="secondary" onClick={closeForm} disabled={saving}>
              Cancelar
            </Button>
            <Button type="submit" form="category-form" disabled={saving}>
              {saving ? "Guardando…" : "Guardar"}
            </Button>
          </>
        }
      >
        <form id="category-form" className="categories-form" onSubmit={save}>
          <Input
            label="Nombre"
            value={form.name}
            onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
            maxLength={120}
            autoFocus
            error={formError ?? undefined}
          />
          <Input
            label="Slug"
            hint="Opcional. Se genera automáticamente a partir del nombre."
            value={form.slug}
            onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))}
            maxLength={200}
          />
          {editing ? (
            <Switch
              checked={form.is_active}
              label={form.is_active ? "Categoría activa" : "Categoría inactiva"}
              onCheckedChange={(checked) =>
                setForm((current) => ({ ...current, is_active: checked }))
              }
            />
          ) : null}
        </form>
      </Modal>
    </div>
  );
}
