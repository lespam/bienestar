import { describe, expect, it, beforeEach } from 'vitest';
import Dexie from 'dexie';
import { BaseBienestar, usarBase, db } from '../../src/core/db';
import { copiaAntesDeActualizar, ultimaCopia, volverACopia } from '../../src/core/respaldo';
import { borrarSesion, leerDia, otraVezDe, ponerLugar, ponerPartir, reponerSesion, responderOtraVez, borrarCardio, borrarSerie, cardiosRecientes, guardarAjuste, guardarCardio, leerAjustes, ponerSaltado, saltadosDe, calentadosDe, guardarSerie, iniciarSesion, marcarVarios, reabrirSesion, registrarDescanso, segundosDeDescanso, sesionAbierta, sesionesConSeries, terminarSesion } from '../../src/modules/entreno/datos';
import { cargarPrefs } from '../../src/modules/ajustes';

let n = 0;
beforeEach(async () => { usarBase(new BaseBienestar('entreno-' + n++)); await cargarPrefs(); });

describe('sesiones y series', () => {
  it('borrar una sesión quita sus series, descansos y saltados, y Deshacer los devuelve', async () => {
    const a = await iniciarSesion('A', 'mixto', 'gym', new Date(2026, 9, 5, 18, 0));
    await guardarSerie(a.id!, 'glute', 0, { peso: 0, reps: 20 });
    await registrarDescanso(a.id, 'x', 60);
    await ponerSaltado(a.id!, 'glute', true);
    await terminarSesion(a.id!);
    const b = await iniciarSesion('B', 'mixto', 'gym', new Date(2026, 9, 6, 18, 0));
    await guardarSerie(b.id!, 'glute', 0, { peso: 0, reps: 10 });
    const quitada = await borrarSesion(a.id!);
    expect(quitada?.series).toHaveLength(1);
    expect((await sesionesConSeries()).map((x) => x.sesion.id)).toEqual([b.id]);
    expect(await segundosDeDescanso(a.id!)).toBe(0);
    expect(await saltadosDe(a.id!)).toEqual([]);
    await reponerSesion(quitada!);
    const todas = await sesionesConSeries();
    expect(todas.map((x) => x.sesion.id).sort()).toEqual([a.id, b.id].sort());
    expect(todas.find((x) => x.sesion.id === a.id)!.series).toHaveLength(1);
    expect(await segundosDeDescanso(a.id!)).toBe(60);
    expect(await saltadosDe(a.id!)).toEqual(['glute']);
    expect(await borrarSesion(999)).toBeNull();
  });
  it('una sesión queda abierta hasta que la termines y las series se guardan al marcarlas', async () => {
    const s = await iniciarSesion('A', 'mixto', 'gym', new Date(2026, 9, 5, 18, 0));
    expect(s.abierta).toBe(1);
    expect((await iniciarSesion('B', 'libro', 'casa'))).toMatchObject({ id: s.id, rutina: 'A' });
    await guardarSerie(s.id!, 'glute', 0, { peso: 0, reps: 20 });
    await guardarSerie(s.id!, 'glute', 0, { peso: 0, reps: 18 });
    const [x] = await sesionesConSeries();
    expect(x.series).toHaveLength(1);
    expect(x.series[0].v.reps).toBe(18);
    expect((await sesionAbierta())?.id).toBe(s.id);
    await terminarSesion(s.id!);
    expect(await sesionAbierta()).toBeUndefined();
    await reabrirSesion(s.id!);
    expect((await sesionAbierta())?.fin).toBeUndefined();
  });

  it('Deshacer borra la serie y los descansos suman segundos', async () => {
    const s = await iniciarSesion('A', 'mixto', 'gym');
    await guardarSerie(s.id!, 'glute', 0, { reps: 10 });
    await borrarSerie(s.id!, 'glute', 0);
    expect(await db.series.count()).toBe(0);
    await registrarDescanso(s.id, 'A1 · serie 2', 62);
    await registrarDescanso(s.id, undefined, 30);
    await registrarDescanso(s.id, undefined, 0);
    expect(await segundosDeDescanso(s.id!)).toBe(92);
  });

  it('Calentar guarda por día y se puede marcar un bloque completo', async () => {
    await marcarVarios('2026-10-05', ['0-0-0', '0-0-1'], true);
    expect([...(await calentadosDe('2026-10-05'))].sort()).toEqual(['0-0-0', '0-0-1']);
    expect((await calentadosDe('2026-10-06')).size).toBe(0);
    await marcarVarios('2026-10-05', ['0-0-0', '0-0-1'], false);
    expect((await calentadosDe('2026-10-05')).size).toBe(0);
  });
});

describe('actualizar la base', () => {
  it('guarda una copia interna antes de pasar a la versión 2 y no toca tus datos', async () => {
    const nombre = 'vieja-' + n++;
    const v1 = new Dexie(nombre);
    v1.version(1).stores({ ajustes: 'k', contenido: 'parte', coleccion: '++id, tipo, &semilla', mensajes: 'fecha', copias: '++id, fecha' });
    await v1.table('ajustes').put({ k: 'unidad', v: 'kg' });
    await v1.table('coleccion').add({ tipo: 'frase', texto: 'Mía', origen: 'Mía', semilla: 'x' });
    v1.close();

    expect(await copiaAntesDeActualizar(nombre, 2, 1000)).toBe(true);
    usarBase(new BaseBienestar(nombre));
    expect(await db.ajustes.get('unidad')).toEqual({ k: 'unidad', v: 'kg' });
    expect(await db.coleccion.count()).toBe(1);
    const copia = await ultimaCopia(2000);
    expect(copia?.motivo).toBe('actualizar');
    // Con la base ya en versión 2 no hace otra copia
    db.close();
    expect(await copiaAntesDeActualizar(nombre, 2, 3000)).toBe(false);
    // Y la copia sirve para volver
    usarBase(new BaseBienestar(nombre));
    await db.coleccion.clear();
    expect(await volverACopia(copia!.id!)).toBe(true);
    expect(await db.coleccion.count()).toBe(1);
  });

  it('sin base anterior no hace nada', async () => {
    expect(await copiaAntesDeActualizar('no-existe-' + n++, 2)).toBe(false);
  });
});

describe('cardio, saltados y rutina elegida', () => {
  it('el cardio cuenta como sesión, no abre sesión y se puede quitar', async () => {
    const id = await guardarCardio('Caminata', 30, 'Con música', new Date(2026, 9, 6, 8, 0));
    expect(await sesionAbierta()).toBeUndefined();
    expect(await cardiosRecientes()).toEqual([{ sesion: id, fecha: '2026-10-06', nombre: 'Caminata', min: 30, nota: 'Con música' }]);
    const [x] = await sesionesConSeries();
    expect(x.sesion).toMatchObject({ tipo: 'cardio', abierta: 0 });
    await borrarCardio(id);
    expect(await cardiosRecientes()).toEqual([]);
    expect(await db.series.count()).toBe(0);
  });

  it('los ejercicios saltados se guardan por sesión y se pueden volver a incluir', async () => {
    await ponerSaltado(7, 'glute', true);
    await ponerSaltado(7, 'hip', true);
    expect(await saltadosDe(7)).toEqual(['glute', 'hip']);
    expect(await saltadosDe(8)).toEqual([]);
    await ponerSaltado(7, 'glute', false);
    await ponerSaltado(7, 'hip', false);
    expect(await saltadosDe(7)).toEqual([]);
    expect(await db.entreno.count()).toBe(0);
  });

  it('la rutina elegida se guarda con su fecha y los saltados no se mezclan con los ajustes', async () => {
    await guardarAjuste('elegida', { letra: 'B', fecha: '2026-10-11' });
    await ponerSaltado(1, 'glute', true);
    expect((await leerAjustes()).elegida).toEqual({ letra: 'B', fecha: '2026-10-11' });
    await guardarAjuste('elegida', null);
    expect((await leerAjustes()).elegida).toBeNull();
  });
});

describe('dónde haces hoy cada ejercicio de gym', () => {
  it('se guarda por fecha, se puede cambiar y se limpia al deshacer todo', async () => {
    expect(await leerDia('2026-12-16')).toEqual({ lugares: {}, partir: [] });
    await ponerLugar('2026-12-16', 'chop', 'casa');
    await ponerLugar('2026-12-16', 'lat', 'gym');
    await ponerLugar('2026-12-16', 'chop', 'gym');
    expect(await ponerPartir('2026-12-16', 'a1', true)).toEqual({ lugares: { chop: 'gym', lat: 'gym' }, partir: ['a1'] });
    await ponerPartir('2026-12-16', 'a1', true);
    expect((await leerDia('2026-12-16')).partir).toEqual(['a1']);
    expect(await leerDia('2026-12-17')).toEqual({ lugares: {}, partir: [] });
    await ponerPartir('2026-12-16', 'a1', false);
    expect((await leerDia('2026-12-16')).partir).toEqual([]);
  });
  it('ignora datos raros guardados', async () => {
    await db.entreno.put({ k: 'lugares:2026-12-18', v: { lugares: { chop: 'sótano', lat: 'casa' }, partir: ['a1', 7] } });
    expect(await leerDia('2026-12-18')).toEqual({ lugares: { lat: 'casa' }, partir: ['a1'] });
  });
});

describe('«¿Dejamos A2 para otra vez?»', () => {
  it('se responde una vez, no cambia la sesión y viaja con ella al borrarla y deshacer', async () => {
    const a = await iniciarSesion('A', 'mixto', 'gym', new Date(2026, 9, 5, 18, 0));
    await guardarSerie(a.id!, 'a1', 0, { peso: 0, reps: 20 });
    await ponerSaltado(a.id!, 'a2', true);
    await terminarSesion(a.id!);
    expect(await otraVezDe(a.id!)).toBeNull();
    await responderOtraVez(a.id!, 'si');
    expect(await otraVezDe(a.id!)).toBe('si');
    expect((await sesionesConSeries())[0].series).toHaveLength(1);
    const quitada = await borrarSesion(a.id!);
    expect(quitada?.otraVez).toBe('si');
    expect(await otraVezDe(a.id!)).toBeNull();
    await reponerSesion(quitada!);
    expect(await otraVezDe(a.id!)).toBe('si');
    await responderOtraVez(a.id!, null);
    expect(await otraVezDe(a.id!)).toBeNull();
  });
});

describe('Pasar mi semana al calendario: ajustes', () => {
  it('por omisión, 8:00 a.m., 45 minutos y ninguna semana pasada; lo que cambias se guarda', async () => {
    expect((await leerAjustes()).calendario).toEqual({ hora: '08:00', minutos: 45, ultima: null });
    await guardarAjuste('calendario', { hora: '10:30', minutos: 60, ultima: { lunes: '2026-12-14', fecha: '2026-12-16' } });
    expect((await leerAjustes()).calendario).toEqual({ hora: '10:30', minutos: 60, ultima: { lunes: '2026-12-14', fecha: '2026-12-16' } });
  });
});
