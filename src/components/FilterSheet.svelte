<script lang="ts">
  // Filtros y orden. Se aplican al momento sobre lo ya encontrado (no se vuelve a buscar). Las
  // aerolineas que se pueden excluir son las que aparecen en los resultados.
  import Sheet from "./Sheet.svelte";
  import { DAY_PARTS, emptyFilters } from "../lib/filters";
  import { nav } from "../lib/nav.svelte";
  import type { Filters, TripKind } from "../lib/types";

  let {
    filters = $bindable(),
    kind,
    airlines,
    currency,
    onclose,
  }: { filters: Filters; kind: TripKind; airlines: { code: string; name: string; count: number }[]; currency: string; onclose: () => void } = $props();

  const WEEK = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);
  const numOrNull = (v: string) => (v.trim() === "" || Number.isNaN(Number(v)) ? null : Math.max(0, Number(v)));
</script>

<Sheet title="Filtros" {onclose}>
  <div class="field">
    <span>ordenar por</span>
    <div class="chips">
      {#each [["total", "Más barato"], ["duration", "Más corto"], ["date", "Más pronto"]] as [id, label] (id)}
        <button class="chip" class:on={filters.sort === id} onclick={() => (filters.sort = id as Filters["sort"])}>{label}</button>
      {/each}
    </div>
  </div>

  <label class="field">
    <span>total máximo ({currency})</span>
    <input class="input num" inputmode="numeric" placeholder="sin límite" value={filters.maxPrice ?? ""} oninput={(e) => (filters.maxPrice = numOrNull(e.currentTarget.value))} />
  </label>

  {#if kind !== "stay"}
    <div class="field">
      <span>escalas</span>
      <div class="chips">
        {#each [[null, "Cualquiera"], [0, "Directo"], [1, "Hasta 1"], [2, "Hasta 2"]] as [v, label] (label)}
          <button class="chip" class:on={filters.maxStops === v} onclick={() => (filters.maxStops = v as number | null)}>{label}</button>
        {/each}
      </div>
    </div>

    <label class="field">
      <span>horas de vuelo máximas por tramo</span>
      <input class="input num" inputmode="numeric" placeholder="sin límite" value={filters.maxHours ?? ""} oninput={(e) => (filters.maxHours = numOrNull(e.currentTarget.value))} />
    </label>

    <div class="field">
      <span>sale a la</span>
      <div class="chips">
        {#each DAY_PARTS as p (p.id)}
          <button class="chip" class:on={filters.dayParts.includes(p.id)} onclick={() => (filters.dayParts = toggle(filters.dayParts, p.id))}>{p.label}</button>
        {/each}
      </div>
    </div>
  {/if}

  <div class="field">
    <span>día de {kind === "stay" ? "entrada" : "salida"}</span>
    <div class="chips">
      {#each WEEK as d, i (d)}
        <button class="chip" class:on={filters.weekdays.includes(i)} onclick={() => (filters.weekdays = toggle(filters.weekdays, i))}>{d}</button>
      {/each}
    </div>
  </div>

  {#if kind !== "stay" && airlines.length}
    <div class="field">
      <span>ocultar aerolíneas</span>
      <div class="chips">
        {#each airlines as a (a.code)}
          <button class="chip" class:on={filters.airlinesOut.includes(a.code)} onclick={() => (filters.airlinesOut = toggle(filters.airlinesOut, a.code))}>{a.name} <span class="dim">{a.count}</span></button>
        {/each}
      </div>
    </div>
  {/if}

  {#if kind !== "flight"}
    <div class="field">
      <span>estrellas del hotel, como mínimo</span>
      <div class="chips">
        {#each [0, 2, 3, 4, 5] as s (s)}
          <button class="chip" class:on={filters.minStars === s} onclick={() => (filters.minStars = s)}>{s ? `${s}★` : "Cualquiera"}</button>
        {/each}
      </div>
    </div>
    <div class="field">
      <span>puntaje de huéspedes, como mínimo</span>
      <div class="chips">
        {#each [0, 7, 8, 9] as r (r)}
          <button class="chip" class:on={filters.minRating === r} onclick={() => (filters.minRating = r)}>{r ? `${r}+` : "Cualquiera"}</button>
        {/each}
      </div>
    </div>
    <div class="field">
      <span>cancelación</span>
      <div class="chips">
        <button class="chip" class:on={filters.refundable} onclick={() => (filters.refundable = !filters.refundable)}>Solo con cancelación gratis</button>
      </div>
    </div>
  {/if}

  {#snippet footer()}
    <button class="btn" onclick={() => (filters = { ...emptyFilters(), sort: filters.sort })}>Limpiar</button>
    <button class="btn primary" onclick={() => nav.back()}>Listo</button>
  {/snippet}
</Sheet>
