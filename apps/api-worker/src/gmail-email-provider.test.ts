import { describe, expect, it, vi } from "vitest";

import { encodeGmailMime, GmailEmailProvider } from "./gmail-email-provider";
import type { EmailMessage } from "./email-provider";

const message: EmailMessage = {
  outbox_id: "outbox-1",
  campaign_id: "campaign-1",
  recipient_id: "customer-1",
  to: "cliente@example.com",
  recipient_name: "Cliente",
  subject: "Novedades ñ",
  text: "Hola, línea uno\nLínea dos.",
};

const config = {
  clientId: "client-id",
  clientSecret: "client-secret",
  refreshToken: "refresh-token",
  senderAddress: "no-reply@example.com",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function decodeBase64Url(value: string): string {
  const normalized = value
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(normalized);
  return new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)));
}

describe("GmailEmailProvider", () => {
  it("renueva el token, envía MIME base64url y devuelve el id de Gmail", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ access_token: "access-token", expires_in: 3600 }))
      .mockResolvedValueOnce(jsonResponse({ id: "gmail-message-1", threadId: "thread-1" }));
    const provider = new GmailEmailProvider(config, fetchMock);

    await expect(provider.send(message)).resolves.toEqual({
      outcome: "accepted",
      provider_message_id: "gmail-message-1",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [tokenUrl, tokenInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(tokenUrl).toBe("https://oauth2.googleapis.com/token");
    expect(tokenInit.method).toBe("POST");
    expect(new Headers(tokenInit.headers).get("content-type")).toBe(
      "application/x-www-form-urlencoded",
    );
    expect(String(tokenInit.body)).toContain("grant_type=refresh_token");
    expect(String(tokenInit.body)).toContain("client_id=client-id");
    expect(String(tokenInit.body)).toContain("client_secret=client-secret");

    const [sendUrl, sendInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(sendUrl).toBe("https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
    expect(new Headers(sendInit.headers).get("authorization")).toBe("Bearer access-token");
    const payload = JSON.parse(String(sendInit.body)) as { raw: string };
    expect(String(sendInit.body)).not.toContain("client-secret");
    expect(String(sendInit.body)).not.toContain("refresh-token");
    const mime = decodeBase64Url(payload.raw);
    expect(mime).toContain("From: no-reply@example.com\r\n");
    expect(mime).toContain("To: cliente@example.com\r\n");
    expect(mime).toContain("Subject: =?UTF-8?B?");
    expect(mime).toContain("\r\n\r\nHola, línea uno\r\nLínea dos.");
    expect(mime).toContain(
      "Para dejar de recibir estos correos, responde a este mensaje con BAJA.",
    );
  });

  it("vincula el fetch global para el runtime de Workers", async () => {
    const originalFetch = globalThis.fetch;
    let calls = 0;
    const workerFetch = function (
      this: typeof globalThis,
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> {
      void input;
      void init;
      expect(this).toBe(globalThis);
      calls += 1;
      return Promise.resolve(
        calls === 1
          ? jsonResponse({ access_token: "access-token" })
          : jsonResponse({ id: "gmail-message-1" }),
      );
    };
    Object.defineProperty(globalThis, "fetch", {
      configurable: true,
      writable: true,
      value: workerFetch,
    });

    try {
      await expect(new GmailEmailProvider(config).send(message)).resolves.toEqual({
        outcome: "accepted",
        provider_message_id: "gmail-message-1",
      });
    } finally {
      Object.defineProperty(globalThis, "fetch", {
        configurable: true,
        writable: true,
        value: originalFetch,
      });
    }
  });

  it("usa Base64 RFC 2047 estándar dentro del encabezado Subject", () => {
    const encoded = encodeGmailMime({ ...message, subject: "Oferta ࿾" }, config.senderAddress);
    expect(encoded).toBeDefined();
    expect(decodeBase64Url(encoded ?? "")).toContain("Subject: =?UTF-8?B?T2ZlcnRhIOC/vg==?=");
  });

  it.each([
    [400, "permanent"],
    [429, "temporary"],
    [500, "temporary"],
    [503, "temporary"],
  ] as const)("clasifica el rechazo Gmail %s como %s", async (status, kind) => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ access_token: "access-token" }))
      .mockResolvedValueOnce(jsonResponse({ error: "failure" }, status));
    const result = await new GmailEmailProvider(config, fetchMock).send(message);
    expect(result).toMatchObject({ outcome: "rejected", kind });
  });

  it("pausa por credenciales revocadas sin exponer respuestas crudas", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(jsonResponse({ error: "invalid_grant", secret: "do-not-leak" }, 400));
    const result = await new GmailEmailProvider(config, fetchMock).send(message);
    expect(result).toEqual({
      outcome: "rejected",
      kind: "configuration",
      message: "La configuración de Gmail requiere atención.",
    });
    expect(JSON.stringify(result)).not.toContain("do-not-leak");
    expect(JSON.stringify(result)).not.toContain("refresh-token");
  });

  it("trata una caída de red como fallo temporal", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new Error("socket secret"));
    await expect(new GmailEmailProvider(config, fetchMock).send(message)).resolves.toEqual({
      outcome: "rejected",
      kind: "temporary",
      message: "Gmail no respondió temporalmente.",
    });
  });

  it("rechaza inyección de cabeceras antes de hacer red", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const result = await new GmailEmailProvider(config, fetchMock).send({
      ...message,
      subject: "Asunto\r\nBcc: attacker@example.com",
    });
    expect(result).toMatchObject({ outcome: "rejected", kind: "permanent" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
