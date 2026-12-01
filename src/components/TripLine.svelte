<script lang="ts">
  // Una linea del buffer de resultados: numero en el margen, ruta y fechas, aerolinea y escalas,
  // el hotel si hay, y el total a la derecha. La etiqueta dice de donde sale el precio.
  import { day, duration, money, stops } from "../lib/format";
  import type { SourceId, Trip } from "../lib/types";

  const TAG: Partial<Record<SourceId, string>> = { turismocity: "turismocity", aerolineas: "aerolineas", jetsmart: "jetsmart", despegar: "despegar", almundo: "almundo", duffel: "en vivo", travelpayouts: "reciente", liteapi: "hotel" };

  let { trip, n, best = false, onopen }: { trip: Trip; n: number; best?: boolean; onopen: () => void } = $props();

  const f = $derived(trip.flight);
  // De donde sale el precio: estimacion, demo, o el sitio (verde si es lo que vende ahora).
  const src = $derived((f ?? trip.stay)?.source ?? "demo");
  const tag = $derived(trip.estimate ? ["estimado", "warn"] : src === "demo" ? ["ejemplo", "dim"] : [TAG[src] ?? src, f && !f.live ? "muted" : "ok"]);
</script>

<button class="line trip" class:cur={best} onclick={onopen}>
  <span class="ln">{n}</span>
  <span class="body">
    <span class="top">
      {#if f}<span class="code">{f.origin}</span><span class="op">{" → "}</span><span class="code">{f.destination}</span>{:else if trip.stay}<span class="s">{trip.stay.name}</span>{/if}
      {" "}<span class="tag {tag[1]}">[{tag[0]}]</span>
    </span>
    <span class="sub">
      {day(trip.depart)}{#if trip.ret}<span class="op">{" → "}</span>{day(trip.ret)}{/if}{#if trip.nights != null}<span class="dim">{` · ${trip.nights} n`}</span>{/if}
    </span>
    {#if f}
      <span class="sub"><span class="k">{f.airlineName}</span>{` · ${stops(f.stops)}`}{#if f.returnStops != null && f.returnStops !== f.stops}{` / ${stops(f.returnStops)}`}{/if}{#if f.minutes}{` · ${duration(f.minutes)}`}{/if}</span>
    {/if}
    {#if trip.stay && f}
      <span class="sub"><span class="s">{trip.stay.name}</span> <span class="n">{"★".repeat(trip.stay.stars)}</span></span>
    {/if}
  </span>
  <span class="price">
    <span class="total num" class:best>{money(trip.total, trip.currency)}</span>
    {#if trip.flightPrice != null && trip.stayPrice != null}
      <span class="split dim num">{Math.round(trip.flightPrice)} + {Math.round(trip.stayPrice)}</span>
    {/if}
  </span>
</button>

<style>
  .trip {
    align-items: start;
  }
  .trip .ln {
    padding-top: 1px;
  }
  .top,
  .sub {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub {
    color: var(--text-2);
    font-size: 12px;
  }
  .code {
    color: var(--syn-num);
    font-weight: 700;
  }
  .tag {
    font-size: 11px;
  }
  .price {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
  }
  .total {
    font-weight: 700;
    white-space: nowrap;
  }
  .total.best {
    color: var(--cheap);
  }
  .split {
    font-size: 11px;
  }
</style>
