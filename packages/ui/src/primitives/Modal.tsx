import { useEffect } from "react";
import type { MouseEvent, ReactNode } from "react";
import { X } from "lucide-react";

import { IconButton } from "./IconButton";
import "./modal.css";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function Modal({ open, onClose, title, children, footer, className = "" }: ModalProps) {
  useEffect(() => {
    if (!open) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const handleBackdropMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) {
      onClose();
    }
  };

  return (
    <div className="publiex-modal-overlay" onMouseDown={handleBackdropMouseDown}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title ?? "Diálogo"}
        className={`publiex-modal ${className}`.trim()}
      >
        {title ? (
          <header className="publiex-modal__header">
            <h2>{title}</h2>
            <IconButton aria-label="Cerrar" onClick={onClose}>
              <X size={18} />
            </IconButton>
          </header>
        ) : null}
        <div className="publiex-modal__body">{children}</div>
        {footer ? <footer className="publiex-modal__footer">{footer}</footer> : null}
      </div>
    </div>
  );
}
