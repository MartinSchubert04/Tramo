// Cambio de moneda con cotizaciones oficiales: las de referencia del Banco Central Europeo (via
// Frankfurter, https://frankfurter.dev) para las monedas grandes y la del Banco Central de la
// Republica Argentina para el peso (los sitios argentinos cobran en ARS). Las fuentes cobran en
// monedas distintas: para comparar se pasa todo a la moneda de Ajustes. Se guardan 12 horas.
import { http } from "./native";

/** Monedas que se pueden elegir en Ajustes: las del BCE mas el peso. */
export const CURRENCIES = [
  "USD", "ARS", "EUR", "BRL", "MXN", "GBP", "CAD", "AUD", "CHF", "JPY", "CNY", "INR", "KRW", "SEK", "NOK",
  "DKK", "PLN", "CZK", "HUF", "RON", "TRY", "ZAR", "NZD", "SGD", "HKD", "THB", "IDR", "PHP", "MYR", "ILS",
];

/** Cuanto vale 1 EUR en cada moneda. */
export type Rates = Record<string, number>;

// v2: con el peso (las guardadas antes no lo tienen).
const KEY = "tramo.fx2";
const TTL = 12 * 3600_000;

let memo: { at: number; rates: Rates } | null = null;

interface BcraUsd {
  results: { detalle: { codigoMoneda: string; tipoCotizacion: number }[] }[];
}

/** Pesos por dolar, cotizacion oficial del BCRA (la ultima publicada). */
export function arsPerUsd(body: BcraUsd): number | null {
  const v = body.results?.[0]?.detalle?.find((d) => d.codigoMoneda === "USD")?.tipoCotizacion;
  return v && v > 0 ? v : null;
}

export async function rates(): Promise<Rates> {
  if (memo && Date.now() - memo.at < TTL) return memo.rates;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as typeof memo;
    if (saved && Date.now() - saved.at < TTL) return (memo = saved).rates;
  } catch {
    // Lo guardado no sirve: se vuelve a pedir.
  }
  const [ecb, bcra] = await Promise.all([
    http<{ rates: Rates }>("fx", "/v1/latest?base=EUR"),
    http<BcraUsd>("bcra", "/estadisticascambiarias/v1.0/Cotizaciones/USD").catch(() => null),
  ]);
  const table: Rates = { ...ecb.rates, EUR: 1 };
  const ars = bcra && arsPerUsd(bcra);
  if (ars && table.USD) table.ARS = table.USD * ars;
  memo = { at: Date.now(), rates: table };
  localStorage.setItem(KEY, JSON.stringify(memo));
  return memo.rates;
}

/** Pasa un monto de una moneda a otra; null si alguna no tiene cotizacion. */
export function convert(amount: number, from: string, to: string, table: Rates): number | null {
  if (from === to) return amount;
  const a = table[from.toUpperCase()];
  const b = table[to.toUpperCase()];
  if (!a || !b) return null;
  return (amount / a) * b;
}
