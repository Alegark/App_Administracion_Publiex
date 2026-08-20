import type {
  CreateCustomerNoteRequest,
  CustomerNote,
  PatchCustomerNoteRequest,
} from "@publiex/api-contract";

import { createCustomerNote, listCustomerNotes, updateCustomerNote } from "./customers-api";

export type CustomerNotesState =
  | { status: "loading"; notes: CustomerNote[] }
  | { status: "ready"; notes: CustomerNote[] }
  | { status: "error"; notes: CustomerNote[] };

export type CustomerNotesStateListener = (state: CustomerNotesState) => void;

export function customerNotesStateForView(
  stateCustomerId: string,
  currentCustomerId: string,
  state: CustomerNotesState,
): CustomerNotesState {
  return stateCustomerId === currentCustomerId ? state : { status: "loading", notes: [] };
}

export interface CustomerNotesApi {
  list: (customerId: string) => Promise<CustomerNote[]>;
  create: (customerId: string, input: CreateCustomerNoteRequest) => Promise<CustomerNote>;
  update: (
    customerId: string,
    noteId: string,
    revision: number,
    patch: PatchCustomerNoteRequest,
  ) => Promise<CustomerNote>;
}

const defaultNotesApi: CustomerNotesApi = {
  list: listCustomerNotes,
  create: createCustomerNote,
  update: updateCustomerNote,
};

function newestFirst(notes: CustomerNote[]): CustomerNote[] {
  return [...notes].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export function createCustomerNotesCoordinator(
  api: CustomerNotesApi = defaultNotesApi,
  publish: CustomerNotesStateListener = () => undefined,
) {
  let selectedCustomerId: string | undefined;
  let intent = 0;
  let lastPublished: CustomerNote[] = [];

  const publishState = (state: CustomerNotesState) => {
    lastPublished = state.notes;
    publish(state);
  };

  return {
    async load(customerId: string): Promise<void> {
      const loadIntent = ++intent;
      selectedCustomerId = customerId;
      publishState({ status: "loading", notes: [] });
      try {
        const notes = await api.list(customerId);
        if (loadIntent === intent && selectedCustomerId === customerId) {
          publishState({ status: "ready", notes: newestFirst(notes) });
        }
      } catch (error) {
        if (loadIntent !== intent || selectedCustomerId !== customerId) return;
        publishState({ status: "error", notes: [] });
        throw error;
      }
    },
    async create(
      customerId: string,
      input: CreateCustomerNoteRequest,
    ): Promise<CustomerNote | null> {
      if (selectedCustomerId !== customerId) return null;
      const mutationIntent = intent;
      let note: CustomerNote;
      try {
        note = await api.create(customerId, input);
      } catch (error) {
        if (mutationIntent !== intent || selectedCustomerId !== customerId) return null;
        throw error;
      }
      if (mutationIntent !== intent || selectedCustomerId !== customerId) return null;
      publishState({ status: "ready", notes: newestFirst([note, ...lastPublished]) });
      return note;
    },
    async update(
      customerId: string,
      note: CustomerNote,
      patch: PatchCustomerNoteRequest,
    ): Promise<CustomerNote | null> {
      if (selectedCustomerId !== customerId) return null;
      const mutationIntent = intent;
      let updated: CustomerNote;
      try {
        updated = await api.update(customerId, note.id, note.revision, patch);
      } catch (error) {
        if (mutationIntent !== intent || selectedCustomerId !== customerId) return null;
        throw error;
      }
      if (mutationIntent !== intent || selectedCustomerId !== customerId) return null;
      publishState({
        status: "ready",
        notes: newestFirst(
          lastPublished.map((entry) => (entry.id === updated.id ? updated : entry)),
        ),
      });
      return updated;
    },
    invalidate() {
      intent += 1;
      selectedCustomerId = undefined;
    },
  };
}

export function normalizeCustomerNoteText(value: string): string {
  return value.trim();
}

export function prepareCustomerNoteCreate(
  text: string,
  isImportant: boolean,
): CreateCustomerNoteRequest {
  return { text: normalizeCustomerNoteText(text), is_important: isImportant };
}

export function prepareCustomerNoteEdit(
  note: CustomerNote,
  text: string,
  isImportant: boolean,
): PatchCustomerNoteRequest | null {
  const nextText = normalizeCustomerNoteText(text);
  const textChanged = nextText !== note.text;
  const importantChanged = isImportant !== note.is_important;
  if (!textChanged && !importantChanged) return null;

  return {
    ...(textChanged ? { text: nextText } : {}),
    ...(importantChanged ? { is_important: isImportant } : {}),
  };
}

export function formatCustomerNoteTimestamp(value: string): string {
  return `${value.slice(0, 10)} ${value.slice(11, 16)}`;
}
