import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { ToastProvider } from "@publiex/ui";

import { App } from "./app/App";
import { CurrencyProvider } from "./app/currency";
import "./styles/tokens.css";
import "./styles/global.css";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/plus-jakarta-sans/800.css";

export function mountAdminApp(): void {
  const container = document.getElementById("root");
  if (!container) {
    throw new Error("No se encontró el contenedor raíz de la aplicación.");
  }

  createRoot(container).render(
    <StrictMode>
      <ToastProvider>
        <CurrencyProvider>
          <App />
        </CurrencyProvider>
      </ToastProvider>
    </StrictMode>,
  );
}
