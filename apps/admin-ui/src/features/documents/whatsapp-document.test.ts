import { describe, expect, it, vi } from "vitest";

import {
  buildWhatsAppDocumentMessage,
  sharePdfByWhatsApp,
  whatsAppDocumentHref,
} from "./whatsapp-document";

const pdf = {
  bytes: new Uint8Array([37, 80, 68, 70]),
  filename: "presupuesto-00042.pdf",
  pageCount: 1,
  usedLogo: false,
};

describe("WhatsApp document sharing", () => {
  it("normaliza el teléfono y codifica el mensaje sin consultar servicios externos", () => {
    const message = buildWhatsAppDocumentMessage("presupuesto", "00042");

    expect(message).toBe("Hola, te comparto el presupuesto 00042 de Publiex.");
    expect(whatsAppDocumentHref("0414 123 45 67", message)).toBe(
      "https://wa.me/584141234567?text=Hola%2C%20te%20comparto%20el%20presupuesto%2000042%20de%20Publiex.",
    );
  });

  it("comparte el PDF temporal cuando el navegador admite archivos", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const download = vi.fn();
    const open = vi.fn();

    const result = await sharePdfByWhatsApp({
      phone: "+584141234567",
      documentLabel: "recibo",
      documentNumber: "00042",
      build: async () => pdf,
      environment: {
        navigator: { share, canShare: vi.fn(() => true) },
        download,
        open,
      },
    });

    expect(result).toEqual({ kind: "shared", filename: "presupuesto-00042.pdf" });
    expect(share).toHaveBeenCalledOnce();
    const data = share.mock.calls[0]?.[0] as ShareData;
    expect(data.text).toBe("Hola, te comparto el recibo 00042 de Publiex.");
    expect(data.files).toHaveLength(1);
    expect(data.files?.[0]?.name).toBe("presupuesto-00042.pdf");
    expect(data.files?.[0]?.type).toBe("application/pdf");
    expect(download).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it("descarga el PDF antes de abrir WhatsApp cuando compartir no está disponible", async () => {
    const download = vi.fn();
    const open = vi.fn();

    const result = await sharePdfByWhatsApp({
      phone: "+584141234567",
      documentLabel: "presupuesto",
      documentNumber: "00042",
      build: async () => pdf,
      environment: {
        navigator: { share: vi.fn(), canShare: vi.fn(() => false) },
        download,
        open,
      },
    });

    expect(result).toEqual({
      kind: "fallback",
      filename: "presupuesto-00042.pdf",
      url: "https://wa.me/584141234567?text=Hola%2C%20te%20comparto%20el%20presupuesto%2000042%20de%20Publiex.",
    });
    expect(download).toHaveBeenCalledWith(pdf);
    expect(open).toHaveBeenCalledWith(
      "https://wa.me/584141234567?text=Hola%2C%20te%20comparto%20el%20presupuesto%2000042%20de%20Publiex.",
    );
  });

  it("no genera ni abre nada cuando falta un teléfono válido", async () => {
    const build = vi.fn(async () => pdf);
    const download = vi.fn();
    const open = vi.fn();

    const result = await sharePdfByWhatsApp({
      phone: "123",
      documentLabel: "recibo",
      documentNumber: "00042",
      build,
      environment: { download, open },
    });

    expect(result).toEqual({
      kind: "unavailable",
      message: "Este documento no tiene un número de contacto válido.",
    });
    expect(build).not.toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it("no cae al fallback si el usuario cancela el selector de compartir", async () => {
    const download = vi.fn();
    const open = vi.fn();
    const share = vi.fn().mockRejectedValue({ name: "AbortError" });

    const result = await sharePdfByWhatsApp({
      phone: "+584141234567",
      documentLabel: "recibo",
      documentNumber: "00042",
      build: async () => pdf,
      environment: {
        navigator: { share, canShare: vi.fn(() => true) },
        download,
        open,
      },
    });

    expect(result).toEqual({ kind: "cancelled", filename: "presupuesto-00042.pdf" });
    expect(download).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });
});
