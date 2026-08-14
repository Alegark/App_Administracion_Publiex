import type { HTMLAttributes } from "react";

import "./service-status-indicator.css";

export type ServiceStatus = "checking" | "available" | "degraded" | "offline";

export interface ServiceStatusIndicatorProps extends HTMLAttributes<HTMLSpanElement> {
  status: ServiceStatus;
  label?: string;
}

const STATUS_LABELS: Record<ServiceStatus, string> = {
  checking: "Comprobando",
  available: "Disponible",
  degraded: "Servicio degradado",
  offline: "Sin conexión",
};

export function ServiceStatusIndicator({
  status,
  label,
  className = "",
  ...props
}: ServiceStatusIndicatorProps) {
  const text = label ?? STATUS_LABELS[status];
  return (
    <span
      className={`publiex-service-status publiex-service-status--${status} ${className}`.trim()}
      role="status"
      {...props}
    >
      <span className="publiex-service-status__dot" aria-hidden="true" />
      <span className="publiex-service-status__label">{text}</span>
    </span>
  );
}
