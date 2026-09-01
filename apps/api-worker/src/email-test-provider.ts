import type { EmailMessage, EmailProvider, EmailProviderResult } from "./email-provider";

/** Adaptador local determinista. Nunca realiza solicitudes de red. */
export class DeterministicEmailProvider implements EmailProvider {
  readonly id = "test";
  readonly messages: EmailMessage[] = [];

  async send(message: EmailMessage): Promise<EmailProviderResult> {
    this.messages.push(message);
    return {
      outcome: "accepted",
      provider_message_id: `test:${message.outbox_id}`,
    };
  }
}
