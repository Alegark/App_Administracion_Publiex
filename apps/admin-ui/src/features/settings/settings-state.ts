import { SettingsApiError } from "./settings-api";
import { mutationErrorMessage } from "../../app/mutation-guard";

/**
 * Settles independent writes in order so a SQLite/Turso database never has to
 * arbitrate several write transactions opened by the same screen at once.
 * A rejected operation does not prevent the remaining settings from saving.
 */
export async function settleSequentially<const T extends readonly (() => Promise<unknown>)[]>(
  operations: T,
): Promise<{ [K in keyof T]: PromiseSettledResult<Awaited<ReturnType<T[K]>>> }> {
  const results: PromiseSettledResult<unknown>[] = [];
  for (const operation of operations) {
    try {
      results.push({ status: "fulfilled", value: await operation() });
    } catch (reason) {
      results.push({ status: "rejected", reason });
    }
  }
  return results as { [K in keyof T]: PromiseSettledResult<Awaited<ReturnType<T[K]>>> };
}

export function settingsErrorMessage(error: unknown, action: "load" | "save"): string {
  if (action === "save") {
    const offlineMessage = mutationErrorMessage(error, "");
    if (offlineMessage) return offlineMessage;
  }
  if (error instanceof SettingsApiError) {
    if (error.status === 401)
      return "Tu sesión no está autorizada para modificar esta configuración.";
    if (error.status === 409)
      return "La configuración cambió antes de guardar. Actualiza y vuelve a intentarlo.";
    if (error.status === 503)
      return "El servicio de configuración no está disponible en este momento.";
  }

  return action === "load"
    ? "No se pudo cargar la configuración."
    : "No se pudieron guardar los cambios.";
}
