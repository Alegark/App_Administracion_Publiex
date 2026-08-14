import { useEffect } from "react";
import type { ReactNode } from "react";
import { X } from "lucide-react";

import { IconButton } from "./IconButton";
import "./drawer.css";

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function Drawer({ open, onClose, title, children, footer, className = "" }: DrawerProps) {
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

  return (
    <div className="publiex-drawer">
      <div className="publiex-drawer__scrim" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`publiex-drawer__panel ${className}`.trim()}
      >
        <header className="publiex-drawer__header">
          <h2>{title}</h2>
          <IconButton aria-label="Cerrar" onClick={onClose}>
            <X size={18} />
          </IconButton>
        </header>
        <div className="publiex-drawer__body">{children}</div>
        {footer ? <footer className="publiex-drawer__footer">{footer}</footer> : null}
      </div>
    </div>
  );
}
