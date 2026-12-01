// Una busqueda: valores por defecto, que le falta para poder correr, como se resume en palabras y
// normalize() para busquedas guardadas por versiones anteriores.
import { addDays, addMonths, diffDays, today } from "./dates";
import { emptyFilters } from "./filters";
import { plural, short } from "./format";
import { cityOf, place } from "./places";
import type { Query } from "./types";

export function defaultQuery(home = "", now = today()): Query {
  const depart = addMonths(now, 2);
  return {
    kind: "flight",
    origin: home,
    destination: "",
    roundTrip: true,
    when: "flexible",
    depart,
    ret: addDays(depart, 10),
    from: addDays(now, 14),
    to: addMonths(now, 4),
    horizon: 12,
    nightsMin: 5,
    nightsMax: 15,
    adults: 1,
    children: [],
    rooms: 1,
    filters: emptyFilters(),
  };
}

/** Completa lo que le falte a una busqueda guardada (campos nuevos de versiones posteriores). */
export function normalize(raw: Partial<Query>, now = today()): Query {
  const d = defaultQuery("", now);
  return { ...d, ...raw, filters: { ...d.filters, ...(raw.filters ?? {}) } };
}

export const travellers = (q: Query) => q.adults + q.children.length;
export const needsFlight = (q: Query) => q.kind !== "stay";
export const needsStay = (q: Query) => q.kind !== "flight";
/** Hay vuelta: ida y vuelta en vuelos, o siempre que haya estadia (fecha de salida del hotel). */
export const hasReturn = (q: Query) => q.roundTrip || q.kind === "stay";

/** Que le falta a la busqueda para poder correr; null si esta lista. */
export function problem(q: Query, now = today()): string | null {
  if (needsFlight(q) && !place(q.origin)) return "Elegí desde dónde salís";
  if (needsStay(q) && !q.destination) return "Elegí dónde te querés quedar";
  if (q.destination && !place(q.destination)) return "Elegí un destino de la lista";
  if (q.destination && q.destination === q.origin && needsFlight(q)) return "El origen y el destino son el mismo";
  if (q.adults < 1) return "Tiene que viajar al menos un adulto";
  if (q.when === "exact") {
    if (q.depart <= now) return "La fecha de ida ya pasó";
    if (hasReturn(q) && q.ret <= q.depart) return "La vuelta tiene que ser después de la ida";
  }
  if (q.when === "range") {
    if (q.to <= now) return "Ese rango de fechas ya pasó";
    const room = hasReturn(q) ? q.nightsMin : 0;
    if (diffDays(q.from < now ? now : q.from, q.to) < room) return "El rango es más corto que las noches mínimas";
  }
  if (q.when !== "exact" && hasReturn(q) && q.nightsMin > q.nightsMax) return "Las noches mínimas superan a las máximas";
  return null;
}

const KIND = { flight: "Vuelo", "flight+stay": "Vuelo + estadía", stay: "Estadía" } as const;

/** Resumen en palabras: "Vuelo + estadía · ida y vuelta · 5–15 noches · 2 adultos". */
export function summary(q: Query): string {
  const parts: string[] = [KIND[q.kind]];
  if (needsFlight(q)) parts.push(q.roundTrip ? "ida y vuelta" : "solo ida");
  if (q.when !== "exact" && hasReturn(q)) parts.push(`${q.nightsMin}–${q.nightsMax} noches`);
  parts.push(plural(q.adults, "adulto"));
  if (q.children.length) parts.push(plural(q.children.length, "menor", "menores"));
  return parts.join(" · ");
}

/** Titulo corto: "Buenos Aires → Madrid · próximos 12 meses". */
export function title(q: Query): string {
  const to = q.destination ? cityOf(q.destination) : "Cualquier lado";
  const route = needsFlight(q) ? `${cityOf(q.origin)} → ${to}` : `Estadía en ${to}`;
  return `${route} · ${whenText(q)}`;
}

export function whenText(q: Query): string {
  if (q.when === "exact") return hasReturn(q) ? `${short(q.depart)} – ${short(q.ret)}` : short(q.depart);
  if (q.when === "range") return `${short(q.from)} – ${short(q.to)}`;
  return q.horizon === 1 ? "el próximo mes" : `próximos ${q.horizon} meses`;
}
