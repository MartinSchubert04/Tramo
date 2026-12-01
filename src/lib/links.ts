// Donde se compra cada cosa: el sitio oficial de la aerolinea (para reservar sin intermediarios),
// Google Flights y Google Hotels para comparar, y la pagina de cada fuente. Las aerolineas que
// no estan en la tabla muestran su codigo y van a Google Flights, que enlaza a la oficial.
import { cityOf } from "./places";
import type { Flight, Stay } from "./types";

/** IATA → [nombre, sitio oficial]. Las que mas vuelan desde y hacia Sudamerica, mas las grandes. */
export const AIRLINES: Record<string, [string, string]> = {
  AR: ["Aerolíneas Argentinas", "https://www.aerolineas.com.ar"],
  LA: ["LATAM", "https://www.latamairlines.com"],
  JJ: ["LATAM Brasil", "https://www.latamairlines.com"],
  "4M": ["LATAM Argentina", "https://www.latamairlines.com"],
  H2: ["SKY Airline", "https://www.skyairline.com"],
  JA: ["JetSMART", "https://jetsmart.com"],
  WJ: ["JetSMART Argentina", "https://jetsmart.com"],
  FO: ["Flybondi", "https://flybondi.com"],
  G3: ["GOL", "https://www.voegol.com.br"],
  AD: ["Azul", "https://www.voeazul.com.br"],
  AV: ["Avianca", "https://www.avianca.com"],
  CM: ["Copa Airlines", "https://www.copaair.com"],
  AM: ["Aeroméxico", "https://aeromexico.com"],
  Y4: ["Volaris", "https://www.volaris.com"],
  VB: ["Viva Aerobus", "https://www.vivaaerobus.com"],
  P5: ["Wingo", "https://www.wingo.com"],
  OB: ["BoA", "https://www.boa.bo"],
  PZ: ["Paranair", "https://www.paranair.com"],
  "2Z": ["Voepass", "https://www.voepass.com.br"],
  AA: ["American Airlines", "https://www.aa.com"],
  DL: ["Delta", "https://www.delta.com"],
  UA: ["United", "https://www.united.com"],
  B6: ["JetBlue", "https://www.jetblue.com"],
  WN: ["Southwest", "https://www.southwest.com"],
  AS: ["Alaska Airlines", "https://www.alaskaair.com"],
  NK: ["Spirit", "https://www.spirit.com"],
  F9: ["Frontier", "https://www.flyfrontier.com"],
  AC: ["Air Canada", "https://www.aircanada.com"],
  WS: ["WestJet", "https://www.westjet.com"],
  IB: ["Iberia", "https://www.iberia.com"],
  I2: ["Iberia Express", "https://www.iberiaexpress.com"],
  UX: ["Air Europa", "https://www.aireuropa.com"],
  VY: ["Vueling", "https://www.vueling.com"],
  V7: ["Volotea", "https://www.volotea.com"],
  FR: ["Ryanair", "https://www.ryanair.com"],
  U2: ["easyJet", "https://www.easyjet.com"],
  W6: ["Wizz Air", "https://wizzair.com"],
  BA: ["British Airways", "https://www.britishairways.com"],
  AF: ["Air France", "https://www.airfrance.com"],
  KL: ["KLM", "https://www.klm.com"],
  LH: ["Lufthansa", "https://www.lufthansa.com"],
  LX: ["SWISS", "https://www.swiss.com"],
  OS: ["Austrian", "https://www.austrian.com"],
  SN: ["Brussels Airlines", "https://www.brusselsairlines.com"],
  AZ: ["ITA Airways", "https://www.ita-airways.com"],
  TP: ["TAP Air Portugal", "https://www.flytap.com"],
  SK: ["SAS", "https://www.flysas.com"],
  AY: ["Finnair", "https://www.finnair.com"],
  EI: ["Aer Lingus", "https://www.aerlingus.com"],
  LO: ["LOT", "https://www.lot.com"],
  TK: ["Turkish Airlines", "https://www.turkishairlines.com"],
  PC: ["Pegasus", "https://www.flypgs.com"],
  EK: ["Emirates", "https://www.emirates.com"],
  QR: ["Qatar Airways", "https://www.qatarairways.com"],
  EY: ["Etihad", "https://www.etihad.com"],
  ET: ["Ethiopian", "https://www.ethiopianairlines.com"],
  SA: ["South African Airways", "https://www.flysaa.com"],
  MS: ["EgyptAir", "https://www.egyptair.com"],
  AT: ["Royal Air Maroc", "https://www.royalairmaroc.com"],
  SQ: ["Singapore Airlines", "https://www.singaporeair.com"],
  CX: ["Cathay Pacific", "https://www.cathaypacific.com"],
  JL: ["Japan Airlines", "https://www.jal.co.jp"],
  NH: ["ANA", "https://www.ana.co.jp"],
  KE: ["Korean Air", "https://www.koreanair.com"],
  OZ: ["Asiana", "https://flyasiana.com"],
  CA: ["Air China", "https://www.airchina.com"],
  MU: ["China Eastern", "https://www.ceair.com"],
  CZ: ["China Southern", "https://www.csair.com"],
  TG: ["Thai Airways", "https://www.thaiairways.com"],
  VN: ["Vietnam Airlines", "https://www.vietnamairlines.com"],
  AK: ["AirAsia", "https://www.airasia.com"],
  QF: ["Qantas", "https://www.qantas.com"],
  VA: ["Virgin Australia", "https://www.virginaustralia.com"],
  NZ: ["Air New Zealand", "https://www.airnewzealand.com"],
  AI: ["Air India", "https://www.airindia.com"],
  "6E": ["IndiGo", "https://www.goindigo.in"],
  VS: ["Virgin Atlantic", "https://www.virginatlantic.com"],
  DY: ["Norwegian", "https://www.norwegian.com"],
  ZZ: ["Duffel Airways (test)", "https://duffel.com"],
};

export const airlineName = (code: string) => AIRLINES[code]?.[0] ?? code;
export const airlineSite = (code: string) => AIRLINES[code]?.[1] ?? null;

/** Google Flights con la ruta y las fechas ya puestas (de ahi se llega a la venta oficial). */
export function googleFlights(f: Pick<Flight, "origin" | "destination" | "depart" | "ret">): string {
  const ret = f.ret ? ` through ${f.ret.slice(0, 10)}` : " one way";
  const q = `Flights from ${f.origin} to ${f.destination} on ${f.depart.slice(0, 10)}${ret}`;
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(q)}`;
}

/** Google Hotels con el hotel y las fechas. */
export function googleHotels(s: Pick<Stay, "name" | "city" | "checkin" | "checkout">): string {
  const q = `${s.name} ${s.city} ${s.checkin} to ${s.checkout}`;
  return `https://www.google.com/travel/hotels?q=${encodeURIComponent(q)}`;
}

/** Hoteles de una ciudad en Google Hotels (para una estadia estimada sin hotel concreto). */
export function googleHotelsIn(code: string, checkin: string, checkout: string): string {
  return `https://www.google.com/travel/hotels?q=${encodeURIComponent(`hotels in ${cityOf(code)} ${checkin} to ${checkout}`)}`;
}

export function mapsLink(s: Pick<Stay, "name" | "address" | "city">): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.name}, ${s.address || s.city}`)}`;
}
