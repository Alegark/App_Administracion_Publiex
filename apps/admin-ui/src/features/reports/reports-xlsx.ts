import { strToU8, zipSync } from "fflate";

import type { ReportResponse } from "@publiex/api-contract";

import { buildReportRows, type ReportCell, type ReportMoneyFormatter } from "./reports-export";

const XLSX_CONTENT_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const REPORT_HEADER_LABELS = new Set([
  "Indicador",
  "Fecha",
  "Producto",
  "Cliente",
  "Método",
  "Comparación",
]);

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function safeSpreadsheetText(value: string): string {
  // Excel interprets these prefixes as formulas when a workbook is opened.
  return /^\s*[=+\-@]/.test(value) ? `'${value}` : value;
}

function columnName(index: number): string {
  let value = index + 1;
  let name = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

function cellReference(column: number, row: number): string {
  return `${columnName(column)}${row}`;
}

function inlineStringCell(reference: string, value: string, style?: number): string {
  const text = safeSpreadsheetText(value);
  const preserve = /^\s|\s$/.test(text) ? ' xml:space="preserve"' : "";
  const styleAttribute = style === undefined ? "" : ` s="${style}"`;
  return `<c r="${reference}" t="inlineStr"${styleAttribute}><is><t${preserve}>${escapeXml(text)}</t></is></c>`;
}

function numberCell(reference: string, value: number, style?: number): string {
  const styleAttribute = style === undefined ? "" : ` s="${style}"`;
  return `<c r="${reference}" t="n"${styleAttribute}><v>${String(value)}</v></c>`;
}

function cellXml(reference: string, value: ReportCell, style?: number): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    return numberCell(reference, value, style);
  }
  return inlineStringCell(reference, String(value ?? ""), style);
}

function cellStyle(
  row: readonly ReportCell[],
  rowIndex: number,
  columnIndex: number,
): number | undefined {
  if (rowIndex < 4 && columnIndex === 0) return 2;
  if (REPORT_HEADER_LABELS.has(String(row[0] ?? ""))) return 1;
  return undefined;
}

function worksheetXml(rows: readonly (readonly ReportCell[])[]): string {
  const maxColumns = Math.max(1, ...rows.map((row) => row.length));
  const maxRows = Math.max(1, rows.length);
  const dimension = `A1:${cellReference(maxColumns - 1, maxRows)}`;
  const columns = Array.from({ length: maxColumns }, (_, index) => {
    const width = index === 0 ? 34 : index === 1 ? 24 : 18;
    return `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`;
  }).join("");
  const sheetRows = rows
    .map((row, rowIndex) => {
      const rowNumber = rowIndex + 1;
      const cells = row
        .map((value, columnIndex) => {
          if (value === "") return "";
          return cellXml(
            cellReference(columnIndex, rowNumber),
            value,
            cellStyle(row, rowIndex, columnIndex),
          );
        })
        .join("");
      return `<row r="${rowNumber}">${cells}</row>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <dimension ref="${dimension}"/>
  <sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  <cols>${columns}</cols>
  <sheetData>${sheetRows}</sheetData>
  <pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>
</worksheet>`;
}

function stylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="10"/><name val="Arial"/></font>
    <font><b/><color rgb="FFFFFFFF"/><sz val="10"/><name val="Arial"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF4B2AAD"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="2" borderId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
}

function workbookXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <bookViews><workbookView xWindow="0" yWindow="0" windowWidth="18000" windowHeight="12000"/></bookViews>
  <sheets><sheet name="Informe" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;
}

function contentTypesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;
}

function packageRelationshipsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;
}

function workbookRelationshipsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;
}

/** Builds a standards-compliant XLSX workbook for the currently visible report. */
export function buildReportXlsx(
  report: ReportResponse,
  formatMoney: ReportMoneyFormatter,
): Uint8Array {
  const rows = buildReportRows(report, formatMoney);
  return zipSync(
    {
      "[Content_Types].xml": strToU8(contentTypesXml()),
      "_rels/.rels": strToU8(packageRelationshipsXml()),
      "xl/workbook.xml": strToU8(workbookXml()),
      "xl/_rels/workbook.xml.rels": strToU8(workbookRelationshipsXml()),
      "xl/worksheets/sheet1.xml": strToU8(worksheetXml(rows)),
      "xl/styles.xml": strToU8(stylesXml()),
    },
    { level: 6 },
  );
}

export function downloadReportXlsx(
  report: ReportResponse,
  formatMoney: ReportMoneyFormatter,
): void {
  if (typeof document === "undefined" || typeof URL === "undefined") return;

  const bytes = buildReportXlsx(report, formatMoney);
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const blob = new Blob([buffer], { type: XLSX_CONTENT_TYPE });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `informe-${report.report}-${report.period.from}-${report.period.to}.xlsx`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
