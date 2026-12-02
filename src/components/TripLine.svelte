<script lang="ts">
  // Un resultado: tarjeta con la ruta (o el hotel), las fechas y noches, aerolinea, escalas y
  // duracion, el hotel si hay, y el total a la derecha. Abajo, de donde sale el precio (el sitio,
  // "estimado" o "ejemplo") y si es el mas barato.
  import { cityOf } from "../lib/places";
  import { day, duration, money, stops } from "../lib/format";
  import { siteName } from "../lib/search";
  import type { Trip } from "../lib/types";

  let { trip, best = false, onopen }: { trip: Trip; best?: boolean; onopen: () => void } = $props();

  const f = $derived(trip.flight);
  const src = $derived((f ?? trip.stay)?.source ?? "demo");
  // Verde si es lo que vende el sitio ahora; gris si es una tarifa vista hace poco (calendario).
  const tag = $derived(trip.estimate ? ["Estimado", "warn"] : src === "demo" ? ["Ejemplo", ""] : [siteName(src), f && !f.live ? "" : "ok"]);
  const dates = $derived(
    [day(trip.depart) + (trip.ret ? ` → ${day(trip.ret)}` : ""), trip.nights != null ? `${trip.nights} ${trip.nights === 1 ? "noche" : "noches"}` : ""].filter(Boolean).join(" · "),
  );
  const flightLine = $derived(
    f
      ? [f.airlineName, stops(f.stops) + (f.returnStops != null && f.returnStops !== f.stops ? ` / ${stops(f.returnStops)}` : ""), f.minutes ? duration(f.minutes) : ""].filter(Boolean).join(" · ")
      : "",
  );
</script>

<button class="card trip" class:best onclick={onopen}>
  <span class="main">
    <span class="route">
      {#if f}{cityOf(f.origin)} → {cityOf(f.destination)}{:else if trip.stay}{trip.stay.name}{/if}
    </span>
    <span class="sub">{dates}</span>
    {#if f}<span class="sub">{flightLine}</span>{/if}
    {#if trip.stay}
      <span class="sub">{f ? `${trip.stay.name} ` : ""}<span class="stars">{"★".repeat(trip.stay.stars)}</span>{trip.stay.board ? ` · ${trip.stay.board}` : ""}</span>
    {/if}
    <span class="tags">
      {#if best}<span class="pill best">El más barato</span>{/if}
      <span class="pill {tag[1]}">{tag[0]}</span>
    </span>
  </span>
  <span class="price">
    <span class="total num">{money(trip.total, trip.currency)}</span>
    {#if trip.flightPrice != null && trip.stayPrice != null}
      <span class="split num">vuelo {Math.round(trip.flightPrice).toLocaleString("es-AR")}</span>
      <span class="split num">hotel {Math.round(trip.stayPrice).toLocaleString("es-AR")}</span>
    {/if}
  </span>
</button>

<style>
  .trip {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    width: 100%;
    padding: 12px 14px;
    text-align: left;
  }
  .trip:active {
    background: var(--hover);
  }
  .trip.best {
    border-color: color-mix(in srgb, var(--cheap) 55%, transparent);
  }
  .main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .route {
    font-weight: 700;
    color: var(--text);
  }
  .route,
  .sub {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub {
    font-size: 12px;
    color: var(--text-2);
  }
  .stars {
    color: var(--syn-num);
  }
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 6px;
  }
  .price {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 2px;
    flex: none;
  }
  .total {
    font-size: 15px;
    font-weight: 700;
    white-space: nowrap;
  }
  .best .total {
    color: var(--cheap);
  }
  .split {
    font-size: 11px;
    color: var(--text-3);
  }
</style>
