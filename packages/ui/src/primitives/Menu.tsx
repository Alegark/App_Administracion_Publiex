import { Fragment, useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";

import "./menu.css";

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
}

export interface MenuProps {
  trigger: ReactNode;
  label: string;
  items: readonly MenuItem[];
  align?: "start" | "end";
}

export function Menu({ trigger, label, items, align = "end" }: MenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const initialFocusRef = useRef<"first" | "last">("first");

  const enabledItems = () =>
    Array.from(
      panelRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [],
    ).filter((item) => !item.disabled);

  const closeMenu = (restoreFocus = true) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  };

  const openMenu = (initialFocus: "first" | "last" = "first") => {
    initialFocusRef.current = initialFocus;
    setOpen(true);
  };

  useEffect(() => {
    if (!open) {
      return;
    }

    const menuItems = Array.from(
      panelRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [],
    ).filter((item) => !item.disabled);
    const target = initialFocusRef.current === "last" ? menuItems.at(-1) : menuItems[0];
    target?.focus();

    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      } else if (event.key === "Tab") {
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

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;

    if (!open && target === triggerRef.current && event.key === "ArrowDown") {
      event.preventDefault();
      openMenu("first");
      return;
    }
    if (!open && target === triggerRef.current && event.key === "ArrowUp") {
      event.preventDefault();
      openMenu("last");
      return;
    }
    if (!open || !target.matches('[role="menuitem"]')) return;

    const menuItems = enabledItems();
    const currentIndex = menuItems.indexOf(target as HTMLButtonElement);
    if (currentIndex < 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      menuItems[(currentIndex + direction + menuItems.length) % menuItems.length]?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      (event.key === "Home" ? menuItems[0] : menuItems.at(-1))?.focus();
    }
  };

  return (
    <div ref={rootRef} className={`publiex-menu publiex-menu--${align}`} onKeyDown={handleKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        className="publiex-menu__trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => (open ? closeMenu() : openMenu())}
      >
        {trigger}
      </button>
      {open ? (
        <div ref={panelRef} className="publiex-menu__panel" role="menu" aria-label={label}>
          {items.map((item) => (
            <Fragment key={item.label}>
              {item.separatorBefore ? (
                <div className="publiex-menu__separator" role="separator" />
              ) : null}
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                className={`publiex-menu__item ${item.danger ? "publiex-menu__item--danger" : ""}`.trim()}
                onClick={() => {
                  closeMenu();
                  item.onSelect();
                }}
              >
                {item.icon ? <span className="publiex-menu__icon">{item.icon}</span> : null}
                <span>{item.label}</span>
              </button>
            </Fragment>
          ))}
        </div>
      ) : null}
    </div>
  );
}
