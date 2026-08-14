import type { ButtonHTMLAttributes } from "react";

import "./icon-button.css";

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  "aria-label": string;
}

export function IconButton({ className = "", type = "button", ...props }: IconButtonProps) {
  return <button className={`publiex-icon-button ${className}`.trim()} type={type} {...props} />;
}
