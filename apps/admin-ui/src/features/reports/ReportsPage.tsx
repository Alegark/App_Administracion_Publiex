import { BarChart3, FileBarChart2, Receipt, Users } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@publiex/ui";

import "./reports.css";

const REPORTS: Array<{ name: string; icon: LucideIcon; tone: string }> = [
  { name: "Ventas", icon: BarChart3, tone: "brand" },
  { name: "Productos", icon: FileBarChart2, tone: "brand" },
  { name: "Clientes", icon: Users, tone: "brand" },
  { name: "Pagos", icon: Receipt, tone: "brand" },
];

export function ReportsPage() {
  return (
    <div className="page">
      <header className="page__header">
        <div className="page__heading">
          <h1>Informes</h1>
          <p>Ventas, productos, clientes y pagos</p>
        </div>
      </header>

      <div className="reports-grid">
        {REPORTS.map((report) => {
          const Icon = report.icon;
          return (
            <section key={report.name} className="page__panel report-card">
              <div className="report-card__icon" aria-hidden="true">
                <Icon size={20} />
              </div>
              <h2>{report.name}</h2>
              <p>Resumen del período seleccionado</p>
              <Button size="sm" variant="secondary" disabled>
                Ver informe
              </Button>
            </section>
          );
        })}
      </div>
    </div>
  );
}
