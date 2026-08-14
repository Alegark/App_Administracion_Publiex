export type OrderStatus = "pendiente" | "hecho" | "entregado";

export interface OrderRow {
  id: string;
  customer: string;
  items: number;
  total: string;
  paid: string;
  balance: string;
  status: OrderStatus;
  cut: boolean;
  created: string;
  lines: OrderLineItem[];
}

export interface OrderLineItem {
  name: string;
  category: string;
  quantity: number;
  unitPrice: number;
}

export const orders: OrderRow[] = [
  {
    id: "#0156",
    customer: "Luis Perdomo",
    items: 2,
    total: "$95",
    paid: "$0",
    balance: "$95",
    status: "pendiente",
    cut: false,
    created: "hoy 09:12",
    lines: [
      {
        name: "Hablador de Pared Atornillado",
        category: "Habladores",
        quantity: 2,
        unitPrice: 7.5,
      },
      { name: "Porta Tarjetas", category: "Acrílicos", quantity: 40, unitPrice: 2 },
    ],
  },
  {
    id: "#0155",
    customer: "Elena Colina",
    items: 3,
    total: "$260",
    paid: "$260",
    balance: "$0",
    status: "hecho",
    cut: false,
    created: "hoy 08:40",
    lines: [
      { name: "Cartelera 14", category: "Carteleras", quantity: 1, unitPrice: 80 },
      { name: "Hablador de Pared Atornillado", category: "Habladores", quantity: 20, unitPrice: 4 },
      { name: "Porta Tarjetas", category: "Acrílicos", quantity: 50, unitPrice: 2 },
    ],
  },
  {
    id: "#0154",
    customer: "Carlos Martínez",
    items: 2,
    total: "$120",
    paid: "$60",
    balance: "$60",
    status: "pendiente",
    cut: true,
    created: "ayer 17:05",
    lines: [
      { name: "Cartelera 14", category: "Carteleras", quantity: 1, unitPrice: 80 },
      { name: "Hablador de Pared Atornillado", category: "Habladores", quantity: 10, unitPrice: 4 },
    ],
  },
  {
    id: "#0153",
    customer: "María González",
    items: 1,
    total: "$45",
    paid: "$45",
    balance: "$0",
    status: "pendiente",
    cut: false,
    created: "ayer 15:30",
    lines: [{ name: "Reparación de Cubos", category: "Reparación", quantity: 1, unitPrice: 45 }],
  },
  {
    id: "#0152",
    customer: "Jorge Rincón",
    items: 3,
    total: "$210",
    paid: "$0",
    balance: "$210",
    status: "pendiente",
    cut: true,
    created: "ayer 11:22",
    lines: [
      { name: "Hablador de Pared Atornillado", category: "Habladores", quantity: 15, unitPrice: 4 },
      { name: "Cartelera 14", category: "Carteleras", quantity: 1, unitPrice: 80 },
      { name: "Porta Tarjetas", category: "Acrílicos", quantity: 35, unitPrice: 2 },
    ],
  },
  {
    id: "#0151",
    customer: "Ana Torres",
    items: 1,
    total: "Gratis",
    paid: "$0",
    balance: "$0",
    status: "entregado",
    cut: false,
    created: "hace 2 días",
    lines: [{ name: "Reparación de Cubos", category: "Reparación", quantity: 1, unitPrice: 0 }],
  },
  {
    id: "#0150",
    customer: "Pedro Urdaneta",
    items: 2,
    total: "$180",
    paid: "$120",
    balance: "$60",
    status: "hecho",
    cut: false,
    created: "hace 2 días",
    lines: [
      { name: "Cartelera 14", category: "Carteleras", quantity: 1, unitPrice: 80 },
      { name: "Hablador de Pared Atornillado", category: "Habladores", quantity: 25, unitPrice: 4 },
    ],
  },
  {
    id: "#0149",
    customer: "Carmen Soto",
    items: 1,
    total: "$30",
    paid: "$30",
    balance: "$0",
    status: "entregado",
    cut: false,
    created: "hace 3 días",
    lines: [{ name: "Reparación de Cubos", category: "Reparación", quantity: 1, unitPrice: 30 }],
  },
];

export const orderStatusLabel: Record<OrderStatus, string> = {
  pendiente: "Pendiente",
  hecho: "Hecho",
  entregado: "Entregado",
};

export const orderStatusTone = {
  pendiente: "warning",
  hecho: "info",
  entregado: "success",
} as const;
