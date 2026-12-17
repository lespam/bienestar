<script lang="ts">
  import type { Lugar } from './calculos';

  // «Hoy: Gym · Casa» para un ejercicio de máquina. En casa se usa el equivalente que elegiste del índice del libro.
  let { nombre, lugar, alCambiar }: { nombre: string; lugar: Lugar; alCambiar: (l: Lugar) => void } = $props();
</script>

<div class="lugar" role="radiogroup" aria-label={'Dónde haces hoy ' + nombre}>
  <span>Hoy:</span>
  <button role="radio" aria-checked={lugar === 'gym'} class:on={lugar === 'gym'} aria-label={nombre + ': hoy en el gym'} onclick={() => alCambiar('gym')}>Gym</button>
  <button role="radio" aria-checked={lugar === 'casa'} class:on={lugar === 'casa'} aria-label={nombre + ': hoy en casa'} onclick={() => alCambiar('casa')}>Casa</button>
</div>
