import type { ButtonHTMLAttributes } from "react";

import "./button.css";

export type ButtonVariant = "primary" | "secondary" | "yellow" | "danger";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: "sm" | "md";
}

export function Button({
  className = "",
  type = "button",
  variant = "primary",
  size = "md",
  ...props
}: ButtonProps) {
  return (
    <button
      className={`publiex-button publiex-button--${variant} publiex-button--${size} ${className}`.trim()}
      type={type}
      {...props}
    />
  );
}
