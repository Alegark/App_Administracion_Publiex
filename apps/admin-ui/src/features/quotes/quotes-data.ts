export type QuoteStatus = "abierta" | "convertida" | "cerrada";

export interface QuoteRow {
  id: string;
  customer: string;
  total: string;
  ageDays: number;
  status: QuoteStatus;
  created: string;
  lines: QuoteLineItem[];
}

export interface QuoteLineItem {
  name: string;
  category: string;
  quantity: number;
  unitPrice: number;
}

export const quotes: QuoteRow[] = [
  {
    id: "#00006",
    customer: "Inversiones Valmore",
    total: "$340",
    ageDays: 1,
    status: "abierta",
    created: "ayer",
    lines: [
      { name: "Cartelera 14", category: "Carteleras", quantity: 3, unitPrice: 80 },
      { name: "Hablador de Pared Atornillado", category: "Habladores", quantity: 25, unitPrice: 4 },
    ],
  },
  {
    id: "#00005",
    customer: "María González",
    total: "$45",
    ageDays: 2,
    status: "abierta",
    created: "hace 2 días",
    lines: [{ name: "Reparación de Cubos", category: "Reparación", quantity: 1, unitPrice: 45 }],
  },
  {
    id: "#00004",
    customer: "Carlos Martínez",
    total: "$120",
    ageDays: 4,
    status: "abierta",
    created: "hace 4 días",
    lines: [
      { name: "Cartelera 14", category: "Carteleras", quantity: 1, unitPrice: 80 },
      { name: "Porta Tarjetas", category: "Acrílicos", quantity: 20, unitPrice: 2 },
    ],
  },
  {
    id: "#00003",
    customer: "Ana Torres",
    total: "$90",
    ageDays: 6,
    status: "abierta",
    created: "hace 6 días",
    lines: [
      { name: "Hablador de Pared Atornillado", category: "Habladores", quantity: 15, unitPrice: 4 },
      { name: "Porta Tarjetas", category: "Acrílicos", quantity: 15, unitPrice: 2 },
    ],
  },
  {
    id: "#00002",
    customer: "Jorge Rincón",
    total: "$210",
    ageDays: 9,
    status: "abierta",
    created: "hace 9 días",
    lines: [
      { name: "Hablador de Pared Atornillado", category: "Habladores", quantity: 15, unitPrice: 4 },
      { name: "Cartelera 14", category: "Carteleras", quantity: 1, unitPrice: 80 },
      { name: "Porta Tarjetas", category: "Acrílicos", quantity: 35, unitPrice: 2 },
    ],
  },
  {
    id: "#00001",
    customer: "Carmen Soto",
    total: "$30",
    ageDays: 12,
    status: "convertida",
    created: "hace 12 días",
    lines: [{ name: "Reparación de Cubos", category: "Reparación", quantity: 1, unitPrice: 30 }],
  },
];

export const quoteStatusLabel: Record<QuoteStatus, string> = {
  abierta: "Abierta",
  convertida: "Convertida",
  cerrada: "Cerrada",
};

export const quoteStatusTone = {
  abierta: "warning",
  convertida: "success",
  cerrada: "neutral",
} as const;
