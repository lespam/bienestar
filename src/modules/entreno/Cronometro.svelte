<script lang="ts">
  import { onMount } from 'svelte';

  // El cronómetro de los ejercicios por tiempo (plancha y parecidos), dentro de la tarjeta del ejercicio.
  // Al parar, el tiempo pasa a la casilla de segundos de la serie que toca; la puedes corregir a mano.
  // La cuenta usa la hora del reloj: si sales un momento a otra app, el tiempo sigue bien.
  let { nombre, alParar }: { nombre: string; alParar: (segundos: number) => void } = $props();

  let inicio = $state<number | null>(null);
  let ahora = $state(Date.now());
  const ms = $derived(inicio == null ? 0 : Math.max(0, ahora - inicio));
  const corre = $derived(inicio != null);

  onMount(() => {
    const t = setInterval(() => { ahora = Date.now(); }, 100);
    return () => clearInterval(t);
  });

  const formato = (t: number) => { const s = Math.floor(t / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + '.' + Math.floor((t % 1000) / 100); };
  function iniciar() { ahora = Date.now(); inicio = ahora; }
  function parar() {
    const total = inicio == null ? 0 : Date.now() - inicio;
    inicio = null;
    const seg = Math.round(total / 1000);
    if (seg > 0) alParar(seg);
  }
</script>

<div class="crono-ej" role="group" aria-label={'Cronómetro de ' + nombre}>
  <b class="crono-t" role="timer" aria-live="off">{formato(ms)}</b>
  {#if corre}
    <button class="start" onclick={parar}>Parar y anotar</button>
  {:else}
    <button class="start" onclick={iniciar}>Iniciar</button>
  {/if}
</div>
