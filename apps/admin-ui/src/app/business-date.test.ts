import { describe, expect, it } from "vitest";

import {
  BUSINESS_TIME_ZONE,
  addBusinessMonths,
  businessDateIso,
  businessDateNoonUtc,
  endOfBusinessMonth,
  startOfBusinessMonth,
  startOfBusinessWeek,
  startOfBusinessYear,
} from "./business-date";

describe("businessDateIso", () => {
  it("usa America/Caracas y no adelanta el día con UTC de tarde/noche", () => {
    expect(BUSINESS_TIME_ZONE).toBe("America/Caracas");
    // 2026-09-24 22:30 UTC = 18:30 en Caracas → mismo día.
    expect(businessDateIso(new Date("2026-09-24T22:30:00.000Z"))).toBe("2026-09-24");
    // 2026-09-25 02:30 UTC = 22:30 del 24 en Caracas → aún 24.
    expect(businessDateIso(new Date("2026-09-25T02:30:00.000Z"))).toBe("2026-09-24");
    // 2026-09-25 04:00 UTC = 00:00 del 25 en Caracas → ya 25.
    expect(businessDateIso(new Date("2026-09-25T04:00:00.000Z"))).toBe("2026-09-25");
  });

  it("calcula límites de semana, mes y año en la zona de negocio", () => {
    const wednesdayNightUtc = new Date("2026-09-25T02:30:00.000Z"); // mié 24 Caracas
    expect(startOfBusinessWeek(wednesdayNightUtc)).toBe("2026-09-21");
    expect(startOfBusinessMonth(wednesdayNightUtc)).toBe("2026-09-01");
    expect(endOfBusinessMonth(wednesdayNightUtc)).toBe("2026-09-30");
    expect(startOfBusinessYear(wednesdayNightUtc)).toBe("2026-01-01");
    expect(businessDateIso(addBusinessMonths(wednesdayNightUtc, -2))).toBe("2026-07-24");
  });

  it("rechaza fechas de calendario inválidas al armar el mediodía UTC", () => {
    expect(() => businessDateNoonUtc("2026-02-30")).toThrow(/válido/);
    expect(() => businessDateNoonUtc("26-09-24")).toThrow(/YYYY-MM-DD/);
  });
});
