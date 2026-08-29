import { useEffect, useRef, useState } from "react";

import { Badge, Button, Modal, Tabs, useToast } from "@publiex/ui";
import type { Customer, CustomerNote } from "@publiex/api-contract";
import {
  Archive,
  ArrowLeft,
  FileText,
  Mail,
  MessageCircle,
  PackagePlus,
  Pencil,
  Phone,
} from "lucide-react";

import { mutationErrorMessage } from "../../app/mutation-guard";
import { archiveCustomer } from "./customers-api";
import { CustomerFormModal } from "./CustomerFormModal";
import { CustomerNoteModal } from "./CustomerNoteModal";
import { CustomerCommercialPanel } from "./customer-commercial";
import {
  summarizeCustomerOrders,
  useCustomerCommercial,
  type CustomerCommercialTab,
} from "./customer-commercial-state";
import {
  applyCustomerEditResult,
  executeWhatsAppAction,
  openWhatsAppWindow,
  resolveCustomerEmailHref,
} from "./customer-contact";
import {
  customerNotesStateForView,
  createCustomerNotesCoordinator,
  formatCustomerNoteTimestamp,
  prepareCustomerNoteCreate,
  prepareCustomerNoteEdit,
  type CustomerNotesState,
} from "./customer-notes";
import { customerDisplayName } from "./useCustomers";
import { formatOrderMoney } from "../orders/orders-data";
import "./customer-detail.css";

interface CustomerDetailPageProps {
  customer: Customer;
  onBack: () => void;
  onNavigate: (module: string) => void;
  onReload: () => void;
  onSaved: (customer: Customer) => void;
}

type CustomerTab = "resumen" | "pedidos" | "cotizaciones" | "pagos" | "datos" | "notas";

const TABS = [
  { id: "resumen", label: "Resumen" },
  { id: "pedidos", label: "Pedidos" },
  { id: "cotizaciones", label: "Cotizaciones" },
  { id: "pagos", label: "Pagos" },
  { id: "datos", label: "Datos" },
  { id: "notas", label: "Notas" },
] as const;

function typeLabel(customer: Customer): string {
  return customer.type === "empresa" ? "Empresa" : "Persona";
}

export interface ArchiveRunner {
  run: (customer: Pick<Customer, "id" | "revision">) => Promise<void>;
  invalidate: () => void;
}

export function createArchiveRunner(effects: {
  archive: (id: string, revision: number) => Promise<void>;
  onSavingChange: (saving: boolean) => void;
  onError: (message: string) => void;
  onSuccess: () => void;
}): ArchiveRunner {
  let inFlight = false;
  let token = 0;

  return {
    async run(customer) {
      if (inFlight) return;
      inFlight = true;
      const operationToken = ++token;
      effects.onSavingChange(true);
      try {
        await effects.archive(customer.id, customer.revision);
        if (token !== operationToken) return;
        inFlight = false;
        effects.onSavingChange(false);
        effects.onSuccess();
      } catch (error) {
        if (token !== operationToken) return;
        inFlight = false;
        effects.onSavingChange(false);
        effects.onError(mutationErrorMessage(error, "No se pudo archivar el cliente. Reintenta."));
      }
    },
    invalidate() {
      token += 1;
      inFlight = false;
    },
  };
}

export interface CustomerArchiveModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  saving?: boolean;
  error?: string | null;
}

export function CustomerArchiveModal({
  open,
  onClose,
  onConfirm,
  saving = false,
  error = null,
}: CustomerArchiveModalProps) {
  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title="Archivar cliente"
      className="customer-archive-modal"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="button" variant="danger" onClick={onConfirm} disabled={saving}>
            {saving ? "Archivando…" : "Archivar cliente"}
          </Button>
        </>
      }
    >
      <p className="customer-archive-modal__copy">
        Este cliente desaparece de las listas activas, pero sus relaciones históricas se conservan.
      </p>
      {error ? (
        <p className="customer-archive-modal__error" role="alert">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}

export function CustomerDetailPage({
  customer,
  onBack,
  onNavigate,
  onReload,
  onSaved,
}: CustomerDetailPageProps) {
  const { toast } = useToast();
  const [tab, setTab] = useState<CustomerTab>("datos");
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [notesState, setNotesState] = useState<CustomerNotesState>({
    status: "loading",
    notes: [],
  });
  const [notesCustomerId, setNotesCustomerId] = useState(customer.id);
  const [noteModal, setNoteModal] = useState<
    | { mode: "create"; customerId: string }
    | { mode: "edit"; customerId: string; note: CustomerNote }
    | null
  >(null);
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const noteSubmitIntentRef = useRef(0);
  const displayName = customerDisplayName(customer);
  const emailHref = resolveCustomerEmailHref(customer.email);
  const commercialTab: CustomerCommercialTab | null =
    tab === "resumen" || tab === "pedidos" || tab === "cotizaciones" || tab === "pagos"
      ? tab
      : null;
  const commercial = useCustomerCommercial(customer.id, commercialTab);
  const commercialMetrics =
    commercial.orders.status === "ready" ? summarizeCustomerOrders(commercial.orders.data) : null;
  const visibleNotesState = customerNotesStateForView(notesCustomerId, customer.id, notesState);

  const onArchiveSuccessRef = useRef<() => void>(() => undefined);
  onArchiveSuccessRef.current = () => {
    toast("Cliente archivado.", "success");
    onBack();
    onReload();
  };

  const archiveRunnerRef = useRef<ArchiveRunner | null>(null);
  if (!archiveRunnerRef.current) {
    archiveRunnerRef.current = createArchiveRunner({
      archive: archiveCustomer,
      onSavingChange: setArchiving,
      onError: setArchiveError,
      onSuccess: () => onArchiveSuccessRef.current(),
    });
  }

  useEffect(() => {
    return () => {
      archiveRunnerRef.current?.invalidate();
    };
  }, []);

  const notesCoordinatorRef = useRef<ReturnType<typeof createCustomerNotesCoordinator> | null>(
    null,
  );
  if (!notesCoordinatorRef.current) {
    notesCoordinatorRef.current = createCustomerNotesCoordinator(undefined, setNotesState);
  }

  useEffect(() => {
    const coordinator = notesCoordinatorRef.current;
    coordinator?.invalidate();
    noteSubmitIntentRef.current += 1;
    setNoteModal(null);
    setNoteSaving(false);
    setNoteError(null);
    if (tab !== "notas") return;
    setNotesCustomerId(customer.id);
    void notesCoordinatorRef.current?.load(customer.id).catch(() => undefined);
    return () => coordinator?.invalidate();
  }, [customer.id, tab]);

  useEffect(() => {
    return () => {
      noteSubmitIntentRef.current += 1;
      notesCoordinatorRef.current?.invalidate();
    };
  }, []);

  const emptyTab = (message: string) => (
    <section className="page__panel" aria-label={message}>
      <p className="customer-detail__empty">{message}</p>
    </section>
  );

  function openArchive() {
    setArchiveError(null);
    setArchiveOpen(true);
  }

  function closeArchive() {
    if (archiving) return;
    setArchiveOpen(false);
    setArchiveError(null);
  }

  function confirmArchive() {
    setArchiveError(null);
    void archiveRunnerRef.current?.run(customer);
  }

  function openCreateNote() {
    setNoteError(null);
    setNoteModal({ mode: "create", customerId: customer.id });
  }

  function openEditNote(note: CustomerNote) {
    setNoteError(null);
    setNoteModal({ mode: "edit", customerId: customer.id, note });
  }

  async function submitNote(input: { text: string; is_important: boolean }) {
    if (!noteModal || noteSaving) return;
    const submitIntent = ++noteSubmitIntentRef.current;
    setNoteSaving(true);
    setNoteError(null);
    try {
      let saved = null;
      if (noteModal.mode === "create") {
        saved = await notesCoordinatorRef.current?.create(
          noteModal.customerId,
          prepareCustomerNoteCreate(input.text, input.is_important),
        );
      } else {
        const patch = prepareCustomerNoteEdit(noteModal.note, input.text, input.is_important);
        if (patch) {
          saved = await notesCoordinatorRef.current?.update(
            noteModal.customerId,
            noteModal.note,
            patch,
          );
        } else {
          saved = noteModal.note;
        }
      }
      if (submitIntent === noteSubmitIntentRef.current && saved) setNoteModal(null);
    } catch (error) {
      if (submitIntent === noteSubmitIntentRef.current) {
        setNoteError(mutationErrorMessage(error, "No se pudo guardar la nota. Reintenta."));
      }
    } finally {
      if (submitIntent === noteSubmitIntentRef.current) setNoteSaving(false);
    }
  }

  return (
    <div className="page customer-detail">
      <div className="customer-detail__top">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeft size={15} aria-hidden="true" />
          Volver
        </Button>
        <Badge tone={customer.type === "empresa" ? "info" : "neutral"}>{typeLabel(customer)}</Badge>
      </div>

      <header className="customer-detail__header">
        <div className="customer-detail__identity">
          <div className="customer-detail__avatar" aria-hidden="true">
            {displayName.charAt(0)}
          </div>
          <div className="page__heading">
            <h1>{displayName}</h1>
            <p>{customer.phone ?? "Sin teléfono"}</p>
          </div>
        </div>
        <div className="customer-detail__actions">
          <Button size="sm" onClick={() => onNavigate("Nuevo pedido")}>
            <PackagePlus size={15} aria-hidden="true" />
            Nuevo pedido
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onNavigate("Nueva cotizacion")}>
            <FileText size={15} aria-hidden="true" />
            Cotización
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              executeWhatsAppAction(customer, {
                open: (url) => openWhatsAppWindow(url, window.open.bind(window)),
                toast,
              });
            }}
          >
            <MessageCircle size={15} aria-hidden="true" />
            WhatsApp
          </Button>
          {emailHref ? (
            <a
              className="publiex-button publiex-button--secondary publiex-button--sm"
              href={emailHref}
              aria-label={`Enviar correo a ${displayName}`}
            >
              <Mail size={15} aria-hidden="true" />
              Correo
            </a>
          ) : null}
          <Button size="sm" variant="secondary" onClick={() => setEditOpen(true)}>
            <Pencil size={15} aria-hidden="true" />
            Editar cliente
          </Button>
          <Button size="sm" variant="danger" onClick={openArchive}>
            <Archive size={15} aria-hidden="true" />
            Archivar cliente
          </Button>
        </div>
      </header>

      <section className="customer-detail__metrics" aria-label="Métricas del cliente">
        <div>
          <span>Comprado</span>
          <strong>
            {commercialMetrics ? formatOrderMoney(commercialMetrics.purchasedMinor) : "Sin datos"}
          </strong>
        </div>
        <div>
          <span>Pedidos</span>
          <strong>{commercialMetrics ? commercialMetrics.orderCount : "Sin datos"}</strong>
        </div>
        <div>
          <span>Saldo</span>
          <strong
            className={
              commercialMetrics && commercialMetrics.balanceMinor > 0
                ? "customer-detail__balance"
                : "customer-detail__ok"
            }
          >
            {commercialMetrics ? formatOrderMoney(commercialMetrics.balanceMinor) : "Sin datos"}
          </strong>
        </div>
        <div>
          <span>Última compra</span>
          <strong>
            {commercialMetrics?.latestBusinessDate ??
              (commercial.orders.status === "ready" ? "Sin compras" : "Sin datos")}
          </strong>
        </div>
      </section>

      <Tabs
        tabs={TABS}
        value={tab}
        onChange={(id) => setTab(id as CustomerTab)}
        aria-label="Secciones del cliente"
      />

      <div className="customer-detail__tab">
        {commercialTab ? (
          <CustomerCommercialPanel tab={commercialTab} data={commercial} onNavigate={onNavigate} />
        ) : tab === "datos" ? (
          <section className="page__panel" aria-label="Datos del cliente">
            <div className="page__panel-head">
              <h2>Datos de contacto</h2>
            </div>
            <dl className="customer-detail__data">
              <div>
                <dt>{customer.type === "empresa" ? "Razón social" : "Nombre"}</dt>
                <dd>{displayName}</dd>
              </div>
              <div>
                <dt>Tipo</dt>
                <dd>{typeLabel(customer)}</dd>
              </div>
              {customer.document_number ? (
                <div>
                  <dt>Documento</dt>
                  <dd>{customer.document_number}</dd>
                </div>
              ) : null}
              <div>
                <dt>Teléfono / WhatsApp</dt>
                <dd>
                  <Phone size={14} aria-hidden="true" />
                  {customer.phone ?? "Sin teléfono"}
                </dd>
              </div>
              <div>
                <dt>WhatsApp</dt>
                <dd>{customer.whatsapp_available ? "Disponible" : "No asociado"}</dd>
              </div>
              <div>
                <dt>Dirección</dt>
                <dd>{customer.address ?? "Sin dirección"}</dd>
              </div>
              <div>
                <dt>Correo</dt>
                <dd>{customer.email ?? "Sin correo"}</dd>
              </div>
              <div>
                <dt>Ciudad</dt>
                <dd>{customer.city ?? "Sin ciudad"}</dd>
              </div>
            </dl>
          </section>
        ) : tab === "notas" ? (
          <section className="page__panel" aria-label="Notas del cliente">
            <div className="page__panel-head">
              <h2>Notas</h2>
              <Button size="sm" variant="secondary" onClick={openCreateNote}>
                Agregar nota
              </Button>
            </div>
            {visibleNotesState.status === "loading" ? (
              <p className="customer-detail__empty" role="status">
                Cargando notas…
              </p>
            ) : visibleNotesState.status === "error" ? (
              <div>
                <p className="customer-detail__empty" role="alert">
                  No se pudieron cargar las notas.
                </p>
                <div className="customer-detail__retry">
                  <Button
                    variant="secondary"
                    onClick={() =>
                      void notesCoordinatorRef.current?.load(customer.id).catch(() => undefined)
                    }
                  >
                    Reintentar
                  </Button>
                </div>
              </div>
            ) : visibleNotesState.notes.length === 0 ? (
              <p className="customer-detail__empty">Todavía no hay notas para este cliente.</p>
            ) : (
              <ul className="customer-notes" aria-label="Notas del cliente">
                {visibleNotesState.notes.map((note) => (
                  <li key={note.id} className="customer-notes__item">
                    <div className="customer-notes__head">
                      {note.is_important ? (
                        <span className="customer-notes__important" aria-label="Nota importante">
                          ★ Nota importante
                        </span>
                      ) : (
                        <span className="customer-notes__when">
                          {formatCustomerNoteTimestamp(note.updated_at)}
                        </span>
                      )}
                      <Button size="sm" variant="secondary" onClick={() => openEditNote(note)}>
                        Editar
                      </Button>
                    </div>
                    <p className="customer-notes__text">{note.text}</p>
                    {note.is_important ? (
                      <span className="customer-notes__when">
                        {formatCustomerNoteTimestamp(note.updated_at)}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : (
          emptyTab("Selecciona una sección para seguir.")
        )}
      </div>
      <CustomerFormModal
        mode="edit"
        open={editOpen}
        customer={customer}
        onClose={() => setEditOpen(false)}
        onSaved={(saved) => {
          applyCustomerEditResult(saved, {
            replace: onSaved,
            reload: onReload,
          });
          setEditOpen(false);
        }}
      />
      <CustomerArchiveModal
        open={archiveOpen}
        onClose={closeArchive}
        onConfirm={confirmArchive}
        saving={archiving}
        error={archiveError}
      />
      <CustomerNoteModal
        open={noteModal !== null && noteModal.customerId === customer.id && tab === "notas"}
        mode={noteModal?.mode ?? "create"}
        note={noteModal?.mode === "edit" ? noteModal.note : undefined}
        saving={noteSaving}
        error={noteError}
        onClose={() => {
          if (!noteSaving) setNoteModal(null);
        }}
        onSubmit={(input) => void submitNote(input)}
      />
    </div>
  );
}
