import { useEffect, useRef, useState } from "react";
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

type ModalPhase = "closed" | "open" | "closing";

const MODAL_CLOSE_MS = 150;

export function Modal({ open, onClose, title, children, footer, className = "" }: ModalProps) {
  const [mounted, setMounted] = useState(open);
  const [phase, setPhase] = useState<ModalPhase>(open ? "open" : "closed");
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (open) {
      setMounted(true);
      setPhase("open");
      return;
    }

    if (!mounted) {
      setPhase("closed");
      return;
    }

    setPhase("closing");
    closeTimerRef.current = setTimeout(() => {
      setMounted(false);
      setPhase("closed");
      closeTimerRef.current = null;
    }, MODAL_CLOSE_MS);
  }, [open, mounted]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!mounted) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && phase !== "closing") {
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
  }, [mounted, onClose, phase]);

  if (!mounted) {
    return null;
  }

  const handleBackdropMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    if (phase !== "closing" && event.target === event.currentTarget) {
      onClose();
    }
  };

  return (
    <div
      className={`publiex-modal-overlay ${phase === "closing" ? "publiex-modal-overlay--closing" : ""}`.trim()}
      aria-hidden={phase === "closing" ? true : undefined}
      onMouseDown={handleBackdropMouseDown}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title ?? "Diálogo"}
        className={`publiex-modal ${phase === "closing" ? "publiex-modal--closing" : ""} ${className}`.trim()}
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
