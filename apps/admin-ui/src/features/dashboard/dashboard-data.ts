export const dailySales = [
  0, 45, 0, 80, 120, 60, 0, 95, 140, 75, 30, 0, 110, 55, 0, 90, 160, 70, 40, 0, 125, 85, 20, 0, 150,
  95, 65, 0, 130, 110, 45,
];

export const pendingOrders = [
  {
    id: "#0154",
    customer: "Carlos Martínez",
    items: 2,
    total: "$120",
    paid: "$60",
    balance: "$60",
    cut: true,
  },
  {
    id: "#0153",
    customer: "María González",
    items: 1,
    total: "$45",
    paid: "$45",
    balance: "$0",
    cut: false,
  },
  {
    id: "#0152",
    customer: "Jorge Rincón",
    items: 3,
    total: "$210",
    paid: "$0",
    balance: "$210",
    cut: true,
  },
  {
    id: "#0151",
    customer: "Ana Torres",
    items: 1,
    total: "Gratis",
    paid: "$0",
    balance: "$0",
    cut: false,
  },
];

export const attentionItems = [
  {
    icon: "package",
    text: "3 pedidos hechos llevan varios días sin entregar",
    action: "Ver",
    target: "Pedidos",
  },
  { icon: "users", text: "2 clientes tienen saldo pendiente", action: "Ver", target: "Clientes" },
  {
    icon: "file",
    text: "5 cotizaciones llevan +3 días abiertas",
    action: "Ver",
    target: "Cotizaciones",
  },
  {
    icon: "clock",
    text: "8 clientes llevan +6 meses sin comprar",
    action: "Ver",
    target: "Clientes",
  },
];

export const recentActivity = [
  { icon: "package-plus", text: "Pedido #0156 creado", time: "hace 12 min" },
  { icon: "card", text: "Pago de $40 registrado", time: "hace 1 h" },
  { icon: "file-check", text: "Cotización #00004 convertida", time: "hace 3 h" },
  { icon: "truck", text: "Pedido #0148 entregado", time: "hace 5 h" },
];

export const opportunity = "8 clientes valiosos llevan +6 meses sin comprar";
