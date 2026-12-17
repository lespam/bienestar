import { db, type Descanso, type FichaPropia, type Serie, type Sesion, type Sustituto } from '../../core/db';
import { iso } from '../../core/fechas';
import { prefs, registroNuevo } from '../ajustes';
import { diaVacio, type DiaLugares, type Lugar, type Modo, type SesionConSeries } from './calculos';
import { DIAS_INICIALES } from './semana';
import type { Letra } from './programa';

// Entreno es el único que escribe sesiones, series, descansos, sustitutos, fichas y Calentar.
// Las series se guardan en cuanto las marcas; la sesión sigue abierta hasta que la termines.

/** `cardio`: días de cardio en vez de rutina (lunes primero). */
export interface Cuando { dias: boolean[]; cardio?: boolean[]; hora: string; lugar: string }
/** La rutina que elegiste para un día, distinta a la que toca por el ciclo. Solo vale ese día. */
export interface RutinaElegida { letra: Letra; fecha: string }
/** Lo que elegiste hacer hoy en «Hacer hoy»: cardio (si) o rutina en un día de cardio (no). Solo vale ese día. */
export interface CardioHoy { fecha: string; si: boolean }
/** «Pasar mi semana al calendario»: hora y duración de cada evento (editables) y la última semana que pasaste. */
export interface CalendarioAj { hora: string; minutos: number; ultima: { lunes: string; fecha: string } | null }
export interface AjustesEntreno { modo: Modo; primero: 'gym' | 'casa'; cuando: Cuando; elegida: RutinaElegida | null; cardioHoy: CardioHoy | null; calendario: CalendarioAj }
const INICIALES: AjustesEntreno = { modo: 'mixto', primero: 'gym', elegida: null, cardioHoy: null, calendario: { hora: '08:00', minutos: 45, ultima: null }, cuando: { dias: DIAS_INICIALES, hora: '19:00', lugar: 'en la sala' } };

export async function leerAjustes(): Promise<AjustesEntreno> {
  const filas = await db.entreno.toArray();
  const a = structuredClone(INICIALES) as unknown as Record<string, unknown>;
  for (const f of filas) if (f.k in a) a[f.k] = f.v;
  return a as unknown as AjustesEntreno;
}
export async function guardarAjuste<K extends keyof AjustesEntreno>(k: K, v: AjustesEntreno[K]) {
  await db.entreno.put({ k, v: structuredClone(v) });
}

// ---------- Sesiones ----------
export async function sesionesConSeries(): Promise<SesionConSeries[]> {
  const sesiones = await db.sesiones.toArray();
  const series = await db.series.toArray();
  const por = new Map<number, Serie[]>();
  for (const s of series) { const l = por.get(s.sesion); if (l) l.push(s); else por.set(s.sesion, [s]); }
  return sesiones.map((sesion) => ({ sesion, series: por.get(sesion.id!) ?? [] })).sort((a, b) => a.sesion.inicio - b.sesion.inicio);
}

export async function sesionAbierta(): Promise<Sesion | undefined> {
  return (await db.sesiones.where('abierta').equals(1).toArray()).sort((a, b) => b.inicio - a.inicio)[0];
}

/** Empieza la sesión; si ya hay una abierta, sigue con esa. */
export async function iniciarSesion(letra: Letra, modo: Modo, primero: 'gym' | 'casa', ahora = new Date()): Promise<Sesion> {
  const abierta = await sesionAbierta();
  if (abierta) return abierta;
  const s: Sesion = { fecha: iso(ahora), tipo: 'rutina', rutina: letra, modo, primero, abierta: 1, inicio: ahora.getTime(), nota: '' };
  s.id = await db.sesiones.add(s);
  await registroNuevo();
  return s;
}

export async function cambiarModoSesion(id: number, modo: Modo, primero: 'gym' | 'casa') {
  await db.sesiones.update(id, { modo, primero });
}

export async function terminarSesion(id: number, ahora = Date.now()) {
  await db.sesiones.update(id, { abierta: 0, fin: ahora });
}
export async function reabrirSesion(id: number) {
  await db.sesiones.where('abierta').equals(1).modify({ abierta: 0, fin: Date.now() });
  await db.sesiones.update(id, { abierta: 1, fin: undefined });
}
export async function ponerNota(id: number, nota: string) { await db.sesiones.update(id, { nota }); }
export async function sentirse(id: number, sintio: Sesion['sintio']) { await db.sesiones.update(id, { sintio }); }
export async function marcarSinAnotar(id: number) { await db.sesiones.update(id, { sinAnotar: 1 }); }

// ---------- Series ----------
export async function guardarSerie(sesion: number, clave: string, n: number, v: Serie['v'], sust?: string): Promise<number> {
  const previa = await db.series.where('[sesion+clave+n]').equals([sesion, clave, n]).first();
  const fila: Serie = { id: previa?.id, sesion, clave, n, v, sust, unidad: prefs.unidad, hora: Date.now() };
  if (previa?.id == null) delete fila.id;
  return db.series.put(fila);
}
export async function borrarSerie(sesion: number, clave: string, n: number) {
  await db.series.where('[sesion+clave+n]').equals([sesion, clave, n]).delete();
}

// ---------- Descansos ----------
export async function registrarDescanso(sesion: number | undefined, despues: string | undefined, seg: number) {
  if (seg < 1) return;
  await db.descansos.add({ sesion, despues, seg: Math.round(seg), hora: Date.now() });
}
export async function segundosDeDescanso(sesion: number): Promise<number> {
  return (await db.descansos.where('sesion').equals(sesion).toArray()).reduce((a, d) => a + d.seg, 0);
}

// ---------- Sustitutos y fichas ----------
export const todosLosSustitutos = () => db.sustitutos.toArray();
export async function guardarSustituto(s: Sustituto) { await db.sustitutos.put(s); }
export async function quitarSustituto(clave: string) { await db.sustitutos.delete(clave); }

export async function leerFicha(clave: string): Promise<FichaPropia> { return (await db.fichas.get(clave)) ?? { clave }; }
export async function guardarFicha(f: FichaPropia) { await db.fichas.put(f); }
/** Las imágenes o GIFs propios que pusiste en las fichas, por ejercicio. Solo los que existen. */
export async function leerAnimacionesPropias(claves: string[]): Promise<Record<string, Blob>> {
  const fichas = await db.fichas.bulkGet(claves);
  const hay: Record<string, Blob> = {};
  fichas.forEach((f, i) => { if (f?.animacion) hay[claves[i]] = f.animacion; });
  return hay;
}
/** Agrega un tip a la ficha de un ejercicio; si vino de la IA queda marcado. No repite uno igual. */
export async function agregarTip(clave: string, tip: string, ia: boolean): Promise<FichaPropia> {
  const f = await leerFicha(clave);
  if (!(f.tips ?? []).includes(tip)) {
    f.tips = [...(f.tips ?? []), tip];
    if (ia) f.tipsIA = [...(f.tipsIA ?? []), tip];
    await guardarFicha(f);
  }
  return f;
}

// ---------- Calentar ----------
export async function calentadosDe(fecha: string): Promise<Set<string>> {
  return new Set((await db.calentados.where('fecha').equals(fecha).toArray()).map((c) => c.item));
}
export async function marcarCalentado(fecha: string, item: string, puesto: boolean) {
  if (puesto) await db.calentados.put({ fecha, item });
  else await db.calentados.delete([fecha, item]);
}
export async function marcarVarios(fecha: string, items: string[], puesto: boolean) {
  if (puesto) await db.calentados.bulkPut(items.map((item) => ({ fecha, item })));
  else await db.calentados.bulkDelete(items.map((item) => [fecha, item] as [string, string]));
}

// ---------- Ejercicios saltados ----------
// Se guardan junto a los ajustes de Entreno, uno por sesión. Las series que sí hiciste no se tocan.
const claveSaltados = (sesion: number) => 'saltados:' + sesion;
export async function saltadosDe(sesion: number): Promise<string[]> {
  const f = await db.entreno.get(claveSaltados(sesion));
  return Array.isArray(f?.v) ? (f!.v as string[]) : [];
}
export async function ponerSaltado(sesion: number, clave: string, saltado: boolean) {
  const ahora = new Set(await saltadosDe(sesion));
  if (saltado) ahora.add(clave); else ahora.delete(clave);
  if (ahora.size) await db.entreno.put({ k: claveSaltados(sesion), v: [...ahora] });
  else await db.entreno.delete(claveSaltados(sesion));
}

// ---------- Dónde haces hoy cada ejercicio de gym ----------
// Se guarda por fecha, junto a los ajustes de Entreno: vale para ese día, sea que la sesión ya empezó o no.
const claveDia = (fecha: string) => 'lugares:' + fecha;
export async function leerDia(fecha: string): Promise<DiaLugares> {
  const v = (await db.entreno.get(claveDia(fecha)))?.v as Partial<DiaLugares> | undefined;
  const d = diaVacio();
  if (v && typeof v.lugares === 'object' && v.lugares) for (const [k, l] of Object.entries(v.lugares)) if (l === 'gym' || l === 'casa') d.lugares[k] = l;
  if (v && Array.isArray(v.partir)) d.partir = v.partir.filter((x): x is string => typeof x === 'string');
  return d;
}
async function guardarDia(fecha: string, d: DiaLugares) {
  if (!Object.keys(d.lugares).length && !d.partir.length) await db.entreno.delete(claveDia(fecha));
  else await db.entreno.put({ k: claveDia(fecha), v: { lugares: { ...d.lugares }, partir: [...d.partir] } });
}
/** «Hoy este ejercicio lo hago en el gym / en casa». Devuelve lo que quedó para ese día. */
export async function ponerLugar(fecha: string, clave: string, lugar: Lugar): Promise<DiaLugares> {
  const d = await leerDia(fecha);
  d.lugares[clave] = lugar;
  await guardarDia(fecha, d);
  return d;
}
/** Parte una superserie (por su primer ejercicio) para que cada ejercicio vaya a su lugar, o la junta otra vez. */
export async function ponerPartir(fecha: string, claveGrupo: string, partir: boolean): Promise<DiaLugares> {
  const d = await leerDia(fecha);
  d.partir = partir ? [...new Set([...d.partir, claveGrupo])] : d.partir.filter((x) => x !== claveGrupo);
  await guardarDia(fecha, d);
  return d;
}

// ---------- «¿Dejamos A2 para otra vez?» ----------
// Una sola pregunta al terminar, sobre lo que saltaste. No cuenta como nada pendiente: solo se recuerda con calma la próxima vez.
export type RespuestaOtraVez = 'si' | 'ahora';
const claveOtraVez = (sesion: number) => 'otravez:' + sesion;
export async function otraVezDe(sesion: number): Promise<RespuestaOtraVez | null> {
  const v = (await db.entreno.get(claveOtraVez(sesion)))?.v;
  return v === 'si' || v === 'ahora' ? v : null;
}
export async function responderOtraVez(sesion: number, r: RespuestaOtraVez | null) {
  if (r) await db.entreno.put({ k: claveOtraVez(sesion), v: r });
  else await db.entreno.delete(claveOtraVez(sesion));
}

// ---------- Borrar una sesión ----------
export interface SesionBorrada { sesion: Sesion; series: Serie[]; descansos: Descanso[]; saltados: string[]; otraVez?: RespuestaOtraVez }
/** Quita la sesión con sus series, descansos y ejercicios saltados. Devuelve lo que quitó, para Deshacer. */
export async function borrarSesion(id: number): Promise<SesionBorrada | null> {
  return db.transaction('rw', [db.sesiones, db.series, db.descansos, db.entreno], async () => {
    const sesion = await db.sesiones.get(id);
    if (!sesion) return null;
    const series = await db.series.where('sesion').equals(id).toArray();
    const descansos = await db.descansos.where('sesion').equals(id).toArray();
    const saltados = await saltadosDe(id);
    const otraVez = (await otraVezDe(id)) ?? undefined;
    await db.series.where('sesion').equals(id).delete();
    await db.descansos.where('sesion').equals(id).delete();
    await db.entreno.delete(claveSaltados(id));
    await db.entreno.delete(claveOtraVez(id));
    await db.sesiones.delete(id);
    return { sesion, series, descansos, saltados, ...(otraVez ? { otraVez } : {}) };
  });
}
export async function reponerSesion(b: SesionBorrada) {
  await db.transaction('rw', [db.sesiones, db.series, db.descansos, db.entreno], async () => {
    await db.sesiones.put(b.sesion);
    await db.series.bulkPut(b.series);
    await db.descansos.bulkPut(b.descansos);
    if (b.saltados.length) await db.entreno.put({ k: claveSaltados(b.sesion.id!), v: b.saltados });
    if (b.otraVez) await db.entreno.put({ k: claveOtraVez(b.sesion.id!), v: b.otraVez });
  });
}

// ---------- Cardio ----------
export interface Cardio { sesion: number; fecha: string; nombre: string; min: number; nota: string }
/** Cardio terminado: una sesión de tipo cardio con una sola serie (los minutos). No usa el reloj de Rutina. */
export async function guardarCardio(nombre: string, min: number, nota: string, ahora = new Date(), diasAtras = 0): Promise<number> {
  if (diasAtras) ahora = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - diasAtras, ahora.getHours(), ahora.getMinutes());
  const fin = ahora.getTime();
  const id = await db.sesiones.add({ fecha: iso(ahora), tipo: 'cardio', modo: 'libro', primero: 'casa', abierta: 0, inicio: fin - min * 60000, fin, nota });
  await db.series.add({ sesion: id, clave: 'cardio', sust: nombre, n: 0, v: { min }, unidad: prefs.unidad, hora: fin });
  await registroNuevo();
  return id;
}
export async function borrarCardio(sesion: number) {
  await db.transaction('rw', [db.sesiones, db.series], async () => {
    await db.series.where('sesion').equals(sesion).delete();
    await db.sesiones.delete(sesion);
  });
}
export async function cardiosRecientes(n = 10): Promise<Cardio[]> {
  const ss = (await db.sesiones.toArray()).filter((s) => s.tipo === 'cardio').sort((a, b) => b.inicio - a.inicio).slice(0, n);
  const out: Cardio[] = [];
  for (const s of ss) {
    const serie = await db.series.where('sesion').equals(s.id!).first();
    out.push({ sesion: s.id!, fecha: s.fecha, nombre: serie?.sust ?? 'Cardio', min: Number(serie?.v.min ?? 0), nota: s.nota });
  }
  return out;
}
