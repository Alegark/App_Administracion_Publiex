import type { ButtonHTMLAttributes } from "react";

import "./switch.css";

export interface SwitchProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> {
  checked: boolean;
  label: string;
  onCheckedChange: (checked: boolean) => void;
}

export function Switch({
  className = "",
  checked,
  label,
  onCheckedChange,
  disabled,
  type = "button",
  ...props
}: SwitchProps) {
  return (
    <button
      type={type}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className={`publiex-switch ${checked ? "publiex-switch--on" : ""} ${className}`.trim()}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      {...props}
    >
      <span className="publiex-switch__track" aria-hidden="true">
        <span className="publiex-switch__thumb" />
      </span>
      <span className="publiex-switch__label">{label}</span>
    </button>
  );
}
