import { db } from '../../core/db';

/** Tu frase para el momento del antojo, con tus palabras. Se puede cambiar. */
export const FRASE_ANTOJO = 'Al menos una vez en la vida quiero usar bikini y tomar agua en lugar de comerlos.';

export interface Antojo { frase: string; ayuda: string[] }

/** La app no pone consejos: «Lo que me ayuda» solo trae lo que tú escribes. */
export async function leerAntojo(): Promise<Antojo> {
  const g = (await db.mente.get('antojo'))?.v as Partial<Antojo> | undefined;
  return { frase: g?.frase?.trim() || FRASE_ANTOJO, ayuda: Array.isArray(g?.ayuda) ? g!.ayuda.filter((x) => typeof x === 'string' && x.trim()) : [] };
}

export async function guardarAntojo(a: Antojo): Promise<void> {
  await db.mente.put({ k: 'antojo', v: { frase: a.frase.trim() || FRASE_ANTOJO, ayuda: a.ayuda.map((x) => x.trim()).filter(Boolean) } });
}
