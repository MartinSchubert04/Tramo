// Modelo de datos de Tramo: lo que se busca (Query), lo que devuelven los sitios (Flight, Stay)
// y lo que se muestra (Trip, que junta vuelo y estadia con el total). Los precios de un
// Flight o un Stay son siempre el total para todos los viajeros, en la moneda de la fuente; el
// buscador los pasa a la moneda de Ajustes antes de armar los Trip.

export type TripKind = "flight" | "flight+stay" | "stay";
export type WhenMode = "exact" | "range" | "flexible";
/** Sitios argentinos, leidos de sus paginas sin cuenta. */
export type SiteId = "turismocity" | "aerolineas" | "jetsmart" | "despegar" | "almundo";
export type SourceId = SiteId | "demo";
export type DayPart = "morning" | "afternoon" | "evening" | "night";
export type SortBy = "total" | "duration" | "date";

export interface Place {
  code: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  big: number;
  /** Solo los codigos de ciudad (BUE, LON): los aeropuertos que agrupa. */
  members?: string[];
}

export interface Filters {
  maxPrice: number | null;
  /** null: cualquiera; 0: directo. */
  maxStops: number | null;
  maxHours: number | null;
  /** Partes del dia en que puede salir el vuelo de ida. Vacio: cualquiera. */
  dayParts: DayPart[];
  /** Dias de la semana de salida (0 domingo). Vacio: cualquiera. */
  weekdays: number[];
  /** Aerolineas excluidas (IATA). */
  airlinesOut: string[];
  /** Estrellas minimas del hotel. */
  minStars: number;
  refundable: boolean;
  sort: SortBy;
}

export interface Query {
  kind: TripKind;
  origin: string;
  destination: string;
  roundTrip: boolean;
  when: WhenMode;
  /** exact: ida y vuelta (YYYY-MM-DD). */
  depart: string;
  ret: string;
  /** range: salida mas temprana y vuelta mas tarde. */
  from: string;
  to: string;
  /** flexible: meses hacia adelante desde hoy (1 a 24). */
  horizon: number;
  nightsMin: number;
  nightsMax: number;
  adults: number;
  /** Edades de los menores. */
  children: number[];
  rooms: number;
  filters: Filters;
}

export interface Money {
  price: number;
  currency: string;
}

/** Un mes de vuelos para una ruta (lo que pide el calendario a cada fuente). */
export interface MonthQuery {
  origin: string;
  destination: string;
  /** YYYY-MM */
  month: string;
  roundTrip: boolean;
  direct: boolean;
  currency: string;
  nightsMin: number;
  nightsMax: number;
  adults: number;
  children: number[];
}

/** Vuelos para fechas exactas. */
export interface ExactQuery {
  origin: string;
  destination: string;
  depart: string;
  ret: string | null;
  adults: number;
  children: number[];
  maxStops: number | null;
  currency: string;
}

export interface Segment {
  from: string;
  to: string;
  depart: string;
  arrive: string;
  carrier: string;
  number: string;
}

export interface Flight {
  id: string;
  source: SourceId;
  origin: string;
  destination: string;
  /** Fecha y hora de salida (ISO); las fuentes cacheadas a veces traen solo la fecha. */
  depart: string;
  ret: string | null;
  price: number;
  currency: string;
  stops: number;
  returnStops: number | null;
  /** Minutos de la ida, si la fuente los da. */
  minutes: number | null;
  returnMinutes: number | null;
  airline: string;
  airlineName: string;
  /** true: precio vendible ahora (de la aerolinea); false: precio visto hace poco (cache). */
  live: boolean;
  segments: Segment[];
  returnSegments: Segment[];
  refundable: boolean | null;
  /** Donde verlo en la fuente, si tiene una pagina. */
  link: string | null;
  /** Precio y moneda originales, si se convirtio a la moneda de Ajustes. */
  original?: Money;
}

export interface Stay {
  id: string;
  source: SourceId;
  name: string;
  city: string;
  stars: number;
  price: number;
  currency: string;
  checkin: string;
  checkout: string;
  nights: number;
  board: string;
  refundable: boolean | null;
  address: string;
  photo: string;
  /** Donde verlo en el sitio (para comprarlo). */
  link: string | null;
  original?: Money;
}

/** Hoteles para una ciudad y fechas. */
export interface StaySearch {
  place: Place;
  checkin: string;
  checkout: string;
  adults: number;
  children: number[];
  rooms: number;
  minStars: number;
}

export interface Trip {
  id: string;
  flight: Flight | null;
  stay: Stay | null;
  /** En la moneda de Ajustes. */
  total: number;
  flightPrice: number | null;
  stayPrice: number | null;
  currency: string;
  depart: string;
  ret: string | null;
  nights: number | null;
  destination: string;
  /** Estimacion de temporada para un mes que todavia no esta a la venta. */
  estimate: boolean;
}

export interface DayPrice {
  date: string;
  total: number;
}

export interface SearchResult {
  /** Vuelos encontrados, ya en la moneda de Ajustes. */
  flights: Flight[];
  /** Hoteles con precio por destino y fechas (stayKey), ya en la moneda de Ajustes. */
  stays: Record<string, Stay[]>;
  /** false: no se cotizaron estadias (Almundo apagado): los vuelos se muestran solos. */
  staysPriced: boolean;
  /** Estimaciones para meses que todavia no se venden. */
  estimates: Trip[];
  currency: string;
  /** Meses del rango que todavia no estan a la venta (YYYY-MM). */
  notOnSale: string[];
  sources: SourceId[];
  /** Sitios que pidieron verificar que no sos un robot (hay que abrirlos una vez). */
  blocked: SiteId[];
  notes: string[];
  errors: string[];
  at: number;
}

export type ThemeId = "neovim" | "nightshade" | "oxblood" | "paper";

export interface Settings {
  theme: ThemeId;
  currency: string;
  home: string;
  /** Sitios argentinos prendidos (todos por defecto). */
  sites: Record<SiteId, boolean>;
  /** Usar datos de ejemplo aunque haya fuentes (para probar). */
  demo: boolean;
}

export interface Watch {
  id: string;
  query: Query;
  created: number;
  /** El mas barato de cada vez que se corrio, del mas viejo al mas nuevo. */
  history: { at: number; total: number; currency: string }[];
  /** Avisar con una notificacion si el mas barato baja de este precio. null: sin alerta. */
  target: Money | null;
  /** El precio del ultimo aviso, para no repetirlo si no bajo mas. null: no se aviso. */
  notified: number | null;
}
