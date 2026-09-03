import { useId } from "react";
import type { InputHTMLAttributes } from "react";

import "./input.css";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function Input({ className = "", label, hint, error, id, ...props }: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const describedBy =
    [props["aria-describedby"], error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined]
      .filter(Boolean)
      .join(" ") || undefined;
  const ariaInvalid = error ? true : props["aria-invalid"];

  return (
    <div className={`publiex-field ${className}`.trim()}>
      {label ? (
        <label className="publiex-field__label" htmlFor={inputId}>
          {label}
        </label>
      ) : null}
      <input
        {...props}
        id={inputId}
        className={`publiex-input ${error ? "publiex-input--error" : ""}`.trim()}
        aria-invalid={ariaInvalid}
        aria-describedby={describedBy}
      />
      {error ? (
        <p id={`${inputId}-error`} className="publiex-field__message publiex-field__message--error">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="publiex-field__message">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
