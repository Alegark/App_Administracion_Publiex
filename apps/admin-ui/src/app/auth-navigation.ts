export const AUTH_LOGIN_PATH = "/auth/login";

const LOGOUT_INTENT_STORAGE_KEY = "publiex:logout-intent";

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserSessionStorage(): StorageLike | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

export function redirectToAuthLogin(location: Pick<Location, "replace">): void {
  location.replace(AUTH_LOGIN_PATH);
}

export function rememberLogoutIntent(
  storage: StorageLike | undefined = browserSessionStorage(),
): void {
  try {
    storage?.setItem(LOGOUT_INTENT_STORAGE_KEY, "1");
  } catch {
    // Private browsing may reject sessionStorage; the logout flow still proceeds.
  }
}

export function hasLogoutIntent(
  storage: StorageLike | undefined = browserSessionStorage(),
): boolean {
  try {
    return storage?.getItem(LOGOUT_INTENT_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function clearLogoutIntent(
  storage: StorageLike | undefined = browserSessionStorage(),
): void {
  try {
    storage?.removeItem(LOGOUT_INTENT_STORAGE_KEY);
  } catch {
    // Nothing else is required when storage is unavailable.
  }
}
