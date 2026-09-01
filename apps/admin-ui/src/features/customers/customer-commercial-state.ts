import { useCallback, useEffect, useRef, useState } from "react";

import type {
  CustomerInsights,
  OrderSummary,
  PaymentPageResponse,
  QuoteSummary,
} from "@publiex/api-contract";

import { getCustomerInsights } from "./customers-api";
import { listOrders } from "../orders/orders-api";
import { listPayments } from "../payments/payments-api";
import { listQuotes } from "../quotes/quotes-api";

export type CustomerCommercialTab = "resumen" | "pedidos" | "cotizaciones" | "pagos";

export interface CustomerResourceState<T> {
  readonly status: "loading" | "ready" | "error";
  readonly data: T;
}

export interface CustomerCommercialData {
  readonly insights: CustomerResourceState<CustomerInsights>;
  readonly orders: CustomerResourceState<readonly OrderSummary[]>;
  readonly quotes: CustomerResourceState<readonly QuoteSummary[]>;
  readonly payments: CustomerResourceState<PaymentPageResponse>;
  readonly retryOrders: () => void;
  readonly retryInsights: () => void;
  readonly retryQuotes: () => void;
  readonly retryPayments: () => void;
}

const EMPTY_ORDERS: readonly OrderSummary[] = [];
const EMPTY_INSIGHTS: CustomerInsights = {
  units_purchased: 0,
  frequent_products: [],
  important_note: null,
};
const EMPTY_QUOTES: readonly QuoteSummary[] = [];
const EMPTY_PAYMENTS: PaymentPageResponse = {
  payments: [],
  total: 0,
  limit: 100,
  offset: 0,
  request_id: "pending",
};

export interface CustomerCommercialMetrics {
  readonly orderCount: number;
  readonly purchasedMinor: number;
  readonly balanceMinor: number;
  readonly latestBusinessDate: string | null;
}

export function summarizeCustomerOrders(
  orders: readonly OrderSummary[],
): CustomerCommercialMetrics {
  let purchasedMinor = 0;
  let balanceMinor = 0;
  let latestBusinessDate: string | null = null;

  for (const order of orders) {
    purchasedMinor += order.total_minor;
    balanceMinor += order.balance_minor;
    if (!latestBusinessDate || order.business_date > latestBusinessDate) {
      latestBusinessDate = order.business_date;
    }
  }

  return {
    orderCount: orders.length,
    purchasedMinor,
    balanceMinor,
    latestBusinessDate,
  };
}

function useCustomerResource<T>(initial: T) {
  const [state, setState] = useState<CustomerResourceState<T>>({
    status: "loading",
    data: initial,
  });
  const requestRef = useRef(0);

  const run = useCallback(
    async (loader: () => Promise<T>) => {
      const requestId = ++requestRef.current;
      setState({ status: "loading", data: initial });
      try {
        const data = await loader();
        if (requestId === requestRef.current) setState({ status: "ready", data });
      } catch {
        if (requestId === requestRef.current) setState({ status: "error", data: initial });
      }
    },
    [initial],
  );

  const invalidate = useCallback(() => {
    requestRef.current += 1;
  }, []);

  return { state, run, invalidate };
}

export function useCustomerCommercial(
  customerId: string,
  activeTab: CustomerCommercialTab | null,
): CustomerCommercialData {
  const {
    state: ordersState,
    run: runOrders,
    invalidate: invalidateOrders,
  } = useCustomerResource<readonly OrderSummary[]>(EMPTY_ORDERS);
  const {
    state: insightsState,
    run: runInsights,
    invalidate: invalidateInsights,
  } = useCustomerResource<CustomerInsights>(EMPTY_INSIGHTS);
  const {
    state: quotesState,
    run: runQuotes,
    invalidate: invalidateQuotes,
  } = useCustomerResource<readonly QuoteSummary[]>(EMPTY_QUOTES);
  const {
    state: paymentsState,
    run: runPayments,
    invalidate: invalidatePayments,
  } = useCustomerResource<PaymentPageResponse>(EMPTY_PAYMENTS);

  const loadOrders = useCallback(
    () => runOrders(() => listOrders({ customerId })),
    [customerId, runOrders],
  );
  const loadInsights = useCallback(
    () => runInsights(() => getCustomerInsights(customerId)),
    [customerId, runInsights],
  );
  const loadQuotes = useCallback(
    () => runQuotes(() => listQuotes({ customerId })),
    [customerId, runQuotes],
  );
  const loadPayments = useCallback(
    () => runPayments(() => listPayments({ customer_id: customerId, limit: 100, offset: 0 })),
    [customerId, runPayments],
  );

  useEffect(() => {
    void loadOrders();
    return () => invalidateOrders();
  }, [customerId, invalidateOrders, loadOrders]);

  useEffect(() => {
    if (activeTab !== "cotizaciones") return;
    void loadQuotes();
    return () => invalidateQuotes();
  }, [activeTab, customerId, invalidateQuotes, loadQuotes]);

  useEffect(() => {
    if (activeTab !== "resumen") return;
    void loadInsights();
    return () => invalidateInsights();
  }, [activeTab, customerId, invalidateInsights, loadInsights]);

  useEffect(() => {
    if (activeTab !== "pagos") return;
    void loadPayments();
    return () => invalidatePayments();
  }, [activeTab, customerId, invalidatePayments, loadPayments]);

  return {
    insights: insightsState,
    orders: ordersState,
    quotes: quotesState,
    payments: paymentsState,
    retryOrders: () => void loadOrders(),
    retryInsights: () => void loadInsights(),
    retryQuotes: () => void loadQuotes(),
    retryPayments: () => void loadPayments(),
  };
}
