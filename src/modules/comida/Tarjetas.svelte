<script lang="ts">
  import { tick } from 'svelte';
  import type { ItemMenu, LugarMenu, PerfilComida, Receta } from '../../core/db';
  import { avisos } from '../../core/aviso.svelte';
  import { nav } from '../../core/nav.svelte';
  import { visor } from '../../core/visor.svelte';
  import { contarSugerencia } from '../../core/uso';
  import { CAT_COLOR, fechaDe, norm, pasaFiltros, type UsoReceta } from './calculos';
  import { guardarFijos, leerFijos, leerHay, leerPerfiles, listarRecetas, menuDe, nuevoFijo, perfilInicial, ponerEnMenu, ponerVariosEnMenu, reponerMenu, sembrarRecetas, silenciarSugerencia, sugerenciasDeFijos, usoDeRecetas } from './datos';
  import { cambiosFijos, sugerenciaTxt, type Fijo, type Sugerencia } from './fijos';
  import { vigente } from './nevera';
  import type { Hay } from './sugerir';
  import Interruptor from '../../core/Interruptor.svelte';
  import { filtros, numerosVisibles, orden, tarjetas } from './estado.svelte';
  import { hayReferenciaPorComida } from './macros';
  import { COMIDAS_MENU, LETRA_DIA, NOMBRE_LUGAR, cambiosRepetir, etiquetaFecha, fechasDeSemana, indexar, itemDecidir, itemDos, llave, nombreDia, nombreMes, numeroDia, platoTxt, rangoSemana, semanasDelMes, llenuraDia, fechasDeSemana as semanaDe } from './semana';
  import { CATS_TARJETA, RONDA, TIEMPOS, TODOS_TIEMPOS, COLACIONES, lugarDeReceta, cuentaRonda, elegidasTxt, mazoDe, repartirPorTiempos, tiemposTxt } from './tarjetas';
  import FiltrosRecetas from './FiltrosRecetas.svelte';
  import Borrador from './Borrador.svelte';
  import { AnfitrionIA } from '../ia';
  import type { EntradaSugerir } from './sugerir';
  import Plato from './Plato.svelte';
  import { esIlustracion } from './imagen';
  import Hoja from '../../core/Hoja.svelte';

  const hoy = fechaDe(0);
  // 0: esta semana. -1: la próxima (así cuenta fechasDeSemana).
  let semanaK = $state(nav.pantalla?.datos?.k === -1 ? -1 : 0);
  const dias = $derived(fechasDeSemana(semanaK));
  const BOWL = 'M4 11h16a8 8 0 0 1-16 0zM9 4v4M12 3v5M15 4v4';

  let recetas = $state<Receta[]>([]);
  let items = $state<ItemMenu[]>([]);
  let pasada = $state<ItemMenu[]>([]);
  let listo = $state(false);
  let uso = $state<Record<string, UsoReceta>>({});
  let fijos = $state<Fijo[]>([]);
  let sugs = $state<Sugerencia[]>([]);
  let hayHoy = $state<Hay[]>([]);
  let perfiles = $state<Record<'les' | 'jeff', PerfilComida>>({ les: perfilInicial('les'), jeff: perfilInicial('jeff') });

  // Vista de mes: puntos por día; tocar un día de esta semana o la próxima hace zoom a ese día.
  let itemsMes = $state<ItemMenu[]>([]);
  const mes = $derived(semanasDelMes(dias[3]));
  $effect(() => {
    if (tarjetas.vista !== 'mes') return;
    const fs = mes.flat().map((x) => x.f);
    menuDe(fs).then((m) => (itemsMes = m));
  });
  async function irADia(f: string) {
    const k = [0, -1].find((x) => semanaDe(x).includes(f));
    if (k == null) { avisos.mostrar('Ese día queda fuera de estas dos semanas'); return; }
    if (k !== semanaK) await cambiarSemana(k);
    dia = f; tarjetas.vista = 'dia';
  }
  const LLENURA_TXT = { vacio: 'libre', parcial: 'plan parcial', completo: 'plan completo' } as const;
  const LLENURA_MARCA = { vacio: '○', parcial: '◐', completo: '●' } as const;
  const cargarMenu = async () => { [items, pasada] = await Promise.all([menuDe(dias), menuDe(fechasDeSemana(semanaK + 1))]); };
  async function cambiarSemana(k: number) { semanaK = k; await cargarMenu(); }
  (async () => {
    await sembrarRecetas();
    let g;
    [recetas, perfiles, uso, fijos, sugs, g] = await Promise.all([listarRecetas(), leerPerfiles(), usoDeRecetas(), leerFijos(), sugerenciasDeFijos(hoy), leerHay(), cargarMenu()]);
    hayHoy = vigente(g, hoy);
    listo = true;
    // Desde el cuadro único: «sugiéreme el menú».
    if (nav.pantalla?.datos?.sugerir) abrirSugerir();
  })();

  const porId = $derived(new Map(recetas.map((r) => [r.id, r])));
  // Por tiempos: solo las recetas de los tiempos elegidos (desayuno y cena, sin bases, por ejemplo).
  const catsTiempos = $derived(tarjetas.porTiempos ? TODOS_TIEMPOS.filter((t) => tarjetas.tiempos.includes(t.l)).map((t) => t.cat) : null);
  const conColaciones = $derived(tarjetas.tiempos.includes('a') || tarjetas.tiempos.includes('p'));
  /** Una colación solo entra si su tiempo (AM o PM) está elegido. */
  const tiempoOk = (r: Receta) => r.cat !== 'Colación' || !tarjetas.porTiempos || tarjetas.tiempos.includes(lugarDeReceta(r)!);
  let buscar = $state('');
  const qBuscar = $derived(norm(buscar.trim()));
  const mazo = $derived(mazoDe(recetas.filter((r) => pasaFiltros(r, { ...filtros, foto: 'todo', guardadas: false }, perfiles, uso) && (!qBuscar || norm(r.n).includes(qBuscar)) && (!catsTiempos || catsTiempos.includes(r.cat)) && tiempoOk(r)), tarjetas.liked, tarjetas.passed, catsTiempos ? 'todo' : tarjetas.cat, uso, !!catsTiempos && conColaciones, fijos.map((f) => f.r), orden.cerca && hayReferenciaPorComida(perfiles) ? perfiles : undefined));
  // La ronda: cuántas decidiste desde que empezó y cuántas tiene (menos si quedan pocas).
  const inicio = $derived(Math.min(tarjetas.ronda, tarjetas.hist.length));
  const enRonda = $derived(tarjetas.hist.slice(inicio));
  const totalRonda = $derived(Math.min(RONDA, enRonda.length + mazo.length));
  const rondaLista = $derived(listo && enRonda.length >= totalRonda);
  const siRonda = $derived(enRonda.filter((h) => h.dir === 'yes').length);
  const visibles = $derived(rondaLista ? [] : mazo.slice(0, 3));
  function otraRonda() { tarjetas.ronda = tarjetas.hist.length; }
  const indice = $derived(indexar(items));
  const ver = $derived(numerosVisibles());
  // La bandeja muestra siempre todas tus elegidas; una puede ir en varios lugares. Se ve cuántas veces está en la semana.
  const enSemana = $derived(items.filter((m) => dias.includes(m.fecha)).flatMap((m) => [...new Set([m.r, m.rl, m.rj])]).filter((x): x is string => !!x).reduce((c, id) => c.set(id, (c.get(id) ?? 0) + 1), new Map<string, number>()));
  const elegidas = $derived(tarjetas.liked.map((id) => porId.get(id)).filter((r): r is Receta => !!r));
  const noElegidas = $derived(tarjetas.passed.map((id) => porId.get(id)).filter((r): r is Receta => !!r));
  const sel = $derived(tarjetas.sel ? porId.get(tarjetas.sel) : undefined);

  // Desde «Planear» se llega directo a Acomoda la semana y el mazo es la capa de encima («Agregar»).
  // Desde el Recetario es al revés: el mazo abajo y «Acomodar» encima. Así el gesto atrás vuelve a donde estabas.
  const base = !!nav.pantalla?.datos?.acomodar;
  const acomodando = $derived(base ? !nav.hojaEnPila('tj-mazo') : nav.hojaEnPila('tj-acomodar'));
  function irAcomodar() { if (base) nav.cerrar(); else nav.abrirHoja('tj-acomodar'); }
  function atras() { tarjetas.sel = null; nav.cerrar(); }
  function verMenu() {
    // Al menú de la semana que estabas acomodando, sin apilar otro menú si ya venías de ahí.
    if (nav.pila.some((c) => c.tipo === 'pantalla' && c.id === 'menu')) nav.cerrarHasta('menu');
    else if (!base) nav.cerrar();
    nav.reemplazar('menu', semanaK ? { k: semanaK } : undefined);
  }

  // ---------- El mazo ----------
  const sinMovimiento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Mientras la carta sale volando, un segundo toque no decide dos veces la misma.
  let decidiendo = false;
  async function decidir(dir: 'yes' | 'no') {
    const r = mazo[0];
    if (!r || decidiendo || rondaLista) return;
    decidiendo = true;
    try { await decidirUna(r, dir); } finally { decidiendo = false; }
  }
  async function decidirUna(r: Receta, dir: 'yes' | 'no') {
    const carta = document.querySelector<HTMLElement>('.tj-card[data-pos="0"]');
    if (carta && !sinMovimiento()) {
      carta.style.transition = 'transform .22s ease-out, opacity .22s';
      carta.style.transform = 'translateX(' + (dir === 'yes' ? 460 : -460) + 'px) rotate(' + (dir === 'yes' ? 22 : -22) + 'deg)';
      carta.style.opacity = '0';
      await new Promise((ok) => setTimeout(ok, 200));
    }
    (dir === 'yes' ? tarjetas.liked : tarjetas.passed).push(r.id);
    tarjetas.hist.push({ id: r.id, dir });
    await tick();
    document.querySelector<HTMLElement>('.tj-card[tabindex]')?.focus({ preventScroll: true });
  }
  function deshacerUna() {
    const h = tarjetas.hist.pop();
    if (!h) return;
    const lista = h.dir === 'yes' ? tarjetas.liked : tarjetas.passed;
    lista.splice(lista.indexOf(h.id), 1);
  }
  function consideraDeNuevo(id: string) {
    tarjetas.passed = tarjetas.passed.filter((x) => x !== id);
    tarjetas.hist = tarjetas.hist.filter((h) => h.id !== id);
  }

  // La foto de la carta de arriba se abre en grande. Las URL se sueltan al salir.
  const urlsFoto: Record<string, string> = {};
  function verFoto(r: Receta) {
    if (!r.img) return;
    const u = (urlsFoto[r.id] ??= URL.createObjectURL(r.img));
    visor.abrir([{ src: u, alt: (esIlustracion(r) ? 'Ilustración de ' : 'Foto de ') + r.n }]);
  }
  $effect(() => () => { for (const u of Object.values(urlsFoto)) URL.revokeObjectURL(u); });

  // Deslizar la carta de arriba
  let inicioX = 0, dx = 0, arrastrando = false;
  function abajo(e: PointerEvent) {
    if ((e.target as HTMLElement).closest('.tj-ver')) return;
    const c = e.currentTarget as HTMLElement;
    arrastrando = true; dx = 0; inicioX = e.clientX;
    c.setPointerCapture(e.pointerId);
    c.style.transition = 'none';
  }
  function mueve(e: PointerEvent) {
    if (!arrastrando) return;
    const c = e.currentTarget as HTMLElement;
    dx = e.clientX - inicioX;
    c.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 18 + 'deg)';
    (c.querySelector('.yes') as HTMLElement).style.opacity = String(Math.max(0, Math.min(1, dx / 90)));
    (c.querySelector('.no') as HTMLElement).style.opacity = String(Math.max(0, Math.min(1, -dx / 90)));
  }
  function suelta(e: PointerEvent) {
    if (!arrastrando) return;
    arrastrando = false;
    const c = e.currentTarget as HTMLElement;
    if (Math.abs(dx) > 90) decidir(dx > 0 ? 'yes' : 'no');
    else {
      c.style.transition = 'transform .2s';
      c.style.transform = '';
      (c.querySelector('.yes') as HTMLElement).style.opacity = '0';
      (c.querySelector('.no') as HTMLElement).style.opacity = '0';
    }
  }
  function tecla(e: KeyboardEvent) {
    if (e.key === 'ArrowRight') { e.preventDefault(); decidir('yes'); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); decidir('no'); }
  }

  // ---------- Acomodar en la semana ----------
  // Un día a la vez, con sus tiempos de comida como en el registro. Cada tiempo tiene «Agregar»:
  // vuelve a las tarjetas y lo que digas que sí va a ese tiempo, del día elegido en adelante.
  const LUGARES: LugarMenu[] = ['d', 'a', 'c', 'p', 'n'];
  const lugares = $derived(semanaK < 0 ? LUGARES.filter((l) => l !== 'a' && l !== 'p') : LUGARES);
  const primerDia = (ds: string[]) => ds.find((f) => f >= hoy) ?? ds[0];
  let dia = $state('');
  const pasado = $derived(dia < hoy);
  const delDia = $derived(items.filter((m) => m.fecha === dia));
  /** Un plato ya puesto que tocaste para moverlo a otro lugar o a otro día. */
  let moviendo = $state<{ f: string; l: LugarMenu } | null>(null);
  /** Con un plato tomado: copiarlo en vez de moverlo (el original se queda). */
  let copiando = $state(false);
  /** Días de la semana donde entra lo que eliges con tarjetas por tiempos. Vacío = todos los que faltan. */
  let diasPlan = $state<string[]>([]);
  const diasElegidos = $derived(diasPlan.filter((f) => dias.includes(f) && f >= hoy));
  function alternarDiaPlan(f: string) { diasPlan = diasPlan.includes(f) ? diasPlan.filter((x) => x !== f) : [...diasPlan, f]; }
  /** Lunes a viernes de lo que falta de la semana. */
  function soloEntreSemana() { diasPlan = dias.slice(0, 5).filter((f) => f >= hoy); }
  /** La tabla y la tira de días muestran solo los días que elegiste planear; los que ya tienen algo siguen a la vista. */
  const diasVista = $derived(diasElegidos.length ? dias.filter((f) => diasElegidos.includes(f) || items.some((m) => m.fecha === f)) : dias);
  $effect(() => { if (!diasVista.includes(dia)) dia = primerDia(diasVista); });
  let opcionesPlan = $state(false);
  const tiemposTxtPlan = $derived(tiemposTxt(tarjetas.tiempos).replace(/^./, (c) => c.toUpperCase()) || 'Ningún tiempo');
  const diasTxtPlan = $derived(diasElegidos.length ? (diasElegidos.length === 5 && diasElegidos.every((f) => dias.slice(0, 5).includes(f)) ? 'lunes a viernes' : diasElegidos.length + (diasElegidos.length === 1 ? ' día' : ' días')) : 'los días que faltan');
  async function quitarPlato() {
    const de = moviendo;
    moviendo = null;
    if (!de) return;
    const m = indice.get(llave(de.f, de.l));
    if (!m || de.f < hoy) return;
    const antes = structuredClone($state.snapshot(items.filter((x) => x.fecha === de.f))) as ItemMenu[];
    await reponerMenu([de.f], antes.filter((x) => x.lugar !== de.l));
    await cargarMenu();
    avisos.deshacer(platoTxt(m) + ' salió de ' + nombreDia(de.f).toLowerCase() + ' (sigue en tus elegidas)', async () => { await reponerMenu([de.f], antes); await cargarMenu(); });
  }

  async function colocar(id: string, f: string, l: LugarMenu) {
    const r = porId.get(id);
    if (!r || f < hoy) return;
    const antes = structuredClone($state.snapshot(items.filter((m) => m.fecha === f))) as ItemMenu[];
    await ponerEnMenu(itemDos(f, l, r));
    await cargarMenu();
    // Sigue elegida: puedes tocar más lugares para repetirla. Tócala otra vez para soltarla.
    avisos.deshacer(r.n + ': ' + nombreDia(f).toLowerCase() + ', ' + NOMBRE_LUGAR[l].toLowerCase(), async () => { await reponerMenu([f], antes); await cargarMenu(); });
  }
  /** Mueve un plato puesto; si el lugar de destino tiene algo, se intercambian. */
  async function mover(de: { f: string; l: LugarMenu }, f: string, l: LugarMenu) {
    moviendo = null;
    const copia = copiando;
    copiando = false;
    if (f < hoy || (!copia && de.f < hoy) || (de.f === f && de.l === l)) return;
    const m = indice.get(llave(de.f, de.l));
    if (!m) return;
    const fechas = [...new Set([de.f, f])];
    const antes = structuredClone($state.snapshot(items.filter((x) => fechas.includes(x.fecha)))) as ItemMenu[];
    const otro = indice.get(llave(f, l));
    const quedan = antes.filter((x) => !(!copia && x.fecha === de.f && x.lugar === de.l) && !(x.fecha === f && x.lugar === l));
    const nuevos = [...quedan, { ...structuredClone($state.snapshot(m)), fecha: f, lugar: l } as ItemMenu];
    if (otro && !copia) nuevos.push({ ...structuredClone($state.snapshot(otro)), fecha: de.f, lugar: de.l } as ItemMenu);
    await reponerMenu(fechas, nuevos);
    await cargarMenu();
    avisos.deshacer((copia ? 'Copiado: ' : '') + platoTxt(m) + ': ' + nombreDia(f).toLowerCase() + ', ' + NOMBRE_LUGAR[l].toLowerCase(), async () => { await reponerMenu(fechas, antes); await cargarMenu(); });
  }
  function tocaCelda(f: string, l: LugarMenu) {
    if (moviendo) { mover(moviendo, f, l); return; }
    if (tarjetas.sel) { colocar(tarjetas.sel, f, l); return; }
    if (indice.get(llave(f, l))) { moviendo = { f, l }; return; }
    avisos.mostrar('Toca «Agregar» o primero una de tus elegidas');
  }
  async function reiniciarDia() {
    const f = dia;
    const antes = structuredClone($state.snapshot(items.filter((m) => m.fecha === f))) as ItemMenu[];
    if (!antes.length || f < hoy) return;
    moviendo = null;
    await reponerMenu([f], []);
    await cargarMenu();
    avisos.deshacer(nombreDia(f) + ' quedó libre para planear', async () => { await reponerMenu([f], antes); await cargarMenu(); });
  }
  /** «Agregar» en un tiempo de comida: vuelve a las tarjetas de ese tipo. */
  function agregar(l: LugarMenu) {
    tarjetas.porTiempos = null;
    tarjetas.destino = { l, f: dia, desde: tarjetas.liked.length };
    tarjetas.ronda = tarjetas.hist.length;
    tarjetas.cat = l === 'd' ? 'Desayuno' : l === 'c' ? 'Comida' : l === 'n' ? 'Cena' : 'todo';
    tarjetas.sel = null; moviendo = null;
    if (base) nav.abrirHoja('tj-mazo'); else nav.cerrar();
  }
  const nuevasDestino = $derived(tarjetas.destino ? tarjetas.liked.slice(tarjetas.destino.desde).map((id) => porId.get(id)).filter((r): r is Receta => !!r) : []);
  /** Pone las que dijiste que sí en ese tiempo de comida, en los días libres desde el elegido. */
  async function ponerDestino() {
    const d = tarjetas.destino, nuevas = nuevasDestino;
    if (!d) return;
    tarjetas.destino = null;
    const libres = dias.filter((f) => f >= d.f && f >= hoy && !indice.get(llave(f, d.l)));
    const filas = nuevas.slice(0, libres.length).map((r, i) => itemDos(libres[i], d.l, r));
    const antes = structuredClone($state.snapshot(items)) as ItemMenu[];
    if (filas.length) await ponerVariosEnMenu(filas);
    await cargarMenu();
    dia = d.f;
    irAcomodar();
    const sobran = nuevas.length - filas.length;
    if (filas.length) avisos.deshacer(filas.length + (filas.length === 1 ? ' receta puesta en ' : ' recetas puestas en ') + NOMBRE_LUGAR[d.l].toLowerCase() + (sobran ? '. ' + sobran + ' quedaron en tus elegidas' : ''), async () => { await reponerMenu(dias, antes.filter((m) => dias.includes(m.fecha))); await cargarMenu(); });
    else avisos.mostrar('No hay ' + NOMBRE_LUGAR[d.l].toLowerCase() + ' libre desde ese día. Quedaron en tus elegidas.');
  }
  // ---------- Planear por tiempos ----------
  // Eliges qué tiempos planear; las tarjetas muestran solo esos y cada sí va a su tiempo en el siguiente día libre.
  function alternarTiempo(l: LugarMenu) {
    tarjetas.tiempos = tarjetas.tiempos.includes(l) ? tarjetas.tiempos.filter((x) => x !== l) : TODOS_TIEMPOS.map((t) => t.l).filter((x) => x === l || tarjetas.tiempos.includes(x));
  }
  function elegirPorTiempos() {
    if (!tarjetas.tiempos.length) { avisos.mostrar('Elige al menos un tiempo de comida'); return; }
    tarjetas.destino = null; tarjetas.sel = null; moviendo = null;
    tarjetas.porTiempos = { desde: tarjetas.liked.length };
    tarjetas.ronda = tarjetas.hist.length;
    if (base) nav.abrirHoja('tj-mazo'); else nav.cerrar();
  }
  const nuevasTiempos = $derived(tarjetas.porTiempos ? tarjetas.liked.slice(tarjetas.porTiempos.desde).map((id) => porId.get(id)).filter((r): r is Receta => !!r) : []);
  async function ponerPorTiempos() {
    const nuevas = nuevasTiempos;
    tarjetas.porTiempos = null;
    const libres = dias.filter((f) => f >= hoy && (!diasElegidos.length || diasElegidos.includes(f)));
    const { puestas, sobran } = repartirPorTiempos(nuevas, libres, (f, l) => !!indice.get(llave(f, l)));
    const antes = structuredClone($state.snapshot(items)) as ItemMenu[];
    if (puestas.length) await ponerVariosEnMenu(puestas.map((p) => itemDos(p.f, p.l, p.r)));
    await cargarMenu();
    tarjetas.vista = 'semana';
    irAcomodar();
    await tick();
    document.querySelector('.tj-tabla')?.scrollIntoView({ block: 'center' });
    const extra = sobran.length ? '. ' + sobran.length + (sobran.length === 1 ? ' quedó en tus elegidas' : ' quedaron en tus elegidas') : '';
    if (puestas.length) avisos.deshacer(puestas.length + (puestas.length === 1 ? ' receta puesta en la semana' : ' recetas puestas en la semana') + extra, async () => { await reponerMenu(libres, antes.filter((m) => libres.includes(m.fecha))); await cargarMenu(); });
    else if (nuevas.length) avisos.mostrar('No quedaba lugar libre en esos tiempos. Quedaron en tus elegidas.');
  }
  /** En la tabla, un lugar libre sin nada elegido abre las tarjetas de ese tiempo para ese día. */
  function tocaTabla(f: string, l: LugarMenu) {
    if (!moviendo && !tarjetas.sel && !indice.get(llave(f, l))) { dia = f; agregar(l); return; }
    tocaCelda(f, l);
  }
  const columnas = $derived(TODOS_TIEMPOS.filter((t) => tarjetas.tiempos.includes(t.l)).length ? TODOS_TIEMPOS.filter((t) => tarjetas.tiempos.includes(t.l)) : TIEMPOS);
  let verColaciones = $state(false);

  // ---------- Repetir la semana anterior y dejar lo libre por decidir ----------
  let modoRepetir = $state<'libres' | 'todo'>('libres');
  const cambiosRep = $derived(cambiosRepetir(pasada, items, hoy, modoRepetir));
  const repetirTxt = $derived(semanaK ? 'Repetir esta semana' : 'Repetir semana pasada');
  function abrirRepetir() { modoRepetir = 'libres'; moviendo = null; nav.abrirHoja('tj-rp'); }
  async function repetir() {
    const cs = cambiosRep;
    if (!cs.length) return;
    nav.cerrar();
    const antes = structuredClone($state.snapshot(items)) as ItemMenu[];
    const fechas = [...new Set(cs.map((c) => c.fecha))];
    await ponerVariosEnMenu(cs);
    await cargarMenu();
    avisos.deshacer('Se copiaron ' + cs.length + (cs.length === 1 ? ' comida' : ' comidas') + (semanaK ? ' de esta semana' : ' de la semana pasada'), async () => { await reponerMenu(fechas, antes.filter((m) => fechas.includes(m.fecha))); await cargarMenu(); });
  }
  async function libresPorDecidir() {
    const fechas = dias.filter((f) => f >= hoy);
    const filas = fechas.flatMap((f) => COMIDAS_MENU.filter((c) => !indice.has(llave(f, c.l))).map((c) => itemDecidir(f, c.l)));
    if (!filas.length) { avisos.mostrar('No había comidas libres'); return; }
    const antes = structuredClone($state.snapshot(items)) as ItemMenu[];
    await ponerVariosEnMenu(filas);
    await cargarMenu();
    avisos.deshacer(filas.length + (filas.length === 1 ? ' comida queda por decidir' : ' comidas quedan por decidir'), async () => { await reponerMenu(fechas, antes.filter((m) => fechas.includes(m.fecha))); await cargarMenu(); });
  }

  // ---------- Mis fijos: lo que se repite ----------
  const recetaPorId = $derived(Object.fromEntries(recetas.map((r) => [r.id, r])) as Record<string, Receta>);
  const sug = $derived(sugs.find((x) => recetaPorId[x.r]));
  const cambiosFj = $derived(cambiosFijos(fijos, recetaPorId, dias, (f, l) => indice.has(llave(f, l)), hoy));
  async function ponerFijos(lista: Fijo[]) { fijos = lista; await guardarFijos($state.snapshot(lista) as Fijo[]); }
  async function aceptarSug() {
    const s = sug;
    if (!s) return;
    const antes = $state.snapshot(fijos) as Fijo[];
    await ponerFijos([...antes, await nuevoFijo(s.r, hoy)]);
    sugs = sugs.filter((x) => x !== s);
    contarSugerencia('fijo', true);
    avisos.deshacer('«' + recetaPorId[s.r].n + '» quedó en mis fijos', () => ponerFijos(antes));
  }
  async function rechazarSug() {
    const s = sug;
    if (!s) return;
    await silenciarSugerencia(s.r, hoy);
    sugs = sugs.filter((x) => x !== s);
    contarSugerencia('fijo', false);
  }
  function quitarFijo(id: string) {
    const antes = $state.snapshot(fijos) as Fijo[];
    ponerFijos(antes.filter((f) => f.r !== id));
    avisos.deshacer('«' + (recetaPorId[id]?.n ?? 'La receta') + '» salió de mis fijos', () => ponerFijos(antes));
  }
  function abrirFijos() { moviendo = null; nav.abrirHoja('tj-fj'); }
  async function repetirFijos() {
    const cs = cambiosFj;
    if (!cs.length) return;
    nav.cerrar();
    const antes = structuredClone($state.snapshot(items)) as ItemMenu[];
    const fechas = [...new Set(cs.map((c) => c.f))];
    await ponerVariosEnMenu(cs.map((c) => itemDos(c.f, c.l, c.r)));
    await cargarMenu();
    avisos.deshacer('Puse ' + cs.length + (cs.length === 1 ? ' fijo' : ' fijos') + ' en la semana', async () => { await reponerMenu(fechas, antes.filter((m) => fechas.includes(m.fecha))); await cargarMenu(); });
  }

  // ---------- Sugerir menú: un borrador con reglas; la IA solo si la activaste ----------
  let rapido = $state(false);
  let entradaSug = $state.raw<EntradaSugerir | null>(null);
  const diasParaSugerir = $derived(dias.filter((f) => f >= hoy && (!diasElegidos.length || diasElegidos.includes(f))));
  const entradaDe = (maxMin?: number): EntradaSugerir => ({
    recetas, perfiles, uso, fijos, dias: diasParaSugerir, tiempos: [...tarjetas.tiempos], hoy, hay: $state.snapshot(hayHoy) as Hay[],
    ocupado: (f, l) => indice.has(llave(f, l)),
    yaEnMenu: items.flatMap((m) => [m.r, m.rl, m.rj]).filter((x): x is string => !!x), maxMin, cerca: orden.cerca
  });
  function abrirSugerir() {
    if (!tarjetas.tiempos.length) { avisos.mostrar('Elige al menos un tiempo de comida'); return; }
    moviendo = null; rapido = false;
    entradaSug = entradaDe();
    nav.abrirHoja('tj-sg');
  }
  function alternarRapido() { rapido = !rapido; entradaSug = entradaDe(rapido ? 30 : undefined); }
  async function usarBorrador(filas: ItemMenu[]) {
    if (!filas.length) return;
    nav.cerrar();
    const fechas = [...new Set(filas.map((x) => x.fecha))];
    const antes = structuredClone($state.snapshot(items)) as ItemMenu[];
    await ponerVariosEnMenu(filas);
    await cargarMenu();
    tarjetas.vista = 'semana';
    avisos.deshacer(filas.length + (filas.length === 1 ? ' comida puesta' : ' comidas puestas') + ' en el menú', async () => { await reponerMenu(fechas, antes.filter((m) => fechas.includes(m.fecha))); await cargarMenu(); });
  }

  const colorDe = (m: ItemMenu | undefined) => {
    if (!m) return '';
    if (m.t === 'takeout') return 'var(--rose)';
    const r = porId.get(m.r ?? m.rl ?? '');
    return r ? CAT_COLOR[r.cat] : 'var(--muted)';
  };

  // Arrastrar (con dedo o ratón) una elegida a un lugar, o un plato puesto a otro lugar o a otro día.
  // Sin arrastre, un toque selecciona.
  let st: { x: number; y: number; id?: string; de?: { f: string; l: LugarMenu }; chip: HTMLElement; movido: boolean } | null = null;
  let fantasma: HTMLElement | null = null;
  let caliente: Element | null = null;
  const destinoEn = (x: number, y: number) => {
    const c = document.elementFromPoint(x, y)?.closest('.tj-cell, .tj-dia') as HTMLButtonElement | null;
    if (!c || c.disabled) return null;
    if (c.classList.contains('tj-dia') && !st?.de) return null;
    return c;
  };
  function chipAbajo(e: PointerEvent) {
    const chip = (e.target as HTMLElement).closest<HTMLElement>('.tj-chip, .tj-asa');
    if (!chip) return;
    const de = chip.dataset.mf ? { f: chip.dataset.mf, l: chip.dataset.ml as LugarMenu } : undefined;
    st = { x: e.clientX, y: e.clientY, id: chip.dataset.id, de, chip, movido: false };
    chip.setPointerCapture(e.pointerId);
  }
  function chipMueve(e: PointerEvent) {
    if (!st) return;
    if (!st.movido && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 6) {
      st.movido = true;
      fantasma = document.createElement('div');
      fantasma.className = 'tj-ghost';
      fantasma.textContent = st.chip.dataset.n ?? st.chip.textContent;
      fantasma.style.setProperty('--c', st.chip.style.getPropertyValue('--c'));
      document.body.appendChild(fantasma);
    }
    if (!st.movido || !fantasma) return;
    fantasma.style.left = e.clientX + 'px';
    fantasma.style.top = e.clientY + 'px';
    const c = destinoEn(e.clientX, e.clientY);
    if (caliente && caliente !== c) caliente.classList.remove('hot');
    caliente = c;
    c?.classList.add('hot');
  }
  function chipSuelta(e: PointerEvent) {
    if (!st) return;
    const s = st;
    const c = s.movido ? destinoEn(e.clientX, e.clientY) : null;
    st = null;
    fantasma?.remove(); fantasma = null;
    caliente?.classList.remove('hot'); caliente = null;
    if (s.movido) {
      if (!c) return;
      if (s.de) mover(s.de, c.dataset.f!, (c.dataset.l as LugarMenu) ?? s.de.l);
      else if (s.id) colocar(s.id, c.dataset.f!, c.dataset.l as LugarMenu);
    } else if (s.de) moviendo = moviendo && moviendo.f === s.de.f && moviendo.l === s.de.l ? null : s.de;
    else if (s.id) alternar(s.id);
  }
  function chipCancela() { st = null; fantasma?.remove(); fantasma = null; caliente?.classList.remove('hot'); }
  async function alternar(id: string) {
    moviendo = null;
    tarjetas.sel = tarjetas.sel === id ? null : id;
    await tick();
    document.querySelector<HTMLElement>('.tj-chip[data-id="' + id + '"]')?.focus();
  }
  function chipTecla(e: KeyboardEvent) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const chip = (e.target as HTMLElement).closest<HTMLElement>('.tj-chip');
    if (!chip) return;
    e.preventDefault();
    alternar(chip.dataset.id!);
  }
  function tocaDia(f: string) { dia = f; }
  const ayudaAcomodar = $derived(
    moviendo ? 'Toca otro lugar o cambia de día para ' + (copiando ? 'copiar' : 'mover') + ' «' + platoTxt(indice.get(llave(moviendo.f, moviendo.l))!) + '».'
    : sel ? 'Toca uno o varios lugares para «' + sel.n + '». Tócala otra vez para soltarla.'
    : tarjetas.vista === 'semana' ? 'Toca un lugar libre para elegir con tarjetas, o una de tus elegidas y luego su lugar. Para mover un plato, tócalo y luego toca otro lugar.'
    : 'Toca «Agregar» en un tiempo de comida para elegir con tarjetas. Arrastra un plato por ⠿ para moverlo de lugar o de día.'
  );

  const ingTxt = (r: Receta) => r.ing.slice(0, 3).map((x) => x[2]).join(', ');
  const metaTxt = (r: Receta) => r.y + (r.y > 1 ? ' porciones' : ' porción') + (r.t ? ' · ' + r.t : '') + (ver && r.k != null ? ' · ' + Math.round(r.k) + ' kcal aprox.' : '');
</script>

<header class="cur-head">
  <button class="back" aria-label="Volver" onclick={atras}>‹ Volver</button>
  {#if !acomodando}
    <span class="tj-sw"><span id="tj-sw-l">Fotos</span><button class="sw" role="switch" aria-checked={tarjetas.fotos} aria-labelledby="tj-sw-l" onclick={() => (tarjetas.fotos = !tarjetas.fotos)}><i></i></button></span>
  {/if}
</header>

{#if !acomodando}
  <div class="screen">
    <div class="tl-head">
      <h2 tabindex="-1">Elegir con tarjetas</h2>
      <p class="seg-help">Rondas de {RONDA} tarjetas para {semanaK ? 'la próxima semana' : 'esta semana'}. Derecha: sí. Izquierda: no.</p>
    </div>
    {#if tarjetas.porTiempos}
      <div class="rc-pick"><span><small>Eliges para</small><b>{tiemposTxt(tarjetas.tiempos).replace(/^./, (c) => c.toUpperCase())} · {semanaK ? 'la próxima semana' : 'esta semana'}</b><em>Cada sí va a su tiempo, en el siguiente día libre.</em></span><button onclick={() => (tarjetas.porTiempos = null)}>Cancelar</button></div>
    {/if}
    {#if tarjetas.destino}
      <div class="rc-pick"><span><small>Eliges para</small><b>{NOMBRE_LUGAR[tarjetas.destino.l]} · desde el {nombreDia(tarjetas.destino.f).toLowerCase()} {numeroDia(tarjetas.destino.f)}</b><em>Lo que digas que sí va a ese tiempo, en los días libres.</em></span><button onclick={() => (tarjetas.destino = null)}>Cancelar</button></div>
    {/if}
    {#if !tarjetas.porTiempos}<div class="m-chips tj-cats" aria-label="Tipo de receta">
      {#each [['todo', 'Todas'], ...CATS_TARJETA.map((c) => [c, c === 'Base' ? 'Bases' : c])] as [k, t] (k)}
        <button class:on={tarjetas.cat === k} aria-pressed={tarjetas.cat === k} onclick={() => (tarjetas.cat = k)}>{t}</button>
      {/each}
    </div>{/if}
    <label class="rc-search">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
      <input type="search" placeholder="Buscar por nombre" aria-label="Buscar receta por nombre" bind:value={buscar} />
    </label>
    <FiltrosRecetas {recetas} {perfiles} />
    {#if hayReferenciaPorComida(perfiles)}
      <Interruptor id="tj-cerca" encendido={orden.cerca} titulo="Acerca a mis referencias" detalle="Pone antes las recetas más cerca de la referencia por comida de tu perfil. Solo cambia el orden: no esconde ninguna." onchange={() => (orden.cerca = !orden.cerca)} />
    {/if}
    <div class="tj-stack">
      {#if listo && !mazo.length}
        <div class="tj-empty">
          <b>No quedan tarjetas{tarjetas.cat === 'todo' && filtros.origen === 'todo' && !filtros.sinLes && !filtros.sinJeff && filtros.uso === 'todo' ? '' : ' con estos filtros'}{qBuscar ? ' con «' + buscar.trim() + '»' : ''}.</b>
          <p>{tarjetas.liked.length ? 'Ya puedes acomodar las que elegiste en la semana.' : 'Puedes cambiar los filtros o volver a ver las que dijiste que no.'}</p>
        </div>
      {:else if rondaLista}
        <div class="tj-empty">
          <b>Ronda lista. {siRonda ? 'Elegiste ' + siRonda + '.' : 'Esta vez no elegiste ninguna.'}</b>
          <p>{tarjetas.destino ? 'Puedes ponerlas en el menú o hacer otra ronda.' : 'Puedes acomodar tus elegidas o hacer otra ronda.'}</p>
          <button class="ghost" onclick={otraRonda}>Otra ronda</button>
        </div>
      {/if}
      {#each [...visibles].reverse() as r (r.id)}
        {@const pos = visibles.indexOf(r)}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <article
          class="tj-card"
          data-pos={pos}
          style:--c={CAT_COLOR[r.cat]}
          tabindex={pos === 0 ? 0 : undefined}
          aria-label={pos === 0 ? r.n + ', ' + r.cat.toLowerCase() + '. Flecha derecha para sí, flecha izquierda para no.' : undefined}
          aria-hidden={pos === 0 ? undefined : 'true'}
          onpointerdown={pos === 0 ? abajo : undefined}
          onpointermove={pos === 0 ? mueve : undefined}
          onpointerup={pos === 0 ? suelta : undefined}
          onpointercancel={pos === 0 ? suelta : undefined}
          onkeydown={pos === 0 ? tecla : undefined}
        >
          {#if tarjetas.fotos}
            <div class="tj-img">
              <Plato receta={r} />
              {#if pos === 0 && r.img}
                <button class="tj-ver" aria-label={'Ver la foto en grande: ' + r.n} onclick={() => verFoto(r)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" /></svg>
                </button>
              {/if}
            </div>
          {:else}
            <div class="tj-img tj-ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={BOWL} /></svg></div>
          {/if}
          <div class="tj-info">
            <span class="rc-ty">{r.cat}</span>
            <b>{r.n}</b>
            <small>{metaTxt(r)}</small>
            <small>Lleva: {ingTxt(r)}</small>
          </div>
          <span class="tj-stamp yes" aria-hidden="true">SÍ</span><span class="tj-stamp no" aria-hidden="true">NO</span>
        </article>
      {/each}
    </div>
    <p class="tj-count" aria-live="polite">{cuentaRonda(enRonda.length, totalRonda, siRonda)}</p>
    <div class="tj-btns">
      <button class="tj-b no" disabled={!visibles.length} onclick={() => decidir('no')}>No</button>
      <button class="link-btn" disabled={!tarjetas.hist.length} onclick={deshacerUna}>Deshacer</button>
      <button class="tj-b yes" disabled={!visibles.length} onclick={() => decidir('yes')}>Sí</button>
    </div>
    {#if tarjetas.porTiempos}
      <button class="start" onclick={ponerPorTiempos}>{nuevasTiempos.length ? 'Poner en la semana (' + nuevasTiempos.length + ')' : 'Volver sin agregar'}</button>
    {:else if tarjetas.destino}
      <button class="start" onclick={ponerDestino}>{nuevasDestino.length ? 'Poner en ' + NOMBRE_LUGAR[tarjetas.destino.l].toLowerCase() + ' (' + nuevasDestino.length + ')' : 'Volver sin agregar'}</button>
    {:else}
      <button class={rondaLista && tarjetas.liked.length ? 'start' : 'ghost'} onclick={irAcomodar}>{elegidasTxt(tarjetas.liked.length)}</button>
    {/if}
    <p class="tool-note">El tipo es opcional: unas quesadillas de cena también pueden ser desayuno. Con «Todas» ves todo. Elegir una receta aquí no cambia el menú hasta que la acomodas.</p>
  </div>
{:else}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="screen" onpointerdown={chipAbajo} onpointermove={chipMueve} onpointerup={chipSuelta} onpointercancel={chipCancela} onkeydown={chipTecla}>
    <div class="tl-head">
      <h2 tabindex="-1">Acomoda la semana</h2>
      <div class="m-chips" role="radiogroup" aria-label="Qué semana">
        {#each [[0, 'Esta semana'], [-1, 'Próxima semana']] as const as [k, t] (k)}<button role="radio" aria-checked={semanaK === k} class:on={semanaK === k} onclick={() => cambiarSemana(k)}>{t}</button>{/each}
      </div>
    </div>
    <section class="tj-plan" aria-labelledby="tj-plan-t">
      <div class="tj-plan-h">
        <span><b id="tj-plan-t">Llenar la semana</b><small>{tiemposTxtPlan} · {diasTxtPlan}</small></span>
        <button class="link-btn" aria-expanded={opcionesPlan} aria-controls="tj-opciones" onclick={() => (opcionesPlan = !opcionesPlan)}>{opcionesPlan ? 'Listo' : 'Cambiar'}</button>
      </div>
      <div class="tj-opciones" id="tj-opciones" hidden={!opcionesPlan}>
        <b id="tj-tiempos-t">¿Qué tiempos quieres planear?</b>
        <div class="m-chips" role="group" aria-labelledby="tj-tiempos-t">
          {#each TIEMPOS as t (t.l)}<button class:on={tarjetas.tiempos.includes(t.l)} aria-pressed={tarjetas.tiempos.includes(t.l)} onclick={() => alternarTiempo(t.l)}>{t.n}</button>{/each}
        </div>
        <button class="link-btn" aria-expanded={verColaciones} aria-controls="tj-col" onclick={() => (verColaciones = !verColaciones)}>Colaciones {verColaciones ? '▴' : '▾'}</button>
        <div class="m-chips" id="tj-col" role="group" aria-label="Colaciones" hidden={!verColaciones}>
          {#each COLACIONES as t (t.l)}<button class:on={tarjetas.tiempos.includes(t.l)} aria-pressed={tarjetas.tiempos.includes(t.l)} onclick={() => alternarTiempo(t.l)}>{t.n}</button>{/each}
        </div>
        <b id="tj-dias-t">¿En qué días?</b>
        <div class="m-chips" role="group" aria-labelledby="tj-dias-t">
          {#each dias as f, i (f)}<button class:on={diasElegidos.includes(f)} aria-pressed={diasElegidos.includes(f)} disabled={f < hoy} aria-label={nombreDia(f) + ' ' + numeroDia(f)} onclick={() => alternarDiaPlan(f)}>{LETRA_DIA[i]} {numeroDia(f)}</button>{/each}
        </div>
        <button class="link-btn" onclick={soloEntreSemana}>Solo lunes a viernes</button>
        <small>{diasElegidos.length ? diasElegidos.length + (diasElegidos.length === 1 ? ' día elegido.' : ' días elegidos.') + ' La tabla muestra solo esos.' : 'Sin elegir días, entran en los que faltan de la semana.'}</small>
      </div>
      <button class="start" disabled={!tarjetas.tiempos.length} onclick={elegirPorTiempos}>Elegir con tarjetas</button>
      <div class="tj-ayudas" role="group" aria-label="Otras formas de llenarla">
        <button class="tj-ayuda" onclick={abrirSugerir}>Sugerir menú</button>
        <button class="tj-ayuda" onclick={abrirRepetir}>{repetirTxt}</button>
        <button class="tj-ayuda" onclick={abrirFijos}>Mis fijos{fijos.length ? ' (' + fijos.length + ')' : ''}{sug ? ' · 1 idea' : ''}</button>
      </div>
    </section>
    <div class="m-chips" role="radiogroup" aria-label="Cómo ver">
      {#each [['mes', 'Mes'], ['semana', 'Toda la semana'], ['dia', 'Un día']] as const as [v, t] (v)}<button role="radio" aria-checked={tarjetas.vista === v} class:on={tarjetas.vista === v} onclick={() => { tarjetas.vista = v; moviendo = null; }}>{t}</button>{/each}
    </div>
    <p class="seg-help" aria-live="polite">{ayudaAcomodar}</p>
    <!-- Fija arriba de la tabla al bajar: no hay que ir a buscar tus elegidas (y el aviso de Deshacer no la tapa). -->
    {#if elegidas.length}<div class="tj-bandeja">
      <h4 class="pat-sub">Tus elegidas</h4>
      <div class="tj-pool" role="group" aria-label="Tus tarjetas elegidas">
        {#each elegidas as r (r.id)}
          {@const on = tarjetas.sel === r.id}
          <button class="tj-chip" class:on data-id={r.id} aria-pressed={on} style:--c={CAT_COLOR[r.cat]}><i></i>{r.n}{#if enSemana.get(r.id)}<small class="tj-veces">×{enSemana.get(r.id)}<span class="sr-only"> en la semana</span></small>{/if}</button>
        {/each}
      </div>
    </div>{/if}
    {#if tarjetas.vista === 'mes'}
      <section class="tj-mes" aria-label={'Mes de ' + nombreMes(dias[3])}>
        <h3 class="tj-dia-t">{nombreMes(dias[3])}</h3>
        <div class="tj-mes-g" role="grid">
          <div class="tj-mes-r" role="row">{#each LETRA_DIA as l, i (i)}<span role="columnheader">{l}</span>{/each}</div>
          {#each mes as sem, i (i)}
            <div class="tj-mes-r" role="row">
              {#each sem as c (c.f)}
                {@const ll = llenuraDia(itemsMes, c.f)}
                <button role="gridcell" class="tj-mes-d" class:fuera={c.fuera} class:hoy={c.f === hoy} data-f={c.f} aria-label={nombreDia(c.f) + ' ' + numeroDia(c.f) + ': ' + LLENURA_TXT[ll]} onclick={() => irADia(c.f)}>{numeroDia(c.f)}<i aria-hidden="true">{LLENURA_MARCA[ll]}</i></button>
              {/each}
            </div>
          {/each}
        </div>
        <p class="tool-note">● plan completo · ◐ parcial · ○ libre. Toca un día para acercarlo.</p>
      </section>
    {:else if tarjetas.vista === 'semana'}
      <div class="tj-tabla-w">
        <table class="tj-tabla" style:--cols={columnas.length}>
          <thead><tr><th scope="col"><span class="sr-only">Día</span></th>{#each columnas as t (t.l)}<th scope="col">{t.n}</th>{/each}</tr></thead>
          <tbody>
            {#each diasVista as f (f)}
              <tr class:hoy={f === hoy}>
                <th scope="row" class:past={f < hoy}>{LETRA_DIA[dias.indexOf(f)]}<b>{numeroDia(f)}</b></th>
                {#each columnas as t (t.l)}
                  {@const m = indice.get(llave(f, t.l))}
                  {@const mov = !!moviendo && moviendo.f === f && moviendo.l === t.l}
                  <td style:--c={colorDe(m)}><button class="tj-cell tj-tc" class:f={!!m} class:on={mov} data-f={f} data-l={t.l} disabled={f < hoy} aria-pressed={m ? mov : undefined} aria-label={nombreDia(f) + ' ' + numeroDia(f) + ', ' + t.n.toLowerCase() + ': ' + (m ? platoTxt(m) : 'libre')} onclick={() => tocaTabla(f, t.l)}><span>{m ? platoTxt(m) : f < hoy ? '' : 'Libre'}</span></button></td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
    <div class="tj-dias" role="radiogroup" aria-label="Día">
      {#each diasVista as f (f)}
        {@const i = dias.indexOf(f)}
        {@const n = items.filter((m) => m.fecha === f).length}
        <button class="tj-dia" role="radio" aria-checked={dia === f} class:on={dia === f} class:past={f < hoy} data-f={f} aria-label={nombreDia(f) + ' ' + numeroDia(f) + (n ? ', ' + n + (n === 1 ? ' comida' : ' comidas') : ', libre')} onclick={() => tocaDia(f)}>{LETRA_DIA[i]}<b>{numeroDia(f)}</b><i class:f={n > 0}></i></button>
      {/each}
    </div>
    <h3 class="tj-dia-t">{etiquetaFecha(dia)}{dia === hoy ? ' · hoy' : ''}</h3>
    <div class="group tj-dia-lista">
      {#each lugares as l (l)}
        {@const m = indice.get(llave(dia, l))}
        {@const mov = !!moviendo && moviendo.f === dia && moviendo.l === l}
        <div class="tj-slot" style:--c={colorDe(m)}>
          <span class="tj-lug">{NOMBRE_LUGAR[l]}</span>
          <div class="tj-slot-r">
            {#if m && !pasado}<span class="tj-asa" data-mf={dia} data-ml={l} data-n={platoTxt(m)} style:--c={colorDe(m)} aria-hidden="true">⠿</span>{/if}
            <button class="tj-cell" class:f={!!m} class:on={mov} data-f={dia} data-l={l} disabled={pasado} aria-pressed={m ? mov : undefined} aria-label={nombreDia(dia) + ' ' + numeroDia(dia) + ', ' + NOMBRE_LUGAR[l].toLowerCase() + ': ' + (m ? platoTxt(m) : 'libre')} onclick={() => tocaCelda(dia, l)}><i></i><span>{m ? platoTxt(m) : 'Libre'}</span></button>
            {#if !pasado}<button class="tj-add" aria-label={'Agregar a ' + NOMBRE_LUGAR[l].toLowerCase() + ' con tarjetas'} onclick={() => agregar(l)}>Agregar</button>{/if}
          </div>
        </div>
      {/each}
    </div>
    {#if delDia.length && !pasado}<button class="link-btn" onclick={reiniciarDia}>Volver a planear el {nombreDia(dia).toLowerCase()}</button>{/if}
    {/if}
    <button class="link-btn" onclick={libresPorDecidir}>Dejar lo libre por decidir</button>
    {#if noElegidas.length}
      <h4 class="pat-sub">Las que dijiste que no</h4>
      <div class="group">
        {#each noElegidas as r (r.id)}
          <div class="tj-pr"><span>{r.n}</span><button onclick={() => consideraDeNuevo(r.id)}>Considerar otra vez</button></div>
        {/each}
      </div>
    {/if}
    <button class="ghost" onclick={verMenu}>Ver el menú de {semanaK ? 'la próxima semana' : 'la semana'}</button>
    {#if moviendo}
      <div class="tj-acc" role="group" aria-label="Qué hacer con este plato">
        <b>{platoTxt(indice.get(llave(moviendo.f, moviendo.l))!)}</b>
        <button class="ghost" aria-pressed={copiando} class:on={copiando} onclick={() => (copiando = !copiando)}>{copiando ? 'Se copiará: toca el lugar' : 'Copiar en vez de mover'}</button>
        <button class="ghost" onclick={quitarPlato}>Quitar de este día</button>
        <button class="link-btn" onclick={() => { moviendo = null; copiando = false; }}>Cancelar</button>
      </div>
    {/if}
  </div>
{/if}

{#if nav.hojaAbierta('tj-sg') && entradaSug}
  <Hoja titulo="Sugerir menú">
    <p class="seg-help">Armo un borrador con tus fijos, lo que usas poco y lo que a los dos les cuadra. Solo llena lugares libres de {diasParaSugerir.length === 1 ? 'un día' : diasParaSugerir.length + ' días'}. Tú decides qué se queda.</p>
    <div class="m-chips" role="group" aria-label="Opciones del borrador">
      <button class:on={rapido} aria-pressed={rapido} onclick={alternarRapido}>Rápido (hasta 30 min)</button>
    </div>
    {#key entradaSug}
      <Borrador entrada={entradaSug} alUsar={usarBorrador} />
    {/key}
    <button class="ghost" onclick={() => nav.cerrar()}>Cerrar</button>
  </Hoja>
{/if}

{#if nav.hojaAbierta('tj-fj')}
  <Hoja titulo="Mis fijos">
  {#if sug}
    <section class="tj-sug" aria-label="Una idea" aria-live="polite">
      <p>{sugerenciaTxt(sug, recetaPorId[sug.r].n)}</p>
      <div class="two">
        {#if sug.tipo === 'fijo'}<button class="start" onclick={aceptarSug}>Agregar a mis fijos</button>{:else}<button class="ghost" onclick={() => { nav.cerrar(); nav.abrir('recetas'); }}>Ver recetas</button>{/if}
        <button class="ghost" onclick={rechazarSug}>No por ahora</button>
      </div>
    </section>
  {/if}
    {#if fijos.length}
      <p class="seg-help">Las tarjetas empiezan por ellos. «Poner mis fijos» los acomoda en los lugares libres de {semanaK ? 'la próxima semana' : 'esta semana'}, de hoy en adelante.</p>
      <ul class="fj-list">
        {#each fijos as f (f.r)}
          <li><span>{recetaPorId[f.r]?.n ?? 'Receta quitada'}</span><button class="hg-q" onclick={() => quitarFijo(f.r)} aria-label={'Quitar de mis fijos: ' + (recetaPorId[f.r]?.n ?? 'receta')}>Quitar</button></li>
        {/each}
      </ul>
      <p class="rp-sum" aria-live="polite">{cambiosFj.length ? (cambiosFj.length === 1 ? 'Se pondría 1 fijo.' : 'Se pondrían ' + cambiosFj.length + ' fijos.') : 'No hay lugares libres para ponerlos.'}</p>
      <button class="start" disabled={!cambiosFj.length} onclick={repetirFijos}>Poner mis fijos</button>
    {:else}
      <p class="seg-help">Aún no tienes fijos. Cuando una comida se repita en tu menú, te lo propongo aquí. También puedes agregarla desde su receta.</p>
    {/if}
    <button class="ghost" onclick={() => nav.cerrar()}>Cerrar</button>
  </Hoja>
{/if}

{#if nav.hojaAbierta('tj-rp')}
  <Hoja titulo={repetirTxt}>
    <p class="seg-help">Copia el menú del {rangoSemana(fechasDeSemana(semanaK + 1))} a {semanaK ? 'la próxima semana' : 'esta semana'}. Solo cambia de hoy en adelante, y puedes deshacerlo.</p>
    <div class="seg seg2" role="radiogroup" aria-label="Cómo copiar">
      <button class:on={modoRepetir === 'libres'} role="radio" aria-checked={modoRepetir === 'libres'} onclick={() => (modoRepetir = 'libres')}>Solo lugares libres</button>
      <button class:on={modoRepetir === 'todo'} role="radio" aria-checked={modoRepetir === 'todo'} onclick={() => (modoRepetir = 'todo')}>Reemplazar todo</button>
    </div>
    <p class="rp-sum" aria-live="polite">{cambiosRep.length ? (modoRepetir === 'libres' ? (cambiosRep.length === 1 ? 'Se llenaría ' : 'Se llenarían ') : (cambiosRep.length === 1 ? 'Se cambiaría ' : 'Se cambiarían ')) + cambiosRep.length + (cambiosRep.length === 1 ? ' comida.' : ' comidas.') : 'No hay nada que copiar con esta opción.'}</p>
    <button class="start" disabled={!cambiosRep.length} onclick={repetir}>Copiar menú</button>
    <button class="ghost" onclick={() => nav.cerrar()}>Cancelar</button>
  </Hoja>
{/if}

<AnfitrionIA />
