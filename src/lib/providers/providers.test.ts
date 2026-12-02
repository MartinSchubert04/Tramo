// Tests de los datos de ejemplo: que sean deterministas, creibles y respeten lo pedido. No salen
// a la red.
import { describe, expect, it } from "vitest";
import { place } from "../places";
import type { MonthQuery } from "../types";
import { demoMonth, demoOffers, demoStays, noise } from "./demo";

const month = (destination: string, m: string, roundTrip: boolean, direct: boolean): MonthQuery => ({
  origin: "EZE",
  destination,
  month: m,
  roundTrip,
  direct,
  currency: "USD",
  nightsMin: 5,
  nightsMax: 15,
  adults: 1,
  children: [],
});

describe("demo", () => {
  it("es determinista", () => {
    expect(noise("abc")).toBe(noise("abc"));
    const a = demoMonth(month("MAD", "2027-03", true, false), 1);
    const b = demoMonth(month("MAD", "2027-03", true, false), 1);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(10);
    expect(a[0].price).toBeLessThanOrEqual(a[1].price);
  });

  it("lejos sale mas caro que cerca", () => {
    const cheap = (dest: string) => demoMonth(month(dest, "2027-05", false, false), 1)[0].price;
    expect(cheap("NRT")).toBeGreaterThan(cheap("MVD"));
  });

  it("directos respeta escalas", () => {
    const direct = demoMonth(month("MAD", "2027-05", true, true), 1);
    expect(direct.every((f) => f.stops === 0 && f.returnStops === 0)).toBe(true);
  });

  it("ofertas y hoteles", () => {
    const offers = demoOffers({ origin: "EZE", destination: "MIA", depart: "2027-03-10", ret: "2027-03-17", adults: 2, children: [], maxStops: null, currency: "USD" });
    expect(offers.length).toBe(8);
    expect(offers[0].segments.length).toBe(offers[0].stops + 1);
    const stays = demoStays({ place: place("MIA")!, checkin: "2027-03-10", checkout: "2027-03-17", adults: 2, children: [], rooms: 1, minStars: 4 }, 7);
    expect(stays.every((s) => s.stars >= 4)).toBe(true);
  });
});
