import type { Receipt } from "@publiex/api-contract";

import { formatOrderMoney, formatOrderPrice, orderStatusLabel } from "./orders-data";

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const PAGE_MARGIN = 42;
const MAX_REFERENCE_IMAGES = 4;
const TEXT_COLOR = [0.08, 0.08, 0.12] as const;
const MUTED_COLOR = [0.36, 0.36, 0.43] as const;
const BRAND_COLOR = [0.14, 0, 0.58] as const;
const ACCENT_COLOR = [0.99, 0.78, 0.12] as const;

export interface ReceiptPdfOptions {
  readonly logoUrl?: string;
  readonly filename?: string;
  /** Texto que identifica el documento en el encabezado. */
  readonly documentLabel?: string;
  /** Sustituye la segunda columna de metadatos (Pedido) cuando aplica. */
  readonly secondaryMetaLabel?: string;
  readonly secondaryMetaValue?: string;
  readonly statusLabel?: string;
  /** Los recibos muestran pago/saldo; otros documentos pueden omitirlos. */
  readonly includePaymentSummary?: boolean;
  readonly footerMessage?: string;
  /** Bloque opcional de condiciones y datos adicionales del documento. */
  readonly documentDetails?: readonly (readonly [string, string])[];
  /** Imágenes privadas opcionales que se renderizan en una página de referencia. */
  readonly referenceImages?: readonly ReceiptPdfReferenceImage[];
}

export interface ReceiptPdfReferenceImage {
  readonly url: string;
  readonly label: string;
  readonly altText?: string;
}

export interface ReceiptPdfResult {
  readonly bytes: Uint8Array;
  readonly filename: string;
  readonly pageCount: number;
  readonly usedLogo: boolean;
}

export class ReceiptPdfError extends Error {
  constructor(message = "No se pudo generar el PDF del recibo.") {
    super(message);
    this.name = "ReceiptPdfError";
  }
}

interface LogoImage {
  readonly bytes: Uint8Array;
  readonly height: number;
  readonly width: number;
}

interface LoadedReferenceImage extends LogoImage {
  readonly label: string;
}

interface PdfImageAsset {
  readonly resourceName: string;
  readonly image: LogoImage;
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
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x2dc: 0x98,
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

function clampText(value: string, maxLength: number): string {
  const normalized = value.replace(/[\r\n\t]+/g, " ").trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

function wrapText(value: string, maxCharacters: number): string[] {
  const text = value.replace(/[\r\n\t]+/g, " ").trim();
  if (!text) return [""];
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
      continue;
    }
    if (`${current} ${word}`.length <= maxCharacters) {
      current += ` ${word}`;
      continue;
    }
    lines.push(current);
    current = word;
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [""];
}

function safeFilename(value: string): string {
  const normalized = value
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^[.-]+/, "")
    .replace(/-+$/, "");
  return normalized || "recibo";
}

function safePdfFilename(value: string): string {
  const withoutExtension = value.replace(/\.pdf$/i, "");
  return `${safeFilename(withoutExtension)}.pdf`;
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
  stroke: readonly [number, number, number] = BRAND_COLOR,
  width = 1,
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

function addImage(
  page: PageModel,
  imageId: string,
  x: number,
  top: number,
  width: number,
  height: number,
): void {
  const y = PAGE_HEIGHT - top - height;
  page.commands.push(
    `q ${number(width)} 0 0 ${number(height)} ${number(x)} ${number(y)} cm /${imageId} Do Q`,
  );
}

function drawFallbackLogo(page: PageModel, x: number, top: number): void {
  addRect(page, x, top + 8, 38, 38, BRAND_COLOR);
  addRect(page, x + 18, top + 19, 18, 9, ACCENT_COLOR);
  addText(page, "P", x + 11, top + 5, "F2", 27, [1, 1, 1]);
}

function drawHeader(
  page: PageModel,
  receipt: Receipt,
  logoId: string | undefined,
  documentLabel: string,
): void {
  if (logoId) addImage(page, logoId, PAGE_MARGIN, 34, 44, 44);
  else drawFallbackLogo(page, PAGE_MARGIN, 32);
  addText(page, "PUBLIEX", PAGE_MARGIN + 56, 36, "F2", 16, TEXT_COLOR);
  addText(page, "MARACAIBO", PAGE_MARGIN + 56, 57, "F2", 9, BRAND_COLOR);
  addText(page, documentLabel, PAGE_WIDTH - PAGE_MARGIN - 90, 36, "F2", 11, TEXT_COLOR);
  addText(page, receipt.document_number, PAGE_WIDTH - PAGE_MARGIN - 90, 53, "F2", 14, BRAND_COLOR);
  addLine(page, PAGE_MARGIN, 94, PAGE_WIDTH - PAGE_MARGIN, BRAND_COLOR, 2.2);
}

function drawMeta(page: PageModel, receipt: Receipt, options: ReceiptPdfOptions): number {
  const columns = [PAGE_MARGIN, PAGE_MARGIN + 128, PAGE_MARGIN + 256, PAGE_MARGIN + 384];
  const secondaryLabel = options.secondaryMetaLabel ?? "Pedido";
  const secondaryValue = options.secondaryMetaValue ?? receipt.order_document_number;
  const entries: readonly [string, string][] = [
    ["Cliente", receipt.customer_name_snapshot ?? "Sin cliente asignado"],
    [secondaryLabel, secondaryValue],
    ["Fecha", receipt.business_date],
    ["Estado", options.statusLabel ?? orderStatusLabel[receipt.order_status]],
  ];
  entries.forEach(([label, value], index) => {
    addText(page, label, columns[index]!, 116, "F1", 8, MUTED_COLOR);
    addText(page, clampText(value, 22), columns[index]!, 131, "F2", 9.5);
  });
  let top = 162;
  if (receipt.address_snapshot) {
    addText(page, "Dirección", PAGE_MARGIN, top, "F1", 8, MUTED_COLOR);
    addText(page, clampText(receipt.address_snapshot, 104), PAGE_MARGIN + 62, top - 1, "F1", 9.2);
    top += 22;
  }
  for (const [label, value] of options.documentDetails ?? []) {
    const lines = wrapText(value, 96);
    addText(page, label, PAGE_MARGIN, top, "F1", 8, MUTED_COLOR);
    lines.forEach((line, index) =>
      addText(page, line, PAGE_MARGIN + 62, top - 1 + index * 11, "F1", 8.8),
    );
    top += Math.max(20, lines.length * 11 + 8);
  }
  return top + 18;
}

const TABLE_COLUMNS = [
  PAGE_MARGIN,
  PAGE_MARGIN + 184,
  PAGE_MARGIN + 284,
  PAGE_MARGIN + 334,
  PAGE_MARGIN + 402,
  PAGE_MARGIN + 458,
  PAGE_WIDTH - PAGE_MARGIN,
] as const;

function drawTableHeader(page: PageModel, top: number): number {
  addText(page, "Producto", TABLE_COLUMNS[0], top, "F2", 8, BRAND_COLOR);
  addText(page, "Categoría", TABLE_COLUMNS[1], top, "F2", 8, BRAND_COLOR);
  addText(page, "Cantidad", TABLE_COLUMNS[2], top, "F2", 8, BRAND_COLOR);
  addText(page, "Precio", TABLE_COLUMNS[3], top, "F2", 8, BRAND_COLOR);
  addText(page, "Descuento", TABLE_COLUMNS[4], top, "F2", 8, BRAND_COLOR);
  addText(page, "Total", TABLE_COLUMNS[5], top, "F2", 8, BRAND_COLOR);
  addLine(page, PAGE_MARGIN, top + 16, PAGE_WIDTH - PAGE_MARGIN, BRAND_COLOR, 1.5);
  return top + 25;
}

function drawRow(page: PageModel, item: Receipt["items"][number], top: number): number {
  const productLines = wrapText(item.product_name_snapshot, 28);
  const categoryLines = wrapText(item.category_name_snapshot, 15);
  const rowHeight = Math.max(productLines.length, categoryLines.length) * 12 + 12;
  productLines.forEach((line, index) =>
    addText(page, line, TABLE_COLUMNS[0], top + index * 12, "F1", 8.5),
  );
  categoryLines.forEach((line, index) =>
    addText(page, line, TABLE_COLUMNS[1], top + index * 12, "F1", 8.5, MUTED_COLOR),
  );
  addText(page, String(item.quantity), TABLE_COLUMNS[2], top, "F1", 8.5);
  addText(page, formatOrderPrice(item.unit_price_minor), TABLE_COLUMNS[3], top, "F1", 8.5);
  addText(page, formatOrderMoney(item.discount_minor), TABLE_COLUMNS[4], top, "F1", 8.5);
  addText(page, formatOrderMoney(item.line_total_minor), TABLE_COLUMNS[5], top, "F2", 8.5);
  addLine(page, PAGE_MARGIN, top + rowHeight, PAGE_WIDTH - PAGE_MARGIN, [0.86, 0.86, 0.89], 0.6);
  return top + rowHeight + 4;
}

function drawTotals(
  page: PageModel,
  receipt: Receipt,
  top: number,
  includePaymentSummary: boolean,
): void {
  const left = PAGE_WIDTH - PAGE_MARGIN - 220;
  const valueX = PAGE_WIDTH - PAGE_MARGIN - 2;
  const rows: Array<readonly [string, string]> = [
    ["Subtotal", formatOrderMoney(receipt.items_subtotal_minor)],
    ...(receipt.general_discount_minor > 0
      ? [["Descuento", formatOrderMoney(receipt.general_discount_minor)] as const]
      : []),
    ...(receipt.tax_enabled && receipt.tax_minor > 0
      ? [["IVA", formatOrderMoney(receipt.tax_minor)] as const]
      : []),
    ["Total", formatOrderMoney(receipt.total_minor)],
  ];
  if (includePaymentSummary) {
    rows.push(
      ["Pagado", formatOrderMoney(receipt.paid_minor)],
      ["Pendiente", formatOrderMoney(receipt.balance_minor)],
    );
  }
  rows.forEach(([label, value], index) => {
    const rowTop = top + index * 19;
    if (label === "Total") addLine(page, left, rowTop - 4, valueX, [0.86, 0.86, 0.89], 0.8);
    if (label === "Pendiente") addLine(page, left, rowTop - 4, valueX, BRAND_COLOR, 1.5);
    addText(
      page,
      label,
      left,
      rowTop,
      label === "Total" || label === "Pendiente" ? "F2" : "F1",
      9,
      label === "Pendiente" ? BRAND_COLOR : MUTED_COLOR,
    );
    addText(
      page,
      value,
      valueX - Math.max(42, value.length * 5.2),
      rowTop,
      "F2",
      label === "Pendiente" ? 11 : 9.5,
      label === "Pendiente" ? BRAND_COLOR : TEXT_COLOR,
    );
  });
}

function drawFooter(page: PageModel, message: string): void {
  addLine(page, PAGE_MARGIN, PAGE_HEIGHT - 56, PAGE_WIDTH - PAGE_MARGIN, [0.86, 0.86, 0.89], 0.8);
  addText(page, message, PAGE_MARGIN, PAGE_HEIGHT - 45, "F1", 8, MUTED_COLOR);
  addText(
    page,
    "Publiex Maracaibo",
    PAGE_WIDTH - PAGE_MARGIN - 92,
    PAGE_HEIGHT - 45,
    "F1",
    8,
    MUTED_COLOR,
  );
}

function containSize(
  width: number,
  height: number,
  maxWidth: number,
  maxHeight: number,
): { readonly width: number; readonly height: number } {
  if (width <= 0 || height <= 0) return { width: maxWidth, height: maxHeight };
  const scale = Math.min(maxWidth / width, maxHeight / height);
  return { width: width * scale, height: height * scale };
}

function drawReferencePage(
  page: PageModel,
  receipt: Receipt,
  logoId: string | undefined,
  references: readonly LoadedReferenceImage[],
  referenceImageIds: readonly string[],
  options: ReceiptPdfOptions,
): void {
  drawHeader(page, receipt, logoId, options.documentLabel ?? "Presupuesto");
  addText(page, "Referencias visuales", PAGE_MARGIN, 116, "F2", 13, TEXT_COLOR);
  addText(
    page,
    "Imágenes seleccionadas para orientar la producción.",
    PAGE_MARGIN,
    137,
    "F1",
    8.8,
    MUTED_COLOR,
  );

  const gap = 18;
  const boxWidth = (PAGE_WIDTH - PAGE_MARGIN * 2 - gap) / 2;
  const boxHeight = 270;
  const imageWidth = boxWidth - 20;
  const imageHeight = 215;
  references.forEach((reference, index) => {
    const column = index % 2;
    const row = Math.floor(index / 2);
    const boxX = PAGE_MARGIN + column * (boxWidth + gap);
    const boxTop = 166 + row * (boxHeight + gap);
    addRect(page, boxX, boxTop, boxWidth, boxHeight, [0.97, 0.97, 0.99]);
    const fitted = containSize(reference.width, reference.height, imageWidth, imageHeight);
    const imageX = boxX + (boxWidth - fitted.width) / 2;
    const imageTop = boxTop + 10 + (imageHeight - fitted.height) / 2;
    const imageId = referenceImageIds[index];
    if (imageId) addImage(page, imageId, imageX, imageTop, fitted.width, fitted.height);
    addText(
      page,
      clampText(reference.label, 42),
      boxX + 10,
      boxTop + boxHeight - 36,
      "F2",
      8.8,
      TEXT_COLOR,
    );
    addText(
      page,
      `${reference.width} × ${reference.height}`,
      boxX + 10,
      boxTop + boxHeight - 21,
      "F1",
      7.8,
      MUTED_COLOR,
    );
  });
  drawFooter(page, options.footerMessage ?? "Gracias por su preferencia");
}

function createPages(
  receipt: Receipt,
  logoId: string | undefined,
  references: readonly LoadedReferenceImage[],
  referenceImageIds: readonly string[],
  options: ReceiptPdfOptions,
): PageModel[] {
  const pages: PageModel[] = [];
  let page: PageModel = { commands: [] };
  let metaBottom = 0;
  let rowTop = 0;

  const startPage = () => {
    page = { commands: [] };
    pages.push(page);
    drawHeader(page, receipt, logoId, options.documentLabel ?? "Recibo");
    metaBottom = drawMeta(page, receipt, options);
    rowTop = drawTableHeader(page, metaBottom);
  };

  startPage();
  for (const item of receipt.items) {
    const estimate =
      Math.max(
        wrapText(item.product_name_snapshot, 28).length,
        wrapText(item.category_name_snapshot, 15).length,
      ) *
        12 +
      16;
    if (rowTop + estimate > PAGE_HEIGHT - 126) {
      startPage();
    }
    rowTop = drawRow(page, item, rowTop);
  }

  if (rowTop + 160 > PAGE_HEIGHT - 70) {
    startPage();
  }
  drawTotals(page, receipt, rowTop + 18, options.includePaymentSummary ?? true);
  drawFooter(page, options.footerMessage ?? "Gracias por su compra");
  if (references.length > 0) {
    const referencePage: PageModel = { commands: [] };
    pages.push(referencePage);
    drawReferencePage(referencePage, receipt, logoId, references, referenceImageIds, options);
  }
  return pages;
}

function streamObject(dict: string, data: Uint8Array): Uint8Array {
  return concatBytes(binaryBytes(`${dict}\nstream\n`), data, binaryBytes("\nendstream"));
}

function createPdfObjects(
  pages: readonly PageModel[],
  imageAssets: readonly PdfImageAsset[],
): PdfObject[] {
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
  const imageObjectIds = new Map<string, number>();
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
  for (const asset of imageAssets) {
    const imageObjectId = reserve();
    imageObjectIds.set(asset.resourceName, imageObjectId);
    set(
      imageObjectId,
      streamObject(
        `<< /Type /XObject /Subtype /Image /Width ${asset.image.width} /Height ${asset.image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${asset.image.bytes.length} >>`,
        asset.image.bytes,
      ),
    );
  }

  for (const page of pages) {
    const contentId = reserve();
    const pageId = reserve();
    pageIds.push(pageId);
    const contentBytes = binaryBytes(page.commands.join("\n"));
    set(contentId, streamObject(`<< /Length ${contentBytes.length} >>`, contentBytes));
    const xObjectEntries = imageAssets
      .map((asset) => {
        const imageObjectId = imageObjectIds.get(asset.resourceName);
        return imageObjectId ? `/${asset.resourceName} ${imageObjectId} 0 R` : "";
      })
      .filter(Boolean)
      .join(" ");
    const xObject = xObjectEntries ? ` /XObject << ${xObjectEntries} >>` : "";
    set(
      pageId,
      binaryBytes(
        `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${fontId} 0 R /F2 ${boldFontId} 0 R >>${xObject} >> /Contents ${contentId} 0 R >>`,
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
  if (objects.some((object) => !object))
    throw new ReceiptPdfError("El documento PDF quedó incompleto.");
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
  const xref = [`xref`, `0 ${objects.length + 1}`, "0000000000 65535 f "];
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

function base64Bytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function loadImageAsJpeg(imageUrl: string | undefined): Promise<LogoImage | undefined> {
  if (!imageUrl || typeof document === "undefined" || typeof fetch !== "function") return undefined;
  try {
    const response = await fetch(imageUrl);
    if (!response.ok) return undefined;
    const blob = await response.blob();
    let width = 0;
    let height = 0;
    let draw: (context: CanvasRenderingContext2D) => void;
    let close: (() => void) | undefined;
    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(blob);
      width = bitmap.width;
      height = bitmap.height;
      draw = (context) => context.drawImage(bitmap, 0, 0, width, height);
      close = () => bitmap.close();
    } else {
      const objectUrl = URL.createObjectURL(blob);
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const element = new Image();
        element.onload = () => resolve(element);
        element.onerror = () => reject(new Error("logo"));
        element.src = objectUrl;
      });
      width = image.naturalWidth;
      height = image.naturalHeight;
      draw = (context) => context.drawImage(image, 0, 0, width, height);
      close = () => URL.revokeObjectURL(objectUrl);
    }
    if (!width || !height) {
      close?.();
      return undefined;
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      close?.();
      return undefined;
    }
    draw(context);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    const separator = dataUrl.indexOf(",");
    if (separator < 0) {
      close?.();
      return undefined;
    }
    const result = { bytes: base64Bytes(dataUrl.slice(separator + 1)), width, height };
    close?.();
    return result;
  } catch {
    return undefined;
  }
}

async function loadReferenceImages(
  references: readonly ReceiptPdfReferenceImage[] | undefined,
): Promise<readonly LoadedReferenceImage[]> {
  if (!references || references.length === 0) return [];
  const loaded: LoadedReferenceImage[] = [];
  for (const reference of references.slice(0, MAX_REFERENCE_IMAGES)) {
    const image = await loadImageAsJpeg(reference.url);
    if (!image) continue;
    loaded.push({
      ...image,
      label: clampText(reference.label, 120) || "Imagen de referencia",
    });
  }
  return loaded;
}

export async function buildReceiptPdf(
  receipt: Receipt,
  options: ReceiptPdfOptions = {},
): Promise<ReceiptPdfResult> {
  const logo = await loadImageAsJpeg(options.logoUrl);
  const references = await loadReferenceImages(options.referenceImages);
  const logoId = logo ? "Im1" : undefined;
  const referenceImageIds = references.map((_, index) => `Im${index + (logo ? 2 : 1)}`);
  const pages = createPages(receipt, logoId, references, referenceImageIds, options);
  const imageAssets: PdfImageAsset[] = [];
  if (logo) imageAssets.push({ resourceName: "Im1", image: logo });
  references.forEach((reference, index) => {
    const resourceName = referenceImageIds[index];
    if (resourceName) imageAssets.push({ resourceName, image: reference });
  });
  const bytes = serializePdf(createPdfObjects(pages, imageAssets));
  return {
    bytes,
    filename: safePdfFilename(options.filename ?? `recibo-${receipt.document_number}`),
    pageCount: pages.length,
    usedLogo: Boolean(logo),
  };
}

export async function downloadReceiptPdf(
  receipt: Receipt,
  options: ReceiptPdfOptions = {},
): Promise<ReceiptPdfResult | undefined> {
  if (typeof document === "undefined" || typeof URL === "undefined") return undefined;
  const result = await buildReceiptPdf(receipt, options);
  downloadPdfResult(result);
  return result;
}

export function downloadPdfResult(result: ReceiptPdfResult): void {
  if (typeof document === "undefined" || typeof URL === "undefined") return;
  const blobBytes = new ArrayBuffer(result.bytes.byteLength);
  new Uint8Array(blobBytes).set(result.bytes);
  const blob = new Blob([blobBytes], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = result.filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
