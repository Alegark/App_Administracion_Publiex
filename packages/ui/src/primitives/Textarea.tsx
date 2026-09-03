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
  const messageId = error ? `${textareaId}-error` : hint ? `${textareaId}-hint` : undefined;
  const describedBy = [props["aria-describedby"], messageId].filter(Boolean).join(" ") || undefined;
  const ariaInvalid = error ? true : props["aria-invalid"];

  return (
    <div className={`publiex-field ${className}`.trim()}>
      {label ? (
        <label className="publiex-field__label" htmlFor={textareaId}>
          {label}
        </label>
      ) : null}
      <textarea
        {...props}
        id={textareaId}
        className={`publiex-textarea ${error ? "publiex-textarea--error" : ""}`.trim()}
        aria-invalid={ariaInvalid}
        aria-describedby={describedBy}
      />
      {error ? (
        <p id={messageId} className="publiex-field__message publiex-field__message--error">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="publiex-field__message">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
