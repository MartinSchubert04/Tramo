// Una busqueda: valores por defecto, que le falta para poder correr, como se resume en una
// linea (la "linea de comando" de arriba, al estilo de Neovim) y normalize() para busquedas
// guardadas por versiones anteriores.
import { addDays, addMonths, diffDays, today } from "./dates";
import { emptyFilters } from "./filters";
import { short } from "./format";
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
  if (needsFlight(q) && !place(q.origin)) return "Pick where you leave from";
  if (needsStay(q) && !q.destination) return "Pick where you want to stay";
  if (q.destination && !place(q.destination)) return "Pick a destination from the list";
  if (q.destination && q.destination === q.origin && needsFlight(q)) return "Origin and destination are the same";
  if (q.adults < 1) return "At least one adult";
  if (q.when === "exact") {
    if (q.depart <= now) return "The departure date has passed";
    if (hasReturn(q) && q.ret <= q.depart) return "The return has to be after the departure";
  }
  if (q.when === "range") {
    if (q.to <= now) return "The range has passed";
    const room = hasReturn(q) ? q.nightsMin : 0;
    if (diffDays(q.from < now ? now : q.from, q.to) < room) return "The range is shorter than the minimum nights";
  }
  if (q.when !== "exact" && hasReturn(q) && q.nightsMin > q.nightsMax) return "Minimum nights is above the maximum";
  return null;
}

const KIND = { flight: "fly", "flight+stay": "trip", stay: "stay" } as const;

/** La busqueda como un comando: ":trip EZE MAD --rt --next 12m --nights 5-15 --adults 2". */
export function command(q: Query): string {
  const parts: string[] = [`:${KIND[q.kind]}`];
  if (needsFlight(q)) parts.push(q.origin || "???");
  parts.push(q.destination || (needsFlight(q) ? "anywhere" : "???"));
  if (needsFlight(q)) parts.push(q.roundTrip ? "--rt" : "--ow");
  if (q.when === "exact") parts.push(`--on ${q.depart}${hasReturn(q) ? `..${q.ret}` : ""}`);
  else if (q.when === "range") parts.push(`--between ${q.from}..${q.to}`);
  else parts.push(`--next ${q.horizon}m`);
  if (q.when !== "exact" && hasReturn(q)) parts.push(`--nights ${q.nightsMin}-${q.nightsMax}`);
  if (q.adults !== 1) parts.push(`--adults ${q.adults}`);
  if (q.children.length) parts.push(`--kids ${q.children.join(",")}`);
  if (needsStay(q) && q.rooms > 1) parts.push(`--rooms ${q.rooms}`);
  return parts.join(" ");
}

/** Titulo corto: "Buenos Aires → Madrid · next 12 months". */
export function title(q: Query): string {
  const to = q.destination ? cityOf(q.destination) : "Anywhere";
  const route = needsFlight(q) ? `${cityOf(q.origin)} → ${to}` : `Stay in ${to}`;
  return `${route} · ${whenText(q)}`;
}

export function whenText(q: Query): string {
  if (q.when === "exact") return hasReturn(q) ? `${short(q.depart)} – ${short(q.ret)}` : short(q.depart);
  if (q.when === "range") return `${short(q.from)} – ${short(q.to)}`;
  return q.horizon === 1 ? "next month" : `next ${q.horizon} months`;
}
