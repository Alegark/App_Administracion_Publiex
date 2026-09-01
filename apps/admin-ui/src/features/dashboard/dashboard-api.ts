import { DASHBOARD_ENDPOINT, isDashboardResponse } from "@publiex/api-contract";
import type { DashboardResponse } from "@publiex/api-contract";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

export async function getDashboard(month?: string): Promise<DashboardResponse> {
  const params = new URLSearchParams();
  if (month) params.set("month", month);
  const endpoint = params.toString()
    ? `${DASHBOARD_ENDPOINT}?${params.toString()}`
    : DASHBOARD_ENDPOINT;
  const response = await fetch(endpoint, { headers: { accept: "application/json" } });
  const body = await readJson(response);
  if (!response.ok || !isDashboardResponse(body)) {
    throw new Error("No se pudo cargar el dashboard.");
  }
  return body;
}
