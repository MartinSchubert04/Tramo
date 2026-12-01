// Filtros y orden de los resultados. Se aplican despues de buscar, asi cambiar un filtro no
// vuelve a pedir nada a las fuentes. Lo que una fuente no informa (la hora en algunas tarifas
// cacheadas, la duracion) no descarta el resultado.
import { weekday } from "./dates";
import type { DayPart, Filters, Trip } from "./types";

export const DAY_PARTS: { id: DayPart; label: string; from: number; to: number }[] = [
  { id: "morning", label: "Morning 5–12", from: 5, to: 12 },
  { id: "afternoon", label: "Afternoon 12–18", from: 12, to: 18 },
  { id: "evening", label: "Evening 18–24", from: 18, to: 24 },
  { id: "night", label: "Night 0–5", from: 0, to: 5 },
];

export function emptyFilters(): Filters {
  return {
    maxPrice: null,
    maxStops: null,
    maxHours: null,
    dayParts: [],
    weekdays: [],
    airlinesOut: [],
    minStars: 0,
    minRating: 0,
    refundable: false,
    sort: "total",
  };
}

/** La parte del dia de una fecha con hora; null si no trae hora. */
export function dayPart(isoDate: string): DayPart | null {
  const m = /T(\d{2}):/.exec(isoDate);
  if (!m) return null;
  const h = Number(m[1]);
  return DAY_PARTS.find((p) => h >= p.from && h < p.to)?.id ?? null;
}

export function passes(t: Trip, f: Filters): boolean {
  if (f.maxPrice != null && t.total > f.maxPrice) return false;
  if (f.weekdays.length && !f.weekdays.includes(weekday(t.depart))) return false;
  const fl = t.flight;
  if (fl) {
    if (f.maxStops != null && (fl.stops > f.maxStops || (fl.returnStops ?? 0) > f.maxStops)) return false;
    if (f.maxHours != null && fl.minutes != null && fl.minutes > f.maxHours * 60) return false;
    if (f.airlinesOut.includes(fl.airline)) return false;
    if (f.dayParts.length) {
      const p = dayPart(fl.depart);
      if (p && !f.dayParts.includes(p)) return false;
    }
  }
  const st = t.stay;
  if (st) {
    if (st.stars < f.minStars) return false;
    if (f.minRating && (st.rating ?? 0) < f.minRating) return false;
    if (f.refundable && st.refundable === false) return false;
  }
  return true;
}

export function sortTrips(list: Trip[], by: Filters["sort"]): Trip[] {
  const key = (t: Trip): number =>
    by === "duration" ? ((t.flight?.minutes ?? 0) + (t.flight?.returnMinutes ?? 0) || Infinity) : by === "date" ? Date.parse(t.depart) : t.total;
  return [...list].sort((a, b) => key(a) - key(b) || a.total - b.total);
}

export const applyFilters = (list: Trip[], f: Filters) => sortTrips(list.filter((t) => passes(t, f)), f.sort);

/** Cuantos filtros estan puestos (para el contador del boton). */
export function activeFilters(f: Filters): number {
  return (
    Number(f.maxPrice != null) +
    Number(f.maxStops != null) +
    Number(f.maxHours != null) +
    Number(f.dayParts.length > 0) +
    Number(f.weekdays.length > 0) +
    Number(f.airlinesOut.length > 0) +
    Number(f.minStars > 0) +
    Number(f.minRating > 0) +
    Number(f.refundable)
  );
}

/** Las aerolineas que aparecen en los resultados, de la que mas a la que menos. */
export function airlinesIn(list: Trip[]): { code: string; name: string; count: number }[] {
  const m = new Map<string, { code: string; name: string; count: number }>();
  for (const t of list) {
    if (!t.flight) continue;
    const e = m.get(t.flight.airline) ?? { code: t.flight.airline, name: t.flight.airlineName, count: 0 };
    e.count++;
    m.set(e.code, e);
  }
  return [...m.values()].sort((a, b) => b.count - a.count);
}
