<script lang="ts">
  import Interruptor from '../../core/Interruptor.svelte';
  import { AjustesGemini, AjustesIA } from '../ia';
  import Hoja from '../../core/Hoja.svelte';
  import { nav } from '../../core/nav.svelte';
  import { avisos } from '../../core/aviso.svelte';
  import { plataforma } from '../../core/plataforma.svelte';
  import { volverACopia, ultimaCopia } from '../../core/respaldo';
  import ImportarPaquete from './ImportarPaquete.svelte';
  import { metaContenido, resumenCargado } from '../../core/contenido';
  import { fechaCorta, diasEntre } from '../../core/fechas';
  import { activarUso, cargarUso, usoActivo } from '../../core/uso';
  import { prefs, guardar, cargarPrefs, enlaceObsidian, aplicarPaleta, PALETAS, type Paleta } from './prefs.svelte';
  import { hacerRespaldo, elegirContenido } from './acciones';

  let copia = $state<{ id: number; fecha: number } | null>(null);
  let contenido = $state<{ fecha: number; resumen: string[] } | null>(null);
  let cargando = $state(false);

  async function leer() {
    const c = await ultimaCopia();
    copia = c ? { id: c.id!, fecha: c.fecha } : null;
    const m = await metaContenido();
    contenido = m ? { fecha: m.cargado, resumen: await resumenCargado() } : null;
  }
  leer();

  const ultimo = $derived(
    prefs.ultimoRespaldo == null ? 'Aún no haces un respaldo'
      : diasEntre(prefs.ultimoRespaldo, Date.now()) === 0 ? 'Último respaldo: hoy'
      : 'Último respaldo: hace ' + diasEntre(prefs.ultimoRespaldo, Date.now()) + ' días'
  );

  async function interruptor(k: 'ocultarComida' | 'ocultarEntreno' | 'recordarRespaldo' | 'verMente' | 'verPeriodo' | 'verHogar') {
    await guardar(k, !prefs[k]);
    avisos.mostrar('Guardado');
  }
  async function paleta(p: Paleta) {
    aplicarPaleta(p);
    await guardar('paleta', p);
  }
  async function unidad(u: 'lb' | 'kg') {
    await guardar('unidad', u);
    avisos.mostrar('Unidades: ' + (u === 'lb' ? 'libras' : 'kilos'));
  }
  async function exportar() {
    const t = await hacerRespaldo();
    if (t) avisos.mostrar(t);
  }

  let midiendo = $state(usoActivo());
  async function cambiarUso() {
    await activarUso(!midiendo);
    midiendo = usoActivo();
    avisos.mostrar(midiendo ? 'Empecé a contar. Puedes apagarlo cuando quieras.' : 'Dejé de contar. Tus contadores siguen guardados hasta que los borres.');
  }

  async function datosCambiaron() {
    await cargarPrefs();
    await cargarUso();
    midiendo = usoActivo();
    plataforma.datos++;
  }
  async function volver() {
    if (!copia) return;
    const id = copia.id;
    if (await volverACopia(id)) { await datosCambiaron(); avisos.mostrar('Volviste a tus datos anteriores'); }
  }
  async function cargarContenido() {
    const r = await elegirContenido(() => (cargando = true));
    cargando = false;
    if (!r) return;
    if (!r.ok) { avisos.mostrar('Este archivo no es tu contenido personal. No cambié nada.'); return; }
    avisos.mostrar('Listo. Tu contenido ya está en tu teléfono.');
    plataforma.datos++;
  }

  // Editar enlace
  const NOMBRES = { yt: 'YouTube', cl: 'Claude', ob: 'Obsidian', am: 'Música de entrenar' } as const;
  let enlace = $state<'yt' | 'am' | 'ob' | 'cl'>('ob');
  let texto = $state('');
  function editar(k: 'yt' | 'am' | 'ob' | 'cl') { enlace = k; texto = prefs.enlaces[k]; nav.abrirHoja('enlace'); }
  async function guardarEnlace() {
    const v = texto.trim();
    if (!v) { avisos.mostrar('Escribe el enlace'); return; }
    await guardar('enlaces', { ...prefs.enlaces, [enlace]: v });
    nav.cerrar();
    avisos.mostrar('Enlace guardado');
  }
</script>

<header class="cur-head"><button class="back" onclick={() => nav.cerrar()}>‹ Volver</button></header>
<div class="screen">
  <div class="tl-head"><h2 tabindex="-1">Ajustes</h2></div>

  <section class="tp-sec"><h4>Ocultar números</h4>
    <div class="group aj-g">
      <Interruptor id="aj-food" encendido={prefs.ocultarComida} titulo="Comida y cuerpo" detalle="Oculta calorías, macros, peso y medidas." onchange={() => interruptor('ocultarComida')} />
      <Interruptor id="aj-train" encendido={prefs.ocultarEntreno} titulo="Entrenamiento" detalle="Oculta pesos y repeticiones de tus series." onchange={() => interruptor('ocultarEntreno')} />
    </div>
    <p class="tp-hint">La primera vez que abres la app, te pregunta esto. Cada pantalla tiene un botón «Mostrar» por si quieres verlos un momento.</p>
  </section>

  <section class="tp-sec"><h4>Qué ves en Inicio</h4>
    <div class="group aj-g">
      <Interruptor id="aj-mente" encendido={prefs.verMente} titulo="Mente" detalle="Tu colección y tu tablero de visión." onchange={() => interruptor('verMente')} />
      <Interruptor id="aj-periodo" encendido={prefs.verPeriodo} titulo="Período" detalle="La pestaña de período dentro de Cuerpo." onchange={() => interruptor('verPeriodo')} />
      <Interruptor id="aj-hogar" encendido={prefs.verHogar} titulo="Lista de Hogar" detalle="Con «¿Qué hago ahora?» no la necesitas: te dice una sola tarea." onchange={() => interruptor('verHogar')} />
    </div>
    <p class="tp-hint">Lo que apagas sigue guardado. Solo deja de ocupar espacio en tu pantalla.</p>
  </section>

  <section class="tp-sec"><h4 id="aj-pal">Colores</h4>
    <div class="pal-opc" role="radiogroup" aria-labelledby="aj-pal">
      {#each PALETAS as x (x.id)}
        <button role="radio" class:on={prefs.paleta === x.id} aria-checked={prefs.paleta === x.id} onclick={() => paleta(x.id)}>
          <span class="pal-m" aria-hidden="true">{#each x.m as c (c)}<i style:background={c}></i>{/each}</span>{x.n}
        </button>
      {/each}
    </div>
  </section>

  <section class="tp-sec"><h4 id="aj-u">Unidades de peso</h4>
    <div class="seg seg2" role="radiogroup" aria-labelledby="aj-u">
      <button role="radio" class:on={prefs.unidad === 'lb'} aria-checked={prefs.unidad === 'lb'} onclick={() => unidad('lb')}>Libras (lb)</button>
      <button role="radio" class:on={prefs.unidad === 'kg'} aria-checked={prefs.unidad === 'kg'} onclick={() => unidad('kg')}>Kilos (kg)</button>
    </div>
  </section>

  <AjustesIA />
  <AjustesGemini />

  <section class="tp-sec"><h4>Respaldo</h4>
    <div class="group aj-g aj-bk">
      <p class="aj-last">{ultimo}</p>
      <p class="tp-hint">Tus datos y fotos están solo en este aparato. Un respaldo te protege si lo cambias o lo pierdes. El mismo archivo sirve para seguir en tu computadora: expórtalo aquí, impórtalo allá y al revés. Al importar, la app te dice qué se reemplaza y qué se combina.</p>
      {#if plataforma.persistente === false}
        <p class="aj-warn">Tu navegador todavía no asegura guardar tus datos. Instala la app en tu pantalla de inicio y haz un respaldo.</p>
      {/if}
      <div class="aj-acts">
        <button class="start" onclick={exportar}>Exportar respaldo (ZIP)</button>
        <button class="ghost" onclick={() => nav.abrirHoja('importar')}>Importar respaldo</button>
        {#if copia}<button class="ghost" onclick={volver}>Volver a mis datos anteriores</button>{/if}
      </div>
      <Interruptor id="aj-rem" encendido={prefs.recordarRespaldo} titulo="Recordarme cada mes" detalle="Inicio te lo muestra cuando pasa un mes." onchange={() => interruptor('recordarRespaldo')} />
    </div>
  </section>

  <section class="tp-sec"><h4>Contenido personal</h4>
    <div class="group aj-g">
      <div class="aj-row"><span>
        <b>{contenido ? 'Cargado el ' + fechaCorta(new Date(contenido.fecha)) : 'Sin cargar'}</b>
        <small>{contenido ? contenido.resumen.join(' · ') : 'Tu rutina, tus recetas, Fresh y tus letras.'}</small>
      </span></div>
      <div class="aj-acts" role="status">
        <button class="ghost" onclick={cargarContenido} disabled={cargando}>{cargando ? 'Cargando tu contenido…' : contenido ? 'Cargar otro archivo' : 'Cargar archivo'}</button>
      </div>
    </div>
  </section>

  <section class="tp-sec"><h4>Mi uso de la app</h4>
    <div class="group aj-g">
      <Interruptor id="aj-uso" encendido={midiendo} titulo="Medir mi uso" detalle="Cuenta cuántas veces abres cada pantalla. Sin texto ni fotos, solo en tu teléfono. Apagado hasta que lo enciendas." onchange={cambiarUso} />
      <button class="in-more" onclick={() => nav.abrir('uso')}>Cómo uso la app ›</button>
    </div>
  </section>

  <section class="tp-sec"><h4>Enlaces</h4>
    <div class="group aj-g">
      {#each [['yt', prefs.enlaces.yt], ['cl', prefs.enlaces.cl], ['ob', prefs.enlaces.ob ? 'Bóveda: ' + prefs.enlaces.ob : 'Sin bóveda elegida'], ['am', prefs.enlaces.am + ' · en la sesión']] as [k, sub] (k)}
        <div class="aj-row"><span><b>{NOMBRES[k as 'yt']}</b><small>{sub}</small></span><button class="pf-ed" onclick={() => editar(k as 'yt')}>Editar</button></div>
      {/each}
    </div>
  </section>
  <p class="tool-note">Sin cuentas ni servidor. Todo se guarda solo en tu teléfono.</p>
</div>

{#if nav.hojaAbierta('enlace')}
  <Hoja titulo={NOMBRES[enlace]}>
    <div class="man"><label for="ln-in">{enlace === 'ob' ? 'Nombre de tu bóveda' : 'Enlace'}</label><input id="ln-in" type="text" bind:value={texto}></div>
    {#if enlace === 'ob'}
      <div class="man">
        <p class="seg-help">El botón de Inicio abre: <b>{enlaceObsidian(texto.trim() || 'NOMBRE')}</b></p>
        <ol class="steps ln-steps"><li>Instala Obsidian desde Google Play.</li><li>Abre tu bóveda una vez en Obsidian.</li><li>Escribe aquí su nombre exacto, como aparece arriba en Obsidian.</li></ol>
      </div>
    {/if}
    <button class="start" onclick={guardarEnlace}>Guardar</button>
  </Hoja>
{/if}

<ImportarPaquete alCambiar={datosCambiaron} />
