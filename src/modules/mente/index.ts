// Puerta pública de Mente y Alma.
import { diaDePlan, esFinDeSemana, intencionDeSemana, lunesDeSemana } from './semanas';
import { leerAreas, leerSemana, listarMetas, planDeHoy } from './datos';
import type { Meta } from '../../core/db';

export { mensajeDelDia, fraseAlAzar, imagenAlAzar, sembrar } from './mensaje';
export const Mente = () => import('./Mente.svelte');
export const Alma = () => import('./Alma.svelte');
export const Antojo = () => import('./Antojo.svelte');
export const Comparar = () => import('./Comparar.svelte');

/** Lo que Inicio muestra de tu planeador hoy. `dia` es -1 en sábado y domingo. */
export async function resumenDePlan(hoy = new Date()): Promise<{ dia: number; texto: string; finDeSemana: boolean }> {
  const dia = diaDePlan(hoy);
  return { dia, texto: await planDeHoy(lunesDeSemana(0, hoy), dia), finDeSemana: esFinDeSemana(hoy) };
}
/** Las metas de tu tablero (Inicio muestra las primeras tres). */
export const metasDelTablero = (): Promise<Meta[]> => listarMetas();

/** La intención de la semana de ese lunes (AAAA-MM-DD) en una línea, o vacío si no escribiste nada. */
export async function intencionDeLaSemana(lunes: string): Promise<string> {
  const [semana, areas] = await Promise.all([leerSemana(lunes), leerAreas()]);
  return intencionDeSemana(semana, areas);
}
/** El lunes de la semana de `hoy` (k = 0), de la que sigue (1), etc. */
export const lunesDeLaSemana = (k: number, hoy = new Date()) => lunesDeSemana(k, hoy);
export { FRASE_ANTOJO, leerAntojo, guardarAntojo, type Antojo as DatosAntojo } from './antojo';
