<script lang="ts">
  import { nav } from '../../core/nav.svelte';
  import { prefs } from '../ajustes';
  import Medidas from './Medidas.svelte';
  import Fotos from './Fotos.svelte';
  import Periodo from './Periodo.svelte';

  type Parte = 'med' | 'fot' | 'per';
  const TODAS: [Parte, string][] = [['med', 'Medidas'], ['fot', 'Fotos'], ['per', 'Período']];
  const PESTAÑAS = $derived(TODAS.filter(([k]) => k !== 'per' || prefs.verPeriodo));
  let parte = $state<Parte>('med');
</script>

<header class="cur-head">
  <button class="back" aria-label="Volver" onclick={() => nav.cerrar()}>‹ Volver</button>
</header>
<div class="screen">
  <div class="tl-head">
    <h2 tabindex="-1">Cuerpo</h2>
    <div class="seg" role="tablist" aria-label="Sección">
      {#each PESTAÑAS as [k, t] (k)}<button class:on={parte === k} role="tab" aria-selected={parte === k} onclick={() => (parte = k)}>{t}</button>{/each}
    </div>
  </div>
  {#if parte === 'med'}<Medidas />{:else if parte === 'fot'}<Fotos />{:else}<Periodo />{/if}
</div>
