import { useEffect, useState } from "react";
import { useCallback } from "react";

import type { Customer } from "@publiex/api-contract";

import { listCustomers } from "./customers-api";

export type CustomersLoadState =
  | { status: "loading"; customers: Customer[] }
  | { status: "ready"; customers: Customer[] }
  | { status: "error"; customers: Customer[] };

export function useCustomers() {
  const [state, setState] = useState<CustomersLoadState>({ status: "loading", customers: [] });

  const reload = useCallback(async () => {
    try {
      const customers = await listCustomers();
      setState({ status: "ready", customers });
    } catch {
      setState({ status: "error", customers: [] });
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { ...state, reload };
}

export function customerDisplayName(customer: Customer): string {
  if (customer.type === "empresa") {
    return customer.legal_name ?? customer.trade_name ?? customer.name ?? "Empresa";
  }

  return customer.name ?? "Persona";
}
