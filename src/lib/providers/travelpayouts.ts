// Aviasales Data API (Travelpayouts): los precios mas baratos que la gente encontro en los
// ultimos dias, por mes. Es lo que permite barrer un año entero con una llamada por mes; no son
// precios para comprar (pueden haber cambiado), por eso cada uno sale como "recent fare" y se
// puede confirmar en vivo con Duffel o en el sitio de la aerolinea.
// Docs: https://support.travelpayouts.com/hc/en-us/articles/203956163
import { airlineName } from "../links";
import { http } from "../native";
import type { Flight } from "../types";

export interface TpFare {
  origin: string;
  destination: string;
  origin_airport?: string;
  destination_airport?: string;
  price: number;
  airline: string;
  flight_number?: string | number;
  departure_at: string;
  return_at?: string;
  transfers?: number;
  return_transfers?: number;
  duration?: number;
  duration_to?: number;
  duration_back?: number;
  link?: string;
}

interface TpResponse {
  success: boolean;
  data: TpFare[];
  currency: string;
  error?: string;
}

export interface TpMonth {
  origin: string;
  /** "" = a cualquier lado. */
  destination: string;
  month: string;
  roundTrip: boolean;
  direct: boolean;
  currency: string;
}

/** Arma la ruta del pedido de un mes. */
export function tpPath(q: TpMonth): string {
  const p = new URLSearchParams({
    origin: q.origin,
    departure_at: q.month,
    one_way: String(!q.roundTrip),
    direct: String(q.direct),
    currency: q.currency.toLowerCase(),
    sorting: "price",
    limit: "1000",
    page: "1",
  });
  if (q.destination) p.set("destination", q.destination);
  // Sin destino: un resultado por destino (el mas barato), no mil al mismo lugar.
  else p.set("unique", "true");
  return `/aviasales/v3/prices_for_dates?${p}`;
}

/** Pasa la respuesta a Flight. `travellers` multiplica: Aviasales cotiza por persona. */
export function parseTp(body: TpResponse, travellers: number): Flight[] {
  const currency = (body.currency ?? "usd").toUpperCase();
  return (body.data ?? []).map((f) => ({
    id: `tp:${f.origin_airport ?? f.origin}-${f.destination_airport ?? f.destination}-${f.departure_at}-${f.return_at ?? ""}-${f.airline}${f.flight_number ?? ""}`,
    source: "travelpayouts" as const,
    origin: f.origin_airport ?? f.origin,
    destination: f.destination_airport ?? f.destination,
    depart: f.departure_at,
    ret: f.return_at ?? null,
    price: f.price * travellers,
    currency,
    stops: f.transfers ?? 0,
    returnStops: f.return_at ? (f.return_transfers ?? 0) : null,
    minutes: f.duration_to ?? (f.return_at ? null : (f.duration ?? null)),
    returnMinutes: f.duration_back ?? null,
    airline: f.airline,
    airlineName: airlineName(f.airline),
    live: false,
    segments: [],
    returnSegments: [],
    refundable: null,
    link: f.link ? `https://www.aviasales.com${f.link}` : null,
  }));
}

/** Los vuelos mas baratos vistos para un mes. */
export async function tpMonth(token: string, q: TpMonth, travellers: number): Promise<Flight[]> {
  const body = await http<TpResponse>("travelpayouts", tpPath(q), {
    headers: { "X-Access-Token": token, Accept: "application/json" },
  });
  if (body.success === false) throw new Error(body.error ?? "Aviasales returned an error");
  return parseTp(body, travellers);
}
