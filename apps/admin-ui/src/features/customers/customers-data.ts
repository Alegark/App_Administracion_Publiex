export interface CustomerRow {
  name: string;
  type: "Persona" | "Empresa";
  phone: string;
  orders: number;
  purchased: string;
  balance: string;
  lastPurchase: string;
  stale: boolean;
}

export const customers: CustomerRow[] = [
  {
    name: "Carlos Martínez",
    type: "Persona",
    phone: "0414-301 22 10",
    orders: 18,
    purchased: "$1430",
    balance: "$60",
    lastPurchase: "hace 12 días",
    stale: false,
  },
  {
    name: "María González",
    type: "Persona",
    phone: "0424-518 77 45",
    orders: 9,
    purchased: "$780",
    balance: "$0",
    lastPurchase: "hace 2 días",
    stale: false,
  },
  {
    name: "Inversiones Valmore",
    type: "Empresa",
    phone: "0261-742 33 90",
    orders: 24,
    purchased: "$3210",
    balance: "$0",
    lastPurchase: "hace 1 día",
    stale: false,
  },
  {
    name: "Jorge Rincón",
    type: "Persona",
    phone: "0416-220 98 31",
    orders: 11,
    purchased: "$920",
    balance: "$210",
    lastPurchase: "hace 9 meses",
    stale: true,
  },
  {
    name: "Ana Torres",
    type: "Persona",
    phone: "0412-904 55 62",
    orders: 6,
    purchased: "$410",
    balance: "$0",
    lastPurchase: "hace 8 meses",
    stale: true,
  },
  {
    name: "Comercial Lía",
    type: "Empresa",
    phone: "0261-983 11 27",
    orders: 15,
    purchased: "$1150",
    balance: "$0",
    lastPurchase: "hace 6 meses",
    stale: true,
  },
  {
    name: "Carmen Soto",
    type: "Persona",
    phone: "0414-776 44 08",
    orders: 5,
    purchased: "$260",
    balance: "$0",
    lastPurchase: "hace 3 días",
    stale: false,
  },
  {
    name: "Pedro Urdaneta",
    type: "Persona",
    phone: "0426-318 90 74",
    orders: 13,
    purchased: "$1060",
    balance: "$60",
    lastPurchase: "hace 7 meses",
    stale: true,
  },
];
