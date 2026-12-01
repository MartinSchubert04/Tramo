// Almundo: la busqueda de vuelos para fechas exactas (su API de resultados, la que usa
// almundo.com.ar), con el precio final en pesos o dolares. Responde a un pedido comun, sin
// navegador.
import { airlineName } from "../links";
import { http } from "../native";
import { cityCode, place } from "../places";
import type { ExactQuery, Flight, Segment } from "../types";
import { hhmm } from "./legs";

interface ALeg {
  marketingCarrier: { code: string };
  number: number;
  departure: string;
  arrival: string;
  origin: { code: string };
  destination: { code: string };
}

interface AChoice {
  legs: ALeg[];
  departure: string;
  flightDuration?: string;
}

export interface AlmundoCluster {
  id: string;
  segments: { choices: AChoice[] }[];
  price: { total: number; currency: { code: string } };
  validatingCarrier?: string;
}

function search(q: ExactQuery): string {
  const o = cityCode(q.origin);
  const d = cityCode(q.destination);
  const p = new URLSearchParams({
    from: q.ret ? `${o},${d}` : o,
    to: q.ret ? `${d},${o}` : d,
    date: q.ret ? `${q.depart.slice(0, 10)},${q.ret.slice(0, 10)}` : q.depart.slice(0, 10),
    adults: String(q.adults),
    currencyCode: q.currency === "ARS" ? "ARS" : "USD",
  });
  if (q.children.length) p.set("children", String(q.children.length));
  return p.toString().replaceAll("%2C", ",");
}

/** La pagina de resultados de Almundo para esas fechas (donde se compra). */
export const almundoLink = (q: ExactQuery) => `https://almundo.com.ar/flights/results?${search(q)}`;
export const almundoPath = (q: ExactQuery) => `/flights/results/api/clusters?${search(q)}`;

/**
 * Almundo da las horas en UTC ("Z"). Las de aeropuertos argentinos se pasan a hora local (UTC-3 todo
 * el año, sin horario de verano); las demas quedan en UTC porque no se sabe su zona.
 */
export function localTime(utc: string, airport: string): string {
  if (place(airport)?.country !== "AR") return utc.slice(0, 19);
  return new Date(Date.parse(utc) - 3 * 3600_000).toISOString().slice(0, 19);
}

const seg = (l: ALeg): Segment => ({
  from: l.origin.code,
  to: l.destination.code,
  depart: localTime(l.departure, l.origin.code),
  arrive: localTime(l.arrival, l.destination.code),
  carrier: l.marketingCarrier.code,
  number: `${l.marketingCarrier.code}${l.number}`,
});

export function parseAlmundo(body: { payload?: { clusters?: AlmundoCluster[] } }, q: ExactQuery): Flight[] {
  const link = almundoLink(q);
  const out: Flight[] = [];
  for (const c of body.payload?.clusters ?? []) {
    const go = c.segments[0]?.choices[0];
    const back = c.segments[1]?.choices[0];
    if (!go?.legs.length) continue;
    const segs = go.legs.map(seg);
    const carrier = c.validatingCarrier ?? segs[0].carrier;
    out.push({
      id: `almundo:${c.id}`,
      source: "almundo",
      origin: segs[0].from,
      destination: segs.at(-1)!.to,
      depart: segs[0].depart,
      ret: back ? localTime(back.legs[0].departure, back.legs[0].origin.code) : null,
      price: c.price.total,
      currency: c.price.currency.code,
      stops: go.legs.length - 1,
      returnStops: back ? back.legs.length - 1 : null,
      minutes: hhmm(go.flightDuration),
      returnMinutes: back ? hhmm(back.flightDuration) : null,
      airline: carrier,
      airlineName: airlineName(carrier),
      live: true,
      segments: segs,
      returnSegments: back ? back.legs.map(seg) : [],
      refundable: null,
      link,
    });
  }
  return out.filter((f) => q.maxStops == null || f.stops <= q.maxStops);
}

export async function almundoExact(q: ExactQuery): Promise<Flight[]> {
  return parseAlmundo(await http("almundo", almundoPath(q), { headers: { Accept: "application/json" } }, 45_000), q);
}
