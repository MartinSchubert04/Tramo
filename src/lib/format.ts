// Como se muestran precios, duraciones y fechas, en español (la interfaz es en español) y con
// numeros de ancho fijo en las columnas (lo hace el CSS con .num).

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MONTHS_LONG = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** "USD 1.240". Sin decimales: en viajes no cambian la decision. */
export function money(n: number, currency: string): string {
  return `${currency} ${Math.round(n).toLocaleString("es-AR")}`;
}

/** 135 → "2 h 15 min". */
export function duration(min: number | null): string {
  if (min == null) return "—";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}

/** "PT13H5M" (ISO 8601, como lo da Duffel) → 785. */
export function isoMinutes(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(s);
  if (!m) return null;
  return Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

const utc = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00Z`);

/** "2027-03-10" → "mié 10 mar". */
export function day(s: string): string {
  const d = utc(s);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "2027-03-10" → "10 mar". */
export function short(s: string): string {
  const d = utc(s);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "2027-03" → "marzo 2027". */
export function monthName(m: string): string {
  const [y, mo] = m.split("-").map(Number);
  return `${MONTHS_LONG[mo - 1]} ${y}`;
}

/** "2027-03-10T14:25:00" → "14:25"; si la fuente no da la hora, "". */
export function time(s: string): string {
  const m = /T(\d{2}:\d{2})/.exec(s);
  return m ? m[1] : "";
}

export function stops(n: number | null): string {
  if (n == null) return "";
  return n === 0 ? "directo" : n === 1 ? "1 escala" : `${n} escalas`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Hace cuanto: "recien", "hace 5 min", "hace 3 h", "hace 2 d". */
export function ago(ms: number, now = Date.now()): string {
  const s = Math.max(0, (now - ms) / 1000);
  if (s < 60) return "recién";
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  return `hace ${Math.floor(s / 86400)} d`;
}
