<script lang="ts">
  import Icono from '../../core/Icono.svelte';
  import Perezoso from '../../core/Perezoso.svelte';
  import type { Letra, Programa } from './programa';

  // Al principio de Rutina: la cinemática de tu sesión. El motor 3D solo se descarga cuando la abres.
  let { programa, letra }: { programa: Programa; letra: Letra } = $props();
  let abierta = $state(false);
  const cargar = () => import('./Cinematica.svelte');
</script>

{#if abierta}
  <Perezoso {cargar} datos={{ programa, letra }} />
{:else}
  <button class="video" onclick={() => (abierta = true)}>
    <!-- Imagen de relleno: una pesa y un arco suave, para que el recuadro no se vea vacío. -->
    <svg class="video-ph" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <circle cx="262" cy="34" r="70" fill="currentColor" opacity=".08" />
      <circle cx="40" cy="170" r="90" fill="currentColor" opacity=".07" />
      <path d="M0 150C70 118 130 168 200 140S290 112 320 128V180H0Z" fill="currentColor" opacity=".08" />
      <g fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" opacity=".32">
        <path d="M96 70v40M112 58v64M208 58v64M224 70v40M112 90h96M84 82v16M236 82v16" />
      </g>
    </svg>
    <span class="play"><Icono nombre="play" /></span>
    <span class="cap"><span>Vista previa de la sesión</span><span>Ver la cinemática</span></span>
  </button>
{/if}
