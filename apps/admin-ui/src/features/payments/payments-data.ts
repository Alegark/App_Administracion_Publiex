export interface PaymentRow {
  id: string;
  order: string;
  customer: string;
  amount: string;
  method: string;
  date: string;
}

export const payments: PaymentRow[] = [
  {
    id: "pago-01",
    order: "#0155",
    customer: "Elena Colina",
    amount: "$260",
    method: "Transferencia",
    date: "hoy 08:41",
  },
  {
    id: "pago-02",
    order: "#0154",
    customer: "Carlos Martínez",
    amount: "$60",
    method: "Efectivo",
    date: "ayer 17:10",
  },
  {
    id: "pago-03",
    order: "#0153",
    customer: "María González",
    amount: "$45",
    method: "Pago móvil",
    date: "ayer 15:32",
  },
  {
    id: "pago-04",
    order: "#0150",
    customer: "Pedro Urdaneta",
    amount: "$120",
    method: "Transferencia",
    date: "hace 2 días",
  },
];
