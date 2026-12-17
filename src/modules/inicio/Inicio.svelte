<script lang="ts">
  import Icono from '../../core/Icono.svelte';
  import { nav } from '../../core/nav.svelte';
  import { avisos } from '../../core/aviso.svelte';
  import { plataforma } from '../../core/plataforma.svelte';
  import { DIA_MS, fechaLarga, iso, saludo } from '../../core/fechas';
  import { prefs, guardar, tocaRespaldo, ahoraNoRespaldo, enlaceObsidian, hacerRespaldo, elegirContenido } from '../ajustes';
  import { resumenDeHoy, empezarHoy, terminarHoy } from '../entreno';
  import { mensajeDelDia, metasDelTablero, resumenDePlan } from '../mente';
  import { resumenDeHogar } from '../hogar';
  import { agregarFaltantes, corregirSiempre, quitarFaltantes, reponerSiempre, resumenComidaHoy, resumenHoyToca, silenciarCompra, type ResumenHoyToca } from '../comida';
  import { ParaTi } from '../parati';
  import { contarSugerencia } from '../../core/uso';
  import { entregarIcs } from '../../core/ics';
  import { AnfitrionIA, CuadroUnico } from '../ia';
  import type { Meta } from '../../core/db';
  import { onDestroy } from 'svelte';
  import { MOVIMIENTOS, hechoMovimiento, leerMovimiento, otraMovimiento, type MovimientoHoy } from './movimiento';

  // Inicio solo lee: Entreno, Mente y Ajustes por su puerta (plan, punto 1).
  const hoy = new Date();
  let rutina = $state<Awaited<ReturnType<typeof resumenDeHoy>>>(null);
  let listo = $state(false);
  let mensaje = $state<{ texto: string; mensaje?: string } | null>(null);
  let cargando = $state(false);
  let metas = $state<Meta[]>([]);
  let fotos = $state<Record<number, string>>({});
  let plan = $state<{ dia: number; texto: string; finDeSemana: boolean } | null>(null);
  let casaHecha = $state(0);
  let mov = $state<MovimientoHoy | null>(null);
  let toca = $state<ResumenHoyToca | null>(null);
  let comidaHoy = $state<{ registrados: number; k: number | null; siempre: boolean }>({ registrados: 0, k: null, siempre: false });
  // Solo para pruebas: `?hora=18` hace que Inicio actúe como si fueran las 6 de la tarde, y `?mas=1` abre «Más» de entrada.
  const params = new URLSearchParams(location.search);
  let masAbierto = $state(params.get('mas') === '1');
  const horaPedida = Number(params.get('hora'));
  const hora = Number.isFinite(horaPedida) && horaPedida > 0 ? horaPedida : hoy.getHours();
  /** «Hoy» cambia con la hora: en la mañana, lo que toca; a media jornada, el siguiente paso de la rutina; en la tarde, ánimo e ideas. */
  const momento = $derived<'manana' | 'media' | 'tarde'>(hora < 12 ? 'manana' : hora < 17 ? 'media' : 'tarde');
  /** Una sesión abierta o ya guardada sigue siendo lo principal a cualquier hora; en la tarde, lo que falta por empezar cede su lugar. */
  const hoyRutina = $derived(!!rutina && (momento !== 'tarde' || rutina.estado !== 'nueva'));
  onDestroy(() => { for (const u of Object.values(fotos)) URL.revokeObjectURL(u); });

  async function leer() {
    rutina = await resumenDeHoy(hoy);
    mensaje = await mensajeDelDia(hoy);
    metas = await metasDelTablero();
    for (const m of metas.slice(0, 3)) if (m.imagen) fotos[m.id!] = URL.createObjectURL(m.imagen);
    plan = await resumenDePlan(hoy);
    casaHecha = await resumenDeHogar(hoy);
    toca = await resumenHoyToca(iso(hoy));
    comidaHoy = await resumenComidaHoy(iso(hoy), hora);
    mov = await leerMovimiento(iso(hoy));
    listo = true;
  }
  leer();
  async function otraMov() { mov = await otraMovimiento(iso(hoy)); }
  async function hechoMov() { mov = await hechoMovimiento(iso(hoy), !mov?.hecho); }

  const respaldo = $derived(tocaRespaldo(prefs));

  async function cargar() {
    const r = await elegirContenido(() => (cargando = true));
    cargando = false;
    if (!r) return;
    if (!r.ok) { avisos.mostrar('Este archivo no es tu contenido personal. No cambié nada.'); return; }
    avisos.mostrar('Listo. Tu contenido ya está en tu teléfono.');
    await leer();
  }
  async function respaldar() {
    const t = await hacerRespaldo();
    if (t) avisos.mostrar(t);
  }
  async function empezar() {
    const id = await empezarHoy();
    if (id == null) return;
    nav.irTab('rutina');
    nav.abrir('curso');
  }
  function seguir() { nav.irTab('rutina'); nav.abrir('curso'); }
  async function terminarAsi() {
    if (rutina?.sesion == null) return;
    await terminarHoy(rutina.sesion);
    nav.irTab('rutina');
    nav.abrir('fin', { sesion: rutina.sesion });
  }
  function resumen() { nav.irTab('rutina'); nav.abrir('fin', { sesion: rutina?.sesion }); }
  // «Hoy toca»: lo siguiente por preparar y lo que ya toca comprar (máximo 3 filas)
  async function agregarYa(n: string) {
    const nuevos = await agregarFaltantes([n], iso(hoy));
    contarSugerencia('ya-toca', true);
    toca = await resumenHoyToca(iso(hoy));
    if (!nuevos.length) { avisos.mostrar('Ya estaba en tu lista'); return; }
    avisos.deshacer(n + ' va a tu lista de compras', async () => { await quitarFaltantes(nuevos, iso(hoy)); toca = await resumenHoyToca(iso(hoy)); });
  }
  async function noMeInteresa(art: string) {
    await silenciarCompra(art);
    contarSugerencia('ya-toca', false);
    toca = await resumenHoyToca(iso(hoy));
  }
  async function alCalendario(n: string, art: string, texto: string) {
    const r = await entregarIcs('ya-toca-' + art.replace(/\s+/g, '-'), [{ id: 'ya-toca-' + art.replace(/\s+/g, '-') + '-' + iso(hoy), titulo: 'Comprar ' + n.toLowerCase(), fecha: iso(new Date(+hoy + DIA_MS)), nota: texto }]);
    if (r === 'descargado') avisos.mostrar('Descargué el recordatorio. Ábrelo para ponerlo en tu calendario.');
  }
  // «Mi desayuno de siempre» cuenta solo; si hoy fue otro, un toque lo quita (con Deshacer).
  async function hoyFueOtro() {
    const f = iso(hoy), quitado = await corregirSiempre(f);
    comidaHoy = await resumenComidaHoy(f);
    avisos.deshacer('Listo, hoy desayunaste otra cosa', async () => { await reponerSiempre(f, quitado); comidaHoy = await resumenComidaHoy(f); });
  }
  const tono = (id?: number) => 't' + (((id ?? 0) % 3) + 1);
</script>

<div class="screen">
  <div class="hello">
    <div class="in-top">
      <small>{fechaLarga(hoy)}</small>
      <button class="in-gear" aria-label="Ajustes" onclick={() => nav.abrir('ajustes')}><Icono nombre="engrane" /></button>
    </div>
    <h2 tabindex="-1">{saludo(hoy)}, Les</h2>
  </div>

  <CuadroUnico />
  <AnfitrionIA />

  {#if plataforma.nuevaVersion}
    <div class="in-upd" role="status"><span>Hay una versión nueva</span><button onclick={() => plataforma.actualizar()}>Actualizar</button></div>
  {/if}

  {#if listo}
    <section class="in-main" aria-label="Lo principal de hoy" data-momento={momento}>
      {#if hoyRutina && rutina}
        {#if rutina.estado === 'abierta'}
          <div class="im-eye"><span>Sesión abierta</span></div>
          <h3>Rutina {rutina.letra}</h3>
          <p class="im-sub">Llevas {rutina.empezados} de {rutina.ejercicios} ejercicios. Lo que hiciste ya está guardado.</p>
          <div class="im-bar" aria-hidden="true">{#each [...Array(rutina.ejercicios).keys()] as i (i)}<i class:on={i < rutina.empezados}></i>{/each}</div>
          <div class="im-two"><button class="im-go" onclick={seguir}>Seguir</button><button class="im-end" onclick={terminarAsi}>Terminar así</button></div>
        {:else if rutina.estado === 'hecha'}
          <div class="im-eye"><span>Hoy</span></div>
          <h3>Rutina {rutina.letra} guardada</h3>
          <p class="im-sub">{rutina.empezados >= rutina.ejercicios ? `Hiciste los ${rutina.ejercicios} ejercicios.` : `Hiciste ${rutina.empezados} ${rutina.empezados === 1 ? 'ejercicio' : 'ejercicios'}. Cuenta como sesión.`}</p>
          <button class="ghost" onclick={resumen}>Ver resumen</button>
        {:else}
          <div class="im-eye"><span>Hoy</span>{#if rutina.cuando}<span>{rutina.cuando}</span>{/if}</div>
          <h3>Rutina {rutina.letra}</h3>
          <p class="im-sub">{rutina.ejercicios} ejercicios · {rutina.enGym ? rutina.enGym + ' en el gym' : 'todos en casa'}</p>
          {#if rutina.mejor}<p class="feel"><Icono nombre="carita" /><span>Las últimas 3 veces terminaste sintiéndote mejor.</span></p>{/if}
          {#if momento === 'media'}<p class="im-sub">Tu primera serie ya trae lo de la vez pasada: un toque la guarda.</p>{/if}
          {#if momento === 'manana' && toca?.prep}<p class="im-sub">Después: {toca.prep.t}{toca.prep.m ? ' · unos ' + toca.prep.m + ' min' : ''}</p>{/if}
          <button class="start" onclick={empezar}>Empezar Rutina {rutina.letra}</button>
        {/if}
      {:else if rutina}
        <div class="im-eye"><span>Esta tarde</span></div>
        {#if mensaje}<h3 class="im-quote">“{mensaje.texto}”</h3>{:else}<h3>Vas bien. Un paso a la vez.</h3>{/if}
        {#if comidaHoy.registrados}
          <p class="im-sub">{#if comidaHoy.k != null && !prefs.ocultarComida}Hasta ahora anotaste aprox. {comidaHoy.k} kcal. Lo que sigue lo decides tú.{:else}Ya anotaste {comidaHoy.registrados} {comidaHoy.registrados === 1 ? 'cosa' : 'cosas'} hoy.{/if}</p>
          {#if comidaHoy.siempre}<p class="im-sub">Tu desayuno de siempre cuenta solo.</p><button class="link-btn" onclick={hoyFueOtro}>Hoy fue otro</button>{/if}
          {#if comidaHoy.k != null}<button class="link-btn" aria-pressed={prefs.ocultarComida} onclick={() => guardar('ocultarComida', !prefs.ocultarComida)}>{prefs.ocultarComida ? 'Ver números' : 'Ocultar números'}</button>{/if}
        {/if}
        {#if mov}
          <div class="in-mov" data-testid="movimiento">
            <p class="im-sub"><b>Para moverte un rato:</b> {MOVIMIENTOS[mov.i].t}, unos {MOVIMIENTOS[mov.i].min} min.</p>
            {#if mov.hecho}<p class="im-sub">Listo, tu cuerpo lo agradece.</p>{/if}
            <div class="im-two"><button class="ghost" aria-pressed={mov.hecho} onclick={hechoMov}>{mov.hecho ? 'Hecho ✓' : 'Hecho'}</button>{#if !mov.hecho}<button class="link-btn" onclick={otraMov}>Otra</button>{/if}</div>
          </div>
        {/if}
        <button class="start" onclick={() => nav.abrir('nevera')}>Ideas con lo que hay en casa</button>
      {:else}
        <div class="im-eye"><span>Para empezar</span></div>
        <h3>Carga tu contenido personal</h3>
        <p class="im-sub">Con tu archivo aparecen tu rutina, tus recetas y tus letras.</p>
        <div role="status">{#if cargando}<span class="sr">Cargando tu contenido…</span>{/if}</div>
        <button class="start" onclick={cargar} disabled={cargando}>{cargando ? 'Cargando…' : 'Cargar archivo'}</button>
      {/if}
    </section>
  {/if}

  {#if listo}<button class="link-btn" onclick={() => nav.abrir('antojo')}>Tengo un antojo</button>{/if}

  {#if respaldo}
    <!-- Hasta el primer respaldo y después solo una vez al mes: un aviso fijo todos los días deja de verse. -->
    <section class="in-note" aria-label="Respaldo">
      <b>{prefs.ultimoRespaldo == null ? 'Aún no tienes un respaldo' : 'Hace un mes de tu último respaldo'}</b>
      <p>{plataforma.persistente === false ? 'Tu navegador todavía no asegura guardar tus datos. Un respaldo los protege, con tus fotos.' : 'Toma un minuto y protege tus datos y fotos.'}</p>
      <div class="im-two"><button class="im-go" onclick={respaldar}>Hacer respaldo</button><button class="im-end" onclick={() => ahoraNoRespaldo()}>Ahora no</button></div>
    </section>
  {/if}

  <button class="in-mas" aria-expanded={masAbierto} aria-controls="in-mas" onclick={() => (masAbierto = !masAbierto)}>{masAbierto ? 'Menos' : 'Más'}<span aria-hidden="true">{masAbierto ? ' ▴' : ' ▾'}</span><small>Lo demás de tu app</small></button>
  {#if masAbierto}
    <div id="in-mas" class="in-masc">
  {#if toca && (toca.prep || toca.ya.length)}
    <section class="cq" aria-labelledby="in-ht">
      <b id="in-ht">Hoy toca</b>
      {#if toca.prep}
        <div class="yt-row">
          <p><b>{toca.prep.t}</b>{toca.prep.m ? ' · unos ' + toca.prep.m + ' min' : ''}</p>
          <div class="yt-b"><button class="ghost" onclick={() => nav.abrir('hoytoca')}>Abrir Hoy toca</button>{#if toca.masPrep}<small class="seg-help">{toca.masPrep === 1 ? 'Y 1 cosa más' : 'Y ' + toca.masPrep + ' cosas más'}</small>{/if}</div>
        </div>
      {/if}
      {#each toca.ya as t (t.art)}
        <div class="yt-row">
          <p>{t.texto}</p>
          <div class="yt-b">
            <button class="ghost" aria-label={'Agregar ' + t.n + ' a la lista'} onclick={() => agregarYa(t.n)}>Agregar a la lista</button>
            <button class="link-btn" aria-label={'Recordarme ' + t.n + ' en el calendario'} onclick={() => alCalendario(t.n, t.art, t.texto)}>Al calendario</button>
            <button class="link-btn" aria-label={'No me interesa: ' + t.n} onclick={() => noMeInteresa(t.art)}>No me interesa</button>
          </div>
        </div>
      {/each}
    </section>
  {/if}

  {#if mensaje}
    <section class="in-msg" aria-label="Mensaje del día">
      <div class="in-mh"><h4>Mensaje del día</h4><span class="example">de tus frases</span></div>
      <p class="in-quote">“{mensaje.texto}”</p>
      {#if mensaje.mensaje}<p class="im-sub">{mensaje.mensaje}</p>{/if}
      <button class="in-more" onclick={() => nav.abrir('mente')}>Ver tu colección ›</button>
    </section>
  {/if}

  <section class="in-area cu" aria-labelledby="in-a1">
    <div class="in-ah"><h3 id="in-a1">Cuerpo</h3><span>Entrenamiento, comida y medidas</span></div>
    <div class="group">
      <button class="in-row" onclick={() => nav.irTab('rutina')}><span class="in-ic"><Icono nombre="rutina" /></span><span><b>Rutina</b><small>Tu semana y tus récords</small></span><i aria-hidden="true">›</i></button>
      <button class="in-row" onclick={() => nav.irTab('comida')}><span class="in-ic"><Icono nombre="comida" /></span><span><b>Comida</b><small>Aún no hay menú para esta semana</small></span><i aria-hidden="true">›</i></button>
      <button class="in-row" onclick={() => nav.abrir('cuerpo')}><span class="in-ic"><Icono nombre="cuerpo" /></span><span><b>Cuerpo</b><small>{prefs.verPeriodo ? 'Medidas, fotos y período' : 'Medidas y fotos'}</small></span><i aria-hidden="true">›</i></button>
      <button class="in-row" onclick={() => nav.abrir('nevera')}><span class="in-ic"><Icono nombre="comida" /></span><span><b>Con lo que tengo</b><small>Un plan con lo que hay en casa</small></span><i aria-hidden="true">›</i></button>
      <button class="in-row" onclick={() => nav.abrir('patrones')}><span class="in-ic"><Icono nombre="patrones" /></span><span><b>Patrones</b><small>Cuándo tienes días flexibles</small></span><i aria-hidden="true">›</i></button>
    </div>
  </section>

  {#if prefs.verMente}
  <section class="in-area mn" aria-labelledby="in-a2">
    <div class="in-ah"><h3 id="in-a2">Mente</h3><span>Tu colección y tus metas</span></div>
    <div class="group">
      {#if metas.length}
        <button class="in-vis" onclick={() => nav.abrir('mente', { tab: 'vis' })}>
          <span class="in-vh"><b>Tablero de visión</b><small>{metas.length === 1 ? '1 meta' : metas.length + ' metas'}</small></span>
          <span class="in-vt">
            {#each metas.slice(0, 3) as m (m.id)}
              <span><span class={'tile ' + tono(m.id)}>{#if fotos[m.id!]}<img src={fotos[m.id!]} alt="" />{:else}<Icono nombre={m.icono} />{/if}</span><span class="cap">{m.titulo}</span></span>
            {/each}
          </span>
        </button>
      {:else}
        <button class="in-row" onclick={() => nav.abrir('mente', { tab: 'vis' })}><span class="in-ic"><Icono nombre="vision" /></span><span><b>Tablero de visión</b><small>Tus metas y cómo llegar</small></span><i aria-hidden="true">›</i></button>
      {/if}
      <button class="in-row" onclick={() => nav.abrir('mente')}><span class="in-ic"><Icono nombre="coleccion" /></span><span><b>Colección</b><small>Frases, imágenes, videos y canciones</small></span><i aria-hidden="true">›</i></button>
    </div>
  </section>

  {/if}

  <section class="in-area al" aria-labelledby="in-a3">
    <div class="in-ah"><h3 id="in-a3">Alma</h3><span>Tu semana</span></div>
    <div class="group">
      <div class="in-ph"><b>Tu día en el planeador</b></div>
      <div class="in-items" aria-live="polite">
        {#if plan?.dia === -1}
          <p class="al-none">Tu planeador es de lunes a viernes. Hoy no hay nada que escribir.</p>
          <button class="ghost in-pl" onclick={() => nav.abrir('alma', { k: 1 })}>Planear la próxima semana</button>
        {:else if plan?.texto}
          <p class="in-day">{plan.texto}</p>
          <button class="ghost in-pl" onclick={() => nav.abrir('alma', { k: 0 })}>Ver o editar</button>
        {:else if plan}
          <p class="al-none">Aún no escribes nada para hoy. Es opcional.</p>
          <button class="ghost in-pl" onclick={() => nav.abrir('alma', { k: 0, dia: plan?.dia })}>Escribir mi día</button>
        {/if}
      </div>
      <button class="in-row" onclick={() => nav.abrir('alma', { k: 0 })}><span class="in-ic"><Icono nombre="calendario" /></span><span><b>Planeador semanal</b><small>De lunes a viernes</small></span><i aria-hidden="true">›</i></button>
    </div>
  </section>

  <section class="in-area ho" aria-labelledby="in-a4">
    <div class="in-ah"><h3 id="in-a4">Hogar</h3><span>Una cosa a la vez</span></div>
    <div class="group">
      <button class="in-row" onclick={() => nav.abrir('hogar', { rapido: 1 })}><span class="in-ic"><Icono nombre="casa" /></span><span><b>¿Qué hago ahora?</b><small>{casaHecha ? 'Hoy hiciste ' + casaHecha + (casaHecha === 1 ? ' cosa' : ' cosas') : 'Una tarea que cabe hoy'}</small></span><i aria-hidden="true">›</i></button>
      {#if prefs.verHogar}
        <button class="in-row" onclick={() => nav.abrir('hogar')}><span class="in-ic"><Icono nombre="casa" /></span><span><b>Tareas de la casa</b><small>Según tu tiempo y tu energía</small></span><i aria-hidden="true">›</i></button>
      {/if}
    </div>
  </section>

  <section class="tools">
    <h4>Herramientas</h4>
    <div class="quick q3">
      <button onclick={() => nav.abrir('herramientas', { tool: 'crono' })}><Icono nombre="crono" />Cronómetro</button>
      <button onclick={() => nav.abrir('herramientas', { tool: 'timer' })}><Icono nombre="timer" />Temporizador</button>
      <button onclick={() => nav.abrir('herramientas', { tool: 'coin' })}><Icono nombre="moneda" />Moneda</button>
    </div>
  </section>

  <section class="tools">
    <h4>Enlaces</h4>
    <div class="quick q3">
      <a href={prefs.enlaces.yt} target="_blank" rel="noopener"><Icono nombre="youtube" />YouTube</a>
      <a href={prefs.enlaces.cl} target="_blank" rel="noopener"><Icono nombre="chat" />Claude</a>
      <a href={enlaceObsidian(prefs.enlaces.ob)}><Icono nombre="obsidian" />Obsidian</a>
    </div>
  </section>
    </div>
  {/if}

  {#if listo}<ParaTi />{/if}
</div>
