<script lang="ts">
  // Detalle de un viaje: de donde sale cada precio, los tramos del vuelo, el hotel (y los demas
  // hoteles para esas fechas, para cambiarlo), y los links para comprar en el sitio oficial de la
  // aerolinea, en el sitio donde se encontro, o comparar. "Check live price" pregunta a las fuentes
  // de fechas exactas (Aerolineas, Despegar, Almundo, Duffel) que venden hoy para esas fechas.
  import { ExternalLink, Plane, BedDouble, RefreshCw, MapPin } from "@lucide/svelte";
  import Sheet from "./Sheet.svelte";
  import { day, duration, money, stops, time } from "../lib/format";
  import { airlineSite, googleFlights, googleHotels, googleHotelsIn, mapsLink } from "../lib/links";
  import { cityOf } from "../lib/places";
  import { openUrl } from "../lib/native";
  import { liveFares, liveSources, siteName, SOURCE_LABEL, sourcesFor, staysFor } from "../lib/search";
  import { app } from "../lib/store.svelte";
  import { toast } from "../lib/ui.svelte";
  import type { Flight, Query, SearchResult, Stay, Trip } from "../lib/types";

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
    <span class="dim">total</span>
    <span class="big num">{money(total, trip.currency)}</span>
    <span class="dim">{day(trip.depart)}{trip.ret ? ` → ${day(trip.ret)}` : ""}{trip.nights != null ? ` · ${trip.nights} noches` : ""}</span>
  </div>

  {#if f}
    <h3 class="section"><Plane size={13} /> vuelo</h3>
    <div class="buf">
      <div class="line"><span class="ln">1</span><span class="body"><span class="key">aerolínea</span> <span class="val">{f.airlineName} ({f.airline})</span></span><span></span></div>
      <div class="line">
        <span class="ln">2</span>
        <span class="body"><span class="key">ida</span> <span class="val">{day(f.depart)} {time(f.depart)} · {stops(f.stops)} · {duration(f.minutes)}</span></span><span></span>
      </div>
      {#each f.segments as s, i (i)}
        <div class="line seg"><span class="ln dim">│</span><span class="body sub">{s.number} {s.from} {time(s.depart)} → {s.to} {time(s.arrive)}</span><span></span></div>
      {/each}
      {#if f.ret}
        <div class="line">
          <span class="ln">3</span>
          <span class="body"><span class="key">vuelta</span> <span class="val">{day(f.ret)} {time(f.ret)} · {stops(f.returnStops)} · {duration(f.returnMinutes)}</span></span><span></span>
        </div>
        {#each f.returnSegments as s, i (i)}
          <div class="line seg"><span class="ln dim">│</span><span class="body sub">{s.number} {s.from} {time(s.depart)} → {s.to} {time(s.arrive)}</span><span></span></div>
        {/each}
      {/if}
      <div class="line">
        <span class="ln">4</span>
        <span class="body"><span class="key">precio</span> <span class="val num">{money(f.price, f.currency)}{f.original ? ` (${money(f.original.price, f.original.currency)})` : ""}</span>
          <span class="sub">{SOURCE_LABEL[f.source]}{f.refundable != null ? ` · ${f.refundable ? "reembolsable" : "no reembolsable"}` : ""}</span></span><span></span>
      </div>
    </div>

    <div class="actions">
      {#if site}<button class="btn primary" onclick={() => openUrl(site)}><ExternalLink size={15} /> Comprar en {f.airlineName}</button>{/if}
      <button class="btn" class:primary={!site} onclick={() => openUrl(googleFlights({ ...f, depart: trip.depart, ret: f.ret ? trip.ret : null }))}><ExternalLink size={15} /> Google Flights</button>
      {#if f.link}<button class="btn" onclick={() => openUrl(f.link!)}><ExternalLink size={15} /> Ver en {siteName(f.source)}</button>{/if}
      {#if canLive}
        <button class="btn" disabled={checking} onclick={check}><RefreshCw size={15} class={checking ? "spin" : ""} /> Ver precio de hoy</button>
      {/if}
    </div>

    {#if live?.length}
      <h3 class="section">a la venta hoy para estas fechas</h3>
      <div class="buf">
        {#each live.slice(0, 8) as o, i (o.id)}
          <button class="line" onclick={() => openUrl(o.link ?? googleFlights(o))}>
            <span class="ln">{i + 1}</span>
            <span class="body"><span class="val">{o.airlineName} · {time(o.depart)} · {stops(o.stops)}</span><span class="sub">{siteName(o.source)} · {duration(o.minutes)}{o.refundable ? " · reembolsable" : ""}</span></span>
            <span class="num" class:ok={o.price <= f.price}>{money(o.price, o.currency)}</span>
          </button>
        {/each}
      </div>
    {/if}
  {/if}

  {#if chosen}
    <h3 class="section"><BedDouble size={13} /> estadía</h3>
    <div class="buf">
      <div class="line"><span class="ln">1</span><span class="body"><span class="key">hotel</span> <span class="val s">{chosen.name}</span> <span class="n">{"★".repeat(chosen.stars)}</span></span><span></span></div>
      <div class="line">
        <span class="ln">2</span>
        <span class="body"><span class="key">noches</span> <span class="val">{chosen.nights} · {chosen.board || "habitación"}{chosen.refundable != null ? ` · ${chosen.refundable ? "cancelación gratis" : "no reembolsable"}` : ""}</span></span><span></span>
      </div>
      {#if chosen.rating}<div class="line"><span class="ln">3</span><span class="body"><span class="key">puntaje</span> <span class="val n">{chosen.rating}/10</span></span><span></span></div>{/if}
      <div class="line">
        <span class="ln">4</span>
        <span class="body"><span class="key">precio</span> <span class="val num">{money(chosen.price, chosen.currency)}</span><span class="sub">{SOURCE_LABEL[chosen.source]}</span></span><span></span>
      </div>
    </div>
    <div class="actions">
      <button class="btn" onclick={() => openUrl(googleHotels(chosen))}><ExternalLink size={15} /> Google Hotels</button>
      <button class="btn" onclick={() => openUrl(mapsLink(chosen))}><MapPin size={15} /> Mapa</button>
    </div>

    {#if others.length > 1}
      <h3 class="section">otras estadías, mismas fechas</h3>
      <div class="buf">
        {#each others as s, i (s.id)}
          <button class="line" class:cur={s.id === chosen.id} onclick={() => (stay = s)}>
            <span class="ln">{i + 1}</span>
            <span class="body"><span class="val">{s.name} <span class="n">{"★".repeat(s.stars)}</span></span><span class="sub">{s.rating ? `${s.rating}/10 · ` : ""}{s.board || "habitación"}</span></span>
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
    margin-bottom: 6px;
  }
  .big {
    font-size: 26px;
    font-weight: 700;
    color: var(--accent);
  }
  .section {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .val,
  .sub {
    display: inline;
  }
  .body .sub {
    display: block;
  }
  .seg {
    min-height: 30px;
    padding-top: 2px;
    padding-bottom: 2px;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 10px;
  }
</style>
