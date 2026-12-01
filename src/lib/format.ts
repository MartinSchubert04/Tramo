// Como se muestran precios, duraciones y fechas. Todo en ingles (la interfaz es en ingles) y con
// numeros de ancho fijo en las columnas (lo hace el CSS con .num).

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "USD 1,240". Sin decimales: en viajes no cambian la decision. */
export function money(n: number, currency: string): string {
  return `${currency} ${Math.round(n).toLocaleString("en-US")}`;
}

/** 135 → "2h 15m". */
export function duration(min: number | null): string {
  if (min == null) return "—";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

/** "PT13H5M" (ISO 8601, como lo da Duffel) → 785. */
export function isoMinutes(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/.exec(s);
  if (!m) return null;
  return Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/** "2027-03-10" → "Wed Mar 10". */
export function day(s: string): string {
  const d = new Date(`${s.slice(0, 10)}T00:00:00Z`);
  return `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** "2027-03-10" → "Mar 10". */
export function short(s: string): string {
  const d = new Date(`${s.slice(0, 10)}T00:00:00Z`);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** "2027-03" → "Mar 2027". */
export function monthName(m: string): string {
  const [y, mo] = m.split("-").map(Number);
  return `${MONTHS[mo - 1]} ${y}`;
}

/** "2027-03-10T14:25:00" → "14:25"; si la fuente no da la hora, "". */
export function time(s: string): string {
  const m = /T(\d{2}:\d{2})/.exec(s);
  return m ? m[1] : "";
}

export function stops(n: number | null): string {
  if (n == null) return "";
  return n === 0 ? "direct" : n === 1 ? "1 stop" : `${n} stops`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Hace cuanto: "just now", "5 min ago", "3 h ago", "2 d ago". */
export function ago(ms: number, now = Date.now()): string {
  const s = Math.max(0, (now - ms) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}
