// «Para ti»: un feed de tarjetas para deslizar sin fin. Las tarjetas de papers, GRE, vocabulario, outfits y retos
// llegan en un paquete importable (la parte `feed` del contenido personal); las recetas salen de tu Recetario.
// La app no inventa contenido: si no hay paquete, solo hay recetas.

export type TipoTarjeta = 'paper' | 'gre' | 'vocab' | 'outfit' | 'reto' | 'texto' | 'infografia' | 'receta';

interface Base { id: string; tipo: TipoTarjeta }
export interface Barra { t: string; pct: number; txt?: string }
export interface TPaper extends Base { tipo: 'paper'; titulo: string; resumen: string; autores?: string; fuente?: string; url?: string; barras?: Barra[]; analogia?: string }
export interface TGre extends Base { tipo: 'gre'; titulo: string; pregunta: string; respuesta: string; etiqueta?: string; fuente?: string }
export interface TVocab extends Base { tipo: 'vocab'; palabra: string; significado: string; ejemplo?: string; nota?: string; fuente?: string }
export interface TOutfit extends Base { tipo: 'outfit'; titulo: string; texto: string; nota?: string }
/** Un empujón pequeño: un ejercicio de dos minutos o un pendiente de cinco. Se marca y listo; no se cuenta nada. */
export interface TReto extends Base { tipo: 'reto'; etiqueta: 'Ejercicio' | 'Pendiente'; titulo: string; texto: string }
/** Tarjeta libre (por ejemplo «Cazzu»): una etiqueta, un titular y un resumen, con enlace. Lo rumoreado se marca. */
export interface TTexto extends Base { tipo: 'texto'; etiqueta: string; titulo: string; texto: string; url?: string; fuente?: string; rumor?: boolean; analogia?: string }
/** Un dibujo simple (SVG en texto) con su descripción. Se muestra como imagen: no ejecuta nada. */
export interface TInfografia extends Base { tipo: 'infografia'; titulo: string; svg: string; alt: string; texto?: string; fuente?: string; url?: string; analogia?: string }
export interface TReceta extends Base { tipo: 'receta'; rid: string }
export type Tarjeta = TPaper | TGre | TVocab | TOutfit | TReto | TTexto | TInfografia | TReceta;

const txt = (x: unknown, max = 600): string | undefined => (typeof x === 'string' && x.trim() ? x.trim().slice(0, max) : undefined);
/** Solo enlaces web. */
export function enlaceWeb(u: unknown): string | undefined {
  const t = txt(u, 500);
  if (!t) return undefined;
  try { const x = new URL(t); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : undefined; } catch { return undefined; }
}

/** Un SVG aceptable: empieza con <svg, no es enorme y no trae scripts, eventos ni enlaces externos. */
export function svgSeguro(x: unknown): string | undefined {
  const t = txt(x, 30000);
  if (!t || !/^<svg[\s>]/i.test(t)) return undefined;
  if (/<script|<foreignObject|\son\w+\s*=|javascript:|(?:href|src)\s*=\s*["']?\s*(?:https?:|\/\/|data:)|url\(\s*["']?\s*https?:/i.test(t)) return undefined;
  return t;
}
export const svgComoImagen = (svg: string): string => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

/** Una tarjeta del paquete, revisada: lo que falta o viene mal se descarta (no se arregla ni se inventa). */
export function validarTarjeta(raw: unknown): Tarjeta | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = txt(r.id, 80);
  if (!id) return null;
  switch (r.tipo) {
    case 'paper': {
      const titulo = txt(r.titulo, 200), resumen = txt(r.resumen);
      if (!titulo || !resumen) return null;
      const barras = Array.isArray(r.barras)
        ? r.barras.map((b): Barra | null => { const o = b as Record<string, unknown>; const t = txt(o?.t, 120); const pct = Number(o?.pct); return t && Number.isFinite(pct) ? { t, pct: Math.min(100, Math.max(0, pct)), txt: txt(o.txt, 30) } : null; }).filter((b): b is Barra => !!b).slice(0, 4)
        : undefined;
      return { id, tipo: 'paper', titulo, resumen, autores: txt(r.autores, 200), fuente: txt(r.fuente, 80), url: enlaceWeb(r.url), barras: barras?.length ? barras : undefined, analogia: txt(r.analogia) };
    }
    case 'gre': {
      const pregunta = txt(r.pregunta), respuesta = txt(r.respuesta);
      return pregunta && respuesta ? { id, tipo: 'gre', titulo: txt(r.titulo, 120) ?? 'GRE Quant', pregunta, respuesta, etiqueta: txt(r.etiqueta, 30), fuente: txt(r.fuente, 120) } : null;
    }
    case 'vocab': {
      const palabra = txt(r.palabra, 80), significado = txt(r.significado);
      return palabra && significado ? { id, tipo: 'vocab', palabra, significado, ejemplo: txt(r.ejemplo), nota: txt(r.nota), fuente: txt(r.fuente, 120) } : null;
    }
    case 'outfit': {
      const titulo = txt(r.titulo, 120), texto = txt(r.texto);
      return titulo && texto ? { id, tipo: 'outfit', titulo, texto, nota: txt(r.nota) } : null;
    }
    case 'reto': {
      const titulo = txt(r.titulo, 120), texto = txt(r.texto);
      return titulo && texto ? { id, tipo: 'reto', etiqueta: r.etiqueta === 'Pendiente' ? 'Pendiente' : 'Ejercicio', titulo, texto } : null;
    }
    case 'texto': {
      const etiqueta = txt(r.etiqueta, 30), titulo = txt(r.titulo, 200), texto = txt(r.texto);
      return etiqueta && titulo && texto ? { id, tipo: 'texto', etiqueta, titulo, texto, url: enlaceWeb(r.url), fuente: txt(r.fuente, 80), rumor: r.rumor === true, analogia: txt(r.analogia) } : null;
    }
    case 'infografia': {
      const titulo = txt(r.titulo, 200), svg = svgSeguro(r.svg), alt = txt(r.alt, 400);
      return titulo && svg && alt ? { id, tipo: 'infografia', titulo, svg, alt, texto: txt(r.texto), fuente: txt(r.fuente, 120), url: enlaceWeb(r.url), analogia: txt(r.analogia) } : null;
    }
    default:
      return null;
  }
}

/** Las tarjetas válidas de la parte `feed` (una lista, o un objeto con `tarjetas`). Los ids repetidos quedan una vez. */
export function tarjetasDePaquete(datos: unknown): Tarjeta[] {
  const lista = Array.isArray(datos) ? datos : (datos as { tarjetas?: unknown[] } | null)?.tarjetas ?? [];
  const vistos = new Set<string>();
  const out: Tarjeta[] = [];
  for (const x of lista) {
    const t = validarTarjeta(x);
    if (t && t.tipo !== 'receta' && !vistos.has(t.id)) { vistos.add(t.id); out.push(t); }
  }
  return out;
}

// ---------- El orden ----------
/** Un número entre 0 y 1 que siempre da lo mismo para la misma semilla. */
export function azarDe(semilla: string): () => number {
  let h = 1779033703 ^ semilla.length;
  for (let i = 0; i < semilla.length; i++) { h = Math.imul(h ^ semilla.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Un orden de todas las tarjetas, mezclado con una semilla y sin dos del mismo tipo seguidas mientras se pueda.
 * Con otra semilla sale otro orden; así el feed no se acaba: al terminar una vuelta empieza otra.
 */
export function ordenar(tarjetas: Tarjeta[], semilla: string): Tarjeta[] {
  const azar = azarDe(semilla);
  const resto = [...tarjetas];
  for (let i = resto.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [resto[i], resto[j]] = [resto[j], resto[i]]; }
  const out: Tarjeta[] = [];
  while (resto.length) {
    const ult = out[out.length - 1]?.tipo;
    let i = resto.findIndex((t) => t.tipo !== ult);
    if (i < 0) i = 0;
    out.push(resto.splice(i, 1)[0]);
  }
  return out;
}

/** Las tarjetas de la vuelta `n` (0, 1, 2…) de un día. */
export const vuelta = (tarjetas: Tarjeta[], dia: string, n: number): Tarjeta[] => ordenar(tarjetas, dia + ':' + n);

/** Las recetas como tarjetas, para mezclarlas con las del paquete. */
export const tarjetasDeRecetas = (ids: string[]): TReceta[] => ids.map((rid) => ({ id: 'r:' + rid, tipo: 'receta', rid }));

/** Cada vuelta mezcla los tipos: las recetas no deben tapar lo demás ni quedar fuera. Con muchas recetas, entran hasta 1 de cada 3. */
export function mezclarPool(paquete: Tarjeta[], recetas: TReceta[], dia: string, n: number): Tarjeta[] {
  if (!paquete.length) return ordenar(recetas.slice(0, 40), dia + ':' + n);
  const azar = azarDe(dia + ':r:' + n);
  const tope = Math.max(1, Math.ceil(paquete.length / 2));
  const algunas = [...recetas].sort(() => azar() - 0.5).slice(0, tope);
  return ordenar([...paquete, ...algunas], dia + ':' + n);
}
