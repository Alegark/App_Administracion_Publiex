import { LayoutDashboard } from "lucide-react";
import { Button, EmptyState } from "@publiex/ui";

interface ModulePlaceholderProps {
  module: string;
  onBack: () => void;
}

export function ModulePlaceholder({ module, onBack }: ModulePlaceholderProps) {
  return (
    <EmptyState
      icon={<LayoutDashboard size={22} aria-hidden="true" />}
      title={module}
      description={`El módulo ${module} se implementa en una próxima fase. El shell de la aplicación ya está operativo y la navegación funciona.`}
      action={
        <Button variant="secondary" onClick={onBack}>
          Volver al inicio
        </Button>
      }
    />
  );
}
