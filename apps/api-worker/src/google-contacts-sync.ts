import {
  GOOGLE_CONTACTS_SCOPE,
  GOOGLE_CONTACTS_SYNC_INTERVAL_HOURS,
  type GoogleContactsErrorCode,
  type GoogleContactsSyncRunSummary,
  type GoogleContactsSyncTrigger,
} from "@publiex/api-contract";
import {
  decryptGoogleRefreshToken,
  refreshGoogleAccessToken,
  type FetchLike as OAuthFetchLike,
  type GoogleContactsOAuthConfig,
  GoogleContactsOAuthError,
} from "./google-contacts-oauth";
import {
  GoogleContactsProviderError,
  type GoogleContactsPage,
  type GoogleContactsProvider,
} from "./google-contacts-provider";
import type {
  GoogleContactsRepository,
  GoogleContactsRunHandle,
} from "./google-contacts-repository";
import type { TursoClock } from "./turso";

export type GoogleContactsSyncOutcomeKind =
  | "completed"
  | "disabled"
  | "not_configured"
  | "not_connected"
  | "not_eligible"
  | "already_running"
  | "failed";

export interface GoogleContactsSyncOutcome {
  readonly kind: GoogleContactsSyncOutcomeKind;
  readonly run?: GoogleContactsSyncRunSummary;
  readonly errorCode?: GoogleContactsErrorCode;
}

export interface GoogleContactsSyncCoordinatorOptions {
  readonly enabled: boolean;
  readonly keyMaterial?: string;
  readonly oauth?: GoogleContactsOAuthConfig;
  readonly fetchImpl?: OAuthFetchLike;
  readonly clock?: TursoClock;
}

function providerPageErrorCode(error: GoogleContactsProviderError): GoogleContactsErrorCode {
  return error.kind === "expired_sync_token"
    ? "expired_sync_token"
    : error.kind === "authorization"
      ? "reauthorization_required"
      : error.code;
}

/**
 * Coordinates one bounded full/incremental read. The repository promotes the
 * sync cursor only from finalizeRun, after every page has been staged.
 */
export class GoogleContactsSyncCoordinator {
  private readonly clock: TursoClock;

  constructor(
    private readonly repository: GoogleContactsRepository,
    private readonly provider: GoogleContactsProvider,
    private readonly options: GoogleContactsSyncCoordinatorOptions,
  ) {
    this.clock = options.clock ?? {
      nowIso: () => new Date().toISOString(),
      uuid: () => crypto.randomUUID(),
    };
  }

  async run(
    trigger: GoogleContactsSyncTrigger,
    actor: string,
    requestId: string,
  ): Promise<GoogleContactsSyncOutcome> {
    if (!this.options.enabled) return { kind: "disabled" };
    if (!this.options.keyMaterial || !this.options.oauth) return { kind: "not_configured" };
    const credentials = await this.repository.getConnectionCredentials();
    if (!credentials || credentials.status !== "ready") {
      return { kind: "not_connected" };
    }
    if (!credentials.encryptedRefreshToken || !credentials.tokenIv)
      return { kind: "not_configured" };

    const lease = await this.repository.claimLease(actor, trigger, requestId, this.clock.nowIso());
    if (!lease) {
      if (trigger === "scheduled") return { kind: "not_eligible" };
      return { kind: "already_running" };
    }
    const run = await this.repository.beginRun(lease, trigger, actor, requestId);
    try {
      const refreshToken = await decryptGoogleRefreshToken(
        {
          ciphertext: credentials.encryptedRefreshToken,
          iv: credentials.tokenIv,
          keyVersion: credentials.tokenKeyVersion,
        },
        this.options.keyMaterial,
      );
      const token = await refreshGoogleAccessToken(
        this.options.oauth,
        refreshToken,
        this.options.fetchImpl,
      );
      if (token.grantedScopes.length > 0 && !token.grantedScopes.includes(GOOGLE_CONTACTS_SCOPE)) {
        throw new GoogleContactsOAuthError(
          "reauthorization_required",
          "reauthorization_required",
          "La autorización de contactos cambió.",
        );
      }
      const read = await this.readAllPages(run, token.accessToken, credentials.syncToken);
      const finalized = await this.repository.finalizeRun(run, read.cursorAfter, {
        contactsSeen: read.contactsSeen,
        contactsAllowed: read.contactsAllowed,
      });
      return { kind: "completed", run: finalized };
    } catch (error) {
      const code =
        error instanceof GoogleContactsProviderError
          ? providerPageErrorCode(error)
          : error instanceof GoogleContactsOAuthError
            ? error.code
            : "temporary";
      await this.repository.failRun(run, code);
      if (code === "reauthorization_required" || code === "authorization") {
        await this.repository.markConnectionError(
          "reauthorization_required",
          code,
          actor,
          requestId,
        );
      } else {
        await this.repository.markConnectionError("error", code, actor, requestId);
      }
      return { kind: "failed", run: await this.repository.getRun(run.id), errorCode: code };
    }
  }

  private async readAllPages(
    run: GoogleContactsRunHandle,
    accessToken: string,
    syncToken: string | null,
  ): Promise<{
    readonly cursorAfter: string | null;
    readonly contactsSeen: number;
    readonly contactsAllowed: number;
  }> {
    let pageToken: string | null = null;
    let cursor = syncToken;
    let expiredRetried = false;
    let contactsSeen = 0;
    let contactsAllowed = 0;
    for (;;) {
      let page: GoogleContactsPage;
      try {
        page = await this.provider.listConnections(accessToken, cursor, pageToken);
      } catch (error) {
        if (
          error instanceof GoogleContactsProviderError &&
          error.kind === "expired_sync_token" &&
          !expiredRetried
        ) {
          expiredRetried = true;
          cursor = null;
          pageToken = null;
          continue;
        }
        throw error;
      }
      const pageContactsSeen = page.connections.length;
      const filtered = page.connections.filter((person) =>
        this.provider.isInConfiguredGroup(person),
      );
      const staged = await this.repository.stagePage(
        run,
        { ...page, connections: filtered },
        this.clock.nowIso(),
      );
      contactsSeen += pageContactsSeen;
      contactsAllowed += staged.contactsAllowed;
      if (!page.nextPageToken) {
        return {
          cursorAfter: page.nextSyncToken ?? cursor,
          contactsSeen,
          contactsAllowed,
        };
      }
      pageToken = page.nextPageToken;
    }
  }
}

export const GOOGLE_CONTACTS_INTERVAL_MS = GOOGLE_CONTACTS_SYNC_INTERVAL_HOURS * 60 * 60 * 1000;
