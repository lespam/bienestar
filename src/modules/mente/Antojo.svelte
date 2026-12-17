<script lang="ts">
  import { nav } from '../../core/nav.svelte';
  import { avisos } from '../../core/aviso.svelte';
  import { guardarAntojo, leerAntojo } from './antojo';

  // Un momento de calma: tu frase y lo que tú escribiste que te ayuda. Sin conteos, sin avisos y sin nada que registrar.
  let frase = $state('');
  let ayuda = $state<string[]>([]);
  let nueva = $state('');
  let listo = $state(false);
  leerAntojo().then((a) => { frase = a.frase; ayuda = a.ayuda; listo = true; });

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
  .an-lista li { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
</style>
