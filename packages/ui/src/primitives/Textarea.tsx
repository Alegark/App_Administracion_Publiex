import { useId } from "react";
import type { TextareaHTMLAttributes } from "react";

import "./textarea.css";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export function Textarea({ className = "", label, hint, error, id, ...props }: TextareaProps) {
  const autoId = useId();
  const textareaId = id ?? autoId;

  return (
    <div className={`publiex-field ${className}`.trim()}>
      {label ? (
        <label className="publiex-field__label" htmlFor={textareaId}>
          {label}
        </label>
      ) : null}
      <textarea
        id={textareaId}
        className={`publiex-textarea ${error ? "publiex-textarea--error" : ""}`.trim()}
        aria-invalid={error ? true : undefined}
        {...props}
      />
      {error ? (
        <p className="publiex-field__message publiex-field__message--error">{error}</p>
      ) : hint ? (
        <p className="publiex-field__message">{hint}</p>
      ) : null}
    </div>
  );
}
