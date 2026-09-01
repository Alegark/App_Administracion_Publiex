import { describe, expect, it } from "vitest";

import { resolveWhatsAppAction } from "./customer-contact";

describe("resolveWhatsAppAction", () => {
  it("opens WhatsApp for a canonical available number", () => {
    expect(resolveWhatsAppAction({ phone: "+584141234567", whatsapp_available: true })).toEqual({
      kind: "open",
      url: "https://wa.me/584141234567",
    });
  });

  it("explains when the customer has no contact number", () => {
    expect(resolveWhatsAppAction({ phone: null, whatsapp_available: false })).toEqual({
      kind: "message",
      message: "Este cliente no tiene un número de contacto registrado.",
    });
  });

  it("explains when the number is not associated with WhatsApp", () => {
    expect(resolveWhatsAppAction({ phone: "+584141234567", whatsapp_available: false })).toEqual({
      kind: "message",
      message: "Este cliente no tiene un número de WhatsApp asociado.",
    });
  });
});
