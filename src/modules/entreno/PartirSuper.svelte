<script lang="ts">
  import { estaPartida, lugarDe, type DiaLugares, type Lugar, type Modo } from './calculos';
  import type { Grupo } from './programa';

  // Una superserie con un ejercicio de gym y otro de casa. Por defecto viajan juntos; aquí se pueden partir.
  let { grupo, modo, dia, alCambiar }: { grupo: Grupo; modo: Modo; dia: DiaLugares; alCambiar: (partir: boolean) => void } = $props();
  const nombres = (l: Lugar) => grupo.ejercicios.filter((e) => lugarDe(e, modo, dia) === l).map((e) => e.codigo || e.nombre).join(' y ');
  const partida = $derived(estaPartida(grupo, dia));
  const gym = $derived(nombres('gym'));
  const casa = $derived(nombres('casa'));
  const titulo = $derived((grupo.etiqueta ?? 'Superserie').split(' · ')[0]);
</script>

<div class="partir">
  <p class="seg-help">{titulo}: {partida ? `${casa} en casa y ${gym} en el gym, con series normales.` : `${gym} va al gym y ${casa} se queda en casa. Hoy viajan juntas al gym.`}</p>
  <button onclick={() => alCambiar(!partida)}>{partida ? 'Juntarla otra vez' : `Partir: ${casa} en casa, ${gym} en el gym`}</button>
</div>
