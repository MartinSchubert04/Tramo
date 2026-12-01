<script lang="ts">
  // Avisos abajo, encima de la statusline, como nvim-notify. Se borran deslizandolos al costado.
  import { flip } from "svelte/animate";
  import { fly } from "svelte/transition";
  import { Check, Info, LoaderCircle, TriangleAlert } from "@lucide/svelte";
  import { dismiss, toasts } from "../lib/ui.svelte";

  let drag = $state<{ id: number; x0: number; dx: number } | null>(null);
  function down(e: PointerEvent, id: number) {
    drag = { id, x0: e.clientX, dx: 0 };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }
  function up() {
    if (drag && Math.abs(drag.dx) > 70) dismiss(drag.id);
    drag = null;
  }
</script>

<div class="toasts" aria-live="polite">
  {#each toasts as t (t.id)}
    <div
      class="toast {t.kind}"
      role="status"
      style={drag?.id === t.id ? `transform: translateX(${drag.dx}px)` : ""}
      onpointerdown={(e) => down(e, t.id)}
      onpointermove={(e) => drag && (drag.dx = e.clientX - drag.x0)}
      onpointerup={up}
      onpointercancel={() => (drag = null)}
      animate:flip={{ duration: 180 }}
      transition:fly={{ y: 12, duration: 200 }}
    >
      {#if t.busy}<LoaderCircle size={15} class="spin" />{:else if t.kind === "ok"}<Check size={15} class="ok" />{:else if t.kind === "bad"}<TriangleAlert
          size={15}
          class="bad"
        />{:else}<Info size={15} class="k" />{/if}
      <span>{t.text}</span>
    </div>
  {/each}
</div>

<style>
  .toast {
    touch-action: pan-y;
    user-select: none;
  }
</style>
