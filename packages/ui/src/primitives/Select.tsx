import { useId } from "react";
import type { SelectHTMLAttributes } from "react";

import "./select.css";

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function Select({ className = "", label, hint, error, id, ...props }: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;

  return (
    <div className={`publiex-field ${className}`.trim()}>
      {label ? (
        <label className="publiex-field__label" htmlFor={selectId}>
          {label}
        </label>
      ) : null}
      <div className="publiex-select-wrap">
        <select
          id={selectId}
          className={`publiex-select ${error ? "publiex-select--error" : ""}`.trim()}
          aria-invalid={error ? true : undefined}
          {...props}
        />
      </div>
      {error ? (
        <p className="publiex-field__message publiex-field__message--error">{error}</p>
      ) : hint ? (
        <p className="publiex-field__message">{hint}</p>
      ) : null}
    </div>
  );
}
