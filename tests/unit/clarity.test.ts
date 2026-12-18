import { describe, expect, it } from 'vitest';
import { debeCargar, SITIO } from '../../src/core/clarity';

describe('Clarity', () => {
  it('carga en el sitio publicado con una persona', () => {
    expect(debeCargar(SITIO, false)).toBe(true);
  });
  it('no carga en las pruebas (localhost) ni con un navegador automatizado', () => {
    expect(debeCargar('localhost', false)).toBe(false);
    expect(debeCargar('127.0.0.1', false)).toBe(false);
    expect(debeCargar(SITIO, true)).toBe(false);
  });
});
