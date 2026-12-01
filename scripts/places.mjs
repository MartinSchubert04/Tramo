// Genera src/lib/places.data.json: los aeropuertos con vuelos regulares y codigo IATA, de
// OurAirports (dominio publico, https://ourairports.com/data/), mas los codigos de ciudad
// (BUE, LON, NYC...) que agrupan varios aeropuertos. Se corre a mano cuando se quieran datos
// nuevos; el JSON queda commiteado para que la app no dependa de la red para el buscador.
//
//   node scripts/places.mjs
import { writeFileSync } from "node:fs";

const AIRPORTS = "https://davidmegginson.github.io/ourairports-data/airports.csv";
const COUNTRIES = "https://davidmegginson.github.io/ourairports-data/countries.csv";

// Codigos de ciudad de IATA que aceptan las fuentes: buscan en todos sus aeropuertos.
const CITIES = [
  ["BUE", "Buenos Aires", "AR", ["EZE", "AEP"]],
  ["SAO", "São Paulo", "BR", ["GRU", "CGH", "VCP"]],
  ["RIO", "Rio de Janeiro", "BR", ["GIG", "SDU"]],
  ["NYC", "New York", "US", ["JFK", "EWR", "LGA"]],
  ["WAS", "Washington", "US", ["IAD", "DCA", "BWI"]],
  ["CHI", "Chicago", "US", ["ORD", "MDW"]],
  ["LON", "London", "GB", ["LHR", "LGW", "STN", "LTN", "LCY", "SEN"]],
  ["PAR", "Paris", "FR", ["CDG", "ORY", "BVA"]],
  ["MIL", "Milan", "IT", ["MXP", "LIN", "BGY"]],
  ["ROM", "Rome", "IT", ["FCO", "CIA"]],
  ["STO", "Stockholm", "SE", ["ARN", "BMA", "NYO"]],
  ["MOW", "Moscow", "RU", ["SVO", "DME", "VKO"]],
  ["TYO", "Tokyo", "JP", ["HND", "NRT"]],
  ["OSA", "Osaka", "JP", ["KIX", "ITM"]],
  ["SEL", "Seoul", "KR", ["ICN", "GMP"]],
  ["BJS", "Beijing", "CN", ["PEK", "PKX"]],
  ["SHA", "Shanghai", "CN", ["PVG", "SHA"]],
  ["MEX", "Mexico City", "MX", ["MEX", "NLU"]],
  ["YTO", "Toronto", "CA", ["YYZ", "YTZ"]],
  ["BKK", "Bangkok", "TH", ["BKK", "DMK"]],
];

/** CSV con comillas (las de OurAirports tienen comas adentro de los nombres). */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (c !== "\r") cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  const [head, ...body] = rows;
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

const get = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.text();
};

const countries = Object.fromEntries(parseCsv(await get(COUNTRIES)).map((c) => [c.code, c.name]));
const airports = parseCsv(await get(AIRPORTS))
  .filter((a) => /^[A-Z]{3}$/.test(a.iata_code) && a.scheduled_service === "yes")
  .filter((a) => a.type === "large_airport" || a.type === "medium_airport")
  .map((a) => ({
    code: a.iata_code,
    name: a.name,
    city: a.municipality || a.name,
    country: a.iso_country,
    lat: Math.round(Number(a.latitude_deg) * 1e4) / 1e4,
    lon: Math.round(Number(a.longitude_deg) * 1e4) / 1e4,
    big: a.type === "large_airport" ? 1 : 0,
  }));

const byCode = Object.fromEntries(airports.map((a) => [a.code, a]));
const cities = CITIES.map(([code, city, country, members]) => {
  const first = members.map((m) => byCode[m]).find(Boolean);
  return { code, name: `${city} (all airports)`, city, country, lat: first?.lat ?? 0, lon: first?.lon ?? 0, big: 1, members };
});

// Un codigo de ciudad que coincide con el de un aeropuerto (MEX, BKK, SHA) se queda con el de ciudad.
const cityCodes = new Set(cities.map((c) => c.code));
const places = [...cities, ...airports.filter((a) => !cityCodes.has(a.code))].sort((a, b) => b.big - a.big || a.code.localeCompare(b.code));

const out = { countries: Object.fromEntries(Object.entries(countries).filter(([c]) => places.some((p) => p.country === c))), places };
writeFileSync(new URL("../src/lib/places.data.json", import.meta.url), JSON.stringify(out));
console.log(`${places.length} lugares, ${Object.keys(out.countries).length} paises`);
