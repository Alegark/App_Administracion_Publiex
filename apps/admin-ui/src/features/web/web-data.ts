export const exchangeRate = {
  usd: "1 USD",
  bs: "100,50 BsF",
  updated: "hace 2 días",
};

export interface BannerRow {
  id: string;
  title: string;
  product: string;
  position: number;
}

export const banners: BannerRow[] = [
  {
    id: "banner-01",
    title: "Habladores Publicitarios",
    product: "Hablador de Pared Atornillado",
    position: 1,
  },
];

export const publication = {
  products: 36,
  visible: 35,
  images: 59,
};
