import { useEffect, useState } from "react";
import type { FormEvent } from "react";

import { Button, Modal, Switch, Textarea } from "@publiex/ui";
import { CUSTOMER_NOTE_TEXT_LIMIT } from "@publiex/api-contract";
import type { CustomerNote } from "@publiex/api-contract";

import { normalizeCustomerNoteText } from "./customer-notes";
import "./customers.css";

export type CustomerNoteModalMode = "create" | "edit";

export interface CustomerNoteModalProps {
  open: boolean;
  mode: CustomerNoteModalMode;
  note?: CustomerNote;
  saving?: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (input: { text: string; is_important: boolean }) => void;
}

export function CustomerNoteModal({
  open,
  mode,
  note,
  saving = false,
  error = null,
  onClose,
  onSubmit,
}: CustomerNoteModalProps) {
  const [text, setText] = useState(note?.text ?? "");
  const [important, setImportant] = useState(note?.is_important ?? false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setText(note?.text ?? "");
    setImportant(note?.is_important ?? false);
    setLocalError(null);
  }, [note, open]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = normalizeCustomerNoteText(text);
    if (!trimmed) {
      setLocalError("La nota no puede estar vacía.");
      return;
    }
    setLocalError(null);
    onSubmit({ text: trimmed, is_important: important });
  }

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title={mode === "create" ? "Nueva nota" : "Editar nota"}
      className="customer-note-modal"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="customer-note-form" disabled={saving}>
            {saving ? "Guardando…" : "Guardar"}
          </Button>
        </>
      }
    >
      <form id="customer-note-form" className="customer-form" onSubmit={handleSubmit}>
        <Textarea
          label="Nota"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={CUSTOMER_NOTE_TEXT_LIMIT}
          rows={4}
          required
          autoFocus
        />
        <Switch
          label="Marcar como importante"
          checked={important}
          onCheckedChange={setImportant}
          disabled={saving}
        />
        {localError || error ? (
          <p className="customer-form__error" role="alert">
            {localError ?? error}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}
