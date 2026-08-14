import type { HTMLAttributes } from "react";

import "./badge.css";

export type BadgeTone = "brand" | "neutral" | "success" | "warning" | "danger" | "info";

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

export function Badge({ className = "", tone = "neutral", ...props }: BadgeProps) {
  return <span className={`publiex-badge publiex-badge--${tone} ${className}`.trim()} {...props} />;
}
