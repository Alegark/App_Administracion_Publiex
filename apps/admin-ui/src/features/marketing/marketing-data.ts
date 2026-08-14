export type CampaignStatus = "borrador" | "cola" | "enviada";

export interface CampaignRow {
  id: string;
  name: string;
  status: CampaignStatus;
  recipients: string;
  recipientCount: number;
  responded: number;
  converted: number;
  revenue: number;
  updated: string;
}

export const campaigns: CampaignRow[] = [
  {
    id: "camp-01",
    name: "Clientes sin comprar +6 meses",
    status: "borrador",
    recipients: "8 destinatarios",
    recipientCount: 8,
    responded: 0,
    converted: 0,
    revenue: 0,
    updated: "hace 1 día",
  },
  {
    id: "camp-02",
    name: "Nuevos precios de carteleras",
    status: "cola",
    recipients: "35 destinatarios",
    recipientCount: 35,
    responded: 0,
    converted: 0,
    revenue: 0,
    updated: "hace 3 h",
  },
  {
    id: "camp-03",
    name: "Promoción de habladores",
    status: "enviada",
    recipients: "26 destinatarios",
    recipientCount: 26,
    responded: 12,
    converted: 6,
    revenue: 340,
    updated: "hace 5 días",
  },
];

export const campaignStatusLabel: Record<CampaignStatus, string> = {
  borrador: "Borrador",
  cola: "En cola",
  enviada: "Enviada",
};

export const campaignStatusTone = {
  borrador: "neutral",
  cola: "info",
  enviada: "success",
} as const;
