import type { Receta } from '../../core/db';
import { norm } from './calculos';
import { descartar, menciona, type Exclusiones } from './seguro';
import type { Hay } from './sugerir';

// «Con lo que tengo» cruza lo que hay en casa con tus recetas. Primero las que ya sabes hacer; luego las nuevas.
// Solo ordena y muestra: no cambia tu menú ni inventa recetas. Lo que no te gusta a ti o a Jeff nunca sale.

export interface Coincide {
  r: Receta;
  /** Ingredientes de la receta que ya hay en casa. */
  tengo: string[];
  /** Los que faltan. */
  falta: string[];
  /** Cuántos de lo que hay está marcado «usar pronto» y entra en esta receta. */
  pronto: number;
  /** Ingredientes que a Jeff le gustan (de su perfil) y entran en esta receta. */
  jeffGusta: string[];
}
export interface Cruce { sabidas: Coincide[]; nuevas: Coincide[] }

/** Lo básico de cualquier cocina no cuenta como «falta». */
const BASICO = /^(sal|agua|pimienta|aceite|sal y pimienta|al gusto)$/;
const MAX_FALTA = 3;
const MAX_POR_GRUPO = 5;

export function cruzar(recetas: Receta[], hay: Hay[], sabidas: ReadonlySet<string>, ex: Exclusiones, gustaJeff: string[] = []): Cruce {
  const salida: Coincide[] = [];
  if (!hay.length) return { sabidas: [], nuevas: [] };
  for (const r of recetas) {
    if (r.vis === 'guardada' || r.cat === 'Base') continue;
    const nombres = r.ing.map((i) => i[2]).filter((n) => n && !BASICO.test(norm(n).trim()));
    if (!nombres.length) continue;
    if (descartar({ nombre: r.n, ingredientes: nombres }, ex)) continue;
    const tengo: string[] = [], falta: string[] = [];
    let pronto = 0;
    for (const n of nombres) {
      const h = hay.find((x) => menciona(n, x.n) || menciona(x.n, n));
      if (h) { tengo.push(n); if (h.urgente) pronto++; } else falta.push(n);
    }
    // Algo que de verdad se pueda hacer: al menos dos cosas de casa (una si la receta es de una o dos cosas) y poco por comprar.
    if (tengo.length < Math.min(2, nombres.length) || falta.length > MAX_FALTA) continue;
    salida.push({ r, tengo, falta, pronto, jeffGusta: nombres.filter((n) => gustaJeff.some((g) => menciona(n, g))) });
  }
  const orden = (a: Coincide, b: Coincide) => a.falta.length - b.falta.length || b.pronto - a.pronto || b.tengo.length - a.tengo.length || a.r.n.localeCompare(b.r.n, 'es');
  salida.sort(orden);
  return {
    sabidas: salida.filter((c) => sabidas.has(c.r.id)).slice(0, MAX_POR_GRUPO),
    nuevas: salida.filter((c) => !sabidas.has(c.r.id)).slice(0, MAX_POR_GRUPO)
  };
}
