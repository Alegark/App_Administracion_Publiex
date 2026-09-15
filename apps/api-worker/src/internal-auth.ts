import type { AccessIdentity } from "./access-auth";
import { inTransaction, systemClock } from "./turso";
import type { TursoClock, TursoExecutor } from "./turso";

export const OWNER_ADMIN_ROLE = "owner_admin" as const;
export const ADMIN_ACCESS_PERMISSION = "admin.access" as const;
export const GOOGLE_CONTACTS_MANAGE_PERMISSION = "customers.contacts.manage" as const;

export interface InternalAuthorizationContext {
  readonly accessSub: string;
  readonly userId: string;
  readonly displayName: string;
  readonly emailSnapshot: string | null;
  readonly roles: readonly string[];
  readonly permissions: readonly string[];
}

export type InternalAuthorizationResult =
  | { readonly status: "authorized"; readonly context: InternalAuthorizationContext }
  | { readonly status: "forbidden" }
  | { readonly status: "unavailable" };

export interface BootstrapOwnerAdminInput {
  readonly accessSub: string;
  readonly displayName: string;
  readonly emailSnapshot?: string | null;
}

export interface BootstrapOwnerAdminResult {
  readonly id: string;
  readonly created: boolean;
}

function nonEmptyText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim();
  return normalized ? normalized : undefined;
}

function sortedUnique(rows: readonly Record<string, unknown>[], key: string): string[] {
  return [
    ...new Set(
      rows.map((row) => nonEmptyText(row[key])).filter((value): value is string => !!value),
    ),
  ].sort();
}

/**
 * Resolves an Access identity against the internal directory. Any database
 * error is intentionally reported as unavailable so callers cannot authorize
 * by falling back to the external email or subject alone.
 */
export async function resolveInternalAuthorization(
  executor: TursoExecutor,
  identity: AccessIdentity,
): Promise<InternalAuthorizationResult> {
  try {
    const userResult = await executor.execute(
      `SELECT id, status, display_name, email_snapshot
       FROM admin_users
       WHERE access_sub = ?
       LIMIT 1`,
      [identity.subject],
    );
    const user = userResult.rows[0];
    if (!user || user.status !== "active") return { status: "forbidden" };

    const rolesResult = await executor.execute(
      `SELECT role_code
       FROM user_roles
       WHERE user_id = ?
       ORDER BY role_code`,
      [user.id],
    );
    const roles = sortedUnique(rolesResult.rows, "role_code");
    if (roles.length === 0) return { status: "forbidden" };

    const permissionsResult = await executor.execute(
      `SELECT DISTINCT role_permissions.permission_code
       FROM role_permissions
       INNER JOIN user_roles
         ON user_roles.role_code = role_permissions.role_code
       WHERE user_roles.user_id = ?
       ORDER BY role_permissions.permission_code`,
      [user.id],
    );
    const permissions = sortedUnique(permissionsResult.rows, "permission_code");
    const displayName = nonEmptyText(user.display_name);
    if (!displayName) return { status: "forbidden" };

    return {
      status: "authorized",
      context: {
        accessSub: identity.subject,
        userId: String(user.id),
        displayName,
        emailSnapshot: nonEmptyText(user.email_snapshot) ?? null,
        roles,
        permissions,
      },
    };
  } catch {
    return { status: "unavailable" };
  }
}

export function hasInternalPermission(
  context: InternalAuthorizationContext,
  permission: string,
): boolean {
  return context.permissions.includes(permission);
}

/**
 * Google Contacts is an owner-only capability in V1. Keeping this check next
 * to the directory resolver avoids accidentally treating an authenticated
 * session as permission to custody an OAuth refresh token.
 */
export function isOwnerGoogleContactsContext(context: InternalAuthorizationContext): boolean {
  return (
    context.roles.includes(OWNER_ADMIN_ROLE) &&
    hasInternalPermission(context, GOOGLE_CONTACTS_MANAGE_PERMISSION)
  );
}

/**
 * Idempotent, explicit bootstrap for the first owner in an environment. It
 * never updates an existing identity and stores no credentials or tokens.
 */
export async function bootstrapOwnerAdmin(
  executor: TursoExecutor,
  input: BootstrapOwnerAdminInput,
  clock: TursoClock = systemClock,
): Promise<BootstrapOwnerAdminResult> {
  const accessSub = nonEmptyText(input.accessSub);
  const displayName = nonEmptyText(input.displayName);
  const emailSnapshot = nonEmptyText(input.emailSnapshot) ?? null;
  if (!accessSub || !displayName)
    throw new Error("El sub y el nombre del administrador son obligatorios.");

  return inTransaction(executor, async (transaction) => {
    const existing = await transaction.execute(
      "SELECT id FROM admin_users WHERE access_sub = ? LIMIT 1",
      [accessSub],
    );
    const current = existing.rows[0];
    if (current) return { id: String(current.id), created: false };

    const id = clock.uuid();
    const now = clock.nowIso();
    const inserted = await transaction.execute(
      `INSERT INTO admin_users
       (id, access_sub, status, display_name, email_snapshot, revision,
        created_at, updated_at, created_by_subject, updated_by_subject)
       VALUES (?, ?, 'active', ?, ?, 1, ?, ?, ?, ?)`,
      [id, accessSub, displayName, emailSnapshot, now, now, accessSub, accessSub],
    );
    if (inserted.rowsAffected !== 1) throw new Error("No se pudo crear el administrador.");

    const role = await transaction.execute(
      `INSERT INTO user_roles (user_id, role_code, assigned_at, assigned_by_subject)
       VALUES (?, ?, ?, ?)`,
      [id, OWNER_ADMIN_ROLE, now, accessSub],
    );
    if (role.rowsAffected !== 1) throw new Error("No se pudo asignar el rol propietario.");

    await transaction.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id, meta)
       VALUES (?, ?, 'admin_users', ?, 'bootstrap', ?, ?, ?)`,
      [
        clock.uuid(),
        accessSub,
        id,
        now,
        `bootstrap:${id}`,
        JSON.stringify({ role: OWNER_ADMIN_ROLE }),
      ],
    );

    return { id, created: true };
  });
}
