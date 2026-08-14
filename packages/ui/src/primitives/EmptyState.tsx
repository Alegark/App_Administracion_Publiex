import type { ReactNode } from "react";

import "./empty-state.css";

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ title, description, icon, action, className = "" }: EmptyStateProps) {
  return (
    <div className={`publiex-empty-state ${className}`.trim()}>
      {icon ? <span className="publiex-empty-state__icon">{icon}</span> : null}
      <strong className="publiex-empty-state__title">{title}</strong>
      {description ? <p className="publiex-empty-state__description">{description}</p> : null}
      {action ? <div className="publiex-empty-state__action">{action}</div> : null}
    </div>
  );
}
