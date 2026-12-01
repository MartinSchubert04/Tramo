<script lang="ts">
  // Calendario de precios: cada mes es una grilla de semanas y cada dia con precio se pinta por
  // tercios (barato, medio, caro) del rango encontrado. Tocar un dia filtra los resultados a esa
  // salida; tocarlo de nuevo lo suelta.
  import { monthEnd, weekday } from "../lib/dates";
  import { monthName } from "../lib/format";
  import type { DayPrice } from "../lib/types";

  let {
    days,
    months,
    selected = null,
    onpick,
  }: { days: DayPrice[]; months: string[]; selected?: string | null; onpick: (date: string | null) => void } = $props();

  const byDate = $derived(new Map(days.map((d) => [d.date, d.total])));
  const cuts = $derived.by(() => {
    const sorted = days.map((d) => d.total).sort((a, b) => a - b);
    return [sorted[Math.floor(sorted.length / 3)] ?? 0, sorted[Math.floor((sorted.length * 2) / 3)] ?? 0];
  });
  const cheapest = $derived(days.reduce((m, d) => Math.min(m, d.total), Infinity));

  const tier = (t: number) => (t <= cuts[0] ? "cheap" : t <= cuts[1] ? "mid" : "pricey");
  const compact = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)));

  function cells(m: string): (string | null)[] {
    const first = `${m}-01`;
    const pad = (weekday(first) + 6) % 7;
    const last = Number(monthEnd(m).slice(8));
    return [...Array(pad).fill(null), ...Array.from({ length: last }, (_, i) => `${m}-${String(i + 1).padStart(2, "0")}`)];
  }
</script>

<div class="legend dim">
  <span><i class="sw cheap"></i>barato</span>
  <span><i class="sw mid"></i>medio</span>
  <span><i class="sw pricey"></i>caro</span>
  <span class="grow"></span>
  <span>★ el más barato</span>
</div>

{#each months as m (m)}
  <section class="month">
    <h3><span class="kw">{monthName(m)}</span></h3>
    <div class="grid">
      {#each ["L", "M", "M", "J", "V", "S", "D"] as d, i (i)}<span class="wd dim">{d}</span>{/each}
      {#each cells(m) as date, i (i)}
        {#if !date}
          <span></span>
        {:else if byDate.has(date)}
          {@const t = byDate.get(date)!}
          <button class="day {tier(t)}" class:sel={selected === date} onclick={() => onpick(selected === date ? null : date)} aria-label="{date}: {Math.round(t)}">
            <span class="d">{Number(date.slice(8))}{t === cheapest ? "★" : ""}</span>
            <span class="p num">{compact(t)}</span>
          </button>
        {:else}
          <span class="day none"><span class="d">{Number(date.slice(8))}</span></span>
        {/if}
      {/each}
    </div>
  </section>
{/each}

<style>
  .legend {
    display: flex;
    gap: 12px;
    font-size: 11.5px;
    margin-bottom: 8px;
  }
  .legend .grow {
    flex: 1;
  }
  .sw {
    display: inline-block;
    width: 9px;
    height: 9px;
    margin-right: 5px;
    border-radius: 2px;
  }
  .month {
    margin-bottom: 16px;
  }
  h3 {
    margin: 0 0 6px;
    font-size: 13px;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(7, 1fr);
    gap: 3px;
  }
  .wd {
    text-align: center;
    font-size: 11px;
  }
  .day {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    border-radius: var(--radius-sm);
    border: 1px solid transparent;
    font-size: 11px;
    line-height: 1.2;
  }
  .day .d {
    color: var(--text-2);
  }
  .day .p {
    font-weight: 700;
    font-size: 11.5px;
  }
  .day.none {
    opacity: 0.35;
  }
  .cheap,
  .sw.cheap {
    background: color-mix(in srgb, var(--cheap) 18%, transparent);
    color: var(--cheap);
  }
  .sw.cheap {
    background: var(--cheap);
  }
  .mid {
    background: color-mix(in srgb, var(--mid) 14%, transparent);
    color: var(--mid);
  }
  .sw.mid {
    background: var(--mid);
  }
  .pricey {
    background: color-mix(in srgb, var(--pricey) 12%, transparent);
    color: var(--pricey);
  }
  .sw.pricey {
    background: var(--pricey);
  }
  .day.sel {
    border-color: var(--accent);
    box-shadow: inset 0 0 0 1px var(--accent);
  }
</style>
