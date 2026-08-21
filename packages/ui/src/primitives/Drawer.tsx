import { useEffect, useRef, useState } from "react";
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

type DrawerPhase = "closed" | "open" | "closing";

const DRAWER_CLOSE_MS = 150;

export function Drawer({ open, onClose, title, children, footer, className = "" }: DrawerProps) {
  const [mounted, setMounted] = useState(open);
  const [phase, setPhase] = useState<DrawerPhase>(open ? "open" : "closed");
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
    }, DRAWER_CLOSE_MS);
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

  return (
    <div
      className={`publiex-drawer ${phase === "closing" ? "publiex-drawer--closing" : ""}`.trim()}
      aria-hidden={phase === "closing" ? true : undefined}
    >
      <div
        className={`publiex-drawer__scrim ${phase === "closing" ? "publiex-drawer__scrim--closing" : ""}`.trim()}
        onClick={phase === "closing" ? undefined : onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`publiex-drawer__panel ${phase === "closing" ? "publiex-drawer__panel--closing" : ""} ${className}`.trim()}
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
