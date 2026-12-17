<script lang="ts">
  import { onDestroy } from 'svelte';
  import { nav } from '../../core/nav.svelte';
  import { avisos } from '../../core/aviso.svelte';
  import { guardarAntojo, leerAntojo } from './antojo';

  // Un momento de calma: tu frase y lo que tú escribiste que te ayuda. Sin conteos, sin avisos y sin nada que registrar.
  let frase = $state('');
  let ayuda = $state<string[]>([]);
  let nueva = $state('');
  let listo = $state(false);
  leerAntojo().then((a) => { frase = a.frase; ayuda = a.ayuda; listo = true; });

  // Pausa opcional: un contador tranquilo, sin sonido ni avisos. Al terminar solo se queda una frase amable.
  let fin = $state(0);
  let resta = $state(0);
  let termino = $state(false);
  let reloj: ReturnType<typeof setInterval> | undefined;
  function pausa(min: number) {
    termino = false;
    fin = Date.now() + min * 60000;
    resta = min * 60;
    clearInterval(reloj);
    reloj = setInterval(() => {
      resta = Math.max(0, Math.round((fin - Date.now()) / 1000));
      if (!resta) { clearInterval(reloj); fin = 0; termino = true; }
    }, 500);
  }
  function parar() { clearInterval(reloj); fin = 0; }
  onDestroy(() => clearInterval(reloj));
  const mmss = (n: number) => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');

  async function agregar() {
    const t = nueva.trim();
    if (!t) return;
    ayuda = [...ayuda, t];
    nueva = '';
    await guardarAntojo({ frase, ayuda });
  }
  async function quitar(i: number) {
    const antes = ayuda;
    ayuda = ayuda.filter((_, j) => j !== i);
    await guardarAntojo({ frase, ayuda });
    avisos.deshacer('Listo, lo quité', async () => { ayuda = antes; await guardarAntojo({ frase, ayuda }); });
  }
</script>

<header class="cur-head">
  <button class="back" aria-label="Volver" onclick={() => nav.cerrar()}>‹ Volver</button>
</header>
<div class="screen">
  <h2 tabindex="-1">Un momento de calma</h2>
  {#if listo}
    <p class="im-quote">“{frase}”</p>
    <section aria-labelledby="an-pa">
      <h3 id="an-pa">Una pausa</h3>
      {#if fin}
        <p class="im-quote" role="timer" aria-label="Tiempo de pausa">{mmss(resta)}</p>
        <button class="ghost" onclick={parar}>Parar</button>
      {:else}
        {#if termino}<p class="im-sub" role="status">Pasó tu pausa. Lo que decidas está bien.</p>{/if}
        <div class="an-pausas">
          <button class="ghost" onclick={() => pausa(5)}>5 minutos</button>
          <button class="ghost" onclick={() => pausa(10)}>10 minutos</button>
        </div>
      {/if}
    </section>
    <section aria-labelledby="an-ay">
      <h3 id="an-ay">Lo que me ayuda</h3>
      {#if ayuda.length}
        <ul class="an-lista">
          {#each ayuda as t, i (i)}
            <li><span>{t}</span><button class="link-btn" aria-label={'Quitar: ' + t} onclick={() => quitar(i)}>Quitar</button></li>
          {/each}
        </ul>
      {:else}
        <p class="im-sub">Aquí escribes lo que a ti te ayuda. Todavía está vacío, y está bien.</p>
      {/if}
      <form onsubmit={(e) => { e.preventDefault(); agregar(); }}>
        <label for="an-nueva">Algo que me ayuda</label>
        <input id="an-nueva" type="text" bind:value={nueva} autocomplete="off" />
        <button class="ghost" type="submit" disabled={!nueva.trim()}>Agregar</button>
      </form>
    </section>
    <button class="start" onclick={() => nav.cerrar()}>Volver</button>
  {/if}
</div>

<style>
  .an-lista { list-style: none; padding: 0; margin: 0 0 12px; display: grid; gap: 8px; }
  input { width: 100%; min-height: 48px; border-radius: 12px; border: 1px solid var(--line); background: var(--panel); color: var(--fg); font: inherit; font-size: 15px; padding: 10px 12px; box-sizing: border-box; margin: 6px 0 10px; }
  .an-pausas { display: flex; gap: 8px; }
  .an-lista li { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
</style>
