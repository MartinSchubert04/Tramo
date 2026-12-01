// Turismo City: el metabuscador argentino (junta las agencias y aerolineas que venden en el pais).
// Su API "cheapflights" da los vuelos mas baratos vistos por ruta y mes, ida y vuelta o solo ida,
// con fechas, escalas, duracion y aerolineas. Esta detras de Cloudflare: se abre su pagina en el
// WebView (sites/scraper.ts) y la consulta se hace desde adentro, con la misma sesion.
import { monthEnd } from "../dates";
import { airlineName } from "../links";
import { cityCode } from "../places";
import type { Flight, MonthQuery } from "../types";
import { load, pageFetch, run, serial } from "./scraper";

export const SITE = "turismocity";
const API = "https://api.turismocity.com/graphql-cdn";

const QUERY = `query($iso: String!, $currency: String!, $arrivalIata: String!, $departureIata: String, $month: Int, $year: Int, $oneWay: Boolean, $stops: Boolean, $minStayDuration: Int, $maxStayDuration: Int) { flights: cheapflights(iso: $iso, currency: $currency, arrivalIata: $arrivalIata, departureIata: $departureIata, month: $month, year: $year, directFlights: $stops, minStayDuration: $minStayDuration, maxStayDuration: $maxStayDuration, onlyParentIatas: true, limit: 0, oneWay: $oneWay, multi: false) { id arrival departure dias beststops inbound outbound minutesoutbound minutesinbound price isEstimatedPrice airline allairlines } }`;

export interface TcFlight {
  id: string;
  arrival: string;
  departure: string;
  dias: number | null;
  beststops: number;
  inbound: string | null;
  outbound: string;
  minutesoutbound: number | null;
  minutesinbound: number | null;
  price: number;
  isEstimatedPrice: boolean;
  airline: string;
  allairlines: string | null;
}

/** Turismo City cotiza en dolares o pesos. */
const tcCurrency = (c: string) => (c === "ARS" ? "ARS" : "USD");

export function tcUrl(q: MonthQuery): string {
  const [year, month] = q.month.split("-").map(Number);
  const variables = {
    iso: "AR",
    currency: tcCurrency(q.currency),
    arrivalIata: cityCode(q.destination),
    departureIata: cityCode(q.origin),
    month,
    year,
    oneWay: !q.roundTrip,
    stops: q.direct,
    ...(q.roundTrip ? { minStayDuration: q.nightsMin, maxStayDuration: q.nightsMax } : {}),
  };
  return `${API}?query=${encodeURIComponent(QUERY)}&variables=${encodeURIComponent(JSON.stringify(variables))}`;
}

/** La pagina de la ruta en Turismo City (de ahi se va a la agencia o aerolinea que lo vende). */
export const tcLink = (origin: string, destination: string) =>
  `https://www.turismocity.com.ar/vuelos-baratos-a-${cityCode(destination)}?from=${cityCode(origin)}&flexDates=true`;

/** Las aerolineas de un vuelo ("MAirlines" es "varias"): la primera y el nombre de todas. */
function carriers(f: TcFlight): [string, string] {
  const all = (f.allairlines ?? "").split(",").filter(Boolean);
  const code = f.airline && f.airline !== "MAirlines" ? f.airline : (all[0] ?? "");
  const names = all.length > 1 ? all.map(airlineName).join(" + ") : airlineName(code);
  return [code, names];
}

/** Precio por persona → total para los viajeros; se descartan los precios estimados por el sitio. */
export function parseTc(body: string, q: MonthQuery): Flight[] {
  const data = JSON.parse(body) as { data?: { flights?: TcFlight[] }; errors?: { message: string }[] };
  if (data.errors?.length && !data.data?.flights) throw new Error(`Turismo City: ${data.errors[0].message}`);
  const n = q.adults + q.children.length;
  const currency = tcCurrency(q.currency);
  const end = monthEnd(q.month);
  return (data.data?.flights ?? [])
    .filter((f) => !f.isEstimatedPrice && f.price > 0 && f.outbound >= `${q.month}-01` && f.outbound <= end)
    .filter((f) => !q.roundTrip || !!f.inbound)
    .map((f) => {
      const [airline, names] = carriers(f);
      return {
        id: `tc:${f.id}`,
        source: "turismocity" as const,
        origin: f.departure,
        destination: f.arrival,
        depart: f.outbound,
        ret: q.roundTrip ? f.inbound : null,
        price: f.price * n,
        currency,
        stops: f.beststops ?? 0,
        returnStops: q.roundTrip ? (f.beststops ?? 0) : null,
        minutes: f.minutesoutbound,
        returnMinutes: q.roundTrip ? f.minutesinbound : null,
        airline,
        airlineName: names,
        live: false,
        segments: [],
        returnSegments: [],
        refundable: null,
        link: tcLink(f.departure, f.arrival),
      };
    });
}

let ready = false;

/**
 * Abre la pagina de la ruta una vez (pasa Cloudflare) y despues consulta desde ahi. No se espera a
 * que la pagina haga su propia consulta: en el celular puede venir ya armada del servidor.
 */
async function session(q: MonthQuery) {
  if (ready) return;
  await load(SITE, tcLink(q.origin, q.destination));
  ready = true;
}

export function tcMonth(q: MonthQuery): Promise<Flight[]> {
  return serial(SITE, async () => {
    await session(q);
    try {
      return parseTc(await run(SITE, pageFetch(tcUrl(q))), q);
    } catch (e) {
      // Si Cloudflare vencio la sesion, se vuelve a abrir la pagina una vez.
      if (!(e instanceof Error) || !/HTTP 40[13]/.test(e.message)) throw e;
      ready = false;
      await session(q);
      return parseTc(await run(SITE, pageFetch(tcUrl(q))), q);
    }
  });
}
