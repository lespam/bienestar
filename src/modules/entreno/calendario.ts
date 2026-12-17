import type { Sesion } from '../../core/db';
import { iso } from '../../core/fechas';
import type { EventoIcs } from '../../core/ics';
import { lugarDe, type DiaLugares, type Modo } from './calculos';
import type { Cuando } from './datos';
import { gruposDeRutina, type Letra, type Programa } from './programa';
import { aFecha, proximasLetras } from './semana';

// «Pasar mi semana al calendario»: un evento por día de rutina, en un archivo .ics que tú compartes con tu calendario.
// La app no escribe sola en ningún calendario, no avisa y no cuenta lo que no se hizo. Todo se calcula; solo se guardan la hora y la duración.

export const HORA_INICIAL = '08:00';
export const MINUTOS_INICIALES = 45;

export interface DiaCalendario {
  fecha: string;
  tipo: 'rutina' | 'cardio';
  letra?: Letra;
  /** Algún ejercicio de máquina de esa rutina se hace en el gym ese día. */
  gym: boolean;
}

const sumarDias = (f: string, n: number) => { const d = aFecha(f); return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };
/** 0 lunes … 6 domingo. */
const diaDeSemana = (f: string) => (aFecha(f).getDay() + 6) % 7;

/** Sábado y domingo se piensa en la semana que viene; de lunes a viernes, en esta. 0 = esta semana, 1 = la próxima. */
export const semanaPorDefecto = (hoy = new Date()): 0 | 1 => ((hoy.getDay() + 6) % 7 >= 5 ? 1 : 0);

/** Hora «HH:MM» válida, o la inicial. */
export const horaValida = (h: string | undefined): string => (h && /^([01]\d|2[0-3]):[0-5]\d$/.test(h) ? h : HORA_INICIAL);
/** Duración entre 10 minutos y 4 horas, o la inicial. */
export const minutosValidos = (m: unknown): number => { const n = Math.round(Number(m)); return Number.isFinite(n) && n >= 10 && n <= 240 ? n : MINUTOS_INICIALES; };

/** Las fechas desde hoy hasta el domingo de la semana de ese lunes (vacío si esa semana ya pasó). */
export function fechasHastaElDomingo(hoy: Date, lunes: string): string[] {
  const ultimo = sumarDias(lunes, 6), out: string[] = [];
  for (let f = iso(hoy); f <= ultimo; f = sumarDias(f, 1)) out.push(f);
  return out;
}

/** ¿Algún ejercicio de máquina de esta rutina va al gym ese día? */
export function hayViajeAlGym(p: Programa, letra: Letra, modo: Modo, dia?: DiaLugares): boolean {
  return gruposDeRutina(p, letra).some((g) => g.ejercicios.some((e) => e.gym && lugarDe(e, modo, dia) === 'gym'));
}

export interface EntradaSemana {
  hoy: Date;
  /** Lunes (AAAA-MM-DD) de la semana que quieres pasar. */
  lunes: string;
  p: Programa;
  /** La rutina de hoy: la que elegiste, la de la sesión de hoy o la que toca por el ciclo. */
  letraHoy: Letra;
  cuando: Pick<Cuando, 'dias' | 'cardio'>;
  sesiones: Pick<Sesion, 'fecha' | 'tipo'>[];
  /** Si hoy elegiste «Hacer hoy» una rutina o cardio, vale sobre lo planeado. */
  hoyElegido?: 'rutina' | 'cardio' | null;
}

/**
 * Los días de la semana que quedan (desde hoy) con su rutina. Las rutinas siguen el ciclo A, B, C de seguido,
 * como en el seguimiento semanal de Rutina, así que para la semana próxima también se cuentan los días que quedan de esta.
 * Los días que ya pasaron no se incluyen, y hoy tampoco si ya hay una sesión.
 */
export function diasParaCalendario(e: EntradaSemana, hayGym: (fecha: string, letra: Letra) => boolean = () => false): DiaCalendario[] {
  const hoyIso = iso(e.hoy), ultimo = sumarDias(e.lunes, 6);
  if (ultimo < hoyIso) return [];
  const seguidas = proximasLetras(e.p, e.letraHoy, 16);
  const sesionHoy = e.sesiones.filter((s) => s.fecha === hoyIso);
  let k = sesionHoy.some((s) => s.tipo === 'rutina') ? 1 : 0;
  const salida: DiaCalendario[] = [];
  for (let f = hoyIso; f <= ultimo; f = sumarDias(f, 1)) {
    if (f === hoyIso && sesionHoy.length) continue;
    const dow = diaDeSemana(f);
    const cardio = f === hoyIso && e.hoyElegido ? e.hoyElegido === 'cardio' : !!e.cuando.cardio?.[dow];
    const rutina = f === hoyIso && e.hoyElegido ? e.hoyElegido === 'rutina' : !!e.cuando.dias[dow];
    if (cardio) { if (f >= e.lunes) salida.push({ fecha: f, tipo: 'cardio', gym: false }); continue; }
    if (!rutina) continue;
    const letra = seguidas[k++];
    if (!letra) continue;
    if (f >= e.lunes) salida.push({ fecha: f, tipo: 'rutina', letra, gym: hayGym(f, letra) });
  }
  return salida;
}

export const tituloDelDia = (d: DiaCalendario) => (d.tipo === 'cardio' ? 'Cardio' : 'Rutina ' + d.letra + (d.gym ? ' · viaje al gym' : ''));

/** Un evento por día, con hora y duración. Sin aviso: el calendario no te avisa ni te reclama nada. */
export function eventosDeSemana(dias: DiaCalendario[], o: { hora?: string; minutos?: number; intencion?: string }): EventoIcs[] {
  const hora = horaValida(o.hora), minutos = minutosValidos(o.minutos ?? MINUTOS_INICIALES);
  const nota = o.intencion?.trim() ? 'Intención de la semana: ' + o.intencion.trim() : undefined;
  return dias.map((d) => ({ id: 'rutina-' + d.fecha, titulo: tituloDelDia(d), fecha: d.fecha, hora, minutos, nota, sinAviso: true }));
}
