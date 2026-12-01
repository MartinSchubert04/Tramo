<script lang="ts">
  // Quienes viajan: adultos, menores con su edad (las aerolineas y los hoteles cotizan por edad) y
  // habitaciones si hay estadia.
  import { X } from "@lucide/svelte";
  import Sheet from "./Sheet.svelte";
  import Stepper from "./Stepper.svelte";
  import { nav } from "../lib/nav.svelte";
  import { needsStay } from "../lib/query";
  import type { Query } from "../lib/types";

  let { query = $bindable(), onclose }: { query: Query; onclose: () => void } = $props();
</script>

<Sheet title="Travellers" {onclose}>
  <div class="row line-ish">
    <span class="grow k">adults</span>
    <Stepper bind:value={query.adults} min={1} max={9} label="adults" />
  </div>

  {#each query.children as _, i (i)}
    <div class="row line-ish">
      <span class="grow k">child {i + 1} <span class="dim">age</span></span>
      <Stepper bind:value={query.children[i]} min={0} max={17} label="age of child {i + 1}" />
      <button class="icon-btn" aria-label="Remove child {i + 1}" onclick={() => (query.children = query.children.filter((_, j) => j !== i))}><X size={16} /></button>
    </div>
  {/each}
  {#if query.children.length < 6}
    <button class="btn ghost" onclick={() => (query.children = [...query.children, 8])}>+ Add a child</button>
  {/if}

  {#if needsStay(query)}
    <div class="row line-ish">
      <span class="grow k">rooms</span>
      <Stepper bind:value={query.rooms} min={1} max={query.adults} label="rooms" />
    </div>
  {/if}

  {#snippet footer()}
    <button class="btn primary" onclick={() => nav.back()}>Done</button>
  {/snippet}
</Sheet>

<style>
  .line-ish {
    min-height: 52px;
    border-bottom: 1px solid var(--line);
  }
</style>
