<script lang="ts">
  // Ventana flotante: sube desde abajo (o ocupa toda la pantalla con `full`), con el titulo en el
  // borde como las ventanas de Neovim. Atras del celular la cierra (lib/nav).
  import type { Snippet } from "svelte";
  import { onMount } from "svelte";
  import { X } from "@lucide/svelte";
  import { nav } from "../lib/nav.svelte";
  import { fadeQuick, sheetIn, sheetOut } from "../lib/ui.svelte";

  let {
    title,
    onclose,
    children,
    footer,
    full = false,
  }: {
    title: string;
    onclose: () => void;
    children: Snippet;
    footer?: Snippet;
    full?: boolean;
  } = $props();

  onMount(() => nav.layer(() => onclose()));
</script>

<div class="backdrop" role="presentation" onclick={() => nav.back()} transition:fadeQuick></div>
<div class="float" class:full role="dialog" aria-modal="true" aria-label={title} in:sheetIn out:sheetOut>
  <header>
    <h2>{title}</h2>
    <button class="icon-btn" aria-label="Cerrar" onclick={() => nav.back()}><X size={18} /></button>
  </header>
  <div class="content">{@render children()}</div>
  {#if footer}<footer>{@render footer()}</footer>{/if}
</div>
