import type { ServiceStatusIndicatorProps } from "./ServiceStatusIndicator";
import { ServiceStatusIndicator } from "./ServiceStatusIndicator";

export type SyncStatus = "synced" | "pending" | "error" | "offline";

export interface SyncIndicatorProps extends Omit<ServiceStatusIndicatorProps, "status"> {
  status: SyncStatus;
  label?: string;
}

const STATUS_LABELS: Record<SyncStatus, string> = {
  synced: "Sincronizado",
  pending: "Pendiente",
  error: "Error",
  offline: "Sin conexión",
};

export function SyncIndicator({ status, label, className = "", ...props }: SyncIndicatorProps) {
  const mappedStatus = {
    synced: "available",
    pending: "checking",
    error: "degraded",
    offline: "offline",
  }[status] as ServiceStatusIndicatorProps["status"];

  return (
    <ServiceStatusIndicator
      status={mappedStatus}
      label={label ?? STATUS_LABELS[status]}
      className={className}
      {...props}
    />
  );
}
