import type { HTMLAttributes } from "react";

import "./card.css";

export type CardProps = HTMLAttributes<HTMLDivElement>;

export function Card({ className = "", ...props }: CardProps) {
  return <div className={`publiex-card ${className}`.trim()} {...props} />;
}
