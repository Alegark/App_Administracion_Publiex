import type { HTMLAttributes } from "react";

import "./metric.css";

export type MetricTone = "brand" | "neutral" | "success" | "warning" | "danger";

export interface MetricProps extends HTMLAttributes<HTMLDivElement> {
  label: string;
  value: string;
  hint?: string;
  tone?: MetricTone;
  size?: "lg" | "md";
}

export function Metric({
  className = "",
  label,
  value,
  hint,
  tone = "brand",
  size = "md",
  ...props
}: MetricProps) {
  return (
    <div
      className={`publiex-metric publiex-metric--${tone} publiex-metric--${size} ${className}`.trim()}
      {...props}
    >
      <span className="publiex-metric__label">{label}</span>
      <strong className="publiex-metric__value">{value}</strong>
      {hint ? <span className="publiex-metric__hint">{hint}</span> : null}
    </div>
  );
}
