// Tests del buscador con fuentes falsas: que fuente se usa para cada caso, armado de vuelo +
// hotel, monedas, estimaciones, filtros, y los textos de la busqueda.
import { describe, expect, it } from "vitest";
import { activeFilters, airlinesIn, applyFilters, dayPart, emptyFilters } from "./filters";
import { convert } from "./fx";
import { cityOf, countryName, distanceKm, matchCountries, searchPlaces } from "./places";
import { demoMonth, demoOffers, demoStays } from "./providers/demo";
import { defaultQuery, normalize, problem, summary, title } from "./query";
import { calendar, combine, isDemo, liveFares, pool, priceStaysFor, search, sourcesFor, STAY_CANDIDATES, staysFor, type FlightProvider, type Sources } from "./search";
import { defaultSettings, normalize as normalizeData } from "./store.svelte";
import { HttpError } from "./native";
import type { Query } from "./types";
import { alertFor, sparkline } from "./watch.svelte";
import { badge, duration, money, stops } from "./format";

const NOW = "2026-12-01";
const q = (o: Partial<Query> = {}): Query => ({ ...defaultQuery("EZE", NOW), destination: "MAD", ...o });
const settings = { ...defaultSettings(), currency: "EUR" };

type Fn<T> = T | null;

/** Fuentes falsas: un calendario (como Turismo City) y una de fechas exactas (como Despegar), con datos demo. */
function fake(
  o: { month?: Fn<NonNullable<FlightProvider["month"]>>; offers?: Fn<NonNullable<FlightProvider["exact"]>>; stays?: Sources["stays"]; rates?: Sources["rates"] } = {},
): Sources & { calls: string[] } {
  const calls: string[] = [];
  const month: Fn<NonNullable<FlightProvider["month"]>> =
    o.month === undefined
      ? async (m) => {
          calls.push(`month ${m.month}`);
          return demoMonth(m, m.adults + m.children.length);
        }
      : o.month;
  const offers: Fn<NonNullable<FlightProvider["exact"]>> =
    o.offers === undefined
      ? async (s) => {
          calls.push(`offers ${s.depart}`);
          return demoOffers(s);
        }
      : o.offers;
  const flights: FlightProvider[] = [];
  if (month) flights.push({ id: "turismocity", month });
  if (offers) flights.push({ id: "despegar", exact: offers });
  return {
    calls,
    flights,
    stays:
      o.stays === undefined
        ? async (st, n) => {
            calls.push(`stays ${st.checkin}`);
            return demoStays(st, n);
          }
        : o.stays,
    rates: o.rates ?? (async () => ({ EUR: 1, USD: 1.1 })),
  };
}

describe("search", () => {
  it("flexible barre solo los meses a la venta y estima el resto", async () => {
    const src = fake();
    const r = await search(q({ horizon: 18 }), settings, src, undefined, NOW);
    expect(src.calls.filter((c) => c.startsWith("month")).length).toBe(11);
    expect(r.notOnSale.length).toBe(7);
    expect(r.flights.length).toBeGreaterThan(20);
    expect(r.flights.every((f) => f.currency === "EUR" && f.original?.currency === "USD")).toBe(true);
    expect(r.estimates.length).toBeGreaterThan(0);
    expect(r.estimates.every((t) => t.estimate && t.depart.slice(0, 7) >= "2027-11")).toBe(true);
    // Las fuentes de lo encontrado (las falsas devuelven datos demo).
    expect(r.sources).toEqual(["demo"]);
  });

  it("fechas exactas preguntan a todas: las de fechas exactas y el mes de los calendarios", async () => {
    const src = fake();
    const r = await search(q({ when: "exact", depart: "2027-03-10", ret: "2027-03-20" }), settings, src, undefined, NOW);
    expect(src.calls.sort()).toEqual(["month 2027-03", "offers 2027-03-10"]);
    expect(r.flights.some((f) => f.live)).toBe(true);
    expect(r.flights.every((f) => f.depart.startsWith("2027-03-10") && f.ret!.startsWith("2027-03-20"))).toBe(true);
  });

  it("sin calendario muestrea fechas con los sitios de fechas exactas y lo avisa", async () => {
    const src = fake({ month: null });
    const r = await search(q({ when: "range", from: "2027-02-01", to: "2027-04-30" }), settings, src, undefined, NOW);
    expect(src.calls.every((c) => c.startsWith("offers"))).toBe(true);
    expect(r.notes.join(" ")).toMatch(/fechas sueltas/);
  });

  it("vuelo + hotel cotiza los mejores vuelos y suma el total", async () => {
    const query = q({ kind: "flight+stay", horizon: 3 });
    const src = fake();
    const r = await search(query, settings, src, undefined, NOW);
    expect(src.calls.filter((c) => c.startsWith("stays")).length).toBeLessThanOrEqual(STAY_CANDIDATES);
    const trips = combine(r, query, query.filters);
    expect(trips.length).toBeGreaterThan(0);
    for (const t of trips.filter((t) => !t.estimate)) {
      expect(t.stay).not.toBeNull();
      expect(t.total).toBe(t.flightPrice! + t.stayPrice!);
      expect(staysFor(r, query, t)[0]).toBeTruthy();
    }
    const fourStars = combine(r, query, { ...query.filters, minStars: 4 });
    expect(fourStars.every((t) => t.stay!.stars >= 4)).toBe(true);
  });

  it("vuelo + hotel con Almundo apagado muestra solo vuelos", async () => {
    const query = q({ kind: "flight+stay", horizon: 2 });
    const r = await search(query, settings, fake({ stays: null }), undefined, NOW);
    expect(r.staysPriced).toBe(false);
    expect(r.notes.join(" ")).toMatch(/Almundo/);
    expect(combine(r, query, query.filters).every((t) => t.stay === null)).toBe(true);
  });

  it("solo estadia en un rango", async () => {
    const query = q({ kind: "stay", origin: "", when: "range", from: "2027-03-01", to: "2027-04-30", nightsMin: 4 });
    const r = await search(query, settings, fake(), undefined, NOW);
    const trips = combine(r, query, query.filters);
    expect(trips.length).toBeGreaterThan(10);
    expect(trips.every((t) => t.flight === null && t.nights === 4)).toBe(true);
    expect(calendar(trips).length).toBeLessThanOrEqual(6);
  });

  it("los errores de una fuente no tiran la busqueda", async () => {
    const r = await search(
      q({ horizon: 2 }),
      settings,
      fake({
        month: async () => {
          throw new Error("token invalid");
        },
        rates: async () => {
          throw new Error("offline");
        },
      }),
      undefined,
      NOW,
    );
    expect(r.errors.length).toBe(1);
    expect(r.errors[0]).toMatch(/token invalid/);
    expect(r.notes[0]).toMatch(/cotizaciones/);
  });

  it("un rechazo en todos los meses sale una sola vez", async () => {
    const r = await search(
      q({ horizon: 6 }),
      settings,
      fake({
        month: async () => {
          throw new HttpError(403, "JetSMART no dejó consultar (error 403). Probá de nuevo más tarde.");
        },
      }),
      undefined,
      NOW,
    );
    expect(r.errors).toEqual(["JetSMART no dejó consultar (error 403). Probá de nuevo más tarde."]);
  });

  it("elige las fuentes segun lo prendido", () => {
    // Fuera del APK solo andan los sitios que no necesitan navegador.
    expect(sourcesFor(defaultSettings()).flights.map((p) => p.id)).toEqual(["jetsmart", "almundo"]);
    expect(sourcesFor(defaultSettings()).stays).not.toBeNull();
    expect(isDemo(defaultSettings())).toBe(false);
    const off = { ...defaultSettings(), sites: { turismocity: false, aerolineas: false, jetsmart: false, despegar: false, almundo: false } };
    expect(isDemo(off)).toBe(true);
    const noAlmundo = { ...defaultSettings(), sites: { ...defaultSettings().sites, almundo: false } };
    expect(sourcesFor(noAlmundo).stays).toBeNull();
    expect(isDemo({ ...defaultSettings(), demo: true })).toBe(true);
  });

  it("pool respeta el orden y el limite", async () => {
    let live = 0;
    let peak = 0;
    const out = await pool([1, 2, 3, 4, 5], 2, async (x) => {
      peak = Math.max(peak, ++live);
      await new Promise((r) => setTimeout(r, 5));
      live--;
      return x * 2;
    });
    expect(out).toEqual([2, 4, 6, 8, 10]);
    expect(peak).toBe(2);
  });
});

describe("filters", () => {
  it("filtra por precio, escalas, horario y aerolinea", async () => {
    const query = q({ horizon: 3 });
    const r = await search(query, settings, fake(), undefined, NOW);
    const all = combine(r, query, emptyFilters());
    const f = { ...emptyFilters(), maxStops: 0, maxPrice: 900 };
    const out = applyFilters(all, f);
    expect(out.every((t) => t.flight!.stops === 0 && t.total <= 900)).toBe(true);
    expect(activeFilters(f)).toBe(2);
    const top = airlinesIn(all)[0];
    expect(applyFilters(all, { ...emptyFilters(), airlinesOut: [top.code] }).some((t) => t.flight!.airline === top.code)).toBe(false);
    const byDate = applyFilters(all, { ...emptyFilters(), sort: "date" });
    expect(byDate[0].depart <= byDate.at(-1)!.depart).toBe(true);
  });

  it("parte del dia", () => {
    expect(dayPart("2027-01-01T07:30:00")).toBe("morning");
    expect(dayPart("2027-01-01T23:10:00")).toBe("evening");
    expect(dayPart("2027-01-01T02:00:00")).toBe("night");
    expect(dayPart("2027-01-01")).toBeNull();
  });
});

describe("query", () => {
  it("dice que falta", () => {
    expect(problem(q({ origin: "" }), NOW)).toMatch(/salís/);
    expect(problem(q({ destination: "" }), NOW)).toMatch(/a dónde vas/);
    expect(problem(q({ kind: "stay", destination: "" }), NOW)).toMatch(/quedar/);
    expect(problem(q({ destination: "EZE" }), NOW)).toMatch(/mismo/);
    expect(problem(q({ when: "exact", depart: "2027-03-10", ret: "2027-03-01" }), NOW)).toMatch(/después/);
    expect(problem(q({ nightsMin: 10, nightsMax: 5 }), NOW)).toMatch(/mínimas/);
    expect(problem(q(), NOW)).toBeNull();
  });

  it("resume la busqueda en palabras", () => {
    expect(summary(q({ kind: "flight+stay", adults: 2 }))).toBe("Vuelo + estadía · ida y vuelta · 5–15 noches · 2 adultos");
    expect(summary(q({ kind: "stay", when: "exact", depart: "2027-03-10", ret: "2027-03-15", children: [6] }))).toBe("Estadía · 1 adulto · 1 menor");
    expect(title(q({ when: "exact", depart: "2027-03-10", ret: "2027-03-20" }))).toBe("Buenos Aires → Madrid · 10 mar – 20 mar");
  });

  it("normalize completa campos", () => {
    const n = normalize({ origin: "AEP", filters: { maxStops: 1 } as never }, NOW);
    expect(n.origin).toBe("AEP");
    expect(n.filters.maxStops).toBe(1);
    expect(n.filters.sort).toBe("total");
    const d = normalizeData({ settings: { currency: "BRL", keys: { duffel: "x" } } });
    expect(d.settings.currency).toBe("BRL");
    expect("keys" in d.settings).toBe(false);
    expect(d.draft.origin).toBe("BUE");
  });

  it("v1: las busquedas sin destino (cualquier lado) se van y las vigiladas ganan la alerta", () => {
    const old = { query: q(), id: "a", created: 1, history: [] };
    const d = normalizeData({ recent: [q({ destination: "" }), q()], watches: [old, { ...old, id: "b", query: q({ destination: "" }) }] });
    expect(d.recent.length).toBe(1);
    expect(d.watches.map((w) => w.id)).toEqual(["a"]);
    expect(d.watches[0]).toMatchObject({ target: null, notified: null });
  });
});

describe("places y formato", () => {
  it("busca por codigo, ciudad y sin acentos", () => {
    expect(searchPlaces("mad")[0].code).toBe("MAD");
    expect(searchPlaces("buenos aires")[0].code).toBe("BUE");
    expect(searchPlaces("sao paulo")[0].code).toBe("SAO");
    expect(searchPlaces("ezeiza")[0].code).toBe("EZE");
    expect(searchPlaces("")).toEqual([]);
    expect(cityOf("MAD")).toBe("Madrid");
    expect(Math.round(distanceKm("EZE", "MAD")! / 1000)).toBe(10);
  });

  it("busca por pais en español, ingles o alias y lista sus aeropuertos", () => {
    for (const t of ["inglaterra", "england", "reino unido", "uk"]) {
      expect(matchCountries(t)).toEqual(["GB"]);
      expect(searchPlaces(t)[0].code).toBe("LON");
      expect(searchPlaces(t).slice(0, 10).every((p) => p.country === "GB")).toBe(true);
    }
    expect(searchPlaces("españa").slice(0, 10).every((p) => p.country === "ES")).toBe(true);
    expect(matchCountries("spain")).toEqual(["ES"]);
    expect(matchCountries("eeuu")).toEqual(["US"]);
    expect(countryName("GB")).toBe("Reino Unido");
  });

  it("lo exacto gana: un codigo o una ciudad antes que un pais", () => {
    expect(matchCountries("mad")).toEqual([]);
    expect(searchPlaces("mad")[0].code).toBe("MAD");
    expect(searchPlaces("roma")[0].code).toBe("ROM");
    expect(searchPlaces("londres")[0].code).toBe("LON");
    expect(searchPlaces("nueva york")[0].code).toBe("NYC");
  });

  it("formatea", () => {
    expect(money(1240.6, "USD")).toBe("USD 1.241");
    expect(duration(135)).toBe("2 h 15 min");
    expect(stops(0)).toBe("directo");
    expect(badge(42)).toBe("42");
    expect(badge(1000)).toBe("999+");
    expect(convert(110, "USD", "EUR", { EUR: 1, USD: 1.1 })).toBeCloseTo(100);
    expect(convert(1, "XXX", "EUR", { EUR: 1 })).toBeNull();
  });
});

describe("liveFares", () => {
  it("cotiza en vivo la ruta y fechas de un viaje", async () => {
    const query = q({ horizon: 2 });
    const src = fake();
    const r = await search(query, settings, src, undefined, NOW);
    const t = combine(r, query, query.filters)[0];
    const live = await liveFares(t, query, settings, src);
    expect(src.calls.at(-1)).toBe(`offers ${t.depart}`);
    expect(live.every((f) => f.live && f.currency === "EUR")).toBe(true);
    expect(await liveFares(t, query, settings, fake({ offers: null }))).toEqual([]);
  });
});

describe("priceStaysFor", () => {
  it("cotiza hoteles para un dia del calendario que no los tenia", async () => {
    const query = q({ kind: "flight+stay", horizon: 6 });
    const src = fake();
    const r = await search(query, settings, src, undefined, NOW);
    const priced = new Set(Object.keys(r.stays));
    const day = r.flights.map((f) => f.depart.slice(0, 10)).find((d) => ![...priced].some((k) => k.split("|")[1] === d))!;
    const flights = r.flights.filter((f) => f.depart.startsWith(day));
    expect(await priceStaysFor(r, query, flights, settings, src)).toBeGreaterThan(0);
    expect(combine(r, query, query.filters).some((t) => t.depart === day && t.stay)).toBe(true);
    expect(await priceStaysFor(r, query, flights, settings, src)).toBe(0);
  });
});

describe("alertas de precio", () => {
  const target = { price: 500, currency: "USD" };
  it("avisa al bajar de la alerta y no repite si no baja mas", () => {
    expect(alertFor(target, null, 520, "USD")).toEqual({ send: false, notified: null });
    expect(alertFor(target, null, 480, "USD")).toEqual({ send: true, notified: 480 });
    expect(alertFor(target, 480, 480, "USD")).toEqual({ send: false, notified: 480 });
    expect(alertFor(target, 480, 450, "USD")).toEqual({ send: true, notified: 450 });
  });

  it("si vuelve a subir, la proxima baja avisa de nuevo", () => {
    expect(alertFor(target, 450, 510, "USD")).toEqual({ send: false, notified: null });
    expect(alertFor(target, null, 490, "USD").send).toBe(true);
  });

  it("la tendencia va del mas viejo al mas nuevo, lo caro arriba", () => {
    const w = { id: "w", query: q(), created: 0, target: null, notified: null, history: [100, 300, 200].map((total, at) => ({ at, total, currency: "USD" })) };
    expect(sparkline(w, 100, 24)).toBe("0,22 50,2 100,12");
    expect(sparkline({ ...w, history: w.history.slice(0, 1) }, 100, 24)).toBe("");
  });

  it("sin alerta o en otra moneda no avisa", () => {
    expect(alertFor(null, null, 1, "USD").send).toBe(false);
    expect(alertFor(target, null, 100, "ARS").send).toBe(false);
  });
});
