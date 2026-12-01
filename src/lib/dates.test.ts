// Tests de fechas: meses a barrer, limite de venta, que salidas entran en una busqueda.
import { describe, expect, it } from "vitest";
import { addDays, addMonths, departWindow, diffDays, fits, monthEnd, monthsBetween, sampleCheckins, saleLimit, scanMonths, weekday } from "./dates";
import { defaultQuery } from "./query";

const NOW = "2026-12-01";
const q = (o: Partial<ReturnType<typeof defaultQuery>> = {}) => ({ ...defaultQuery("BUE", NOW), destination: "MAD", ...o });

describe("dates", () => {
  it("suma dias y meses sin correrse", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(diffDays("2027-03-01", "2027-03-15")).toBe(14);
    expect(monthEnd("2028-02")).toBe("2028-02-29");
    expect(weekday("2026-12-04")).toBe(5);
  });

  it("lista los meses de un rango", () => {
    expect(monthsBetween("2026-12-20", "2027-02-01")).toEqual(["2026-12", "2027-01", "2027-02"]);
  });

  it("separa los meses a la venta de los que no", () => {
    const { onSale, later } = scanMonths(q({ when: "flexible", horizon: 24 }), NOW);
    expect(onSale[0]).toBe("2026-12");
    expect(onSale.at(-1)! <= saleLimit(NOW).slice(0, 7)).toBe(true);
    expect(later.at(-1)).toBe("2028-11");
    expect(onSale.length + later.length).toBe(24);
  });

  it("la ventana de un rango deja lugar para las noches minimas", () => {
    const w = departWindow(q({ when: "range", from: "2027-03-01", to: "2027-03-31", nightsMin: 7 }), NOW);
    expect(w).toEqual(["2027-03-01", "2027-03-24"]);
  });

  it("fits respeta noches y fechas", () => {
    const flex = q({ when: "flexible", horizon: 6, nightsMin: 5, nightsMax: 10 });
    expect(fits(flex, "2027-02-01T10:00:00", "2027-02-08T10:00:00", NOW)).toBe(true);
    expect(fits(flex, "2027-02-01", "2027-02-03", NOW)).toBe(false);
    expect(fits(flex, "2027-09-01", "2027-09-08", NOW)).toBe(false);
    const exact = q({ when: "exact", depart: "2027-03-10", ret: "2027-03-20" });
    expect(fits(exact, "2027-03-10", "2027-03-20", NOW)).toBe(true);
    expect(fits(exact, "2027-03-10", "2027-03-21", NOW)).toBe(false);
    const ow = q({ when: "flexible", roundTrip: false });
    expect(fits(ow, "2027-01-10", null, NOW)).toBe(true);
  });

  it("muestrea entradas los viernes dentro del rango", () => {
    const days = sampleCheckins(q({ when: "range", from: "2027-03-01", to: "2027-05-31", nightsMin: 3 }), 4, NOW);
    expect(days.length).toBe(4);
    for (const d of days) {
      expect(weekday(d)).toBe(5);
      expect(d >= "2027-03-01" && d <= "2027-05-28").toBe(true);
    }
  });
});
