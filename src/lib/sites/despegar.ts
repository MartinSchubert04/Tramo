// Despegar: la busqueda de vuelos para fechas exactas, con el precio final que muestra el sitio.
// Esta protegido por DataDome: se abre su pagina de resultados en el WebView y se lee la respuesta
// de su API interna (flights-busquets) que recibe la pagina.
import { airlineName } from "../links";
import { cityCode } from "../places";
import type { ExactQuery, Flight, Segment } from "../types";
import { hhmm } from "./legs";
import { capture, serial } from "./scraper";

export const SITE = "despegar";

interface DSeg {
  departure: { airportCode: string; date: string };
  arrival: { airportCode: string; date: string };
  airlineCode: string;
  flightId: string;
}

interface DRoute {
  segments: DSeg[];
  stopsCount: number;
  totalDuration?: string;
  departure: { airportCode: string; date: string };
  arrival: { airportCode: string; date: string };
}

export interface DespegarItem {
  item?: {
    id: string;
    routeChoices: { type: string; routes: DRoute[] }[];
    priceDetail?: { currencyCode: string; mainFare: { amount: number } };
  };
}

/** La pagina de resultados de Despegar para esas fechas (donde se compra). */
export function despegarLink(q: Pick<ExactQuery, "origin" | "destination" | "depart" | "ret" | "adults" | "children">): string {
  const o = cityCode(q.origin);
  const d = cityCode(q.destination);
  const pax = `${q.adults}/${q.children.length}/0`;
  return q.ret
    ? `https://www.despegar.com.ar/shop/flights/results/roundtrip/${o}/${d}/${q.depart.slice(0, 10)}/${q.ret.slice(0, 10)}/${pax}`
    : `https://www.despegar.com.ar/shop/flights/results/oneway/${o}/${d}/${q.depart.slice(0, 10)}/${pax}`;
}

const seg = (s: DSeg): Segment => ({
  from: s.departure.airportCode,
  to: s.arrival.airportCode,
  // La hora local, sin la zona (como las demas fuentes).
  depart: s.departure.date.slice(0, 19),
  arrive: s.arrival.date.slice(0, 19),
  carrier: s.airlineCode,
  number: s.flightId,
});

const minutes = (r: DRoute) => hhmm(r.totalDuration);

/** Cada resultado con su primera opcion de ida y de vuelta y el precio final (todos los viajeros). */
export function parseDespegar(body: string, q: ExactQuery): Flight[] {
  const data = JSON.parse(body) as { items?: DespegarItem[] };
  const link = despegarLink(q);
  const out: Flight[] = [];
  for (const { item } of data.items ?? []) {
    // Entre los resultados vienen banners y promociones sin vuelo.
    if (!item?.priceDetail || !item.routeChoices) continue;
    const outRoute = item.routeChoices.find((c) => c.type === "OUTBOUND")?.routes[0];
    const backRoute = item.routeChoices.find((c) => c.type === "INBOUND")?.routes[0];
    if (!outRoute) continue;
    const segs = outRoute.segments.map(seg);
    out.push({
      id: `despegar:${item.id}`,
      source: "despegar",
      origin: segs[0].from,
      destination: segs.at(-1)!.to,
      depart: segs[0].depart,
      ret: backRoute ? backRoute.segments[0].departure.date.slice(0, 19) : null,
      price: item.priceDetail.mainFare.amount,
      currency: item.priceDetail.currencyCode,
      stops: outRoute.stopsCount,
      returnStops: backRoute ? backRoute.stopsCount : null,
      minutes: minutes(outRoute),
      returnMinutes: backRoute ? minutes(backRoute) : null,
      airline: segs[0].carrier,
      airlineName: airlineName(segs[0].carrier),
      live: true,
      segments: segs,
      returnSegments: backRoute ? backRoute.segments.map(seg) : [],
      refundable: null,
      link,
    });
  }
  return out.filter((f) => q.maxStops == null || f.stops <= q.maxStops);
}

export function despegarExact(q: ExactQuery): Promise<Flight[]> {
  return serial(SITE, async () => parseDespegar(await capture(SITE, despegarLink(q), "flights-busquets/api/v1/web/search", 60_000), q));
}
