import type { ItemMenu, ItemPrep, LugarMenu, Tanda } from '../../core/db';
import { fechaDe, lc } from './calculos';
import type { EventoIcs } from '../../core/ics';
import { NOMBRE_LUGAR, etiquetaFecha, nombreDia } from './semana';
import { lunesDe } from './patrones';

// El plan de preparación sigue al menú. Lo que se puede cocinar antes va en tandas, el día anterior a esa comida
// (o hoy si ya no hay tiempo). Las tandas y sus items son tuyos: puedes mover el día, agregar y marcar.

const aFecha = (f: string) => new Date(+f.slice(0, 4), +f.slice(5, 7) - 1, +f.slice(8, 10));
export const sumarDias = (f: string, n: number) => fechaDe(n, aFecha(f));
export const HORA_INICIAL = '20:00';
/** Desde cuándo cuenta la preparación de «Hoy toca»: el domingo anterior a esta semana (la víspera de su lunes). Lo de antes ya caducó. */
export const desdeDeLaSemana = (hoy: string) => sumarDias(lunesDe(hoy), -1);
/** Las tandas que cuentan hoy: de la semana en curso, hasta hoy. Lo viejo no se acumula. */
export const tandasDeHoy = (tandas: Tanda[], hoy: string) => tandas.filter((t) => t.fecha >= desdeDeLaSemana(hoy) && t.fecha <= hoy);
export const MIN_POR_PLATO = 20;

/** Los platos del menú que se pueden preparar antes. Takeout, por decidir y colaciones no. */
export function platosDe(m: ItemMenu): string[] {
  if (m.t === 'dos') return m.n ? [m.n] : [];
  if (m.t === 'cada') return [...new Set([m.nl, m.nj].filter((x): x is string => !!x))];
  return [];
}
const articulo = (l: LugarMenu) => (l === 'd' ? 'el ' : 'la ');

let contador = 0;
export const idTanda = () => 't' + Date.now().toString(36) + (contador++).toString(36);

export const minutosPendientes = (t: Tanda) => t.items.reduce((a, it) => (it.ok ? a : a + (it.m ?? 0)), 0);
export const hechas = (t: Tanda) => t.items.filter((it) => it.ok).length;

/** La comida como se ordena: por fecha y, ese día, desayuno, comida, cena. */
const clave = (fm: string) => { const [f, l] = fm.split(':'); return f + ':' + 'dcn'.indexOf(l); };

/** Agrega un item a la tanda delante de lo que se come después; lo que escribiste tú (sin comida) no se mueve. */
export function ponerEnOrden(items: ItemPrep[], item: ItemPrep) {
  const i = item.fm ? items.findIndex((x) => !x.ok && x.fm && clave(x.fm) > clave(item.fm!)) : -1;
  if (i < 0) items.push(item); else items.splice(i, 0, item);
}

/** La comida más cercana que sigue pendiente en la tanda (sin fecha si no hay nada pendiente). */
const primeraComida = (t: Tanda) => t.items.filter((it) => !it.ok && it.fm).map((it) => clave(it.fm!)).sort()[0] ?? '9999';
/** Primero el día; en el mismo día, la tanda de lo que se come antes; después, la hora. */
export const porDiaYUrgencia = (a: Tanda, b: Tanda) =>
  a.fecha !== b.fecha ? (a.fecha < b.fecha ? -1 : 1) : primeraComida(a) !== primeraComida(b) ? (primeraComida(a) < primeraComida(b) ? -1 : 1) : (a.hora || '99') < (b.hora || '99') ? -1 : (a.hora || '99') > (b.hora || '99') ? 1 : 0;

/**
 * Deja la preparación de esos días como la pide el menú: quita lo que se había agregado para esas comidas
 * (si no está hecho) y agrega lo de las comidas nuevas en la tanda del día anterior.
 */
export function sincronizar(tandas: Tanda[], menu: ItemMenu[], fechas: string[], hoy: string, nuevoId: () => string = idTanda): Tanda[] {
  const afectadas = new Set(fechas);
  // Lo que quedó sin hacer en semanas anteriores caduca: se quita, y lo hecho se queda.
  const desde = desdeDeLaSemana(hoy);
  const sal: Tanda[] = tandas.map((t) => ({ ...t, items: t.items.filter((it) => !(it.fm && afectadas.has(it.fm.split(':')[0]) && !it.ok) && !(t.fecha < desde && !it.ok)) }));
  const vivas = sal.filter((t) => t.items.length || !t.auto);
  const orden: LugarMenu[] = ['d', 'c', 'n'];
  const lista = menu.filter((m) => afectadas.has(m.fecha) && m.fecha >= hoy).sort((a, b) => (a.fecha === b.fecha ? orden.indexOf(a.lugar) - orden.indexOf(b.lugar) : a.fecha < b.fecha ? -1 : 1));
  for (const m of lista) {
    const platos = platosDe(m);
    if (!platos.length) continue;
    const previo = sumarDias(m.fecha, -1);
    const dia = previo < hoy ? hoy : previo;
    let t = vivas.find((x) => x.fecha === dia);
    if (!t) { t = { id: nuevoId(), fecha: dia, hora: HORA_INICIAL, auto: true, items: [] }; vivas.push(t); }
    const fm = m.fecha + ':' + m.lugar;
    for (const n of platos) {
      const titulo = 'Preparar ' + lc(n);
      if (t.items.some((it) => it.fm === fm && it.t === titulo)) continue;
      ponerEnOrden(t.items, { t: titulo, f: 'Para ' + articulo(m.lugar) + lc(NOMBRE_LUGAR[m.lugar]) + ' del ' + lc(nombreDia(m.fecha)), m: MIN_POR_PLATO, ok: false, fm });
    }
  }
  return vivas.sort(porDiaYUrgencia);
}

/** El último día en que esta tanda llega a tiempo: la víspera de la primera comida que sigue pendiente. */
export function ultimoDia(t: Tanda, hoy: string, desde = hoy): string {
  const fechas = t.items.filter((it) => !it.ok && it.fm).map((it) => sumarDias(it.fm!.split(':')[0], -1));
  const tope = sumarDias(desde, 6);
  if (!fechas.length) return tope;
  const u = fechas.sort()[0];
  return u < hoy ? hoy : u;
}

/** Las tandas que se ven en la semana del menú: desde el domingo anterior hasta el domingo. */
export const tandasDeSemana = (tandas: Tanda[], dias: string[]) => {
  const desde = sumarDias(dias[0], -1), hasta = dias[6];
  return tandas.filter((t) => t.fecha >= desde && t.fecha <= hasta).sort(porDiaYUrgencia);
};

// ---------- Textos ----------
export function horaTxt(v: string): string {
  const [h, m] = (v || HORA_INICIAL).split(':');
  const n = +h;
  return (n % 12 || 12) + (m && m !== '00' ? ':' + m : '') + (n < 12 ? ' am' : ' pm');
}
export const aLaHora = (v: string) => ((+(v || HORA_INICIAL).split(':')[0] % 12 || 12) === 1 ? 'a la ' : 'a las ') + horaTxt(v);
export const estTxt = (m: number) => (m >= 60 ? Math.floor(m / 60) + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '') + ' aprox.' : 'unos ' + m + ' min');
export const diaTanda = (f: string, hoy: string) => (f === hoy ? 'Hoy, ' + lc(etiquetaFecha(f)) : etiquetaFecha(f));
export const cuandoTxt = (t: Tanda, hoy: string) => (t.hora ? (t.fecha === hoy ? 'Hoy ' : etiquetaFecha(t.fecha) + ' ') + aLaHora(t.hora) : 'Sin hora');
export const cosasTxt = (n: number) => 'y ' + n + (n === 1 ? ' cosa más' : ' cosas más');
export const preparoTxt = (n: number) => 'Esta semana ya preparaste ' + n + (n === 1 ? ' cosa.' : ' cosas.');

/** La fila de Comida: lo que sigue de la tanda de ese día. */
export function filaDeTanda(tandas: Tanda[], fecha: string, hoy: string): { hora: string; titulo: string; mas: string; lista: boolean } | null {
  const t = tandas.find((x) => x.fecha === fecha);
  if (!t || !t.items.length) return null;
  const pend = t.items.filter((it) => !it.ok);
  const hora = t.hora ? horaTxt(t.hora) : '';
  if (!pend.length) return { hora, titulo: 'Lista', mas: '', lista: true };
  // En días que vienen se muestra lo primero de la tanda; hoy, lo que falta
  const base: ItemPrep[] = fecha > hoy ? t.items : pend;
  return { hora, titulo: base[0].t, mas: base.length > 1 ? cosasTxt(base.length - 1) : '', lista: false };
}

/** Un evento de calendario por cada tanda que sigue pendiente de hoy en adelante. Sin hora, se pone a las 8 pm. */
export function eventosDePrep(tandas: Tanda[], hoy: string): EventoIcs[] {
  const eventos: EventoIcs[] = [];
  for (const t of tandas) {
    const pend = t.items.filter((i) => !i.ok);
    if (t.fecha < hoy || !pend.length) continue;
    const min = pend.reduce((a, i) => a + (i.m ?? 0), 0);
    eventos.push({
      id: 'prep-' + t.id,
      titulo: 'Preparar: ' + pend.slice(0, 3).map((i) => i.t).join(', ') + (pend.length > 3 ? ' y ' + (pend.length - 3) + ' más' : ''),
      fecha: t.fecha, hora: t.hora || '20:00', minutos: min || 30,
      nota: pend.map((i) => '• ' + i.t + (i.m ? ' (' + i.m + ' min)' : '')).join('\n')
    });
  }
  return eventos.sort((a, b) => (a.fecha + a.hora!).localeCompare(b.fecha + b.hora!));
}

// ---------- Un día muy cargado se reparte en dos, antes de que lo pidas ----------
/** Desde aquí un día de preparación se ve cargado: unas cuatro tandas de plato. */
export const LIMITE_DIA = 90;
export const cargaDelDia = (tandas: Tanda[], f: string) => tandas.filter((t) => t.fecha === f).reduce((a, t) => a + minutosPendientes(t), 0);
export interface Reparto {
  /** El día que se ve cargado. */
  de: string;
  /** El día anterior, donde caben las cosas que se pasan. */
  a: string;
  /** Las cosas que pasarían: la tanda y el número de la cosa en ella. */
  mover: { tanda: string; n: number }[];
  /** Cuántos minutos tenía el día y cuántos quedarían en cada uno. */
  antes: number;
  quedan: number;
  pasan: number;
}
/**
 * Propone pasar al día anterior lo de las comidas que vienen después, hasta que el día quede en `LIMITE_DIA` o menos.
 * Lo que escribiste tú (sin comida) se queda. Solo el día anterior, que nunca es antes de hoy.
 */
export function repartoPropuesto(tandas: Tanda[], f: string, hoy: string): Reparto | null {
  const antes = cargaDelDia(tandas, f), a = sumarDias(f, -1);
  if (antes <= LIMITE_DIA || a < hoy) return null;
  const candidatas = tandas.filter((t) => t.fecha === f).flatMap((t) => t.items.map((it, n) => ({ t, it, n }))).filter((x) => !x.it.ok && x.it.fm && x.it.m)
    .sort((x, y) => (clave(y.it.fm!) < clave(x.it.fm!) ? -1 : clave(y.it.fm!) > clave(x.it.fm!) ? 1 : 0));
  const mover: Reparto['mover'] = [];
  let pasan = 0;
  for (const c of candidatas) {
    if (antes - pasan <= LIMITE_DIA) break;
    mover.push({ tanda: c.t.id, n: c.n });
    pasan += c.it.m!;
  }
  if (!mover.length || cargaDelDia(tandas, a) + pasan > LIMITE_DIA + 30) return null;
  return { de: f, a, mover, antes, quedan: antes - pasan, pasan };
}
/** Aplica el reparto. No cambia la lista que recibe. */
export function aplicarReparto(tandas: Tanda[], r: Reparto, nuevoId: () => string = idTanda): Tanda[] {
  const copia: Tanda[] = tandas.map((t) => ({ ...t, items: t.items.map((i) => ({ ...i })) }));
  let destino = copia.find((t) => t.fecha === r.a);
  if (!destino) { destino = { id: nuevoId(), fecha: r.a, hora: HORA_INICIAL, auto: true, items: [] }; copia.push(destino); }
  const sacar = r.mover.map((m) => ({ ...m, it: copia.find((t) => t.id === m.tanda)?.items[m.n] })).filter((x) => x.it);
  for (const x of sacar) ponerEnOrden(destino.items, { ...x.it! });
  for (const t of copia) t.items = t.items.filter((it) => !sacar.some((x) => x.it === it));
  return copia.filter((t) => t.items.length || !t.auto).sort(porDiaYUrgencia);
}
