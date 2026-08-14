import { useEffect } from "react";

import { Button, Modal } from "@publiex/ui";
import { Printer, X } from "lucide-react";

import { MoneyText } from "../../app/currency";
import type { OrderRow } from "./orders-data";
import "./receipt-preview.css";
import logoUrl from "../../assets/logo-publiex.png";

interface ReceiptPreviewProps {
  open: boolean;
  onClose: () => void;
  order: OrderRow;
  statusLabel: string;
  paid: string;
  balance: number;
}

export function ReceiptPreview({
  open,
  onClose,
  order,
  statusLabel,
  paid,
  balance,
}: ReceiptPreviewProps) {
  const total = order.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

  useEffect(() => {
    if (!open) {
      return;
    }
    const previousTitle = document.title;
    document.title = `Recibo ${order.id} - Publiex`;
    return () => {
      document.title = previousTitle;
    };
  }, [open, order.id]);

  const print = () => {
    window.print();
  };

  return (
    <Modal open={open} onClose={onClose} title="Recibo" className="receipt-modal">
      <div className="receipt-toolbar">
        <Button size="sm" onClick={print}>
          <Printer size={15} aria-hidden="true" />
          Imprimir / PDF
        </Button>
        <Button size="sm" variant="secondary" onClick={onClose}>
          <X size={15} aria-hidden="true" />
          Cerrar
        </Button>
      </div>
      <div className="receipt-sheet" id="receipt-sheet">
        <header className="receipt-sheet__head">
          <div className="receipt-brand">
            <img className="receipt-brand__img" src={logoUrl} alt="Publiex Maracaibo" />
            <div>
              <strong className="receipt-brand__name">PUBLIEX</strong>
              <span className="receipt-brand__sub">MARACAIBO</span>
            </div>
          </div>
          <div className="receipt-sheet__doc">
            <strong>Recibo</strong>
            <span>{order.id}</span>
          </div>
        </header>

        <section className="receipt-sheet__meta">
          <div>
            <span>Cliente</span>
            <strong>{order.customer}</strong>
          </div>
          <div>
            <span>Fecha</span>
            <strong>{order.created}</strong>
          </div>
          <div>
            <span>Estado</span>
            <strong>{statusLabel}</strong>
          </div>
        </section>

        <table className="receipt-sheet__table">
          <thead>
            <tr>
              <th>Producto</th>
              <th>Categoría</th>
              <th className="receipt-sheet__num">Cant.</th>
              <th className="receipt-sheet__num">Total</th>
            </tr>
          </thead>
          <tbody>
            {order.lines.map((line) => (
              <tr key={line.name}>
                <td>{line.name}</td>
                <td>{line.category}</td>
                <td className="receipt-sheet__num">{line.quantity}</td>
                <td className="receipt-sheet__num">
                  <MoneyText value={line.unitPrice * line.quantity} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <dl className="receipt-sheet__totals">
          <div>
            <dt>Total</dt>
            <dd>
              <MoneyText value={total} />
            </dd>
          </div>
          <div>
            <dt>Pagado</dt>
            <dd>
              <MoneyText value={paid} />
            </dd>
          </div>
          <div className="receipt-sheet__totals--balance">
            <dt>Pendiente</dt>
            <dd>
              <MoneyText value={balance} />
            </dd>
          </div>
        </dl>

        <footer className="receipt-sheet__foot">
          <span>Gracias por su compra</span>
          <span>Publiex Maracaibo</span>
        </footer>
      </div>
    </Modal>
  );
}
