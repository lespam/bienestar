<script lang="ts">
  import { untrack } from 'svelte';
  import Hoja from '../../core/Hoja.svelte';
  import Icono from '../../core/Icono.svelte';
  import { avisos } from '../../core/aviso.svelte';
  import { iso } from '../../core/fechas';
  import { entregarIcs } from '../../core/ics';
  import { nav } from '../../core/nav.svelte';
  import { intencionDeLaSemana, lunesDeLaSemana } from '../mente';
  import { diasParaCalendario, eventosDeSemana, fechasHastaElDomingo, hayViajeAlGym, horaValida, minutosValidos, semanaPorDefecto, tituloDelDia, type DiaCalendario } from './calendario';
  import type { Contexto } from './contexto';
  import { guardarAjuste, leerDia } from './datos';
  import { fechaCorta3, horaCorta } from './semana';

  // «Pasar mi semana al calendario»: un toque genera el archivo con un evento por día de rutina y lo compartes con tu calendario.
  // Es opcional, no avisa y no pasa nada si un día no se cumple. La app nunca escribe sola en tu calendario.
  let { c, hoy }: { c: Contexto; hoy: Date } = $props();

  let hora = $state(untrack(() => c.aj.calendario.hora));
  let minutos = $state<number>(untrack(() => c.aj.calendario.minutos));
  let k = $state<0 | 1>(untrack(() => semanaPorDefecto(hoy)));
  let vista = $state<{ dias: DiaCalendario[]; intencion: string; lunes: string } | null>(null);
  let ocupada = $state(false);

  const ultima = $derived(c.aj.calendario.ultima);

  /** Los días y la intención de la semana elegida, calculados con lo de ahora. */
  async function armar(semana: 0 | 1) {
    const lunes = lunesDeLaSemana(semana, hoy);
    const hoyIso = iso(hoy);
    const fechas = fechasHastaElDomingo(hoy, lunes);
    const lugares = new Map((await Promise.all(fechas.map(async (f) => [f, await leerDia(f)] as const))));
    const elegida = c.aj.elegida?.fecha === hoyIso;
    const hoyElegido = c.aj.cardioHoy?.fecha === hoyIso ? (c.aj.cardioHoy.si ? 'cardio' : 'rutina') : elegida ? 'rutina' : null;
    const dias = diasParaCalendario(
      { hoy, lunes, p: c.p, letraHoy: c.letra, cuando: c.aj.cuando, sesiones: c.todas.map((x) => x.sesion), hoyElegido },
      (f, letra) => hayViajeAlGym(c.p, letra, c.aj.modo, lugares.get(f))
    );
    return { dias, lunes, intencion: await intencionDeLaSemana(lunes) };
  }

  let pedido = 0;
  $effect(() => {
    const semana = k, n = ++pedido;
    armar(semana).then((v) => { if (n === pedido) vista = v; });
  });

  async function guardarTiempo() {
    hora = horaValida(hora);
    minutos = minutosValidos(minutos);
    const nuevo = { ...c.aj.calendario, hora, minutos };
    await guardarAjuste('calendario', nuevo);
    c.aj.calendario = nuevo;
  }

  async function pasar(semana: 0 | 1 = k) {
    if (ocupada) return;
    ocupada = true;
    try {
      const v = await armar(semana);
      if (!v.dias.length) { avisos.mostrar('No hay días de rutina planeados en esa semana. Puedes cambiarlos en «Cuándo y dónde».'); return; }
      const r = await entregarIcs('mi-semana-' + v.lunes, eventosDeSemana(v.dias, { hora, minutos, intencion: v.intencion }));
      if (r === 'cancelado') return;
      const nuevo = { hora, minutos, ultima: { lunes: v.lunes, fecha: iso(hoy) } };
      await guardarAjuste('calendario', nuevo);
      c.aj.calendario = nuevo;
      avisos.mostrar(r === 'descargado' ? 'Descargué tu semana. Ábrela para ponerla en tu calendario.' : 'Listo. Elige tu calendario para guardarla.');
      if (nav.hojaAbierta('cal-semana')) nav.cerrar();
    } finally { ocupada = false; }
  }

  const nombreDeSemana = (s: 0 | 1) => (s === 0 ? 'Esta semana' : 'La próxima semana');
</script>

<div class="cal-semana">
  <button class="ghost" disabled={ocupada} onclick={() => pasar()}><Icono nombre="calendario" /> Pasar mi semana al calendario</button>
  <p class="cal-linea">
    {#if vista && !vista.dias.length}Sin días de rutina en {nombreDeSemana(k).toLowerCase()}.
    {:else}{nombreDeSemana(k)} · eventos a las {horaCorta(hora)}, {minutos} min.{/if}
    {#if ultima} Ya la pasaste el {fechaCorta3(ultima.fecha)}; si algo cambia, pásala otra vez y se actualiza.{/if}
    <button class="link-btn" onclick={() => nav.abrirHoja('cal-semana')}>Hora, duración y semana</button>
  </p>
</div>

{#if nav.hojaAbierta('cal-semana')}
  <Hoja titulo="Mi semana al calendario">
    <p class="seg-help">Genera un evento por día de rutina. Es opcional: tú decides si la pasas y no te avisa nada.</p>
    <div class="seg dos" role="radiogroup" aria-label="Qué semana">
      {#each [0, 1] as s (s)}<button role="radio" aria-checked={k === s} class:on={k === s} onclick={() => (k = s as 0 | 1)}>{nombreDeSemana(s as 0 | 1)}</button>{/each}
    </div>
    <div class="man">
      <label for="cal-hora">Hora</label><input id="cal-hora" type="time" bind:value={hora} onchange={guardarTiempo} />
      <label for="cal-min">Duración (minutos)</label><input id="cal-min" type="number" inputmode="numeric" min="10" max="240" step="5" bind:value={minutos} onchange={guardarTiempo} />
    </div>
    <span class="sh-lbl">Eventos</span>
    {#if !vista}<p class="seg-help">Un momento…</p>
    {:else if !vista.dias.length}<p class="seg-help">No hay días de rutina planeados desde hoy en esa semana. Puedes cambiarlos en «Cuándo y dónde».</p>
    {:else}
      <ul class="cal-lista">{#each vista.dias as d (d.fecha)}<li><b>{fechaCorta3(d.fecha)}</b> {tituloDelDia(d)}</li>{/each}</ul>
      {#if vista.intencion}<p class="seg-help">Nota de cada evento: «Intención de la semana: {vista.intencion}»</p>{/if}
    {/if}
    <p class="tool-note left">La app no escribe en tu calendario: te da el archivo y tú lo guardas. Si lo pasas otra vez, los mismos días se actualizan en lugar de repetirse.</p>
    <button class="start" disabled={ocupada || !vista?.dias.length} onclick={() => pasar()}>Pasar al calendario</button>
  </Hoja>
{/if}
