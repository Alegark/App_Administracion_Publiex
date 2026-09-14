import { WorkerEntrypoint } from "cloudflare:workers";

import handler from "./index";
import {
  createPublicQuoteIntake,
  PublicQuoteIntakeError,
  type PublicQuoteDuplicateGuardContext,
} from "./public-quote-intake";
import { systemClock } from "./turso";
import { createTursoExecutor } from "./turso-executor";

/**
 * Private RPC entrypoint consumed by the separately deployed public Worker.
 * It intentionally exposes one domain operation instead of an anonymous HTTP
 * route or a shared authentication/session boundary.
 */
export class PublicQuoteIntake extends WorkerEntrypoint<Env> {
  async createFromCart(
    value: unknown,
    idempotencyKey: string,
    duplicateGuardContext?: PublicQuoteDuplicateGuardContext,
  ) {
    if (!this.env.TURSO_DATABASE_URL || !this.env.TURSO_AUTH_TOKEN) {
      throw new PublicQuoteIntakeError(
        "PUBLIC_QUOTE_UNAVAILABLE",
        "La base de datos no esta configurada.",
      );
    }
    return createPublicQuoteIntake({
      executor: createTursoExecutor(this.env.TURSO_DATABASE_URL, this.env.TURSO_AUTH_TOKEN),
      clock: systemClock,
    }).createFromCart(value, idempotencyKey, duplicateGuardContext);
  }
}

export default handler;
