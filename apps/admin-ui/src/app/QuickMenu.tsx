import { useEffect, useRef, useState } from "react";

import { Boxes, CreditCard, FileText, Package, Plus, UserPlus } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@publiex/ui";

interface QuickMenuProps {
  onNavigate: (module: string) => void;
}

const QUICK_ACTIONS: Array<{ module: string; label: string; icon: LucideIcon }> = [
  { module: "Nuevo pedido", label: "Nuevo pedido", icon: Package },
  { module: "Pagos", label: "Registrar pago", icon: CreditCard },
  { module: "Nuevo cliente", label: "Nuevo cliente", icon: UserPlus },
  { module: "Nueva cotizacion", label: "Nueva cotización", icon: FileText },
  { module: "Nuevo producto", label: "Nuevo producto", icon: Boxes },
];

export function QuickMenu({ onNavigate }: QuickMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const select = (module: string) => {
    setOpen(false);
    onNavigate(module);
  };

  return (
    <div ref={rootRef} className="quick-menu">
      <Button aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((value) => !value)}>
        <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
        Nuevo
      </Button>
      {open ? (
        <div className="quick-menu__panel" role="menu" aria-label="Acciones rápidas">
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
