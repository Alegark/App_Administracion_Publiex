import type { ReactNode } from "react";

import { Menu, type MenuItem } from "@publiex/ui";
import { MoreHorizontal } from "lucide-react";

import "./operational-list-actions.css";

export interface OperationalListActionsProps {
  readonly primary: ReactNode;
  readonly menuItems?: readonly MenuItem[];
  readonly menuLabel: string;
}

export function OperationalListActions({
  primary,
  menuItems = [],
  menuLabel,
}: OperationalListActionsProps) {
  return (
    <div className="operational-list__actions">
      <div className="operational-list__primary">{primary}</div>
      {menuItems.length > 0 ? (
        <Menu
          align="end"
          label={menuLabel}
          items={menuItems}
          trigger={
            <>
              <MoreHorizontal size={16} aria-hidden="true" />
              <span>Más acciones</span>
            </>
          }
        />
      ) : null}
    </div>
  );
}
