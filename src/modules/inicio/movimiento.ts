import { db } from '../../core/db';

/** Actividades genéricas y suaves. Ninguna es un ejercicio del libro. */
export const MOVIMIENTOS: { t: string; min: number }[] = [
  { t: 'Camina por la casa o por la cuadra', min: 10 },
  { t: 'Estira cuello y hombros, con calma', min: 3 },
  { t: 'Sube y baja escaleras a tu ritmo', min: 5 },
  { t: 'Pon una canción y muévete como quieras', min: 4 },
  { t: 'Camina mientras hablas o escuchas algo', min: 10 },
  { t: 'Mueve cadera y espalda, de pie, despacio', min: 5 },
  { t: 'Sal a respirar aire y camina un poco', min: 8 },
];

export interface MovimientoHoy { i: number; hecho: boolean }
const clave = (fecha: string) => `movimiento:${fecha}`;

/** Sin elección guardada, la propuesta cambia cada día. */
export function propuestaBase(fecha: string): number {
  const d = Date.parse(fecha + 'T00:00:00Z');
  return Math.floor(d / 86400000) % MOVIMIENTOS.length;
}
export const siguiente = (i: number) => (i + 1) % MOVIMIENTOS.length;

export async function leerMovimiento(fecha: string): Promise<MovimientoHoy> {
  const f = await db.entreno.get(clave(fecha));
  const v = f?.v as Partial<MovimientoHoy> | undefined;
  if (v && typeof v.i === 'number' && v.i >= 0 && v.i < MOVIMIENTOS.length) return { i: v.i, hecho: !!v.hecho };
  return { i: propuestaBase(fecha), hecho: false };
}
export async function guardarMovimiento(fecha: string, m: MovimientoHoy) {
  await db.entreno.put({ k: clave(fecha), v: { i: m.i, hecho: m.hecho } });
}
/** «Otra» cambia la propuesta y la deja sin marcar. */
export async function otraMovimiento(fecha: string): Promise<MovimientoHoy> {
  const a = await leerMovimiento(fecha);
  const n = { i: siguiente(a.i), hecho: false };
  await guardarMovimiento(fecha, n);
  return n;
}
export async function hechoMovimiento(fecha: string, hecho = true): Promise<MovimientoHoy> {
  const a = await leerMovimiento(fecha);
  const n = { i: a.i, hecho };
  await guardarMovimiento(fecha, n);
  return n;
}
