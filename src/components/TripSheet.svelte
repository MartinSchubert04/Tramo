<script lang="ts">
  // Detalle de un viaje: el total, de donde sale cada precio, los tramos del vuelo, el hotel (y
  // los demas hoteles para esas fechas, para cambiarlo), y los links para comprar en el sitio de la
  // aerolinea, en el sitio donde se encontro, o comparar. "Ver precio de hoy" pregunta a los sitios
  // de fechas exactas (Aerolineas, Despegar, Almundo) que venden hoy para esas fechas.
  import { BedDouble, ExternalLink, MapPin, Plane, RefreshCw } from "@lucide/svelte";
  import Sheet from "./Sheet.svelte";
  import { day, duration, money, stops, time } from "../lib/format";
  import { airlineSite, googleFlights, googleHotels, googleHotelsIn, mapsLink } from "../lib/links";
  import { cityOf } from "../lib/places";
  import { openUrl } from "../lib/native";
  import { liveFares, liveSources, siteName, SOURCE_LABEL, sourcesFor, staysFor } from "../lib/search";
  import { app } from "../lib/store.svelte";
  import { toast } from "../lib/ui.svelte";
  import type { Flight, Query, SearchResult, Segment, Stay, Trip } from "../lib/types";

  let { trip, query, result, onclose }: { trip: Trip; query: Query; result: SearchResult; onclose: () => void } = $props();

  let stay = $state<Stay | null>(null);
  let live = $state<Flight[] | null>(null);
  let checking = $state(false);

  const f = $derived(trip.flight);
  const chosen = $derived(stay ?? trip.stay);
  const total = $derived((trip.flightPrice ?? 0) + (chosen?.price ?? 0));
  const others = $derived(staysFor(result, query, trip).slice(0, 8));
  const canLive = $derived(!!f && !trip.estimate && liveSources(sourcesFor(app.data.settings)).length > 0);
  const site = $derived(f ? airlineSite(f.airline) : null);

  const legs = (s: Segment[]) => s.map((x) => `${x.number} ${x.from} ${time(x.depart)} → ${x.to} ${time(x.arrive)}`);

  async function check() {
    checking = true;
    try {
      live = await liveFares(trip, query, app.data.settings);
      if (!live.length) toast("Ningún sitio vende esas fechas ahora", "info");
    } catch (e) {
      toast(`No se pudo consultar: ${(e as Error).message}`, "bad", 5000);
    } finally {
      checking = false;
    }
  }
</script>

<Sheet title={f ? `${cityOf(f.origin)} → ${cityOf(f.destination)}` : (chosen?.name ?? "Estadía")} {onclose}>
  {#if trip.estimate}
    <div class="notice warn">Todavía no está a la venta. Es el precio más bajo del mismo viaje un año antes, como referencia de temporada. Vigilá la búsqueda para ver el precio real cuando abran la venta.</div>
  {/if}

  <div class="totals">
    <span class="muted">Total</span>
    <span class="big num">{money(total, trip.currency)}</span>
    <span class="muted">{day(trip.depart)}{trip.ret ? ` → ${day(trip.ret)}` : ""}{trip.nights != null ? ` · ${trip.nights} noches` : ""}</span>
  </div>

  {#if f}
    <h3 class="title"><Plane size={15} /> Vuelo</h3>
    <div class="card">
      <div class="kv"><span>Aerolínea</span><span>{f.airlineName}</span></div>
      <div class="kv">
        <span>Ida</span>
        <span>{day(f.depart)} {time(f.depart)} · {stops(f.stops)}{f.minutes ? ` · ${duration(f.minutes)}` : ""}{#each legs(f.segments) as l (l)}<small>{l}</small>{/each}</span>
      </div>
      {#if f.ret}
        <div class="kv">
          <span>Vuelta</span>
          <span>{day(f.ret)} {time(f.ret)} · {stops(f.returnStops)}{f.returnMinutes ? ` · ${duration(f.returnMinutes)}` : ""}{#each legs(f.returnSegments) as l (l)}<small>{l}</small>{/each}</span>
        </div>
      {/if}
      <div class="kv">
        <span>Precio</span>
        <span><b class="num">{money(f.price, f.currency)}</b>{#if f.original}<small class="num">{money(f.original.price, f.original.currency)}</small>{/if}<small>{SOURCE_LABEL[f.source]}</small>{#if f.refundable != null}<small>{f.refundable ? "Reembolsable" : "No reembolsable"}</small>{/if}</span>
      </div>
    </div>

    <div class="actions">
      {#if site}<button class="btn primary" onclick={() => openUrl(site)}><ExternalLink size={15} /> Comprar en {f.airlineName}</button>{/if}
      {#if f.link}<button class="btn" class:primary={!site} onclick={() => openUrl(f.link!)}><ExternalLink size={15} /> Ver en {siteName(f.source)}</button>{/if}
      <button class="btn" onclick={() => openUrl(googleFlights({ ...f, depart: trip.depart, ret: f.ret ? trip.ret : null }))}><ExternalLink size={15} /> Google Flights</button>
      {#if canLive}
        <button class="btn" disabled={checking} onclick={check}><RefreshCw size={15} class={checking ? "spin" : ""} /> Ver precio de hoy</button>
      {/if}
    </div>

    {#if live?.length}
      <h3 class="title">A la venta hoy para estas fechas</h3>
      <div class="card">
        {#each live.slice(0, 8) as o (o.id)}
          <button class="item" onclick={() => openUrl(o.link ?? googleFlights(o))}>
            <span class="txt">
              <span class="name">{o.airlineName} · {time(o.depart)} · {stops(o.stops)}</span>
              <span class="desc">{siteName(o.source)}{o.minutes ? ` · ${duration(o.minutes)}` : ""}{o.refundable ? " · reembolsable" : ""}</span>
            </span>
            <b class="num" class:cheaper={o.price <= f.price}>{money(o.price, o.currency)}</b>
          </button>
        {/each}
      </div>
    {/if}
  {/if}

  {#if chosen}
    <h3 class="title"><BedDouble size={15} /> Estadía</h3>
    <div class="card">
      <div class="kv"><span>Hotel</span><span>{chosen.name} <span class="stars">{"★".repeat(chosen.stars)}</span></span></div>
      <div class="kv"><span>Noches</span><span>{chosen.nights}{chosen.board ? ` · ${chosen.board}` : ""}</span></div>
      {#if chosen.refundable != null}<div class="kv"><span>Cancelación</span><span>{chosen.refundable ? "Gratis" : "Sin reembolso"}</span></div>{/if}
      <div class="kv">
        <span>Precio</span>
        <span><b class="num">{money(chosen.price, chosen.currency)}</b>{#if chosen.original}<small class="num">{money(chosen.original.price, chosen.original.currency)}</small>{/if}<small>{SOURCE_LABEL[chosen.source]}</small></span>
      </div>
    </div>
    <div class="actions">
      {#if chosen.link}<button class="btn primary" onclick={() => openUrl(chosen.link!)}><ExternalLink size={15} /> Ver en {siteName(chosen.source)}</button>{/if}
      <button class="btn" onclick={() => openUrl(googleHotels(chosen))}><ExternalLink size={15} /> Google Hotels</button>
      <button class="btn" onclick={() => openUrl(mapsLink(chosen))}><MapPin size={15} /> Mapa</button>
    </div>

    {#if others.length > 1}
      <h3 class="title">Otras estadías, mismas fechas</h3>
      <div class="card">
        {#each others as s (s.id)}
          <button class="item" class:on={s.id === chosen.id} onclick={() => (stay = s)}>
            <span class="txt">
              <span class="name">{s.name} <span class="stars">{"★".repeat(s.stars)}</span></span>
              <span class="desc">{s.board || "Habitación"}{s.refundable ? " · cancelación gratis" : ""}</span>
            </span>
            <span class="num">{money(s.price, s.currency)}</span>
          </button>
        {/each}
      </div>
    {/if}
  {:else if f && query.kind === "flight" && trip.ret}
    <div class="actions">
      <button class="btn" onclick={() => openUrl(googleHotelsIn(f.destination, trip.depart, trip.ret!))}><BedDouble size={15} /> Hoteles para estas fechas</button>
    </div>
  {/if}
</Sheet>

<style>
  .totals {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 13px;
  }
  .big {
    font-size: 26px;
    font-weight: 700;
    color: var(--accent);
  }
  .title {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .kv small {
    display: block;
    font-size: 11.5px;
    color: var(--text-3);
  }
  .stars {
    color: var(--syn-num);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
  }
  .cheaper {
    color: var(--ok);
  }
  .item.on {
    box-shadow: inset 3px 0 0 var(--accent);
  }
</style>
