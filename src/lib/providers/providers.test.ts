// Tests de las fuentes: que se arme bien cada pedido y que las respuestas (con la forma que
// documenta cada API) se lean bien. No salen a la red.
import { describe, expect, it } from "vitest";
import { place } from "../places";
import { demoMonth, demoOffers, demoStays, noise } from "./demo";
import { duffelBody, parseOffer, type DOffer } from "./duffel";
import { occupancies, parseLite } from "./liteapi";
import { parseTp, tpPath } from "./travelpayouts";

describe("travelpayouts", () => {
  it("arma el pedido de un mes", () => {
    const p = new URL(`https://x${tpPath({ origin: "BUE", destination: "MAD", month: "2027-03", roundTrip: true, direct: false, currency: "USD" })}`);
    expect(p.pathname).toBe("/aviasales/v3/prices_for_dates");
    expect(p.searchParams.get("departure_at")).toBe("2027-03");
    expect(p.searchParams.get("one_way")).toBe("false");
    expect(p.searchParams.get("currency")).toBe("usd");
    expect(p.searchParams.get("unique")).toBeNull();
    const anywhere = new URL(`https://x${tpPath({ origin: "BUE", destination: "", month: "2027-03", roundTrip: false, direct: true, currency: "EUR" })}`);
    expect(anywhere.searchParams.get("destination")).toBeNull();
    expect(anywhere.searchParams.get("unique")).toBe("true");
  });

  it("lee las tarifas y multiplica por viajeros", () => {
    const [f] = parseTp(
      {
        success: true,
        currency: "usd",
        data: [{ origin: "BUE", destination: "MAD", origin_airport: "EZE", destination_airport: "MAD", price: 700, airline: "UX", flight_number: 42, departure_at: "2027-03-10T12:00:00-03:00", return_at: "2027-03-20T13:00:00+01:00", transfers: 0, return_transfers: 1, duration_to: 760, duration_back: 820, link: "/search/EZE1003MAD20031" }],
      },
      2,
    );
    expect(f.price).toBe(1400);
    expect(f.origin).toBe("EZE");
    expect(f.returnStops).toBe(1);
    expect(f.minutes).toBe(760);
    expect(f.airlineName).toBe("Air Europa");
    expect(f.live).toBe(false);
    expect(f.link).toBe("https://www.aviasales.com/search/EZE1003MAD20031");
  });
});

const offer: DOffer = {
  id: "off_1",
  total_amount: "1234.50",
  total_currency: "EUR",
  owner: { iata_code: "IB", name: "Iberia" },
  conditions: { refund_before_departure: { allowed: false } },
  slices: [
    {
      origin: { iata_code: "EZE" },
      destination: { iata_code: "MAD" },
      duration: "PT12H35M",
      segments: [{ origin: { iata_code: "EZE" }, destination: { iata_code: "MAD" }, departing_at: "2027-03-10T13:00:00", arriving_at: "2027-03-11T05:35:00", marketing_carrier: { iata_code: "IB", name: "Iberia" }, marketing_carrier_flight_number: "6844" }],
    },
    {
      origin: { iata_code: "MAD" },
      destination: { iata_code: "EZE" },
      duration: "P1DT1H",
      segments: [
        { origin: { iata_code: "MAD" }, destination: { iata_code: "LIM" }, departing_at: "2027-03-20T23:00:00", arriving_at: "2027-03-21T05:00:00", marketing_carrier: { iata_code: "IB", name: "Iberia" }, marketing_carrier_flight_number: "6651" },
        { origin: { iata_code: "LIM" }, destination: { iata_code: "EZE" }, departing_at: "2027-03-21T09:00:00", arriving_at: "2027-03-21T15:00:00", marketing_carrier: { iata_code: "LA", name: "LATAM" }, marketing_carrier_flight_number: "2427" },
      ],
    },
  ],
};

describe("duffel", () => {
  it("arma el pedido con menores por edad", () => {
    const b = duffelBody({ origin: "EZE", destination: "MAD", depart: "2027-03-10", ret: "2027-03-20", adults: 2, children: [7], maxStops: 0 });
    expect(b.data.slices).toHaveLength(2);
    expect(b.data.slices[1]).toEqual({ origin: "MAD", destination: "EZE", departure_date: "2027-03-20" });
    expect(b.data.passengers).toEqual([{ type: "adult" }, { type: "adult" }, { age: 7 }]);
    expect(b.data.max_connections).toBe(0);
    expect("max_connections" in duffelBody({ origin: "A", destination: "B", depart: "2027-01-01", ret: null, adults: 1, children: [], maxStops: null }).data).toBe(false);
  });

  it("lee una oferta", () => {
    const f = parseOffer(offer);
    expect(f.price).toBe(1234.5);
    expect(f.currency).toBe("EUR");
    expect(f.stops).toBe(0);
    expect(f.returnStops).toBe(1);
    expect(f.minutes).toBe(755);
    expect(f.returnMinutes).toBe(1500);
    expect(f.refundable).toBe(false);
    expect(f.returnSegments[1].number).toBe("LA2427");
    expect(f.live).toBe(true);
  });
});

describe("liteapi", () => {
  it("reparte viajeros en habitaciones", () => {
    expect(occupancies(3, [5, 9], 2)).toEqual([
      { adults: 2, children: [5] },
      { adults: 1, children: [9] },
    ]);
    expect(occupancies(1, [], 3)).toEqual([{ adults: 1 }]);
  });

  it("junta hoteles con su tarifa mas barata", () => {
    const s = { place: place("MAD")!, checkin: "2027-03-10", checkout: "2027-03-15", adults: 2, children: [], rooms: 1, currency: "USD", nationality: "AR", minStars: 0 };
    const stays = parseLite(
      [
        { id: "h1", name: "Hotel Uno", stars: 4, rating: 8.7, address: "Gran Via 1" },
        { id: "h2", name: "Hotel Dos", stars: 3 },
      ],
      [
        { hotelId: "h1", roomTypes: [{ offerRetailRate: { amount: 900, currency: "USD" }, rates: [{ boardName: "Room Only", cancellationPolicies: { refundableTag: "NRFN" } }] }, { offerRetailRate: { amount: 700, currency: "USD" }, rates: [{ boardName: "Breakfast", cancellationPolicies: { refundableTag: "RFN" } }] }] },
        { hotelId: "h2", roomTypes: [{ rates: [{ retailRate: { total: [{ amount: 500, currency: "USD" }] } }] }] },
        { hotelId: "nadie", roomTypes: [] },
      ],
      s,
      5,
    );
    expect(stays.map((x) => x.name)).toEqual(["Hotel Dos", "Hotel Uno"]);
    expect(stays[1]).toMatchObject({ price: 700, board: "Breakfast", refundable: true, stars: 4, nights: 5 });
    expect(stays[0].refundable).toBeNull();
  });
});

describe("demo", () => {
  it("es determinista", () => {
    expect(noise("abc")).toBe(noise("abc"));
    const a = demoMonth({ origin: "EZE", destination: "MAD", month: "2027-03", roundTrip: true, direct: false, currency: "USD" }, 1);
    const b = demoMonth({ origin: "EZE", destination: "MAD", month: "2027-03", roundTrip: true, direct: false, currency: "USD" }, 1);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(10);
    expect(a[0].price).toBeLessThanOrEqual(a[1].price);
  });

  it("lejos sale mas caro que cerca", () => {
    const cheap = (dest: string) => demoMonth({ origin: "EZE", destination: dest, month: "2027-05", roundTrip: false, direct: false, currency: "USD" }, 1)[0].price;
    expect(cheap("NRT")).toBeGreaterThan(cheap("MVD"));
  });

  it("sin destino da varios destinos y directos respeta escalas", () => {
    const any = demoMonth({ origin: "EZE", destination: "", month: "2027-05", roundTrip: false, direct: false, currency: "USD" }, 1);
    expect(new Set(any.map((f) => f.destination)).size).toBeGreaterThan(3);
    const direct = demoMonth({ origin: "EZE", destination: "MAD", month: "2027-05", roundTrip: true, direct: true, currency: "USD" }, 1);
    expect(direct.every((f) => f.stops === 0 && f.returnStops === 0)).toBe(true);
  });

  it("ofertas y hoteles", () => {
    const offers = demoOffers({ origin: "EZE", destination: "MIA", depart: "2027-03-10", ret: "2027-03-17", adults: 2, children: [], maxStops: null });
    expect(offers.length).toBe(8);
    expect(offers[0].segments.length).toBe(offers[0].stops + 1);
    const stays = demoStays({ place: place("MIA")!, checkin: "2027-03-10", checkout: "2027-03-17", adults: 2, children: [], rooms: 1, currency: "USD", nationality: "AR", minStars: 4 }, 7);
    expect(stays.every((s) => s.stars >= 4)).toBe(true);
  });
});
