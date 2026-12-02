<script lang="ts">
  // La alerta de precio de una vigilada: el precio debajo del cual Tramo manda una notificacion.
  // Propone bajas de 5, 10 y 20 % sobre el ultimo precio. Al guardar pide permiso para notificar
  // (si no lo hay, la alerta queda igual y se ve en Vigiladas).
  import Sheet from "./Sheet.svelte";
  import { money } from "../lib/format";
  import { nav } from "../lib/nav.svelte";
  import { canNotify } from "../lib/native";
  import { title } from "../lib/query";
  import { app } from "../lib/store.svelte";
  import { toast } from "../lib/ui.svelte";
  import { lastPrice, setTarget } from "../lib/watch.svelte";
  import type { Watch } from "../lib/types";

  let { watch, onclose }: { watch: Watch; onclose: () => void } = $props();

  const last = $derived(lastPrice(watch));
  const currency = $derived(last?.currency ?? app.data.settings.currency);
  // El valor de arranque (la alerta que ya tenia, o 10 % menos que el ultimo precio); despues lo
  // cambia quien escribe.
  const start = () => (watch.target ? String(Math.round(watch.target.price)) : last ? String(Math.round(last.total * 0.9)) : "");
  let text = $state(start());
  const value = $derived(Number(text.replace(/\D/g, "")));

  async function save() {
    if (!value) return;
    setTarget(watch, { price: value, currency });
    nav.back();
    if (await canNotify(true)) toast(`Te avisamos si baja de ${money(value, currency)}`, "ok");
    else toast("Alerta guardada, pero sin permiso para notificar: activalo en los ajustes del celular", "info", 6000);
  }

  function clear() {
    setTarget(watch, null);
    nav.back();
    toast("Alerta quitada", "info");
  }
</script>

<Sheet title="Alerta de precio" {onclose}>
  <p class="muted lead">{title(watch.query)}</p>
  <label class="field">
    <span>Avisame si el más barato baja de</span>
    <span class="money">
      <span class="cur">{currency}</span>
      <input class="input num" inputmode="numeric" autocomplete="off" bind:value={text} placeholder="Precio" />
    </span>
  </label>
  {#if last}
    <p class="hint">Último precio: {money(last.total, last.currency)}</p>
    <div class="chips">
      {#each [5, 10, 20] as p (p)}
        <button class="chip" class:on={value === Math.round(last.total * (1 - p / 100))} onclick={() => (text = String(Math.round(last.total * (1 - p / 100))))}>−{p} %</button>
      {/each}
    </div>
  {/if}
  <p class="hint">Tramo revisa las vigiladas con alerta cada unas 3 horas mientras la app está abierta o en segundo plano, y cada vez que la abrís.</p>

  {#snippet footer()}
    {#if watch.target}<button class="btn danger" onclick={clear}>Quitar alerta</button>{/if}
    <button class="btn primary" disabled={!value} onclick={save}>Guardar</button>
  {/snippet}
</Sheet>

<style>
  .lead {
    margin: 0 0 14px;
    font-size: 13px;
  }
  .money {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .cur {
    color: var(--text-2);
    font-weight: 700;
  }
  .money .input {
    font-size: 18px;
    font-weight: 700;
  }
  .chips {
    margin-top: 10px;
  }
</style>
