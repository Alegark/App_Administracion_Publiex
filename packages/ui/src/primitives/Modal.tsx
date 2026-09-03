import { useEffect, useRef } from "react";
import type { MouseEvent, ReactNode } from "react";
import { X } from "lucide-react";

import { IconButton } from "./IconButton";
import { focusFirstElement, trapFocus } from "./focus-utils";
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
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const lastOutsideFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const rememberOutsideFocus = (event: FocusEvent) => {
      const target = event.target;
      const dialog = target instanceof HTMLElement ? target.closest('[role="dialog"]') : null;
      if (
        target instanceof HTMLElement &&
        target !== document.body &&
        target !== document.documentElement &&
        !dialogRef.current?.contains(target) &&
        !dialog
      ) {
        lastOutsideFocusRef.current = target;
      }
    };
    document.addEventListener("focusin", rememberOutsideFocus);
    return () => document.removeEventListener("focusin", rememberOutsideFocus);
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }

    const active = document.activeElement;
    const outsideActive =
      active instanceof HTMLElement && !dialogRef.current?.contains(active) ? active : null;
    previousFocusRef.current = outsideActive ?? lastOutsideFocusRef.current;
    const handledEvents = new WeakSet<KeyboardEvent>();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (handledEvents.has(event)) return;
      handledEvents.add(event);
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (dialogRef.current) trapFocus(event, dialogRef.current);
    };
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keydown", handleKeyDown);

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (dialogRef.current) focusFirstElement(dialogRef.current);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      const previousFocus = previousFocusRef.current;
      previousFocusRef.current = null;
      if (previousFocus?.isConnected) {
        queueMicrotask(() => {
          const current = document.activeElement;
          const focusWasLost = !current || current === document.body || !current.isConnected;
          if (focusWasLost) previousFocus.focus();
        });
      }
    };
  }, [open]);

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
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title ?? "Diálogo"}
        tabIndex={-1}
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
