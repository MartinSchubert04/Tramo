// Duffel: ofertas en vivo que vienen directo de las aerolineas (NDC y GDS), con el precio que se
// pagaria hoy. Sirve para fechas exactas y para confirmar una tarifa vista en el calendario.
// Buscar es gratis hasta una proporcion alta de busquedas por reserva; Tramo no reserva: el link
// va al sitio oficial de la aerolinea. Las claves duffel_test_ devuelven una aerolinea de prueba.
// Docs: https://duffel.com/docs/api/v2/offer-requests
import { isoMinutes } from "../format";
import { airlineName } from "../links";
import { http } from "../native";
import type { Flight, Segment } from "../types";

export interface DuffelSearch {
  origin: string;
  destination: string;
  depart: string;
  ret: string | null;
  adults: number;
  children: number[];
  maxStops: number | null;
}

interface DSegment {
  origin: { iata_code: string };
  destination: { iata_code: string };
  departing_at: string;
  arriving_at: string;
  marketing_carrier: { iata_code: string; name: string };
  marketing_carrier_flight_number: string;
}

interface DSlice {
  origin: { iata_code: string };
  destination: { iata_code: string };
  duration: string | null;
  segments: DSegment[];
}

export interface DOffer {
  id: string;
  total_amount: string;
  total_currency: string;
  owner: { iata_code: string; name: string };
  slices: DSlice[];
  conditions?: { refund_before_departure?: { allowed: boolean } | null };
}

/** El cuerpo del pedido de ofertas. */
export function duffelBody(s: DuffelSearch) {
  const slices = [{ origin: s.origin, destination: s.destination, departure_date: s.depart.slice(0, 10) }];
  if (s.ret) slices.push({ origin: s.destination, destination: s.origin, departure_date: s.ret.slice(0, 10) });
  const passengers = [...Array.from({ length: s.adults }, () => ({ type: "adult" })), ...s.children.map((age) => ({ age }))];
  return {
    data: {
      slices,
      passengers,
      cabin_class: "economy",
      ...(s.maxStops != null ? { max_connections: s.maxStops } : {}),
    },
  };
}

const seg = (x: DSegment): Segment => ({
  from: x.origin.iata_code,
  to: x.destination.iata_code,
  depart: x.departing_at,
  arrive: x.arriving_at,
  carrier: x.marketing_carrier.iata_code,
  number: `${x.marketing_carrier.iata_code}${x.marketing_carrier_flight_number}`,
});

/** Una oferta de Duffel como Flight. */
export function parseOffer(o: DOffer): Flight {
  const [out, back] = o.slices;
  const refund = o.conditions?.refund_before_departure;
  return {
    id: `duffel:${o.id}`,
    source: "duffel",
    origin: out.origin.iata_code,
    destination: out.destination.iata_code,
    depart: out.segments[0]?.departing_at ?? "",
    ret: back?.segments[0]?.departing_at ?? null,
    price: Number(o.total_amount),
    currency: o.total_currency,
    stops: Math.max(0, out.segments.length - 1),
    returnStops: back ? Math.max(0, back.segments.length - 1) : null,
    minutes: isoMinutes(out.duration),
    returnMinutes: back ? isoMinutes(back.duration) : null,
    airline: o.owner.iata_code,
    airlineName: o.owner.name || airlineName(o.owner.iata_code),
    live: true,
    segments: out.segments.map(seg),
    returnSegments: back ? back.segments.map(seg) : [],
    refundable: refund == null ? null : refund.allowed,
    link: null,
  };
}

/** Ofertas en vivo para unas fechas exactas, de la mas barata a la mas cara. */
export async function duffelOffers(token: string, s: DuffelSearch): Promise<Flight[]> {
  const body = await http<{ data: { offers: DOffer[] } }>(
    "duffel",
    "/air/offer_requests?return_offers=true&supplier_timeout=20000",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Duffel-Version": "v2",
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(duffelBody(s)),
    },
    60_000,
  );
  return (body.data?.offers ?? []).map(parseOffer).sort((a, b) => a.price - b.price);
}
