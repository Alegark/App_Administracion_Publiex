import type { InputHTMLAttributes } from "react";

import "./checkbox.css";

export interface CheckboxProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
}

export function Checkbox({ className = "", label, ...props }: CheckboxProps) {
  return (
    <label className={`publiex-checkbox ${className}`.trim()}>
      <input type="checkbox" className="publiex-checkbox__input" {...props} />
      <span className="publiex-checkbox__box" aria-hidden="true" />
      <span className="publiex-checkbox__label">{label}</span>
    </label>
  );
}
