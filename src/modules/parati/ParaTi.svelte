<script lang="ts">
  import { onMount } from 'svelte';
  import { nav } from '../../core/nav.svelte';
  import { iso } from '../../core/fechas';
  import { TarjetaReceta, idsDeRecetasConFoto } from '../comida';
  import { leerPaquete, marcarReto, retosHechos } from './datos';
  import { mezclarPool, svgComoImagen, tarjetasDeRecetas, type Tarjeta } from './tarjetas';

  // El feed «Para ti»: tarjetas para deslizar sin fin. Cada vuelta mezcla lo que hay; al terminarla empieza otra.
  const PAGINA = 6;
  const dia = iso(new Date());
  let paquete = $state<Tarjeta[]>([]);
  let recetas = $state<string[]>([]);
  let listo = $state(false);
  let hechos = $state<string[]>([]);
  let mostradas = $state<{ k: string; t: Tarjeta }[]>([]);
  let vueltaN = 0, pos = 0, deck: Tarjeta[] = [];
  let centinela = $state<HTMLElement | null>(null);

  function sigue(cuantas: number) {
    const nuevas: { k: string; t: Tarjeta }[] = [];
    for (let i = 0; i < cuantas; i++) {
      if (pos >= deck.length) { vueltaN++; pos = 0; deck = mezclarPool(paquete, tarjetasDeRecetas(recetas), dia, vueltaN); if (!deck.length) break; }
      nuevas.push({ k: vueltaN + ':' + pos + ':' + deck[pos].id, t: deck[pos] });
      pos++;
    }
    mostradas = [...mostradas, ...nuevas];
  }

  onMount(() => {
    let visto = true;
    (async () => {
      [paquete, recetas, hechos] = await Promise.all([leerPaquete(), idsDeRecetasConFoto(), retosHechos(dia)]);
      if (!visto) return;
      deck = mezclarPool(paquete, tarjetasDeRecetas(recetas), dia, 0);
      // La primera pantalla completa una vuelta antes de repetir algo.
      sigue(Math.min(PAGINA, Math.max(1, deck.length)));
      listo = true;
    })();
    return () => { visto = false; };
  });

  // Cuando la última tarjeta casi se ve, se agregan más.
  $effect(() => {
    const el = centinela;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const o = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) sigue(PAGINA); }, { rootMargin: '800px 0px' });
    o.observe(el);
    return () => o.disconnect();
  });

  async function alternarReto(id: string) {
    const hecho = !hechos.includes(id);
    hechos = hecho ? [...hechos, id] : hechos.filter((x) => x !== id);
    await marcarReto(dia, id, hecho);
  }
</script>

<section class="pt" aria-labelledby="pt-h">
  <div class="pt-head"><h3 id="pt-h">Para ti</h3><span>Desliza. Nada aquí es tarea.</span></div>
  {#if listo && !mostradas.length}
    <div class="pt-card pt-vacio">
      <h3>Aún no hay tarjetas</h3>
      <p>Aquí salen tus recetas con foto y lo que traiga tu paquete de «Para ti» (papers, GRE, vocabulario, outfits y retos pequeños). Cárgalo en Ajustes, con tu contenido personal.</p>
      <button class="ghost" onclick={() => nav.abrir('ajustes')}>Cargar un paquete</button>
    </div>
  {/if}
  {#each mostradas as { k, t } (k)}
    {#if t.tipo === 'receta'}
      <TarjetaReceta id={t.rid} />
    {:else if t.tipo === 'paper'}
      <article class="pt-card" aria-label={'Paper: ' + t.titulo}>
        <span class="pt-tag t-paper">Paper{t.fuente ? ' · ' + t.fuente : ''}</span>
        <h3>{t.titulo}</h3>
        <p>{t.resumen}</p>
        {#if t.barras}
          {#each t.barras as b (b.t)}
            <div class="pt-barra" role="img" aria-label={b.t + ': ' + (b.txt ?? b.pct + ' %')}>
              <span>{b.t}</span><div><i style:width={b.pct + '%'}>{b.txt ?? b.pct + ' %'}</i></div>
            </div>
          {/each}
        {/if}
        {#if t.autores}<p class="pt-meta">{t.autores}</p>{/if}
        {#if t.url}<a class="pt-link" href={t.url} target="_blank" rel="noopener">Fuente{t.fuente ? ': ' + t.fuente : ''}<span class="sr-only"> (se abre en otra pestaña)</span></a>{/if}
        {#if t.analogia}<p class="pt-nota">Analogía (no es del paper): {t.analogia}</p>{/if}
      </article>
    {:else if t.tipo === 'gre'}
      <article class="pt-card" aria-label={'GRE Quant: ' + t.titulo}>
        <span class="pt-tag t-gre">{t.etiqueta ?? 'GRE Quant'}</span>
        <h3>{t.titulo}</h3>
        <p class="pt-pregunta">{t.pregunta}</p>
        <details><summary>Ver respuesta</summary><p>{t.respuesta}</p></details>
        {#if t.fuente}<p class="pt-meta">Fuente: {t.fuente}</p>{/if}
      </article>
    {:else if t.tipo === 'vocab'}
      <article class="pt-card" aria-label={'Vocabulario: ' + t.palabra}>
        <span class="pt-tag t-vocab">Vocabulario</span>
        <h3>{t.palabra}</h3>
        <p>{t.significado}</p>
        {#if t.ejemplo}<p class="pt-pregunta">“{t.ejemplo}”</p>{/if}
        {#if t.nota}<p class="pt-nota">{t.nota}</p>{/if}
        {#if t.fuente}<p class="pt-meta">Fuente: {t.fuente}</p>{/if}
      </article>
    {:else if t.tipo === 'infografia'}
      <article class="pt-card" aria-label={'Infografía: ' + t.titulo}>
        <span class="pt-tag t-texto">Infografía</span>
        <h3>{t.titulo}</h3>
        <img class="pt-svg" src={svgComoImagen(t.svg)} alt={t.alt} loading="lazy" />
        {#if t.texto}<p>{t.texto}</p>{/if}
        {#if t.fuente}<p class="pt-meta">Fuente: {t.fuente}</p>{/if}
        {#if t.url}<a class="pt-link" href={t.url} target="_blank" rel="noopener">Abrir fuente<span class="sr-only"> (se abre en otra pestaña)</span></a>{/if}
        {#if t.analogia}<p class="pt-nota">Analogía (mía, no de la lección): {t.analogia}</p>{/if}
      </article>
    {:else if t.tipo === 'outfit'}
      <article class="pt-card" aria-label={'Outfit: ' + t.titulo}>
        <span class="pt-tag t-outfit">Outfit</span>
        <div class="pt-outfit" aria-hidden="true"></div>
        <h3>{t.titulo}</h3>
        <p>{t.texto}</p>
        {#if t.nota}<p class="pt-nota">{t.nota}</p>{/if}
      </article>
    {:else if t.tipo === 'reto'}
      {@const hecho = hechos.includes(t.id)}
      <article class="pt-card" aria-label={t.etiqueta + ': ' + t.titulo}>
        <span class="pt-tag t-reto">{t.etiqueta}</span>
        <h3>{t.titulo}</h3>
        <p class="pt-pregunta">{t.texto}</p>
        <button class="pt-hecho" aria-pressed={hecho} onclick={() => alternarReto(t.id)}>{hecho ? (t.etiqueta === 'Pendiente' ? 'Listo ✓' : 'Hecho ✓') : t.etiqueta === 'Pendiente' ? 'Listo' : 'Hecho'}</button>
      </article>
    {:else}
      <article class="pt-card" aria-label={t.etiqueta + ': ' + t.titulo}>
        <span class="pt-tag t-texto">{t.etiqueta}{t.rumor ? ' · rumor' : ''}</span>
        <h3>{t.titulo}</h3>
        <p>{t.texto}</p>
        {#if t.url}<a class="pt-link" href={t.url} target="_blank" rel="noopener">Fuente{t.fuente ? ': ' + t.fuente : ''}<span class="sr-only"> (se abre en otra pestaña)</span></a>{/if}
        {#if t.analogia}<p class="pt-nota">Analogía: {t.analogia}</p>{/if}
      </article>
    {/if}
  {/each}
  <div bind:this={centinela} class="pt-fin" aria-hidden="true"></div>
</section>
