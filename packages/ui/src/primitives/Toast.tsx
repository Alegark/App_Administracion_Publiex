import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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

const TOAST_CLOSE_MS = 150;

let nextToastId = 1;

export interface ToastProviderProps {
  children: ReactNode;
}

export function ToastProvider({ children }: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const [closingToastIds, setClosingToastIds] = useState<Set<number>>(() => new Set());
  const closingToastIdsRef = useRef<Set<number>>(new Set());
  const closeTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  const toast = useCallback((message: string, tone: ToastTone = "neutral") => {
    setToasts((current) => [...current, { id: nextToastId++, message, tone }]);
  }, []);

  const dismiss = useCallback((id: number) => {
    if (closingToastIdsRef.current.has(id)) {
      return;
    }

    closingToastIdsRef.current.add(id);
    setClosingToastIds((current) => new Set(current).add(id));

    const timer = setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id));
      setClosingToastIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
      closingToastIdsRef.current.delete(id);
      closeTimersRef.current.delete(id);
    }, TOAST_CLOSE_MS);
    closeTimersRef.current.set(id, timer);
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

  useEffect(() => {
    const closeTimers = closeTimersRef.current;
    return () => {
      closeTimers.forEach((timer) => clearTimeout(timer));
      closeTimers.clear();
    };
  }, []);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="publiex-toast-region" aria-label="Notificaciones" aria-live="polite">
        {toasts.map((item) => (
          <div
            key={item.id}
            role={item.tone === "danger" ? "alert" : "status"}
            aria-hidden={closingToastIds.has(item.id) ? true : undefined}
            className={`publiex-toast publiex-toast--${item.tone} ${closingToastIds.has(item.id) ? "publiex-toast--closing" : ""}`.trim()}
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
