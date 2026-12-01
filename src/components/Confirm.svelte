<script lang="ts">
  // Confirmacion con el estilo de la app (una ventana flotante chica) en vez del confirm() del
  // navegador. Atras cancela.
  import { onMount } from "svelte";
  import { confirmState as c, fadeQuick, pop } from "../lib/ui.svelte";
  import { nav } from "../lib/nav.svelte";

  onMount(() => nav.layer(() => c.resolve?.(false)));
</script>

<div class="backdrop" role="presentation" onclick={() => c.resolve?.(false)} transition:fadeQuick></div>
<div class="center">
  <div class="dialog" role="alertdialog" aria-modal="true" transition:pop>
    <h3 class:bad={c.danger}>{c.title}</h3>
    {#if c.body}<p class="muted">{c.body}</p>{/if}
    <div class="row actions">
      <button class="btn" onclick={() => c.resolve?.(false)}>Cancelar</button>
      <button class="btn {c.danger ? 'danger' : 'primary'}" onclick={() => c.resolve?.(true)}>{c.confirm}</button>
    </div>
  </div>
</div>

<style>
  .center {
    position: fixed;
    inset: 0;
    z-index: 70;
    display: grid;
    place-items: center;
    pointer-events: none;
  }
  .dialog {
    pointer-events: auto;
    width: min(400px, calc(100vw - 32px));
    padding: 16px;
    background: var(--panel);
    border: 1px solid var(--line-strong);
    border-radius: var(--radius);
    box-shadow: var(--pop-shadow);
  }
  h3 {
    margin: 0 0 6px;
    font-size: 14px;
  }
  p {
    margin: 0;
    font-size: 13px;
  }
  .actions {
    justify-content: flex-end;
    margin-top: 16px;
  }
</style>
