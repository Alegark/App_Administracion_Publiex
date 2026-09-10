import {
  isReportResponse,
  REPORTS_ENDPOINT,
  type ReportQuery,
  type ReportResponse,
} from "@publiex/api-contract";

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

export async function getReport(query: ReportQuery): Promise<ReportResponse> {
  const params = new URLSearchParams({ report: query.report, from: query.from, to: query.to });
  if (query.category_id) params.set("category_id", query.category_id);
  if (query.compare?.length) params.set("compare", query.compare.join(","));
  if (query.payment_method_codes?.length) {
    params.set("payment_method_codes", query.payment_method_codes.join(","));
  }

  const response = await fetch(`${REPORTS_ENDPOINT}?${params.toString()}`, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isReportResponse(body)) {
    throw new Error("No se pudo cargar el informe.");
  }
  return body;
}
