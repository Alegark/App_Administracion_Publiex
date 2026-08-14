import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { AlertTriangle, Bell, CheckCircle2, CircleAlert, Info, X } from "lucide-react";

import { IconButton } from "./IconButton";
import "./toast.css";

export type ToastTone = "neutral" | "success" | "warning" | "danger" | "info";

interface ToastData {
  id: number;
  message: string;
  tone: ToastTone;
}

const TONE_ICONS = {
  neutral: Bell,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: CircleAlert,
  info: Info,
} as const;

export interface ToastContextValue {
  toast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextToastId = 1;

export interface ToastProviderProps {
  children: ReactNode;
}

export function ToastProvider({ children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastData[]>([]);

  const toast = useCallback((message: string, tone: ToastTone = "neutral") => {
    setToasts((current) => [...current, { id: nextToastId++, message, tone }]);
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    if (toasts.length === 0) {
      return;
    }
    const timers = toasts.map((item) => setTimeout(() => dismiss(item.id), 4200));
    return () => {
      timers.forEach(clearTimeout);
    };
  }, [toasts, dismiss]);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="publiex-toast-region" aria-label="Notificaciones" aria-live="polite">
        {toasts.map((item) => (
          <div
            key={item.id}
            role={item.tone === "danger" ? "alert" : "status"}
            className={`publiex-toast publiex-toast--${item.tone}`}
          >
            {(() => {
              const ToneIcon = TONE_ICONS[item.tone];
              return <ToneIcon className="publiex-toast__icon" size={18} aria-hidden="true" />;
            })()}
            <span className="publiex-toast__message">{item.message}</span>
            <IconButton aria-label="Cerrar notificación" onClick={() => dismiss(item.id)}>
              <X size={16} />
            </IconButton>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) {
    throw new Error("useToast debe usarse dentro de <ToastProvider>.");
  }
  return value;
}
