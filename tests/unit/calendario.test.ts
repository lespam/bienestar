import { describe, expect, it } from 'vitest';
import { calendarioIcs } from '../../src/core/ics';
import { diasParaCalendario, eventosDeSemana, fechasHastaElDomingo, hayViajeAlGym, horaValida, minutosValidos, semanaPorDefecto, tituloDelDia } from '../../src/modules/entreno/calendario';
import type { Programa } from '../../src/modules/entreno/programa';
import { intencionDeSemana } from '../../src/modules/mente/semanas';

// 2026-12-16 es miércoles; su lunes es 2026-12-14.
const p: Programa = {
  alcance: 'prueba',
  semanas: [{ desde: 1, hasta: 2, rutinas: ['A', 'B', 'C'] }],
  rutinas: {
    A: { pagina: 1, grupos: [{ tipo: 'superserie', ejercicios: [{ codigo: 'A1', clave: 'casa1', series: 3, rango: '10' }, { codigo: 'A2', clave: 'maq', series: 3, rango: '10' }] }] },
    B: { pagina: 2, grupos: [{ tipo: 'suelto', ejercicios: [{ codigo: '', clave: 'casa1', series: 3, rango: '10' }] }] },
    C: { pagina: 3, grupos: [{ tipo: 'suelto', ejercicios: [{ codigo: '', clave: 'maq', series: 3, rango: '10' }] }] }
  },
  ejercicios: {
    casa1: { nombre: 'En casa', pagina: 1, registro: ['reps'], gym: false },
    maq: { nombre: 'Máquina', pagina: 2, registro: ['reps'], gym: true }
  }
};
const lunesActual = '2026-12-14', lunesProximo = '2026-12-21';
const miercoles = new Date(2026, 11, 16, 10, 0);
const cuando = { dias: [true, true, true, true, true, true, false], cardio: [false, false, false, false, false, false, false] };
const base = { hoy: miercoles, lunes: lunesActual, p, letraHoy: 'B' as const, cuando, sesiones: [] };
const resumen = (d: ReturnType<typeof diasParaCalendario>) => d.map((x) => x.fecha.slice(8) + (x.tipo === 'cardio' ? 'cardio' : x.letra));

describe('semana al calendario: qué días y qué rutina', () => {
  it('esta semana: desde hoy, con la rutina que sigue en el ciclo, sin los días que ya pasaron', () => {
    expect(resumen(diasParaCalendario(base))).toEqual(['16B', '17C', '18A', '19B']);
  });
  it('si hoy ya hay una sesión de rutina, hoy no se incluye y el ciclo sigue después de ella', () => {
    const d = diasParaCalendario({ ...base, sesiones: [{ fecha: '2026-12-16', tipo: 'rutina' }] });
    expect(resumen(d)).toEqual(['17C', '18A', '19B']);
  });
  it('si hoy hiciste cardio, hoy no se incluye y no se gasta una letra', () => {
    const d = diasParaCalendario({ ...base, sesiones: [{ fecha: '2026-12-16', tipo: 'cardio' }] });
    expect(resumen(d)).toEqual(['17B', '18C', '19A']);
  });
  it('la semana próxima sigue el ciclo contando lo que queda de esta, y sin domingo', () => {
    const d = diasParaCalendario({ ...base, lunes: lunesProximo });
    expect(resumen(d)).toEqual(['21C', '22A', '23B', '24C', '25A', '26B']);
  });
  it('un día de cardio es un evento «Cardio» y no gasta una letra', () => {
    const d = diasParaCalendario({ ...base, cuando: { ...cuando, dias: [true, true, true, false, true, true, false], cardio: [false, false, false, true, false, false, false] } });
    expect(resumen(d)).toEqual(['16B', '17cardio', '18C', '19A']);
    expect(tituloDelDia(d[1])).toBe('Cardio');
  });
  it('lo que elegiste para hoy vale sobre lo planeado', () => {
    const sinHoy = { ...cuando, dias: [true, true, false, true, true, true, false] };
    expect(resumen(diasParaCalendario({ ...base, cuando: sinHoy }))).toEqual(['17B', '18C', '19A']);
    expect(resumen(diasParaCalendario({ ...base, cuando: sinHoy, hoyElegido: 'rutina' }))).toEqual(['16B', '17C', '18A', '19B']);
    expect(resumen(diasParaCalendario({ ...base, hoyElegido: 'cardio' }))).toEqual(['16cardio', '17B', '18C', '19A']);
  });
  it('una semana que ya pasó no deja nada; sin días de rutina tampoco', () => {
    expect(diasParaCalendario({ ...base, hoy: new Date(2026, 11, 22), lunes: lunesActual })).toEqual([]);
    expect(diasParaCalendario({ ...base, cuando: { dias: [false, false, false, false, false, false, false] } })).toEqual([]);
  });
  it('fechasHastaElDomingo cuenta desde hoy', () => {
    expect(fechasHastaElDomingo(miercoles, lunesActual)).toEqual(['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']);
    expect(fechasHastaElDomingo(miercoles, '2026-12-07')).toEqual([]);
  });
  it('de sábado a domingo se piensa en la semana próxima; de lunes a viernes, en esta', () => {
    expect(semanaPorDefecto(new Date(2026, 11, 19))).toBe(1);
    expect(semanaPorDefecto(new Date(2026, 11, 20))).toBe(1);
    expect(semanaPorDefecto(new Date(2026, 11, 14))).toBe(0);
    expect(semanaPorDefecto(new Date(2026, 11, 18))).toBe(0);
  });
});

describe('semana al calendario: viaje al gym', () => {
  it('hay viaje si algún ejercicio de máquina va al gym ese día', () => {
    expect(hayViajeAlGym(p, 'A', 'mixto')).toBe(true);
    expect(hayViajeAlGym(p, 'B', 'mixto')).toBe(false);
    expect(hayViajeAlGym(p, 'C', 'libro')).toBe(true);
  });
  it('en «Solo casa», o si ese día mandaste la máquina a casa, no hay viaje', () => {
    expect(hayViajeAlGym(p, 'A', 'casa')).toBe(false);
    expect(hayViajeAlGym(p, 'C', 'mixto', { lugares: { maq: 'casa' }, partir: [] })).toBe(false);
  });
  it('el título lleva «viaje al gym» solo cuando lo hay', () => {
    const d = diasParaCalendario(base, (_f, letra) => hayViajeAlGym(p, letra, 'mixto'));
    expect(d.map(tituloDelDia)).toEqual(['Rutina B', 'Rutina C · viaje al gym', 'Rutina A · viaje al gym', 'Rutina B']);
  });
});

describe('semana al calendario: los eventos', () => {
  const dias = diasParaCalendario(base, (_f, letra) => hayViajeAlGym(p, letra, 'mixto'));
  it('por omisión: 8:00 a.m., 45 minutos, sin aviso, con la intención en la nota y un id estable por día', () => {
    const ev = eventosDeSemana(dias, { intencion: 'Caminar después de comer' });
    expect(ev).toHaveLength(4);
    expect(ev[0]).toMatchObject({ id: 'rutina-2026-12-16', titulo: 'Rutina B', fecha: '2026-12-16', hora: '08:00', minutos: 45, sinAviso: true, nota: 'Intención de la semana: Caminar después de comer' });
    const t = calendarioIcs(ev, new Date(Date.UTC(2026, 11, 16, 12, 0, 0)));
    expect(t).toContain('DTSTART:20261216T080000\r\nDTEND:20261216T084500');
    expect(t).toContain('SUMMARY:Rutina C · viaje al gym');
    expect(t).toContain('UID:rutina-2026-12-17@cuerpo-mente-alma');
    expect(t).toContain('DESCRIPTION:Intención de la semana: Caminar después de comer');
    expect(t).not.toContain('VALARM');
    expect(t.match(/BEGIN:VEVENT/g)).toHaveLength(4);
  });
  it('la hora y la duración se pueden cambiar; lo inválido vuelve a lo inicial', () => {
    const t = calendarioIcs(eventosDeSemana(dias, { hora: '10:30', minutos: 60 }), new Date(Date.UTC(2026, 11, 16)));
    expect(t).toContain('DTSTART:20261216T103000\r\nDTEND:20261216T113000');
    expect(horaValida('25:00')).toBe('08:00');
    expect(horaValida('')).toBe('08:00');
    expect(horaValida('06:15')).toBe('06:15');
    expect(minutosValidos(5)).toBe(45);
    expect(minutosValidos('abc')).toBe(45);
    expect(minutosValidos(90)).toBe(90);
  });
  it('sin intención escrita no hay nota', () => {
    expect(eventosDeSemana(dias, {})[0].nota).toBeUndefined();
    expect(eventosDeSemana(dias, { intencion: '   ' })[0].nota).toBeUndefined();
  });
  it('ninguna palabra de falta o deuda en los textos', () => {
    const t = calendarioIcs(eventosDeSemana(dias, { intencion: 'Moverme con calma' }), new Date(Date.UTC(2026, 11, 16)));
    expect(t).not.toMatch(/falt|pendiente|perdid|atras|incumpl|debes/i);
  });
});

describe('intención de la semana (Alma)', () => {
  const areas = [{ id: 1, nombre: 'Fundación y proyecto', corto: 'Fundación', color: 0 }, { id: 3, nombre: 'Movimiento y salud', corto: 'Movimiento', color: 2 }];
  it('primero movimiento y salud; si está vacía, la primera área con texto; si no hay nada, vacío', () => {
    expect(intencionDeSemana({ lunes: 'x', dias: [], areas: { 1: 'Cerrar el informe', 3: 'Caminar 20 min' } }, areas)).toBe('Caminar 20 min');
    expect(intencionDeSemana({ lunes: 'x', dias: [], areas: { 1: 'Cerrar el informe', 3: '  ' } }, areas)).toBe('Cerrar el informe');
    expect(intencionDeSemana({ lunes: 'x', dias: [], areas: {} }, areas)).toBe('');
  });
  it('una sola línea y corta', () => {
    const largo = 'Moverme\ncon calma y sin prisa ' + 'palabra '.repeat(40);
    const r = intencionDeSemana({ lunes: 'x', dias: [], areas: { 3: largo } }, areas);
    expect(r).not.toContain('\n');
    expect(r.length).toBeLessThanOrEqual(140);
    expect(r.endsWith('…')).toBe(true);
  });
});
