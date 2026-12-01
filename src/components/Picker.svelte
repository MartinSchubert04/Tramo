<script lang="ts">
  // Selector de aeropuerto o ciudad al estilo Telescope: un prompt arriba, la lista con el
  // contador (coincidencias / total) y los codigos resaltados. Sin escribir muestra "Anywhere"
  // (si se permite) y los lugares usados hace poco.
  import { onMount } from "svelte";
  import { Globe, MapPin, Building2 } from "@lucide/svelte";
  import Sheet from "./Sheet.svelte";
  import { COUNTRIES, PLACES, place, searchPlaces } from "../lib/places";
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

  onMount(() => setTimeout(() => input?.focus(), 250));
</script>

<Sheet {title} {onclose} full>
  <label class="prompt">
    <span class="kw">&gt;</span>
    <input bind:this={input} bind:value={text} placeholder="code, city, airport or country" autocomplete="off" spellcheck="false" />
    <span class="dim num">{text.trim() ? results.length : 0}/{PLACES.length}</span>
  </label>

  <div class="buf">
    {#if anywhere && !text.trim()}
      <button class="line" onclick={() => onpick("")}>
        <span class="ln"><Globe size={14} /></span>
        <span class="body"><span class="val">Anywhere</span><span class="sub">The cheapest places you can fly to</span></span>
        <span></span>
      </button>
    {/if}
    {#if !text.trim() && results.length}
      <div class="section-in dim">recent</div>
    {/if}
    {#each results as p, i (p.code)}
      <button class="line" class:cur={i === 0 && !!text.trim()} onclick={() => onpick(p.code)}>
        <span class="ln">{#if p.members}<Building2 size={14} />{:else}<MapPin size={14} />{/if}</span>
        <span class="body">
          <span class="val"><span class="code">{p.code}</span> {p.city}</span>
          <span class="sub">{p.members ? `${p.members.join(" · ")}` : p.name} · {COUNTRIES[p.country] ?? p.country}</span>
        </span>
        <span></span>
      </button>
    {/each}
    {#if text.trim() && !results.length}
      <div class="empty">No airport or city matches "{text}"</div>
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
    border: 1px solid var(--accent);
    border-radius: var(--radius);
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
    color: var(--syn-num);
    font-weight: 700;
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
