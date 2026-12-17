import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Receta } from '../../src/core/db';
import { BaseBienestar, usarBase } from '../../src/core/db';
import { cargarPrefs } from '../../src/modules/ajustes';
import { alternarConocida, alimentosDe, aplicarSiempre, corregirSiempre, guardarAlimento, guardarNotaJeff, guardarSiempre, leerConocidas, leerNotasJeff, reponerSiempre } from '../../src/modules/comida/datos';
import { resumenComidaHoy } from '../../src/modules/comida/hoy';
import { cruzar } from '../../src/modules/comida/conlotengo';
import { debePonerse, filasDeSiempre, limpiarSiempre } from '../../src/modules/comida/siempre';

let n = 0;
beforeEach(async () => { usarBase(new BaseBienestar('siempre-' + n++)); await cargarPrefs(); });

const HOY = '2026-12-17';
const SIEMPRE = { items: [{ n: 'Chobani de coco', k: 150, p: 12, c: 14, g: 5 }, { n: 'Latte con leche 2%', k: 120 }] };

describe('desayuno de siempre: lo que escribes es lo que cuenta', () => {
  it('limpia filas vacías y números que no son números, sin inventar valores', () => {
    const l = limpiarSiempre([{ n: '  ', k: 10 }, { n: 'Yogurt', k: NaN, p: -3 }, { n: 'Café', k: 5 }]);
    expect(l).toEqual([{ n: 'Yogurt', k: null, p: 0, c: 0, g: 0 }, { n: 'Café', k: 5, p: 0, c: 0, g: 0 }]);
  });
  it('sin calorías escritas no suma calorías', () => {
    const f = filasDeSiempre({ items: [{ n: 'Yogurt' }] }, HOY);
    expect(f).toEqual([{ fecha: HOY, comida: 0, n: 'Yogurt', por: '1 porción', k: null, p: 0, c: 0, g: 0, siempre: true }]);
  });
  it('solo se pone después de las 9, una vez y si hay algo escrito', () => {
    expect(debePonerse(SIEMPRE, undefined, 8)).toBe(false);
    expect(debePonerse(SIEMPRE, undefined, 9)).toBe(true);
    expect(debePonerse(SIEMPRE, 'puesto', 15)).toBe(false);
    expect(debePonerse(SIEMPRE, 'otro', 15)).toBe(false);
    expect(debePonerse(null, undefined, 15)).toBe(false);
    expect(debePonerse({ items: [] }, undefined, 15)).toBe(false);
  });
});

describe('desayuno de siempre en el registro', () => {
  it('cuenta solo, una sola vez al día', async () => {
    await guardarSiempre(SIEMPRE);
    expect(await aplicarSiempre(HOY, 8)).toBe(false);
    expect(await aplicarSiempre(HOY, 10)).toBe(true);
    expect(await aplicarSiempre(HOY, 11)).toBe(false);
    const r = await resumenComidaHoy(HOY, 18);
    expect(r).toEqual({ registrados: 2, k: 270, siempre: true });
  });
  it('si ya escribiste tu desayuno, no pone nada ni vuelve a intentarlo', async () => {
    await guardarSiempre(SIEMPRE);
    await guardarAlimento({ fecha: HOY, comida: 0, n: 'Huevos', por: '2', k: 140, p: 12, c: 1, g: 10 });
    expect(await aplicarSiempre(HOY, 12)).toBe(false);
    expect((await alimentosDe(HOY)).map((a) => a.n)).toEqual(['Huevos']);
    expect(await aplicarSiempre(HOY, 13)).toBe(false);
  });
  it('«Hoy fue otro» lo quita con un toque, no vuelve solo y se puede deshacer', async () => {
    await guardarSiempre(SIEMPRE);
    await aplicarSiempre(HOY, 10);
    const quitado = await corregirSiempre(HOY);
    expect(quitado).toHaveLength(2);
    expect(await alimentosDe(HOY)).toEqual([]);
    expect(await aplicarSiempre(HOY, 12)).toBe(false);
    await reponerSiempre(HOY, quitado);
    expect((await alimentosDe(HOY)).map((a) => a.n)).toEqual(['Chobani de coco', 'Latte con leche 2%']);
  });
  it('lo que editas ya es tuyo y «Hoy fue otro» no lo toca', async () => {
    await guardarSiempre(SIEMPRE);
    await aplicarSiempre(HOY, 10);
    const [a] = await alimentosDe(HOY);
    await guardarAlimento({ ...a, k: 180 });
    await corregirSiempre(HOY);
    expect((await alimentosDe(HOY)).map((x) => [x.n, x.k])).toEqual([['Chobani de coco', 180]]);
  });
  it('sin hora no cuenta nada (otras pantallas solo leen)', async () => {
    await guardarSiempre(SIEMPRE);
    expect((await resumenComidaHoy(HOY)).registrados).toBe(0);
  });
});

const rec = (id: string, n: string, ing: string[], extra: Partial<Receta> = {}): Receta => ({ id, n, cat: 'Comida', y: 2, t: '', src: '', u1: '', k: 300, p: 20, c: 20, g: 10, ing: ing.map((x) => [1, 'pieza', x, 'V']), steps: [], ...extra }) as Receta;
const EX = { duras: [], medias: [], suaves: [] };

describe('Con lo que tengo × lo que ya sé', () => {
  const recetas = [
    rec('molletes', 'Molletes', ['Pan integral', 'Frijoles', 'Queso panela']),
    rec('tinga', 'Tinga de pollo', ['Pechuga de pollo', 'Jitomate', 'Cebolla', 'Chipotle', 'Tostadas', 'Crema']),
    rec('quiche', 'Quiche', ['Huevo', 'Espinaca', 'Queso panela'])
  ];
  const hay = [{ n: 'Pan' }, { n: 'Frijoles' }, { n: 'Queso panela', urgente: true }, { n: 'Huevos' }];
  it('separa lo que ya sabes de lo nuevo, y las que tienen casi todo van primero', () => {
    const c = cruzar(recetas, hay, new Set(['molletes']), EX);
    expect(c.sabidas.map((x) => x.r.id)).toEqual(['molletes']);
    expect(c.nuevas.map((x) => x.r.id)).toEqual(['quiche']);
    expect(c.sabidas[0].falta).toEqual([]);
    expect(c.nuevas[0].falta).toEqual(['Espinaca']);
  });
  it('una receta con demasiadas faltas no sale', () => {
    expect(cruzar(recetas, hay, new Set(), EX).nuevas.map((x) => x.r.id)).not.toContain('tinga');
  });
  it('nunca sale lo que a alguno de los dos no le gusta', () => {
    const c = cruzar(recetas, hay, new Set(), { duras: ['frijol'], medias: [], suaves: [] });
    expect([...c.sabidas, ...c.nuevas].map((x) => x.r.id)).toEqual(['quiche']);
  });
  it('avisa lo que a Jeff le gusta, sin decidir por él', () => {
    const c = cruzar(recetas, hay, new Set(), EX, ['queso']);
    expect(c.nuevas.find((x) => x.r.id === 'molletes')?.jeffGusta).toEqual(['Queso panela']);
  });
  it('sin nada en casa no propone nada', () => {
    expect(cruzar(recetas, [], new Set(), EX)).toEqual({ sabidas: [], nuevas: [] });
  });
  it('«ya la sé» y la nota sobre Jeff se guardan y se quitan', async () => {
    expect(await alternarConocida('molletes')).toBe(true);
    expect(await leerConocidas()).toEqual(['molletes']);
    expect(await alternarConocida('molletes')).toBe(false);
    expect(await leerConocidas()).toEqual([]);
    await guardarNotaJeff('molletes', '  con más queso  ');
    expect(await leerNotasJeff()).toEqual({ molletes: 'con más queso' });
    await guardarNotaJeff('molletes', '');
    expect(await leerNotasJeff()).toEqual({});
  });
});
