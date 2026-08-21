import { useCallback, useEffect, useRef, useState } from "react";

import { Boxes, CreditCard, FileText, Package, Plus, UserPlus } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@publiex/ui";

interface QuickMenuProps {
  onNavigate: (module: string) => void;
}

const QUICK_ACTIONS: Array<{ module: string; label: string; icon: LucideIcon }> = [
  { module: "Nuevo pedido", label: "Nuevo pedido", icon: Package },
  { module: "Pagos", label: "Registrar pago", icon: CreditCard },
  { module: "Clientes", label: "Nuevo cliente", icon: UserPlus },
  { module: "Nueva cotizacion", label: "Nueva cotización", icon: FileText },
  { module: "Productos", label: "Nuevo producto", icon: Boxes },
];

const QUICK_MENU_CLOSE_MS = 150;
type QuickMenuPhase = "closed" | "open" | "closing";

export function QuickMenu({ onNavigate }: QuickMenuProps) {
  const [phase, setPhase] = useState<QuickMenuPhase>("closed");
  const rootRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const open = phase === "open";
  const mounted = phase !== "closed";

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeMenu = useCallback(() => {
    if (phase !== "open") {
      return;
    }
    clearCloseTimer();
    setPhase("closing");
    closeTimerRef.current = setTimeout(() => {
      closeTimerRef.current = null;
      setPhase("closed");
    }, QUICK_MENU_CLOSE_MS);
  }, [clearCloseTimer, phase]);

  const openMenu = useCallback(() => {
    clearCloseTimer();
    setPhase("open");
  }, [clearCloseTimer]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        closeMenu();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeMenu, open]);

  const select = (module: string) => {
    clearCloseTimer();
    setPhase("closed");
    onNavigate(module);
  };

  return (
    <div ref={rootRef} className="quick-menu">
      <Button
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => (open ? closeMenu() : openMenu())}
      >
        <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
        Nuevo
      </Button>
      {mounted ? (
        <div
          className={`quick-menu__panel${phase === "closing" ? " quick-menu__panel--closing" : ""}`}
          role="menu"
          aria-label="Acciones rápidas"
          aria-hidden={phase === "closing"}
        >
          {QUICK_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.module}
                type="button"
                role="menuitem"
                className="quick-menu__item"
                onClick={() => select(action.module)}
              >
                <Icon size={17} aria-hidden="true" />
                <span>{action.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
