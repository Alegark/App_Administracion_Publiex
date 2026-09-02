import {
  isEmailMessage,
  type EmailMessage,
  type EmailProvider,
  type EmailProviderResult,
} from "./email-provider";

export const GMAIL_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token" as const;
export const GMAIL_SEND_ENDPOINT =
  "https://gmail.googleapis.com/gmail/v1/users/me/messages/send" as const;

const MAX_PROVIDER_RESPONSE_BYTES = 32_768;
const MAX_PROVIDER_MESSAGE_ID_LENGTH = 200;
const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send" as const;
const UNSUBSCRIBE_FOOTER =
  "Para dejar de recibir estos correos, responde a este mensaje con BAJA." as const;

export interface GmailEmailProviderConfig {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly refreshToken: string;
  readonly senderAddress: string;
}

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function isEmailAddress(value: string): boolean {
  return value.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function hasHeaderInjection(value: string): boolean {
  return /[\r\n]/.test(value);
}

function hasUsableConfig(config: GmailEmailProviderConfig): boolean {
  return (
    config.clientId.trim().length > 0 &&
    config.clientSecret.trim().length > 0 &&
    config.refreshToken.trim().length > 0 &&
    isEmailAddress(config.senderAddress.trim()) &&
    !hasHeaderInjection(config.senderAddress)
  );
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

function encodeBase64Url(bytes: Uint8Array): string {
  return encodeBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function encodeHeader(value: string): string {
  if (/^[\x20-\x7e]*$/.test(value)) return value;
  return `=?UTF-8?B?${encodeBase64(new TextEncoder().encode(value))}?=`;
}

export function encodeGmailMime(message: EmailMessage, senderAddress: string): string | undefined {
  const sender = senderAddress.trim();
  if (
    !isEmailMessage(message) ||
    !isEmailAddress(sender) ||
    hasHeaderInjection(sender) ||
    hasHeaderInjection(message.to) ||
    hasHeaderInjection(message.subject)
  ) {
    return undefined;
  }
  const body = `${message.text.replace(/\r?\n/g, "\r\n")}\r\n\r\n${UNSUBSCRIBE_FOOTER}`;
  const mime = [
    `From: ${sender}`,
    `To: ${message.to.trim()}`,
    `Subject: ${encodeHeader(message.subject)}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: 8bit`,
    "",
    body,
  ].join("\r\n");
  return encodeBase64Url(new TextEncoder().encode(mime));
}

async function readJsonBounded(response: Response): Promise<Record<string, unknown>> {
  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > MAX_PROVIDER_RESPONSE_BYTES) return {};
  let text: string;
  try {
    text = await response.text();
  } catch {
    return {};
  }
  if (new TextEncoder().encode(text).byteLength > MAX_PROVIDER_RESPONSE_BYTES) return {};
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function temporary(message: string): EmailProviderResult {
  return { outcome: "rejected", kind: "temporary", message };
}

function permanent(message: string): EmailProviderResult {
  return { outcome: "rejected", kind: "permanent", message };
}

function configuration(): EmailProviderResult {
  return {
    outcome: "rejected",
    kind: "configuration",
    message: "La configuración de Gmail requiere atención.",
  };
}

function classifyHttpFailure(status: number, configurationFailure = false): EmailProviderResult {
  if (configurationFailure || status === 401 || status === 403) return configuration();
  if (status === 408 || status === 429 || status >= 500) {
    return temporary("Gmail no respondió temporalmente.");
  }
  return permanent("Gmail rechazó el mensaje.");
}

export class GmailEmailProvider implements EmailProvider {
  readonly id = "gmail";
  private readonly fetchImpl: FetchLike;

  constructor(
    private readonly config: GmailEmailProviderConfig,
    fetchImpl?: FetchLike,
  ) {
    this.fetchImpl = fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  async send(message: EmailMessage): Promise<EmailProviderResult> {
    if (!hasUsableConfig(this.config)) return configuration();
    const raw = encodeGmailMime(message, this.config.senderAddress);
    if (!raw) return permanent("El mensaje de correo no es válido.");

    let tokenResponse: Response;
    try {
      tokenResponse = await this.fetchImpl(GMAIL_TOKEN_ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: this.config.clientId,
          client_secret: this.config.clientSecret,
          refresh_token: this.config.refreshToken,
          grant_type: "refresh_token",
          scope: GMAIL_SEND_SCOPE,
        }),
      });
    } catch {
      return temporary("Gmail no respondió temporalmente.");
    }

    const tokenBody = await readJsonBounded(tokenResponse);
    if (!tokenResponse.ok) {
      return classifyHttpFailure(
        tokenResponse.status,
        tokenBody.error === "invalid_grant" || tokenResponse.status === 400,
      );
    }
    const accessToken = typeof tokenBody.access_token === "string" ? tokenBody.access_token : "";
    if (accessToken.trim().length === 0) return configuration();

    let sendResponse: Response;
    try {
      sendResponse = await this.fetchImpl(GMAIL_SEND_ENDPOINT, {
        method: "POST",
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ raw }),
      });
    } catch {
      return temporary("Gmail no respondió temporalmente.");
    }
    const sendBody = await readJsonBounded(sendResponse);
    if (!sendResponse.ok) return classifyHttpFailure(sendResponse.status);
    const providerMessageId =
      typeof sendBody.id === "string" &&
      sendBody.id.trim().length > 0 &&
      sendBody.id.length <= MAX_PROVIDER_MESSAGE_ID_LENGTH
        ? sendBody.id
        : null;
    return { outcome: "accepted", provider_message_id: providerMessageId };
  }
}
