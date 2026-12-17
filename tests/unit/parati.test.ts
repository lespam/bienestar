import { beforeEach, describe, expect, it } from 'vitest';
import { BaseBienestar, usarBase } from '../../src/core/db';
import { marcarReto, retosHechos } from '../../src/modules/parati/datos';
import { enlaceWeb, mezclarPool, ordenar, tarjetasDePaquete, tarjetasDeRecetas, validarTarjeta, vuelta, type Tarjeta } from '../../src/modules/parati/tarjetas';

let n = 0;
beforeEach(() => { usarBase(new BaseBienestar('parati-' + n++)); });

const gre = (i: number): Tarjeta => ({ id: 'g' + i, tipo: 'gre', titulo: 'Q' + i, pregunta: '¿?', respuesta: 'R' });
const voc = (i: number): Tarjeta => ({ id: 'v' + i, tipo: 'vocab', palabra: 'w' + i, significado: 's' });

describe('tarjetas de «Para ti»', () => {
  it('descarta lo que viene incompleto y no inventa lo que falta', () => {
    expect(validarTarjeta(null)).toBeNull();
    expect(validarTarjeta({ tipo: 'gre', pregunta: 'x', respuesta: 'y' })).toBeNull(); // sin id
    expect(validarTarjeta({ id: 'a', tipo: 'gre', pregunta: 'x' })).toBeNull(); // sin respuesta
    expect(validarTarjeta({ id: 'a', tipo: 'otra' })).toBeNull();
    expect(validarTarjeta({ id: 'a', tipo: 'paper', titulo: 'T' })).toBeNull(); // sin resumen
    expect(validarTarjeta({ id: 'a', tipo: 'gre', pregunta: 'x', respuesta: 'y' })).toMatchObject({ titulo: 'GRE Quant' });
  });
  it('solo deja enlaces web', () => {
    expect(enlaceWeb('https://www.nber.org/papers/w35271')).toBe('https://www.nber.org/papers/w35271');
    expect(enlaceWeb('javascript:alert(1)')).toBeUndefined();
    expect(enlaceWeb('no es un enlace')).toBeUndefined();
    const t = validarTarjeta({ id: 'p', tipo: 'paper', titulo: 'T', resumen: 'R', url: 'javascript:alert(1)' });
    expect(t).toMatchObject({ tipo: 'paper' });
    expect((t as { url?: string }).url).toBeUndefined();
  });
  it('las barras del paper quedan entre 0 y 100 y se descartan las malas', () => {
    const t = validarTarjeta({ id: 'p', tipo: 'paper', titulo: 'T', resumen: 'R', barras: [{ t: 'A', pct: 140 }, { t: 'B', pct: 'x' }, { pct: 3 }, { t: 'C', pct: -5, txt: '0%' }] }) as { barras: { t: string; pct: number }[] };
    expect(t.barras.map((b) => b.t + b.pct)).toEqual(['A100', 'C0']);
  });
  it('un paquete: lista u objeto con tarjetas, ids repetidos una vez y sin recetas dentro', () => {
    const lista = [{ id: 'a', tipo: 'vocab', palabra: 'p', significado: 's' }, { id: 'a', tipo: 'vocab', palabra: 'otra', significado: 's' }, { id: 'r', tipo: 'receta', rid: 'x' }, 7];
    expect(tarjetasDePaquete(lista).map((t) => t.id)).toEqual(['a']);
    expect(tarjetasDePaquete({ tarjetas: lista }).length).toBe(1);
    expect(tarjetasDePaquete(null)).toEqual([]);
    expect(tarjetasDePaquete({})).toEqual([]);
  });
  it('un rumor se marca y un reto lleva su etiqueta', () => {
    expect(validarTarjeta({ id: 'c', tipo: 'texto', etiqueta: 'Cazzu', titulo: 'T', texto: 'x', rumor: true })).toMatchObject({ rumor: true });
    expect(validarTarjeta({ id: 'e', tipo: 'reto', titulo: 'T', texto: 'x' })).toMatchObject({ etiqueta: 'Ejercicio' });
    expect(validarTarjeta({ id: 'e', tipo: 'reto', etiqueta: 'Pendiente', titulo: 'T', texto: 'x' })).toMatchObject({ etiqueta: 'Pendiente' });
  });
});

describe('el orden del feed', () => {
  const todas = [...[1, 2, 3, 4].map(gre), ...[1, 2, 3, 4].map(voc)];
  it('con la misma semilla sale el mismo orden; con otra, otro', () => {
    expect(ordenar(todas, 'a').map((t) => t.id)).toEqual(ordenar(todas, 'a').map((t) => t.id));
    expect(ordenar(todas, 'a').map((t) => t.id)).not.toEqual(ordenar(todas, 'b').map((t) => t.id));
  });
  it('trae todas las tarjetas una vez y no repite el mismo tipo seguido mientras haya otro', () => {
    const o = ordenar(todas, 'x');
    expect(o.map((t) => t.id).sort()).toEqual(todas.map((t) => t.id).sort());
    for (let i = 1; i < o.length; i++) expect(o[i].tipo).not.toBe(o[i - 1].tipo);
  });
  it('cada vuelta del día es otro orden: el feed no se acaba', () => {
    expect(vuelta(todas, '2026-12-17', 0).map((t) => t.id)).not.toEqual(vuelta(todas, '2026-12-17', 1).map((t) => t.id));
  });
  it('las recetas se mezclan con el paquete sin taparlo, y sin paquete salen solas', () => {
    const recetas = tarjetasDeRecetas(Array.from({ length: 100 }, (_, i) => 'r' + i));
    const m = mezclarPool(todas, recetas, '2026-12-17', 0);
    expect(m.filter((t) => t.tipo === 'receta').length).toBeLessThanOrEqual(Math.ceil(todas.length / 2));
    expect(m.filter((t) => t.tipo !== 'receta').length).toBe(todas.length);
    expect(mezclarPool([], recetas, '2026-12-17', 0).every((t) => t.tipo === 'receta')).toBe(true);
    expect(mezclarPool([], [], '2026-12-17', 0)).toEqual([]);
  });
});

describe('retos hechos', () => {
  it('se marcan y se desmarcan por día', async () => {
    expect(await retosHechos('2026-12-17')).toEqual([]);
    await marcarReto('2026-12-17', 'e1', true);
    await marcarReto('2026-12-17', 'e2', true);
    await marcarReto('2026-12-17', 'e1', false);
    expect(await retosHechos('2026-12-17')).toEqual(['e2']);
    expect(await retosHechos('2026-12-18')).toEqual([]);
  });
});

describe('infografías y paquete EconGoat', () => {
  it('acepta un svg simple y rechaza scripts, eventos y enlaces externos', async () => {
    const ok = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="5" height="5"/></svg>';
    expect(validarTarjeta({ id: 'i', tipo: 'infografia', titulo: 'T', svg: ok, alt: 'a' })).toMatchObject({ tipo: 'infografia' });
    for (const mal of ['<svg><script>x</script></svg>', '<svg onload="x()"></svg>', '<svg><image href="https://x.com/a.png"/></svg>', '<div></div>'])
      expect(validarTarjeta({ id: 'i', tipo: 'infografia', titulo: 'T', svg: mal, alt: 'a' })).toBeNull();
    expect(validarTarjeta({ id: 'i', tipo: 'infografia', titulo: 'T', svg: ok })).toBeNull(); // sin texto alternativo
  });
  it('el paquete de la lección 1 pasa completo', async () => {
    const { readFileSync, existsSync } = await import('node:fs');
    const { unzipSync, strFromU8 } = await import('fflate');
    const ruta = '/mnt/project-files/app-bienestar/contenido-feed/econgoat-leccion1-feed.zip';
    if (!existsSync(ruta)) return;
    const j = JSON.parse(strFromU8(unzipSync(new Uint8Array(readFileSync(ruta)))['contenido.json']));
    const crudas = j.partes.feed.tarjetas as unknown[];
    expect(tarjetasDePaquete(j.partes.feed).length).toBe(crudas.length);
  });
});
