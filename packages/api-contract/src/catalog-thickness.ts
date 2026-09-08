const MICROMETERS_PER_MILLIMETER = 1_000;

function assertMillimeters(value: number): void {
  if (!Number.isFinite(value) || value < 0 || !Number.isSafeInteger(Math.round(value * 1_000))) {
    throw new RangeError("El espesor debe ser un numero no negativo valido.");
  }

  const rounded = Math.round(value * MICROMETERS_PER_MILLIMETER);
  if (Math.abs(value * MICROMETERS_PER_MILLIMETER - rounded) > 1e-7) {
    throw new RangeError("El espesor admite como maximo tres decimales en milimetros.");
  }
}

export function millimetersToMicrometers(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  assertMillimeters(value);
  return Math.round(value * MICROMETERS_PER_MILLIMETER);
}

export function micrometersToMillimeters(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError("El espesor almacenado debe ser un entero no negativo.");
  }
  return value / MICROMETERS_PER_MILLIMETER;
}

export function isMillimeters(value: unknown): value is number {
  if (typeof value !== "number") return false;
  try {
    millimetersToMicrometers(value);
    return true;
  } catch {
    return false;
  }
}
