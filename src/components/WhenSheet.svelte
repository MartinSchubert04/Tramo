<script lang="ts">
  // Cuando: fechas exactas, un rango (salida mas temprana y vuelta mas tarde) o "los proximos N
  // meses" (hasta dos años; lo que todavia no se vende sale como estimacion). Con vuelta, las
  // noches minimas y maximas para los rangos.
  import Sheet from "./Sheet.svelte";
  import Stepper from "./Stepper.svelte";
  import { addDays, today } from "../lib/dates";
  import { nav } from "../lib/nav.svelte";
  import { hasReturn } from "../lib/query";
  import type { Query } from "../lib/types";

  let { query = $bindable(), onclose }: { query: Query; onclose: () => void } = $props();

  const min = addDays(today(), 1);
  const HORIZONS = [1, 3, 6, 12, 18, 24];
  const MODES = [
    ["flexible", "Flexibles"],
    ["range", "Entre fechas"],
    ["exact", "Exactas"],
  ] as const;
</script>

<Sheet title="Cuándo" {onclose}>
  <div class="chips mode">
    {#each MODES as [id, label] (id)}
      <button class="chip" class:on={query.when === id} onclick={() => (query.when = id)}>{label}</button>
    {/each}
  </div>

  {#if query.when === "exact"}
    <label class="field"><span>{query.kind === "stay" ? "entrada" : "ida"}</span><input class="input" type="date" {min} bind:value={query.depart} /></label>
    {#if hasReturn(query)}
      <label class="field"><span>{query.kind === "stay" ? "salida" : "vuelta"}</span><input class="input" type="date" min={query.depart} bind:value={query.ret} /></label>
    {/if}
  {:else if query.when === "range"}
    <p class="dim hint">Cualquier viaje que salga desde la primera fecha{hasReturn(query) ? " y vuelva antes de la segunda" : " y antes de la segunda"}.</p>
    <label class="field"><span>salir desde</span><input class="input" type="date" {min} bind:value={query.from} /></label>
    <label class="field"><span>{hasReturn(query) ? "volver antes del" : "salir hasta"}</span><input class="input" type="date" min={query.from} bind:value={query.to} /></label>
  {:else}
    <p class="dim hint">Busca todos los días desde mañana. Las aerolíneas venden con unos 11 meses de anticipación: los meses posteriores muestran una estimación hasta que salgan a la venta.</p>
    <div class="field">
      <span>los próximos</span>
      <div class="chips">
        {#each HORIZONS as h (h)}
          <button class="chip" class:on={query.horizon === h} onclick={() => (query.horizon = h)}>{h} {h === 1 ? "mes" : "meses"}</button>
        {/each}
      </div>
    </div>
  {/if}

  {#if query.when !== "exact" && hasReturn(query)}
    <div class="field">
      <span>noches</span>
      <div class="row nights">
        <span class="dim">de</span>
        <Stepper bind:value={query.nightsMin} min={1} max={60} label="noches mínimas" />
        <span class="dim">a</span>
        <Stepper bind:value={query.nightsMax} min={query.nightsMin} max={90} label="noches máximas" />
      </div>
    </div>
  {/if}

  {#snippet footer()}
    <button class="btn primary" onclick={() => nav.back()}>Listo</button>
  {/snippet}
</Sheet>

<style>
  .mode {
    margin-bottom: 16px;
  }
  .hint {
    margin: 0 0 14px;
    font-size: 12.5px;
  }
  .nights {
    flex-wrap: wrap;
  }
</style>
