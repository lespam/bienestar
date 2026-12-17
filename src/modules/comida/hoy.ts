import { fechaDe, sumas } from './calculos';
import { alimentosDe, aplicarSiempre } from './datos';

/**
 * Lo que Inicio dice de la comida de hoy: cuántas cosas registraste y sus calorías aproximadas. Solo suma lo que tú escribiste.
 * Con `hora`, tu desayuno de siempre se cuenta solo (una vez al día) si ya pasó la hora de desayunar.
 */
export async function resumenComidaHoy(fecha = fechaDe(0), hora?: number): Promise<{ registrados: number; k: number | null; siempre: boolean }> {
  if (hora != null) await aplicarSiempre(fecha, hora);
  const items = await alimentosDe(fecha);
  const conK = items.some((i) => i.k != null);
  return { registrados: items.length, k: conK ? Math.round(sumas(items).k) : null, siempre: items.some((i) => i.siempre) };
}
