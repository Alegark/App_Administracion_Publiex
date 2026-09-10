import type { ReportResponse } from "@publiex/api-contract";

import { buildReportRows, type ReportMoneyFormatter, type ReportRow } from "./reports-export";

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const PAGE_MARGIN = 42;
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2;
const LINE_HEIGHT = 13;
const TEXT_COLOR = [0.08, 0.08, 0.12] as const;
const MUTED_COLOR = [0.36, 0.36, 0.43] as const;
const BRAND_COLOR = [0.14, 0, 0.58] as const;
const HEADER_FILL = [0.95, 0.94, 0.99] as const;
const WHITE = [1, 1, 1] as const;

const REPORT_LABELS: Record<ReportResponse["report"], string> = {
  sales: "Ventas",
  products: "Productos",
  customers: "Clientes",
  payments: "Pagos",
};

const SECTION_HEADERS = new Set([
  "Indicador",
  "Fecha",
  "Producto",
  "Cliente",
  "Método",
  "Comparación",
]);
const METADATA_LABELS = new Set([
  "Informe",
  "Desde",
  "Hasta",
  "Filtro de categoría",
  "Filtro de métodos de pago",
]);

export interface ReportPdfResult {
  readonly bytes: Uint8Array;
  readonly filename: string;
  readonly pageCount: number;
}

interface PdfObject {
  readonly bytes: Uint8Array;
}

interface PageModel {
  readonly commands: string[];
}

function binaryBytes(value: string): Uint8Array {
  const bytes = new Uint8Array(value.length);
  for (let index = 0; index < value.length; index += 1) {
    bytes[index] = value.charCodeAt(index) & 0xff;
  }
  return bytes;
}

function concatBytes(...parts: readonly Uint8Array[]): Uint8Array {
  const length = parts.reduce((total, part) => total + part.length, 0);
  const result = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

const WIN_ANSI_OVERRIDES: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x2c6: 0x88,
  0x2030: 0x89,
  0x160: 0x8a,
  0x2039: 0x8b,
  0x152: 0x8c,
  0x17d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2013: 0x96,
  0x2014: 0x97,
  0x2122: 0x99,
  0x161: 0x9a,
  0x203a: 0x9b,
  0x153: 0x9c,
  0x17e: 0x9e,
  0x178: 0x9f,
};

function winAnsi(value: string): string {
  let result = "";
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0x3f;
    const mapped = WIN_ANSI_OVERRIDES[code] ?? code;
    result += String.fromCharCode(mapped >= 0 && mapped <= 0xff ? mapped : 0x3f);
  }
  return result;
}

function pdfString(value: string): string {
  return `(${winAnsi(value).replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)")})`;
}

function number(value: number): string {
  return Number(value.toFixed(4)).toString();
}

function color(value: readonly [number, number, number]): string {
  return `${number(value[0])} ${number(value[1])} ${number(value[2])}`;
}

function safeFilename(value: string): string {
  const normalized = value
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^[.-]+/, "")
    .replace(/-+$/, "");
  return normalized || "informe";
}

function safePdfFilename(value: string): string {
  const withoutExtension = value.replace(/\.pdf$/i, "");
  return `${safeFilename(withoutExtension)}.pdf`;
}

function wrapText(value: string, maxCharacters: number): string[] {
  const normalized = value.replace(/[\r\n\t]+/g, " ").trim();
  if (!normalized) return [""];

  const lines: string[] = [];
  let current = "";
  for (const token of normalized.split(/\s+/)) {
    let word = token;
    while (word.length > maxCharacters) {
      if (current) {
        lines.push(current);
        current = "";
      }
      lines.push(word.slice(0, maxCharacters));
      word = word.slice(maxCharacters);
    }
    if (!word) continue;
    if (!current) {
      current = word;
    } else if (`${current} ${word}`.length <= maxCharacters) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

function addText(
  page: PageModel,
  value: string,
  x: number,
  top: number,
  font: "F1" | "F2",
  size: number,
  fill: readonly [number, number, number] = TEXT_COLOR,
): void {
  const y = PAGE_HEIGHT - top - size;
  page.commands.push(
    `${color(fill)} rg BT /${font} ${number(size)} Tf 1 0 0 1 ${number(x)} ${number(y)} Tm ${pdfString(value)} Tj ET`,
  );
}

function addLine(
  page: PageModel,
  x1: number,
  top: number,
  x2: number,
  stroke: readonly [number, number, number] = MUTED_COLOR,
  width = 0.5,
): void {
  const y = PAGE_HEIGHT - top;
  page.commands.push(
    `${color(stroke)} RG ${number(width)} w ${number(x1)} ${number(y)} m ${number(x2)} ${number(y)} l S`,
  );
}

function addRect(
  page: PageModel,
  x: number,
  top: number,
  width: number,
  height: number,
  fill: readonly [number, number, number],
): void {
  const y = PAGE_HEIGHT - top - height;
  page.commands.push(
    `${color(fill)} rg ${number(x)} ${number(y)} ${number(width)} ${number(height)} re f`,
  );
}

function reportRowText(row: ReportRow, metadata: boolean): string {
  const values = row.map((value) => String(value ?? ""));
  if (metadata) return `${values[0] ?? ""}: ${values[1] ?? ""}`;
  return values.join("  |  ");
}

function rowLines(row: ReportRow, rowIndex: number): string[] {
  return wrapText(reportRowText(row, rowIndex < 4), 92);
}

function isSectionHeader(row: ReportRow, rowIndex: number): boolean {
  return rowIndex >= 4 && SECTION_HEADERS.has(String(row[0] ?? ""));
}

function drawHeader(page: PageModel, report: ReportResponse, pageNumber: number): void {
  addRect(page, 0, 0, PAGE_WIDTH, 58, BRAND_COLOR);
  addText(page, "PUBLIEX", PAGE_MARGIN, 14, "F2", 16, WHITE);
  addText(
    page,
    `Informe de ${REPORT_LABELS[report.report].toLowerCase()} · ${report.period.from} → ${report.period.to}`,
    PAGE_MARGIN,
    38,
    "F1",
    8.5,
    WHITE,
  );
  addText(page, `Página ${pageNumber}`, PAGE_WIDTH - PAGE_MARGIN - 58, 22, "F1", 8, WHITE);
}

function drawFooter(page: PageModel): void {
  const top = PAGE_HEIGHT - 38;
  addLine(page, PAGE_MARGIN, top, PAGE_WIDTH - PAGE_MARGIN, HEADER_FILL, 0.8);
  addText(
    page,
    "Publiex Maracaibo · Informe generado desde el período seleccionado",
    PAGE_MARGIN,
    top + 10,
    "F1",
    7.5,
    MUTED_COLOR,
  );
}

function drawRow(page: PageModel, row: ReportRow, rowIndex: number, top: number): number {
  if (row.length === 0) return top + 8;

  const lines = rowLines(row, rowIndex);
  const sectionHeader = isSectionHeader(row, rowIndex);
  const metadata = METADATA_LABELS.has(String(row[0] ?? ""));
  const rowHeight = lines.length * LINE_HEIGHT + (sectionHeader ? 9 : 6);

  if (sectionHeader)
    addRect(page, PAGE_MARGIN - 5, top - 3, CONTENT_WIDTH + 10, rowHeight, HEADER_FILL);
  lines.forEach((line, lineIndex) => {
    addText(
      page,
      line,
      PAGE_MARGIN,
      top + lineIndex * LINE_HEIGHT,
      sectionHeader || metadata ? "F2" : "F1",
      sectionHeader ? 8.5 : 8.4,
      metadata ? MUTED_COLOR : TEXT_COLOR,
    );
  });
  addLine(page, PAGE_MARGIN, top + rowHeight - 2, PAGE_WIDTH - PAGE_MARGIN, HEADER_FILL);
  return top + rowHeight;
}

function createPages(report: ReportResponse, formatMoney: ReportMoneyFormatter): PageModel[] {
  const rows = buildReportRows(report, formatMoney);
  const pages: PageModel[] = [];
  let page: PageModel = { commands: [] };
  let top = 0;

  const startPage = () => {
    page = { commands: [] };
    pages.push(page);
    drawHeader(page, report, pages.length);
    top = 78;
  };

  startPage();
  rows.forEach((row, rowIndex) => {
    const lines = rowLines(row, rowIndex);
    const rowHeight =
      row.length === 0 ? 8 : lines.length * LINE_HEIGHT + (isSectionHeader(row, rowIndex) ? 9 : 6);
    if (top + rowHeight > PAGE_HEIGHT - 50) {
      drawFooter(page);
      startPage();
    }
    top = drawRow(page, row, rowIndex, top);
  });
  drawFooter(page);
  return pages;
}

function streamObject(dict: string, data: Uint8Array): Uint8Array {
  return concatBytes(binaryBytes(`${dict}\nstream\n`), data, binaryBytes("\nendstream"));
}

function createPdfObjects(pages: readonly PageModel[]): PdfObject[] {
  const objects: Array<PdfObject | undefined> = [];
  const reserve = () => {
    objects.push(undefined);
    return objects.length;
  };
  const set = (id: number, bytes: Uint8Array) => {
    objects[id - 1] = { bytes };
  };

  const catalogId = reserve();
  const pagesId = reserve();
  const fontId = reserve();
  const boldFontId = reserve();
  const pageIds: number[] = [];

  set(
    fontId,
    binaryBytes(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    ),
  );
  set(
    boldFontId,
    binaryBytes(
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    ),
  );

  for (const page of pages) {
    const contentId = reserve();
    const pageId = reserve();
    pageIds.push(pageId);
    const contentBytes = binaryBytes(page.commands.join("\n"));
    set(contentId, streamObject(`<< /Length ${contentBytes.length} >>`, contentBytes));
    set(
      pageId,
      binaryBytes(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${fontId} 0 R /F2 ${boldFontId} 0 R >> >> /Contents ${contentId} 0 R >>`,
      ),
    );
  }

  set(
    pagesId,
    binaryBytes(
      `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`,
    ),
  );
  set(catalogId, binaryBytes(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`));
  if (objects.some((object) => !object)) throw new Error("El informe PDF quedó incompleto.");
  return objects as PdfObject[];
}

function serializePdf(objects: readonly PdfObject[]): Uint8Array {
  const chunks: Uint8Array[] = [binaryBytes("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")];
  const offsets = [0];
  let offset = chunks[0]!.length;
  objects.forEach((object, index) => {
    offsets.push(offset);
    const chunk = concatBytes(
      binaryBytes(`${index + 1} 0 obj\n`),
      object.bytes,
      binaryBytes("\nendobj\n"),
    );
    chunks.push(chunk);
    offset += chunk.length;
  });

  const xrefOffset = offset;
  const xref = ["xref", `0 ${objects.length + 1}`, "0000000000 65535 f "];
  for (let index = 1; index < offsets.length; index += 1) {
    xref.push(`${String(offsets[index]).padStart(10, "0")} 00000 n `);
  }
  xref.push(
    "trailer",
    `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
    "startxref",
    String(xrefOffset),
    "%%EOF",
  );
  chunks.push(binaryBytes(`\n${xref.join("\n")}\n`));
  return concatBytes(...chunks);
}

/** Builds an A4 PDF from the same snapshot used by the visible report preview. */
export function buildReportPdf(
  report: ReportResponse,
  formatMoney: ReportMoneyFormatter,
): ReportPdfResult {
  const pages = createPages(report, formatMoney);
  return {
    bytes: serializePdf(createPdfObjects(pages)),
    filename: safePdfFilename(
      `informe-${report.report}-${report.period.from}-${report.period.to}.pdf`,
    ),
    pageCount: pages.length,
  };
}

export function downloadReportPdf(
  report: ReportResponse,
  formatMoney: ReportMoneyFormatter,
): ReportPdfResult | undefined {
  if (typeof document === "undefined" || typeof URL === "undefined") return undefined;

  const result = buildReportPdf(report, formatMoney);
  const buffer = new ArrayBuffer(result.bytes.byteLength);
  new Uint8Array(buffer).set(result.bytes);
  const blob = new Blob([buffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = result.filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
  return result;
}
