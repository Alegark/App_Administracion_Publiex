import { SettingsApiError } from "./settings-api";
import { mutationErrorMessage } from "../../app/mutation-guard";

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
