import { test, expect, type Page } from '@playwright/test';
import { entrarConContenido, revisarPantalla, vigilarConsola } from './ayuda';

// Rutina después de la auditoría de 2026-12-16: una serie con un toque, «solo A1» con una pregunta al final,
// y «Hoy: gym / casa» por ejercicio con su Viaje al gym.

const ayer = () => { const d = new Date(Date.now() - 86_400_000); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

interface SerieSembrada { clave: string; n: number; v: Record<string, number> }
/** Una sesión terminada de ayer, con sus series y, si quieres, cosas guardadas en Entreno (saltados, «para otra vez»). */
async function sembrarSesion(page: Page, rutina: string, series: SerieSembrada[], entreno: { k: string; v: unknown }[] = []) {
  await page.evaluate(({ fecha, rutina, series, entreno }) => new Promise<void>((ok, mal) => {
    const abrir = indexedDB.open('bienestar');
    abrir.onerror = () => mal(abrir.error);
    abrir.onsuccess = () => {
      const bd = abrir.result, tx = bd.transaction(['sesiones', 'series', 'entreno'], 'readwrite');
      const inicio = Date.now() - 86_400_000, nueva = tx.objectStore('sesiones').put({ fecha, tipo: 'rutina', rutina, modo: 'mixto', primero: 'gym', abierta: 0, inicio, fin: inicio + 40 * 60000, nota: '' });
      nueva.onsuccess = () => {
        const id = Number(nueva.result);
        for (const s of series) tx.objectStore('series').put({ sesion: id, clave: s.clave, n: s.n, v: s.v, unidad: 'lb', hora: inicio });
        for (const e of entreno) tx.objectStore('entreno').put({ k: e.k.replace('#', String(id)), v: e.v });
      };
      tx.oncomplete = () => { bd.close(); ok(); };
      tx.onerror = () => mal(tx.error);
    };
  }), { fecha: ayer(), rutina, series, entreno });
}
const irARutina = async (page: Page) => { await page.getByRole('button', { name: 'Rutina', exact: true }).click(); };

test('Serie de un toque: las series ya traen lo de la última vez y un toque las guarda', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  // Una sesión anterior (de la rutina C) con A1 y A2 hechos; así hoy toca la A
  await sembrarSesion(page, 'C', [
    ...[0, 1, 2].map((n) => ({ clave: 'a', n, v: { peso: 0, reps: 20 - n } })),
    ...[0, 1, 2].map((n) => ({ clave: 'b', n, v: { peso: 15, repsIzq: 10, repsDer: 11 } }))
  ]);
  await page.reload();
  await irARutina(page);
  await page.getByRole('button', { name: 'Empezar Rutina A' }).click();

  // La serie actual muestra lo de la vez pasada, ya escrito (no solo sugerido en gris)
  const a1 = page.locator('.card.now tr.cur input');
  await expect(a1.nth(0)).toHaveValue('0');
  await expect(a1.nth(1)).toHaveValue('20');
  await expect(page.getByText('Un toque guarda esta serie igual que la vez pasada.')).toBeVisible();
  await revisarPantalla(page);

  // Un toque: sin escribir nada
  await page.getByRole('button', { name: 'Guardar y pasar a A2' }).click();
  await expect(page.getByText('Serie guardada')).toBeVisible();
  const a2 = page.locator('.card.now tr.cur input');
  await expect(a2.nth(0)).toHaveValue('15');
  await expect(a2.nth(1)).toHaveValue('10');
  await expect(a2.nth(2)).toHaveValue('11');
  await page.getByRole('button', { name: 'Guardar y descansar' }).click();
  await page.getByRole('button', { name: 'Terminar descanso' }).click();

  // Lo guardado es lo de la vez pasada, y la segunda ronda también trae lo suyo (19)
  await expect(page.getByRole('spinbutton', { name: 'Serie 1 Reps', exact: true }).first()).toHaveValue('20');
  await expect(page.getByRole('spinbutton', { name: 'Serie 1 Der', exact: true })).toHaveValue('11');
  await expect(page.locator('.card.now tr.cur input').nth(1)).toHaveValue('19');
  // Si cambia algo, solo se cambia eso
  await page.locator('.card.now tr.cur input').nth(1).fill('22');
  await page.getByRole('button', { name: 'Guardar y pasar a A2' }).click();
  await expect(page.getByText('Serie guardada').last()).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'Serie 2 Reps', exact: true }).first()).toHaveValue('22');
  await expect(page.getByRole('spinbutton', { name: 'Serie 2 Peso (lb)', exact: true }).first()).toHaveValue('0');
  expect(errores).toEqual([]);
});

test('Hacer solo A1 y seguir; al final una pregunta sin culpa: «¿Dejamos A2 para otra vez?»', async ({ page }) => {
  test.setTimeout(60_000);
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await irARutina(page);
  await page.getByRole('button', { name: 'Empezar Rutina A' }).click();

  // Solo A1: A2 queda saltado y la sesión sigue con A1
  await page.getByRole('button', { name: 'Hacer solo A1 y seguir' }).click();
  await expect(page.getByText('Saltado', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hacer solo A1 y seguir' })).toHaveCount(0);
  await revisarPantalla(page);
  const a1 = page.locator('.card.now tr.cur input');
  await a1.nth(0).fill('0');
  await a1.nth(1).fill('20');
  await page.getByRole('button', { name: 'Guardar y descansar' }).click();
  await page.getByRole('button', { name: 'Terminar descanso' }).click();
  await page.getByRole('button', { name: 'Terminar sesión' }).click();

  // Fin: una sola pregunta, dos botones del mismo peso, sin hablar de lo que faltó
  await expect(page.getByRole('heading', { name: 'Rutina A guardada' })).toBeFocused();
  await expect(page.getByRole('heading', { name: '¿Dejamos A2 para otra vez?' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sí, para otra vez' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hacerlo ahora' })).toBeVisible();
  await revisarPantalla(page);
  await page.getByRole('button', { name: 'Sí, para otra vez' }).click();
  await expect(page.getByText('Queda para otra vez, sin prisa.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sí, para otra vez' })).toHaveCount(0);

  // La respuesta se queda guardada
  await page.reload();
  await irARutina(page);
  await page.getByRole('button', { name: 'Ver resumen de hoy' }).click();
  await expect(page.getByRole('heading', { name: '¿Dejamos A2 para otra vez?' })).toBeVisible();
  await expect(page.getByText('Queda para otra vez, sin prisa.', { exact: false })).toBeVisible();

  // Cambió de idea: lo hace ahora. Se reabre para editar la sesión que terminó, con A2 ya incluido
  await page.getByRole('button', { name: 'Mejor lo hago ahora' }).click();
  await expect(page.getByText('Estás editando una sesión que ya terminó.', { exact: false })).toBeVisible();
  await expect(page.getByText('Saltado', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Guardar y pasar a A2' }).or(page.getByRole('button', { name: 'Guardar y descansar' }))).toBeVisible();
  expect(errores).toEqual([]);
});

test('Lo que dejaste para otra vez se recuerda con calma la próxima vez', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  // Ayer se hizo la A solo con A1 y se dejó A2 para otra vez; hoy toca la B, y se elige la A
  await sembrarSesion(page, 'A', [{ clave: 'a', n: 0, v: { peso: 0, reps: 20 } }], [{ k: 'saltados:#', v: ['b'] }, { k: 'otravez:#', v: 'si' }]);
  await page.reload();
  await irARutina(page);
  await page.getByRole('button', { name: 'Rutina A', exact: true }).click();
  await expect(page.getByText('Quedó para esta vez:', { exact: false })).toBeVisible();
  await expect(page.getByText('A2 Ejercicio B', { exact: false }).first()).toBeVisible();
  await revisarPantalla(page);
  expect(errores).toEqual([]);
});

test('«Hoy: gym / casa» por ejercicio, equivalente del libro y Viaje al gym que parte la superserie', async ({ page }) => {
  test.setTimeout(60_000);
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await irARutina(page);

  // Por defecto el ejercicio de máquina va al gym y la superserie viaja junta
  await expect(page.getByText('Lo de máquina, hoy')).toBeVisible();
  const grupoLugar = page.getByRole('radiogroup', { name: 'Dónde haces hoy Ejercicio B' });
  await expect(grupoLugar.getByRole('radio', { name: 'Ejercicio B: hoy en el gym' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.place.gym')).toContainText('Viaje al gym');
  await expect(page.getByText('A2 va al gym y A1 se queda en casa. Hoy viajan juntas al gym.', { exact: false })).toBeVisible();
  await revisarPantalla(page);

  // Casa: pide el equivalente del índice del libro una sola vez, y ya no hay viaje al gym
  await grupoLugar.getByRole('radio', { name: 'Ejercicio B: hoy en casa' }).click();
  const hoja = page.getByRole('dialog', { name: 'Sustituto en casa' });
  await expect(hoja).toBeVisible();
  await hoja.getByLabel('Ejercicio').fill('Dumbbell pullover');
  await hoja.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByText('Sustituto guardado')).toBeVisible();
  await expect(grupoLugar.getByRole('radio', { name: 'Ejercicio B: hoy en casa' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.place.gym')).toHaveCount(0);
  await expect(page.getByText('Dumbbell pullover').first()).toBeVisible();

  // De vuelta al gym y partir la superserie: A2 va solo al viaje y A1 se queda en casa
  await grupoLugar.getByRole('radio', { name: 'Ejercicio B: hoy en el gym' }).click();
  await expect(page.locator('.place.gym')).toContainText('Viaje al gym');
  await page.getByRole('button', { name: 'Partir: A1 en casa, A2 en el gym' }).click();
  await expect(page.getByText('A1 en casa y A2 en el gym, con series normales.', { exact: false })).toBeVisible();
  await expect(page.locator('.place.gym')).toBeVisible();
  await expect(page.locator('.place.casa')).toBeVisible();
  await expect(page.locator('.move')).toBeVisible();
  await revisarPantalla(page);

  // La sesión sigue ese orden: primero el viaje al gym con A2 solo (series normales)
  await page.getByRole('button', { name: 'Empezar Rutina A' }).first().click();
  await expect(page.locator('.place.gym')).toContainText('Viaje al gym');
  await expect(page.getByRole('heading', { name: 'Series normales' })).toBeVisible();
  await expect(page.locator('.card.now .code')).toHaveText('A2');
  await expect(page.getByText('Ejercicio B · serie 1 de 3')).toBeVisible();
  await revisarPantalla(page);

  // A medio camino cambia de idea: A2 hoy en casa, con su equivalente ya guardado. Si todo queda en casa no hay viaje y la superserie vuelve entera
  await page.getByRole('radio', { name: 'Ejercicio B: hoy en casa' }).click();
  await expect(page.locator('.place')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Superserie A' })).toBeVisible();
  await expect(page.getByText('Dumbbell pullover').first()).toBeVisible();
  await expect(page.getByText('en lugar de Ejercicio B', { exact: false })).toBeVisible();
  // De vuelta al gym: se acuerda de que partiste la superserie
  await page.getByRole('radio', { name: 'Ejercicio B: hoy en el gym' }).click();
  await expect(page.locator('.place.gym')).toContainText('Viaje al gym');
  await expect(page.getByRole('heading', { name: 'Series normales' })).toBeVisible();
  await expect(page.locator('.card.now .nm')).toHaveText('Ejercicio B');

  // Y la superserie se puede juntar otra vez desde la sesión: viaja entera al gym
  await page.getByRole('button', { name: 'Juntarla otra vez' }).click();
  await expect(page.getByRole('heading', { name: 'Superserie A' })).toBeVisible();
  await expect(page.locator('.place.gym')).toContainText('Viaje al gym');
  await expect(page.getByText('Ronda 1 de 3')).toBeVisible();
  await revisarPantalla(page);
  expect(errores).toEqual([]);
});
