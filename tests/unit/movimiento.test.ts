import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { BaseBienestar, usarBase } from '../../src/core/db';
import { MOVIMIENTOS, hechoMovimiento, leerMovimiento, otraMovimiento, propuestaBase } from '../../src/modules/inicio/movimiento';

let n = 0;
beforeEach(() => usarBase(new BaseBienestar('mov-' + n++)));
const HOY = '2026-12-17';

describe('tarea corta de movimiento', () => {
  it('todas duran de 3 a 10 minutos y no usan lenguaje de falta', () => {
    for (const m of MOVIMIENTOS) { expect(m.min).toBeGreaterThanOrEqual(3); expect(m.min).toBeLessThanOrEqual(10); expect(m.t).not.toMatch(/falta|debes|culpa|pasaste/i); }
  });
  it('propone una por día, sin guardar nada', async () => {
    expect(await leerMovimiento(HOY)).toEqual({ i: propuestaBase(HOY), hecho: false });
  });
  it('«Otra» cambia la propuesta y se queda', async () => {
    const a = await leerMovimiento(HOY);
    const b = await otraMovimiento(HOY);
    expect(b.i).not.toBe(a.i);
    expect((await leerMovimiento(HOY)).i).toBe(b.i);
  });
  it('«Hecho» se guarda y se puede deshacer', async () => {
    expect((await hechoMovimiento(HOY)).hecho).toBe(true);
    expect((await leerMovimiento(HOY)).hecho).toBe(true);
    expect((await hechoMovimiento(HOY, false)).hecho).toBe(false);
  });
});
