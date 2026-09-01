import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { CustomerNote } from "@publiex/api-contract";

import { CUSTOMER_NOTE_TEXT_LIMIT } from "@publiex/api-contract";

import { CustomerNoteModal } from "./CustomerNoteModal";

const note: CustomerNote = {
  id: "note-1",
  customer_id: "customer-1",
  text: "Llamar el lunes",
  is_important: true,
  revision: 2,
  created_by: "user-1",
  created_at: "2026-08-17T12:00:00.000Z",
  updated_at: "2026-08-17T12:00:00.000Z",
};

describe("CustomerNoteModal", () => {
  it("renders a create form with the note limit and important switch", () => {
    const html = renderToString(
      createElement(CustomerNoteModal, {
        open: true,
        mode: "create",
        onSubmit: () => undefined,
        onClose: () => undefined,
      }),
    );

    expect(html).toContain("Nota");
    expect(html).toContain(`maxLength="${CUSTOMER_NOTE_TEXT_LIMIT}"`);
    expect(html).toContain("Marcar como importante");
    expect(html).toContain('aria-checked="false"');
  });

  it("initializes edit from the existing note", () => {
    const html = renderToString(
      createElement(CustomerNoteModal, {
        open: true,
        mode: "edit",
        note,
        onSubmit: () => undefined,
        onClose: () => undefined,
      }),
    );

    expect(html).toContain("Llamar el lunes");
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain("Guardar");
  });

  it("disables saving while the request is in flight", () => {
    const html = renderToString(
      createElement(CustomerNoteModal, {
        open: true,
        mode: "create",
        saving: true,
        onSubmit: () => undefined,
        onClose: () => undefined,
      }),
    );

    expect(html).toContain("Guardando…");
    expect(html).toContain("disabled");
  });

  it("keeps the visible API error inside the modal and offers no delete action", () => {
    const html = renderToString(
      createElement(CustomerNoteModal, {
        open: true,
        mode: "create",
        error: "No se pudo guardar la nota. Reintenta.",
        onSubmit: () => undefined,
        onClose: () => undefined,
      }),
    );

    expect(html).toContain("No se pudo guardar la nota. Reintenta.");
    expect(html).toContain('role="alert"');
    expect(html).not.toContain("Eliminar");
    expect(html).not.toContain("Borrar");
  });
});
