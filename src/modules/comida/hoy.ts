import { fechaDe, sumas } from './calculos';
import { alimentosDe } from './datos';

/** Lo que Inicio dice de la comida de hoy: cuántas cosas registraste y sus calorías aproximadas. Solo suma lo que tú escribiste. */
export async function resumenComidaHoy(fecha = fechaDe(0)): Promise<{ registrados: number; k: number | null }> {
  const items = await alimentosDe(fecha);
  const conK = items.some((i) => i.k != null);
  return { registrados: items.length, k: conK ? Math.round(sumas(items).k) : null };
}
