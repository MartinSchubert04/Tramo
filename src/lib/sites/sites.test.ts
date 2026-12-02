// Tests de los adaptadores de sitios argentinos con respuestas reales recortadas (fixtures/,
// capturadas con scripts/site.mjs el 2026-12-01): que se lean bien precios, fechas, escalas y
// links, y que se armen los ida y vuelta. No salen a la red.
import { describe, expect, it } from "vitest";
import { place } from "../places";
import { defaultQuery } from "../query";
import type { ExactQuery, MonthQuery } from "../types";
import { arApi, arLegs, arLink, isThrottled, nextSlot, type ArCalendar, type Pace } from "./aerolineas";
import { almundoHotelsLink, almundoHotelsPath, almundoLink, almundoPath, localTime, parseAlmundo, parseHotels, pickCity, rooms, type AHotel, type AlmundoCluster } from "./almundo";
import { despegarLink, parseDespegar } from "./despegar";
import ar from "./fixtures/aerolineas.json";
import al from "./fixtures/almundo.json";
import alHotels from "./fixtures/almundo-hotels.json";
import de from "./fixtures/despegar.json";
import jsBack from "./fixtures/jetsmart-back.json";
import jsOut from "./fixtures/jetsmart-out.json";
import tc from "./fixtures/turismocity.json";
import { HOOK } from "./hook";
import { jsLegs, jsPath } from "./jetsmart";
import { hhmm, oneWay, pairLegs } from "./legs";
import { looksLikeChallenge } from "./scraper";
import { parseTc, tcLink, tcUrl } from "./turismocity";

const month = (o: Partial<MonthQuery> = {}): MonthQuery => ({
  origin: "BUE",
  destination: "BRC",
  month: "2027-03",
  roundTrip: false,
  direct: false,
  currency: "USD",
  nightsMin: 3,
  nightsMax: 7,
  adults: 1,
  children: [],
  ...o,
});

const exact = (o: Partial<ExactQuery> = {}): ExactQuery => ({
  origin: "BUE",
  destination: "MAD",
  depart: "2027-03-10",
  ret: "2027-03-20",
  adults: 1,
  children: [],
  maxStops: null,
  currency: "USD",
  ...o,
});

describe("turismocity", () => {
  it("arma la consulta del mes con codigos de ciudad", () => {
    const u = new URL(tcUrl(month({ origin: "AEP", roundTrip: true })));
    const v = JSON.parse(u.searchParams.get("variables")!);
    expect(u.host).toBe("api.turismocity.com");
    expect(v).toMatchObject({ iso: "AR", currency: "USD", departureIata: "BUE", arrivalIata: "BRC", month: 3, year: 2027, oneWay: false, minStayDuration: 3, maxStayDuration: 7 });
    expect(u.searchParams.get("query")).toContain("cheapflights");
    expect(tcLink("EZE", "MAD")).toBe("https://www.turismocity.com.ar/vuelos-baratos-a-MAD?from=BUE&flexDates=true");
  });

  it("lee los vuelos y multiplica por viajeros", () => {
    const list = parseTc(JSON.stringify(tc), month({ adults: 2 }));
    expect(list.length).toBe(6);
    expect(list[0]).toMatchObject({ source: "turismocity", origin: "BUE", destination: "BRC", depart: "2027-03-27", ret: null, price: 88, currency: "USD", airline: "JA", airlineName: "JetSMART", stops: 0, live: false });
    expect(parseTc(JSON.stringify(tc), month({ month: "2027-04" }))).toEqual([]);
  });
});

describe("aerolineas", () => {
  it("arma la API y el link de compra", () => {
    const t = { origin: "EZE", destination: "MAD", depart: "2027-03-10", ret: "2027-03-20", adults: 2, children: 1 };
    expect(arApi(t)).toBe("https://api.aerolineas.com.ar/v1/flights/offers?adt=2&inf=0&chd=1&flexDates=true&cabinClass=Economy&flightType=ROUND_TRIP&leg=BUE-MAD-20270310&leg=MAD-BUE-20270320");
    expect(arLink({ ...t, ret: null })).toContain("flexDates=false&cabinClass=Economy&flightType=ONE_WAY&leg=BUE-MAD-20270310");
  });

  it("lee el calendario por tramo y arma ida y vuelta", () => {
    const cal = ar as ArCalendar;
    const outs = arLegs(cal, "0", 1);
    expect(outs.length).toBe(6);
    expect(outs[2]).toMatchObject({ from: "EZE", to: "MAD", depart: "2027-03-03T23:55:00", price: 1250895, currency: "ARS", stops: 0, minutes: 735, airline: "AR" });
    expect(outs[2].segments[0].number).toBe("AR1132");
    // La vuelta: dias del 11 al 16 de marzo (las idas son del 1 al 6).
    const rts = pairLegs(outs, arLegs(cal, "1", 1), 8, 10, "aerolineas", true, () => null);
    expect(rts.length).toBeGreaterThan(0);
    for (const f of rts) {
      const n = (Date.parse(f.ret!.slice(0, 10)) - Date.parse(f.depart.slice(0, 10))) / 86_400_000;
      expect(n >= 8 && n <= 10).toBe(true);
      expect(f.price).toBeGreaterThan(2_000_000);
    }
    expect(arLegs(cal, "0", 2)[0].price).toBe(2 * 1536732);
  });
});

describe("aerolineas: ritmo de consultas", () => {
  it("deja 4 seguidas y despues una cada 6 segundos", () => {
    let p: Pace = { tokens: 4, at: 0 };
    const waits: number[] = [];
    let now = 1_000;
    for (let i = 0; i < 7; i++) {
      const r = nextSlot(p, now);
      waits.push(r.wait);
      now += r.wait;
      p = r.pace;
    }
    expect(waits).toEqual([0, 0, 0, 0, 6000, 6000, 6000]);
  });

  it("se recarga con el tiempo, hasta 4", () => {
    expect(nextSlot({ tokens: 0, at: 0 }, 12_000)).toEqual({ wait: 0, pace: { tokens: 1, at: 12_000 } });
    expect(nextSlot({ tokens: 0, at: 0 }, 600_000).pace.tokens).toBe(3);
    expect(nextSlot({ tokens: 0, at: 0 }, 3_000).wait).toBe(3000);
  });

  it("reconoce el freno de la API", () => {
    expect(isThrottled(new Error("Failed to fetch"))).toBe(true);
    expect(isThrottled(new Error("HTTP 401 Unauthorized"))).toBe(false);
  });
});

describe("almundo: hoteles", () => {
  const s = { place: place("BRC")!, checkin: "2027-03-10", checkout: "2027-03-15", adults: 2, children: [], rooms: 1, minStars: 0 };

  it("reparte viajeros en habitaciones", () => {
    expect(rooms(2, [], 1)).toBe("2");
    expect(rooms(3, [7], 2)).toBe("2-7!1");
    expect(rooms(1, [], 3)).toBe("1");
  });

  it("elige la ciudad del pais del autocompletado", () => {
    const groups = [
      { group: "city", entities: [{ id: "NEW716", name: "Buenos Aires, Argentina", country_code: "ARG" }, { id: "NEW9", name: "Buenos Aires, Colombia", country_code: null }] },
      { group: "hotel", entities: [{ id: "1", name: "Hotel, Buenos Aires, Argentina", country_code: null }] },
    ];
    expect(pickCity(groups, "Colombia")).toBe("NEW9");
    expect(pickCity(groups, "Perú")).toBe("NEW716");
    expect(pickCity([], "Argentina")).toBeNull();
  });

  it("arma la API y el link en pesos", () => {
    expect(almundoHotelsPath("NEW677", "San Carlos de Bariloche, Argentina", s)).toBe(
      "/hotels/results/api/search/NEW677?id=NEW677&name=san-carlos-de-bariloche&date=2027-03-10,2027-03-15&rooms=2&type=CITY&brand=almundo&currencyCode=ARS&isLanding=false",
    );
    expect(almundoHotelsLink("NEW677", "San Carlos de Bariloche", s)).toBe(
      "https://almundo.com.ar/hotels/results/san-carlos-de-bariloche-new677?date=2027-03-10,2027-03-15&rooms=2&type=CITY&brand=almundo&currencyCode=ARS",
    );
  });

  it("lee el precio final (con cargos) y deja afuera los que no tienen tarifa", () => {
    const list = parseHotels(alHotels as { hotels: AHotel[] }, s, 5, "link");
    expect(list.map((h) => h.name)).toEqual(["Soft Bariloche", "Gran Hotel Panamericano", "Alma Del Lago Suites & Spa"]);
    expect(list[2]).toMatchObject({ source: "almundo", price: 1683154, currency: "ARS", stars: 5, nights: 5, board: "Desayuno", refundable: true, link: "link" });
    expect(list[0].board).toBe("Solo habitación");
    expect(parseHotels(alHotels as { hotels: AHotel[] }, { ...s, minStars: 4 }, 5, "").map((h) => h.stars)).toEqual([5]);
  });
});

describe("jetsmart", () => {
  it("arma el pedido del mes", () => {
    expect(jsPath("AEP", "BRC", "2027-02")).toBe("/availability/plain?_agg=&_meta=&bt_date=2027-02-01+00%3A00%3A00&bt_date=2027-02-28+24%3A00%3A00&pov_c=AR&dep=AEP&arr=BRC");
  });

  it("lee las tarifas con impuestos y deja la mas barata por dia", () => {
    const legs = jsLegs(jsOut, "USD", 1);
    expect(legs[0]).toMatchObject({ from: "AEP", to: "BRC", depart: "2027-03-01T07:20:00", price: 70.38, currency: "USD", airline: "JA" });
    const ow = oneWay(legs, "jetsmart", false, () => null);
    expect(ow.map((f) => [f.depart.slice(0, 10), f.price])).toEqual([
      ["2027-03-01", 52.17],
      ["2027-03-02", 52.17],
    ]);
    expect(jsLegs(jsOut, "ARS", 1)[0].currency).toBe("ARS");
  });

  it("arma ida y vuelta con las noches pedidas", () => {
    const rts = pairLegs(jsLegs(jsOut, "USD", 1), jsLegs(jsBack, "USD", 1), 1, 2, "jetsmart", false, () => null);
    expect(rts.length).toBe(4);
    const best = rts.sort((a, b) => a.price - b.price)[0];
    expect(best.price).toBeCloseTo(52.17 * 2);
  });
});

describe("despegar", () => {
  it("arma el link de resultados", () => {
    expect(despegarLink(exact({ origin: "EZE", adults: 2, children: [5] }))).toBe("https://www.despegar.com.ar/shop/flights/results/roundtrip/BUE/MAD/2027-03-10/2027-03-20/2/1/0");
    expect(despegarLink(exact({ ret: null }))).toBe("https://www.despegar.com.ar/shop/flights/results/oneway/BUE/MAD/2027-03-10/1/0/0");
  });

  it("lee los resultados y saltea los banners", () => {
    const list = parseDespegar(JSON.stringify(de), exact());
    expect(list.length).toBe(3);
    expect(list[0]).toMatchObject({ source: "despegar", origin: "EZE", destination: "MAD", depart: "2027-03-10T23:55:00", price: 1400.628, currency: "USD", stops: 0, returnStops: 0, minutes: 735, airline: "AR", live: true });
    expect(list[0].ret?.startsWith("2027-03-20")).toBe(true);
    expect(parseDespegar(JSON.stringify(de), exact({ maxStops: 0 })).length).toBe(3);
  });
});

describe("almundo", () => {
  it("arma el pedido", () => {
    expect(almundoPath(exact())).toBe("/flights/results/api/clusters?from=BUE,MAD&to=MAD,BUE&date=2027-03-10,2027-03-20&adults=1&currencyCode=USD");
    expect(almundoLink(exact({ ret: null, currency: "ARS", children: [4] }))).toBe("https://almundo.com.ar/flights/results?from=BUE&to=MAD&date=2027-03-10&adults=1&currencyCode=ARS&children=1");
  });

  it("lee los clusters con precio final", () => {
    const list = parseAlmundo(al as { payload: { clusters: AlmundoCluster[] } }, exact());
    expect(list.length).toBe(3);
    expect(list[0]).toMatchObject({ source: "almundo", origin: "AEP", destination: "MAD", price: 2035811, currency: "ARS", stops: 1, airline: "LA", minutes: 990 });
    // 21:00 UTC en Aeroparque son las 18:00 de Buenos Aires.
    expect(list[0].depart).toBe("2027-03-10T18:00:00");
    expect(parseAlmundo(al as { payload: { clusters: AlmundoCluster[] } }, exact({ maxStops: 0 })).map((f) => f.stops)).toEqual([0, 0]);
  });
});

describe("comunes", () => {
  it("detecta paginas de desafio", () => {
    expect(looksLikeChallenge("Just a moment...")).toBe(true);
    expect(looksLikeChallenge("Despegar . Resultados de Vuelos")).toBe(false);
  });

  it("hora local de Almundo solo en Argentina", () => {
    expect(localTime("2027-03-11T17:30:00.000Z", "MAD")).toBe("2027-03-11T17:30:00");
    expect(localTime("2027-03-11T01:00:00.000Z", "EZE")).toBe("2027-03-10T22:00:00");
  });

  it("duraciones y el hook", () => {
    expect(hhmm("16:30")).toBe(990);
    expect(hhmm(undefined)).toBeNull();
    expect(HOOK).toContain("TramoSink");
    // El hook tiene que ser JS valido.
    expect(() => new Function(HOOK)).not.toThrow();
  });

  it("los ida y vuelta respetan la moneda", () => {
    const usd = jsLegs(jsOut, "USD", 1);
    const ars = jsLegs(jsBack, "ARS", 1);
    expect(pairLegs(usd, ars, 0, 10, "jetsmart", false, () => null)).toEqual([]);
    expect(defaultQuery("BUE").origin).toBe("BUE");
  });
});
