import { db } from '../../core/db';
import { parte } from '../../core/contenido';
import { tarjetasDePaquete, type Tarjeta } from './tarjetas';

// «Para ti» guarda solo lo que hiciste (un reto marcado) y cuántas vueltas llevas hoy. Nada se cuenta contra ti.

export const leerPaquete = async (): Promise<Tarjeta[]> => tarjetasDePaquete(await parte<unknown>('feed'));

export async function retosHechos(dia: string): Promise<string[]> {
  return ((await db.parati.get('hechos:' + dia))?.v as string[] | undefined) ?? [];
}
export async function marcarReto(dia: string, id: string, hecho: boolean) {
  const actual = await retosHechos(dia);
  const nuevo = hecho ? [...new Set([...actual, id])] : actual.filter((x) => x !== id);
  await db.parati.put({ k: 'hechos:' + dia, v: nuevo });
}
