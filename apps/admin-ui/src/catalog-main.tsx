import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { PublicCatalogApp } from "./features/public-catalog/PublicCatalogApp";
import "./styles/tokens.css";
import "./styles/global.css";
import "@fontsource/plus-jakarta-sans/latin-400.css";
import "@fontsource/plus-jakarta-sans/latin-600.css";
import "@fontsource/plus-jakarta-sans/latin-800.css";

export function mountCatalogApp(): void {
  const container = document.getElementById("root");
  if (!container) {
    throw new Error("No se encontró el contenedor raíz de la aplicación.");
  }

  createRoot(container).render(
    <StrictMode>
      <PublicCatalogApp />
    </StrictMode>,
  );
}
