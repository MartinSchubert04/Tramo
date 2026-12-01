// Lo comun a los sitios que dan precios por tramo (Aerolineas, JetSMART): un tramo suelto por dia y
// direccion, y como se arman los ida y vuelta juntando una ida con una vuelta que respete las noches.
import { diffDays } from "../dates";
import { airlineName } from "../links";
import type { Flight, Segment, SourceId } from "../types";

export interface Leg {
  from: string;
  to: string;
  /** Fecha y hora local de salida (ISO sin zona) o solo la fecha. */
  depart: string;
  /** Total para todos los viajeros. */
  price: number;
  currency: string;
  stops: number;
  minutes: number | null;
  airline: string;
  segments: Segment[];
}

/** El mas barato de cada dia (un sitio puede dar varias opciones el mismo dia). */
export function cheapestPerDay(legs: Leg[]): Leg[] {
  const m = new Map<string, Leg>();
  for (const l of legs) {
    const k = `${l.from}${l.to}${l.depart.slice(0, 10)}`;
    const cur = m.get(k);
    if (!cur || l.price < cur.price) m.set(k, l);
  }
  return [...m.values()];
}

export function oneWay(legs: Leg[], source: SourceId, live: boolean, link: (l: Leg) => string | null): Flight[] {
  return cheapestPerDay(legs).map((l) => ({
    id: `${source}:${l.from}-${l.to}-${l.depart}`,
    source,
    origin: l.from,
    destination: l.to,
    depart: l.depart,
    ret: null,
    price: l.price,
    currency: l.currency,
    stops: l.stops,
    returnStops: null,
    minutes: l.minutes,
    returnMinutes: null,
    airline: l.airline,
    airlineName: airlineName(l.airline),
    live,
    segments: l.segments,
    returnSegments: [],
    refundable: null,
    link: link(l),
  }));
}

/**
 * Ida y vuelta: cada ida con cada vuelta que sale entre `min` y `max` noches despues. El precio es
 * la suma (estos sitios cotizan cada tramo por separado).
 */
export function pairLegs(outs: Leg[], rets: Leg[], min: number, max: number, source: SourceId, live: boolean, link: (o: Leg, r: Leg) => string | null): Flight[] {
  const backs = cheapestPerDay(rets);
  const out: Flight[] = [];
  for (const o of cheapestPerDay(outs)) {
    for (const r of backs) {
      if (r.currency !== o.currency) continue;
      const n = diffDays(o.depart.slice(0, 10), r.depart.slice(0, 10));
      if (n < min || n > max) continue;
      out.push({
        id: `${source}:${o.from}-${o.to}-${o.depart}-${r.depart}`,
        source,
        origin: o.from,
        destination: o.to,
        depart: o.depart,
        ret: r.depart,
        price: o.price + r.price,
        currency: o.currency,
        stops: o.stops,
        returnStops: r.stops,
        minutes: o.minutes,
        returnMinutes: r.minutes,
        airline: o.airline,
        airlineName: airlineName(o.airline),
        live,
        segments: o.segments,
        returnSegments: r.segments,
        refundable: null,
        link: link(o, r),
      });
    }
  }
  return out;
}

/** "16:30" → 990. */
export function hhmm(s: string | null | undefined): number | null {
  const m = /^(\d+):(\d{2})/.exec(s ?? "");
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}
