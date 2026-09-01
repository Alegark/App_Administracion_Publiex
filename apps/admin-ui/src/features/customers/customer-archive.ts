import type { Customer } from "@publiex/api-contract";

import { mutationErrorMessage } from "../../app/mutation-guard";

export interface ArchiveRunner {
  run: (customer: Pick<Customer, "id" | "revision">) => Promise<void>;
  invalidate: () => void;
}

export function createArchiveRunner(effects: {
  archive: (id: string, revision: number) => Promise<void>;
  onSavingChange: (saving: boolean) => void;
  onError: (message: string) => void;
  onSuccess: () => void;
}): ArchiveRunner {
  let inFlight = false;
  let token = 0;

  return {
    async run(customer) {
      if (inFlight) return;
      inFlight = true;
      const operationToken = ++token;
      effects.onSavingChange(true);
      try {
        await effects.archive(customer.id, customer.revision);
        if (token !== operationToken) return;
        inFlight = false;
        effects.onSavingChange(false);
        effects.onSuccess();
      } catch (error) {
        if (token !== operationToken) return;
        inFlight = false;
        effects.onSavingChange(false);
        effects.onError(mutationErrorMessage(error, "No se pudo archivar el cliente. Reintenta."));
      }
    },
    invalidate() {
      token += 1;
      inFlight = false;
    },
  };
}
