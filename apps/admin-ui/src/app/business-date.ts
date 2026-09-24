/** Zona horaria de negocio Publiex (SPECS §7.3; presentación America/Caracas). */
export const BUSINESS_TIME_ZONE = "America/Caracas";

function partValue(
  parts: readonly Intl.DateTimeFormatPart[],
  type: Intl.DateTimeFormatPartTypes,
): string {
  const value = parts.find((part) => part.type === type)?.value;
  if (!value) throw new Error(`No se pudo resolver ${type} en la zona de negocio.`);
  return value;
}

/** Fecha de negocio `YYYY-MM-DD` en la zona configurada (no UTC del navegador). */
export function businessDateIso(
  date: Date = new Date(),
  timeZone: string = BUSINESS_TIME_ZONE,
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  return `${partValue(parts, "year")}-${partValue(parts, "month")}-${partValue(parts, "day")}`;
}

/** Mediodía UTC del día de negocio; sirve para aritmética de calendario estable. */
export function businessDateNoonUtc(isoDate: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    throw new Error("La fecha de negocio debe ser YYYY-MM-DD.");
  }
  const noon = new Date(`${isoDate}T12:00:00.000Z`);
  if (Number.isNaN(noon.getTime()) || noon.toISOString().slice(0, 10) !== isoDate) {
    throw new Error("La fecha de negocio no es un día de calendario válido.");
  }
  return noon;
}

export function startOfBusinessWeek(
  date: Date = new Date(),
  timeZone: string = BUSINESS_TIME_ZONE,
): string {
  const noon = businessDateNoonUtc(businessDateIso(date, timeZone));
  const day = noon.getUTCDay();
  noon.setUTCDate(noon.getUTCDate() - (day === 0 ? 6 : day - 1));
  return noon.toISOString().slice(0, 10);
}

export function startOfBusinessMonth(
  date: Date = new Date(),
  timeZone: string = BUSINESS_TIME_ZONE,
): string {
  const noon = businessDateNoonUtc(businessDateIso(date, timeZone));
  return new Date(Date.UTC(noon.getUTCFullYear(), noon.getUTCMonth(), 1))
    .toISOString()
    .slice(0, 10);
}

export function endOfBusinessMonth(
  date: Date = new Date(),
  timeZone: string = BUSINESS_TIME_ZONE,
): string {
  const noon = businessDateNoonUtc(businessDateIso(date, timeZone));
  return new Date(Date.UTC(noon.getUTCFullYear(), noon.getUTCMonth() + 1, 0))
    .toISOString()
    .slice(0, 10);
}

export function addBusinessMonths(
  date: Date,
  months: number,
  timeZone: string = BUSINESS_TIME_ZONE,
): Date {
  const noon = businessDateNoonUtc(businessDateIso(date, timeZone));
  return new Date(
    Date.UTC(noon.getUTCFullYear(), noon.getUTCMonth() + months, noon.getUTCDate(), 12, 0, 0),
  );
}

export function startOfBusinessYear(
  date: Date = new Date(),
  timeZone: string = BUSINESS_TIME_ZONE,
): string {
  const noon = businessDateNoonUtc(businessDateIso(date, timeZone));
  return new Date(Date.UTC(noon.getUTCFullYear(), 0, 1)).toISOString().slice(0, 10);
}
