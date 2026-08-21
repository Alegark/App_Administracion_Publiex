import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

import "./menu.css";

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
}

export interface MenuProps {
  trigger: ReactNode;
  label: string;
  items: MenuItem[];
  align?: "start" | "end";
}

type MenuPhase = "closed" | "open" | "closing";

const MENU_CLOSE_MS = 150;

export function Menu({ trigger, label, items, align = "end" }: MenuProps) {
  const [phase, setPhase] = useState<MenuPhase>("closed");
  const rootRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const closeMenu = useCallback(() => {
    if (phase === "closed" || phase === "closing") {
      return;
    }
    setPhase("closing");
    closeTimerRef.current = setTimeout(() => {
      setPhase("closed");
      closeTimerRef.current = null;
    }, MENU_CLOSE_MS);
  }, [phase]);

  const openMenu = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setPhase("open");
  }, []);

  useEffect(() => {
    if (phase !== "open") {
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
  }, [closeMenu, phase]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  return (
    <div ref={rootRef} className={`publiex-menu publiex-menu--${align}`}>
      <button
        type="button"
        className="publiex-menu__trigger"
        aria-haspopup="menu"
        aria-expanded={phase === "open"}
        aria-label={label}
        onClick={() => (phase === "open" ? closeMenu() : openMenu())}
      >
        {trigger}
      </button>
      {phase !== "closed" ? (
        <div
          className={`publiex-menu__panel ${phase === "closing" ? "publiex-menu__panel--closing" : ""}`.trim()}
          role="menu"
          aria-label={label}
          aria-hidden={phase === "closing" ? true : undefined}
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={`publiex-menu__item ${item.danger ? "publiex-menu__item--danger" : ""}`.trim()}
              onClick={() => {
                closeMenu();
                item.onSelect();
              }}
            >
              {item.icon ? <span className="publiex-menu__icon">{item.icon}</span> : null}
              <span>{item.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
