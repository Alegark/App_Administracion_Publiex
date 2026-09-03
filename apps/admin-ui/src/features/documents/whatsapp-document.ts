import { normalizeCustomerPhone } from "@publiex/api-contract";

import { downloadPdfResult, type ReceiptPdfResult } from "../orders/receipt-pdf";

export type WhatsAppDocumentResult =
  | { kind: "shared"; filename: string }
  | { kind: "fallback"; filename: string; url: string }
  | { kind: "cancelled"; filename: string }
  | { kind: "unavailable"; message: string };

export interface WhatsAppDocumentNavigator {
  readonly share?: (data: ShareData) => Promise<void>;
  readonly canShare?: (data?: ShareData) => boolean;
}

export interface WhatsAppDocumentEnvironment {
  readonly navigator?: WhatsAppDocumentNavigator;
  readonly download: (result: ReceiptPdfResult) => void;
  readonly open: (url: string) => void;
}

export interface SharePdfByWhatsAppOptions {
  readonly phone: string | null | undefined;
  readonly documentLabel: string;
  readonly documentNumber: string;
  readonly build: () => Promise<ReceiptPdfResult>;
  readonly environment?: WhatsAppDocumentEnvironment;
}

const unavailableMessage = "Este documento no tiene un número de contacto válido.";

export function buildWhatsAppDocumentMessage(
  documentLabel: string,
  documentNumber: string,
): string {
  return `Hola, te comparto el ${documentLabel.trim()} ${documentNumber.trim()} de Publiex.`;
}

export function whatsAppDocumentHref(
  phone: string | null | undefined,
  message: string,
): string | null {
  const normalized = phone ? normalizeCustomerPhone(phone) : undefined;
  if (!normalized) return null;
  return `https://wa.me/${normalized.slice(1)}?text=${encodeURIComponent(message)}`;
}

function defaultEnvironment(): WhatsAppDocumentEnvironment {
  return {
    navigator: typeof navigator === "undefined" ? undefined : navigator,
    download: downloadPdfResult,
    open: (url) => {
      if (typeof window !== "undefined") void window.open(url, "_blank", "noopener,noreferrer");
    },
  };
}

function pdfFile(result: ReceiptPdfResult): File {
  const bytes = new ArrayBuffer(result.bytes.byteLength);
  new Uint8Array(bytes).set(result.bytes);
  return new File([bytes], result.filename, { type: "application/pdf" });
}

function isShareCancelled(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && "name" in error && error.name === "AbortError",
  );
}

export async function sharePdfByWhatsApp(
  options: SharePdfByWhatsAppOptions,
): Promise<WhatsAppDocumentResult> {
  const message = buildWhatsAppDocumentMessage(options.documentLabel, options.documentNumber);
  const url = whatsAppDocumentHref(options.phone, message);
  if (!url) return { kind: "unavailable", message: unavailableMessage };

  const result = await options.build();
  const environment = options.environment ?? defaultEnvironment();
  const navigatorApi = environment.navigator;

  if (navigatorApi?.share && typeof File !== "undefined") {
    const file = pdfFile(result);
    try {
      const shareFiles = navigatorApi.canShare ? navigatorApi.canShare({ files: [file] }) : true;
      if (shareFiles) {
        await navigatorApi.share({ files: [file], text: message });
        return { kind: "shared", filename: result.filename };
      }
    } catch (error) {
      if (isShareCancelled(error)) return { kind: "cancelled", filename: result.filename };
    }
  }

  environment.download(result);
  environment.open(url);
  return { kind: "fallback", filename: result.filename, url };
}
