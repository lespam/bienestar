import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { entrarConContenido, revisarPantalla, vigilarConsola } from './ayuda';

// «Pasar mi semana al calendario»: un toque baja un .ics con un evento por día de rutina (8:00 a.m., 45 min por omisión),
// la hora y la duración se cambian fácil y no hay avisos ni palabras de falta.

const irARutina = async (page: Page) => { await page.getByRole('button', { name: 'Rutina', exact: true }).click(); };

async function pasarYLeer(page: Page, boton = 'Pasar mi semana al calendario'): Promise<string> {
  const bajada = page.waitForEvent('download');
  await page.getByRole('button', { name: boton, exact: true }).click();
  const d = await bajada;
  expect(d.suggestedFilename()).toMatch(/^mi-semana-\d{4}-\d{2}-\d{2}\.ics$/);
  return readFileSync((await d.path())!, 'utf8').replace(/\r\n /g, '');
}

test('Un toque pasa la semana: un evento por día, 8:00 a.m., 45 minutos, sin aviso', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await irARutina(page);
  await expect(page.getByRole('button', { name: 'Pasar mi semana al calendario' })).toBeVisible();
  await expect(page.getByText(/eventos a las 8 am, 45 min/)).toBeVisible();
  await revisarPantalla(page);

  const ics = await pasarYLeer(page);
  const eventos = ics.split('BEGIN:VEVENT').length - 1;
  expect(eventos).toBeGreaterThan(0);
  expect(ics.match(/SUMMARY:(Rutina [ABC]|Cardio)/g)).toHaveLength(eventos);
  expect(ics.match(/DTSTART:\d{8}T080000/g)).toHaveLength(eventos);
  expect(ics.match(/DTEND:\d{8}T084500/g)).toHaveLength(eventos);
  expect(ics).not.toContain('VALARM');
  expect(ics).not.toMatch(/falt|pendiente|perdid|incumpl/i);
  await expect(page.getByText('Descargué tu semana. Ábrela para ponerla en tu calendario.')).toBeVisible();
  // Queda anotado cuándo la pasaste, con calma y sin reclamar nada
  await expect(page.getByText(/Ya la pasaste el/)).toBeVisible();
  expect(errores).toEqual([]);
});

test('La hora y la duración se cambian en la hoja y se recuerdan', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await irARutina(page);
  await page.getByRole('button', { name: 'Hora, duración y semana' }).click();
  const hoja = page.getByRole('dialog', { name: 'Mi semana al calendario' });
  await expect(hoja).toBeVisible();
  await expect(hoja.getByLabel('Hora')).toHaveValue('08:00');
  await expect(hoja.getByLabel('Duración (minutos)')).toHaveValue('45');
  await expect(hoja.getByRole('listitem').first()).toContainText(/Rutina [ABC]|Cardio/);
  await hoja.getByLabel('Hora').fill('10:30');
  await hoja.getByLabel('Duración (minutos)').fill('60');
  await hoja.getByLabel('Duración (minutos)').press('Tab');
  await revisarPantalla(page);

  const ics = await pasarYLeer(page, 'Pasar al calendario');
  expect(ics).toMatch(/DTSTART:\d{8}T103000/);
  expect(ics).toMatch(/DTEND:\d{8}T113000/);
  // La hoja se cierra al pasar y los cambios quedan después de recargar
  await expect(hoja).toBeHidden();
  await page.reload();
  await irARutina(page);
  await expect(page.getByText(/eventos a las 10:30 am, 60 min/)).toBeVisible();
  expect(errores).toEqual([]);
});

test('Se puede elegir la semana próxima y los eventos llevan el viaje al gym', async ({ page }) => {
  await entrarConContenido(page);
  await irARutina(page);
  await page.getByRole('button', { name: 'Hora, duración y semana' }).click();
  const hoja = page.getByRole('dialog', { name: 'Mi semana al calendario' });
  await hoja.getByRole('radio', { name: 'La próxima semana' }).click();
  // La rutina A del contenido de prueba tiene un ejercicio de máquina: sus días dicen «viaje al gym»
  await expect(hoja.getByRole('listitem').filter({ hasText: 'Rutina A · viaje al gym' }).first()).toBeVisible();
  await expect(hoja.getByRole('listitem').filter({ hasText: 'Rutina B' }).filter({ hasNotText: 'gym' }).first()).toBeVisible();
  const ics = await pasarYLeer(page, 'Pasar al calendario');
  expect(ics).toContain('SUMMARY:Rutina A · viaje al gym');
  expect(ics).toContain('SUMMARY:Rutina B\r\n');
});
