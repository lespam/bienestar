<script lang="ts">
  import type { PerfilComida, Receta } from '../../core/db';
  import { filtros } from './estado.svelte';
  import { etiquetasDe } from './calculos';

  let { recetas, perfiles, foto = false, mostrando, total }: { recetas: Receta[]; perfiles: Record<'les' | 'jeff', Pick<PerfilComida, 'no'> & { niveles?: PerfilComida['niveles'] }>; foto?: boolean; mostrando?: number; total?: number } = $props();
  const etiquetas = $derived([...new Set(recetas.flatMap((r) => etiquetasDe(r)))].sort((a, b) => a.localeCompare(b, 'es')));
  const hayGuardadas = $derived(recetas.some((r) => r.vis === 'guardada'));
  // Cada filtro ya se ve en su propio control (lista, botón que se enciende o interruptor), así que no se repite
  // como etiqueta con ×: solo se cuenta cuántos hay encendidos para ofrecer «Quitar filtros».
  const activos = $derived([filtros.origen !== 'todo', filtros.uso !== 'todo', filtros.foto !== 'todo', filtros.sinLes, filtros.sinJeff, !!filtros.etq, !!filtros.hasta, !!filtros.guardadas].filter(Boolean));
  function quitarTodos() { filtros.origen = 'todo'; filtros.uso = 'todo'; filtros.foto = 'todo'; filtros.sinLes = false; filtros.sinJeff = false; filtros.guardadas = false; filtros.etq = ''; filtros.hasta = 0; }

  const fuentes = $derived([...new Set(recetas.map((r) => r.origen ?? 'Mías'))].sort((a, b) => a.localeCompare(b, 'es')));
  $effect(() => { if (filtros.origen !== 'todo' && fuentes.length && !fuentes.includes(filtros.origen)) filtros.origen = 'todo'; });
</script>

{#if fuentes.length > 1}
  <label class="rc-fuente"><span>Fuente</span>
    <select bind:value={filtros.origen}>
      <option value="todo">Todas las fuentes</option>
      {#each fuentes as f (f)}<option value={f}>{f}</option>{/each}
    </select>
  </label>
{/if}
<div class:rc-dos={foto}>
  <label class="rc-fuente"><span>Uso</span>
    <select bind:value={filtros.uso}>
      <option value="todo">Todas</option>
      <option value="usadas">Las que ya usas</option>
      <option value="nunca">Nunca usadas</option>
    </select>
  </label>
  <label class="rc-fuente"><span>Etiqueta</span>
    <select bind:value={filtros.etq}>
      <option value="">Todas</option>
      {#each etiquetas as e (e)}<option value={e}>{e}</option>{/each}
    </select>
  </label>
  <label class="rc-fuente"><span>Tiempo</span>
    <select bind:value={filtros.hasta}>
      <option value={0}>Cualquiera</option>
      <option value={10}>Hasta 10 min</option>
      <option value={20}>Hasta 20 min</option>
      <option value={30}>Hasta 30 min</option>
    </select>
  </label>
  {#if foto}
    <label class="rc-fuente"><span>Foto</span>
      <select bind:value={filtros.foto}>
        <option value="todo">Con y sin foto</option>
        <option value="con">Con foto</option>
        <option value="sin">Sin foto</option>
      </select>
    </label>
  {/if}
</div>
{#if perfiles.les.no.length || perfiles.jeff.no.length}
  <div class="m-chips" role="group" aria-label="Quitar lo que no les gusta">
    {#if perfiles.les.no.length}<button class:on={filtros.sinLes} aria-pressed={filtros.sinLes} onclick={() => (filtros.sinLes = !filtros.sinLes)}>Sin lo que no te gusta</button>{/if}
    {#if perfiles.jeff.no.length}<button class:on={filtros.sinJeff} aria-pressed={filtros.sinJeff} onclick={() => (filtros.sinJeff = !filtros.sinJeff)}>Sin lo que no le gusta a Jeff</button>{/if}
  </div>
{/if}
{#if hayGuardadas}
  <div class="rc-view">
    <span id="rc-gu-l">Ver también las guardadas</span>
    <button class="sw" role="switch" aria-checked={!!filtros.guardadas} aria-labelledby="rc-gu-l" onclick={() => (filtros.guardadas = !filtros.guardadas)}><i></i></button>
  </div>
{/if}
{#if mostrando != null && total != null}
  <p class="seg-help rc-cuenta" aria-live="polite">Mostrando {mostrando} de {total}{#if activos.length} · <button class="link-btn" onclick={quitarTodos}>Quitar filtros</button>{/if}</p>
{/if}
