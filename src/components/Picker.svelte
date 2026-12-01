<script lang="ts">
  // Selector de aeropuerto, ciudad o pais: se escribe arriba y abajo aparecen las coincidencias.
  // Un pais ("españa", "inglaterra", "uk") lista sus aeropuertos con un encabezado. Sin escribir
  // muestra "Cualquier lado" (si se permite) y los lugares usados hace poco.
  import { onMount } from "svelte";
  import { Globe, MapPin, Building2, Search } from "@lucide/svelte";
  import Sheet from "./Sheet.svelte";
  import { airportsIn, countryName, matchCountries, place, searchPlaces } from "../lib/places";
  import type { Place } from "../lib/types";

  let {
    title,
    recent = [],
    anywhere = false,
    onpick,
    onclose,
  }: {
    title: string;
    recent?: string[];
    anywhere?: boolean;
    onpick: (code: string) => void;
    onclose: () => void;
  } = $props();

  let text = $state("");
  let input: HTMLInputElement;
  const results = $derived(text.trim() ? searchPlaces(text) : recent.map((c) => place(c)).filter((p): p is Place => !!p));
  const countries = $derived(text.trim() ? matchCountries(text) : []);

  onMount(() => setTimeout(() => input?.focus(), 250));
</script>

<Sheet {title} {onclose} full>
  <label class="prompt">
    <Search size={18} class="dim" />
    <input bind:this={input} bind:value={text} placeholder="Ciudad, país o aeropuerto" autocomplete="off" spellcheck="false" />
  </label>
  {#each countries as c (c)}
    <div class="country">{countryName(c)} · {airportsIn(c).length} aeropuertos</div>
  {/each}

  <div class="buf">
    {#if anywhere && !text.trim()}
      <button class="line" onclick={() => onpick("")}>
        <span class="ln"><Globe size={14} /></span>
        <span class="body"><span class="val">Cualquier lado</span><span class="sub">Los destinos más baratos a los que podés volar</span></span>
        <span></span>
      </button>
    {/if}
    {#if !text.trim() && results.length}
      <div class="section-in dim">recientes</div>
    {/if}
    {#each results as p, i (p.code)}
      <button class="line" class:cur={i === 0 && !!text.trim()} onclick={() => onpick(p.code)}>
        <span class="ln">{#if p.members}<Building2 size={14} />{:else}<MapPin size={14} />{/if}</span>
        <span class="body">
          <span class="val">{p.city.replace(/ \(.*\)$/, "")} <span class="code">{p.code}</span></span>
          <span class="sub">{p.members ? "Todos los aeropuertos" : p.name} · {countryName(p.country)}</span>
        </span>
        <span></span>
      </button>
    {/each}
    {#if text.trim() && !results.length}
      <div class="empty">Ninguna ciudad, país o aeropuerto coincide con "{text}"</div>
    {/if}
  </div>
</Sheet>

<style>
  .prompt {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 12px;
    margin-bottom: 12px;
    border: 1px solid var(--line-strong);
    border-radius: 12px;
    background: var(--bg);
  }
  .prompt input {
    flex: 1;
    min-width: 0;
    height: 46px;
    border: 0;
    background: none;
    outline: none;
  }
  .code {
    color: var(--text-3);
    font-size: 12px;
  }
  .val {
    font-weight: 700;
  }
  .country {
    margin: -4px 2px 10px;
    font-size: 12.5px;
    color: var(--accent);
  }
  .val,
  .sub {
    display: block;
  }
  .section-in {
    padding: 6px 12px;
    font-size: 11.5px;
    border-bottom: 1px solid var(--line);
  }
</style>
