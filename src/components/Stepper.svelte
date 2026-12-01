<script lang="ts">
  // Numero con - y + (viajeros, noches, habitaciones): mas comodo que un teclado en el celular.
  import { Minus, Plus } from "@lucide/svelte";

  let { value = $bindable(), min = 0, max = 99, label }: { value: number; min?: number; max?: number; label: string } = $props();
</script>

<div class="stepper" role="group" aria-label={label}>
  <button aria-label="Less {label}" disabled={value <= min} onclick={() => (value = Math.max(min, value - 1))}><Minus size={16} /></button>
  <output class="n">{value}</output>
  <button aria-label="More {label}" disabled={value >= max} onclick={() => (value = Math.min(max, value + 1))}><Plus size={16} /></button>
</div>
