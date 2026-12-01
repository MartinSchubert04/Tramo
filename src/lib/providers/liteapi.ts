// LiteAPI (Nuitée): hoteles y sus tarifas para unas fechas. Dos pasos: los hoteles cerca del
// destino (/data/hotels, con nombre, estrellas y puntaje) y despues las tarifas de esos hoteles
// (/hotels/rates), la mas barata de cada uno. Las claves sand_ devuelven datos de prueba.
// Docs: https://docs.liteapi.travel/reference
import { http } from "../native";
import type { Place, Stay } from "../types";

export interface LiteSearch {
  place: Place;
  checkin: string;
  checkout: string;
  adults: number;
  children: number[];
  rooms: number;
  currency: string;
  nationality: string;
  minStars: number;
}

export interface LiteHotel {
  id: string;
  name: string;
  stars?: number;
  rating?: number;
  address?: string;
  city?: string;
  main_photo?: string;
  thumbnail?: string;
}

interface LiteRate {
  boardName?: string;
  retailRate?: { total?: { amount: number; currency: string }[] };
  cancellationPolicies?: { refundableTag?: string };
}

export interface LiteRates {
  hotelId: string;
  roomTypes?: { offerRetailRate?: { amount: number; currency: string }; rates?: LiteRate[] }[];
}

const headers = (key: string) => ({ "X-API-Key": key, Accept: "application/json", "Content-Type": "application/json" });

/** Reparte los viajeros en las habitaciones (los menores van con los primeros adultos). */
export function occupancies(adults: number, children: number[], rooms: number) {
  const n = Math.max(1, Math.min(rooms, adults));
  return Array.from({ length: n }, (_, i) => {
    const a = Math.floor(adults / n) + (i < adults % n ? 1 : 0);
    const kids = children.filter((_, k) => k % n === i);
    return kids.length ? { adults: a, children: kids } : { adults: a };
  });
}

/** Junta hoteles y tarifas en Stay: la tarifa mas barata de cada hotel. */
export function parseLite(hotels: LiteHotel[], rates: LiteRates[], s: LiteSearch, nights: number): Stay[] {
  const info = new Map(hotels.map((h) => [h.id, h]));
  const out: Stay[] = [];
  for (const r of rates) {
    const h = info.get(r.hotelId);
    if (!h) continue;
    let best: { amount: number; currency: string; rate?: LiteRate } | null = null;
    for (const rt of r.roomTypes ?? []) {
      const rate = rt.rates?.[0];
      const price = rt.offerRetailRate ?? rate?.retailRate?.total?.[0];
      if (price && (!best || price.amount < best.amount)) best = { ...price, rate };
    }
    if (!best) continue;
    const tag = best.rate?.cancellationPolicies?.refundableTag;
    out.push({
      id: `lite:${h.id}:${s.checkin}:${s.checkout}`,
      source: "liteapi",
      name: h.name,
      city: h.city ?? s.place.city,
      stars: Math.round(h.stars ?? 0),
      rating: h.rating ?? null,
      price: best.amount,
      currency: best.currency,
      checkin: s.checkin,
      checkout: s.checkout,
      nights,
      board: best.rate?.boardName ?? "",
      refundable: tag ? tag === "RFN" : null,
      address: h.address ?? "",
      photo: h.main_photo ?? h.thumbnail ?? "",
    });
  }
  return out.sort((a, b) => a.price - b.price);
}

/** Hoteles con precio para unas fechas, del mas barato al mas caro. */
export async function liteStays(key: string, s: LiteSearch, nights: number): Promise<Stay[]> {
  const p = new URLSearchParams({
    latitude: String(s.place.lat),
    longitude: String(s.place.lon),
    radius: "25000",
    limit: "60",
  });
  if (s.minStars) p.set("starRating", Array.from({ length: 6 - s.minStars }, (_, i) => s.minStars + i).join(","));
  const list = await http<{ data: LiteHotel[] }>("liteapi", `/v3.0/data/hotels?${p}`, { headers: headers(key) });
  const hotels = list.data ?? [];
  if (!hotels.length) return [];
  const rates = await http<{ data: LiteRates[] }>(
    "liteapi",
    "/v3.0/hotels/rates",
    {
      method: "POST",
      headers: headers(key),
      body: JSON.stringify({
        hotelIds: hotels.map((h) => h.id),
        checkin: s.checkin,
        checkout: s.checkout,
        currency: s.currency,
        guestNationality: s.nationality,
        occupancies: occupancies(s.adults, s.children, s.rooms),
        maxRatesPerHotel: 1,
        timeout: 12,
      }),
    },
    40_000,
  );
  return parseLite(hotels, rates.data ?? [], s, nights);
}
