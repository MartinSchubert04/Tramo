// Cambio de moneda con las cotizaciones de referencia del Banco Central Europeo, via Frankfurter
// (https://frankfurter.dev, sin clave). Las fuentes cobran en monedas distintas (Duffel en la de
// la aerolinea): para comparar se pasa todo a la moneda de Ajustes. Se guardan 12 horas.
import { http } from "./native";

/** Monedas que publica el BCE (y por eso las que se pueden elegir en Ajustes). */
export const CURRENCIES = [
  "USD", "EUR", "BRL", "MXN", "GBP", "CAD", "AUD", "CHF", "JPY", "CNY", "INR", "KRW", "SEK", "NOK",
  "DKK", "PLN", "CZK", "HUF", "RON", "TRY", "ZAR", "NZD", "SGD", "HKD", "THB", "IDR", "PHP", "MYR", "ILS",
];

/** Cuanto vale 1 EUR en cada moneda. */
export type Rates = Record<string, number>;

const KEY = "tramo.fx";
const TTL = 12 * 3600_000;

let memo: { at: number; rates: Rates } | null = null;

export async function rates(): Promise<Rates> {
  if (memo && Date.now() - memo.at < TTL) return memo.rates;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as typeof memo;
    if (saved && Date.now() - saved.at < TTL) return (memo = saved).rates;
  } catch {
    // Lo guardado no sirve: se vuelve a pedir.
  }
  const r = await http<{ rates: Rates }>("fx", "/v1/latest?base=EUR");
  memo = { at: Date.now(), rates: { ...r.rates, EUR: 1 } };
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
