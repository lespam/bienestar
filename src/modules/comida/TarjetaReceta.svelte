<script lang="ts">
  import { db, type Receta } from '../../core/db';
  import { nav } from '../../core/nav.svelte';
  import { prefs } from '../ajustes';
  import Plato from './Plato.svelte';
  import { lineaIng } from './calculos';

  // Una receta como tarjeta del feed «Para ti»: foto, nombre y, al tocar, ingredientes y pasos en la misma tarjeta.
  let { id }: { id: string } = $props();
  let r = $state<Receta | null>(null);
  let abierta = $state(false);
  $effect(() => { db.recetas.get(id).then((x) => { r = x ?? null; }); });
  const meta = $derived(r ? r.cat + ' · ' + (r.t || r.y + ' porciones') + (!prefs.ocultarComida && r.k != null ? ' · aprox. ' + Math.round(r.k) + ' kcal por porción' : '') : '');
</script>

{#if r}
  <article class="pt-card pt-receta" aria-label={'Receta: ' + r.n}>
    <div class="pt-foto"><Plato receta={r} alt="" /></div>
    <div class="pt-cuerpo">
      <span class="pt-tag t-receta">Receta · {r.cat}</span>
      <h3>{r.n}</h3>
      <p class="pt-meta">{meta}</p>
      <button class="pt-mas" aria-expanded={abierta} onclick={() => (abierta = !abierta)}>{abierta ? 'Ocultar receta' : 'Ver receta completa'}</button>
      {#if abierta}
        <div class="pt-det">
          <h4>Ingredientes</h4>
          {#if r.ing.length}<ul>{#each r.ing as it, i (i)}<li>{lineaIng(it)}</li>{/each}</ul>{:else}<p>Sin ingredientes.</p>{/if}
          <h4>Pasos</h4>
          {#if r.steps.length}<ol>{#each r.steps as x, i (i)}<li>{x}</li>{/each}</ol>{:else}<p>Sin pasos.</p>{/if}
          <button class="link-btn" onclick={() => nav.abrir('receta', { id: r!.id })}>Abrir en el Recetario</button>
        </div>
      {/if}
    </div>
  </article>
{/if}
