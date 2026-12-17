import type { Alimento } from '../../core/db';

// «Mi desayuno de siempre»: lo que desayunas casi todos los días. Lo escribes una vez, con tus números, y cuenta solo.
// Si un día fue distinto, un toque lo corrige. La app no inventa ningún valor: solo repite lo que tú escribiste.

export interface ItemSiempre { n: string; por?: string; k?: number | null; p?: number; c?: number; g?: number }
export interface Siempre { items: ItemSiempre[] }
/** Antes de esta hora todavía no desayunas: no cuenta nada. */
export const HORA_SIEMPRE = 9;
/** «puesto»: ya se contó hoy. «otro»: hoy fue distinto (o ya escribiste tu desayuno), no se vuelve a poner. */
export type MarcaSiempre = 'puesto' | 'otro';

const num = (x: unknown): number | undefined => {
  if (x == null || (typeof x === 'string' && !x.trim())) return undefined;
  const n = typeof x === 'number' ? x : Number(String(x).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

/** Quita las filas vacías y los números que no son números. */
export function limpiarSiempre(items: ItemSiempre[]): ItemSiempre[] {
  const salida: ItemSiempre[] = [];
  for (const i of items) {
    const n = (i.n ?? '').trim().slice(0, 80);
    if (!n) continue;
    const por = (i.por ?? '').trim().slice(0, 40);
    salida.push({ n, ...(por ? { por } : {}), k: num(i.k) ?? null, p: num(i.p) ?? 0, c: num(i.c) ?? 0, g: num(i.g) ?? 0 });
  }
  return salida;
}

/** Las filas de registro que sale de tu desayuno de siempre. */
export function filasDeSiempre(s: Siempre | null | undefined, fecha: string): Omit<Alimento, 'id'>[] {
  return limpiarSiempre(s?.items ?? []).map((i) => ({ fecha, comida: 0 as const, n: i.n, por: i.por || '1 porción', k: i.k ?? null, p: i.p ?? 0, c: i.c ?? 0, g: i.g ?? 0, siempre: true as const }));
}

/** ¿Hoy toca poner el desayuno de siempre? Solo una vez al día, solo hoy, solo pasada la hora y solo si no escribiste otro. */
export function debePonerse(s: Siempre | null | undefined, marca: MarcaSiempre | undefined, hora: number): boolean {
  return !!limpiarSiempre(s?.items ?? []).length && !marca && hora >= HORA_SIEMPRE;
}
