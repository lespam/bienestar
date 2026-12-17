import { test, expect, type Page } from '@playwright/test';
import { entrarConContenido, revisarPantalla, vigilarConsola } from './ayuda';

// Pendientes 35 a 47 del backlog: cronómetro en ejercicios por tiempo, mover un alimento, período al calendario,
// Acomoda la semana más clara y los arreglos menores.

const iso = (d: Date) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

test('Cronómetro a la vista en un ejercicio por tiempo: arranca desde la tarjeta y pone los segundos', async ({ page }) => {
  test.setTimeout(60_000);
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await page.getByRole('button', { name: 'Rutina', exact: true }).click();
  await page.getByRole('button', { name: 'Empezar Rutina A' }).click();
  // En la superserie (peso y reps) no hay cronómetro
  await expect(page.getByRole('group', { name: /Cronómetro de/ })).toHaveCount(0);
  // El ejercicio C se mide en segundos: se llega a él saltando la superserie
  await page.getByRole('button', { name: 'Saltar este ejercicio' }).first().click();
  await page.getByRole('button', { name: 'Saltar este ejercicio' }).first().click();
  await page.getByRole('button', { name: 'Seguir con las series normales' }).click();
  const crono = page.getByRole('group', { name: 'Cronómetro de Ejercicio C' });
  await expect(crono).toBeVisible();
  await expect(crono.getByRole('timer')).toHaveText('0:00.0');
  await revisarPantalla(page);
  await crono.getByRole('button', { name: 'Iniciar' }).click();
  await page.waitForTimeout(2200);
  await expect(crono.getByRole('timer')).not.toHaveText('0:00.0');
  await crono.getByRole('button', { name: 'Parar y anotar' }).click();
  // El tiempo pasó a la casilla de segundos de la serie, y se puede corregir a mano
  const seg = page.getByRole('spinbutton', { name: 'Serie 1 Seg', exact: true });
  await expect(seg).toHaveValue('2');
  await seg.fill('45');
  await expect(seg).toHaveValue('45');
  expect(errores).toEqual([]);
});

test('Comida: «Mover» pasa un alimento a otro tiempo de comida, con Deshacer', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await page.getByRole('button', { name: 'Comida', exact: true }).click();
  // Un alimento en la Cena (tiempo 4 de 4)
  await page.getByRole('button', { name: '+ Agregar' }).last().click();
  await page.getByRole('tab', { name: 'Escribir' }).click();
  await page.getByLabel('Alimento').fill('Yogurt de coco');
  await page.getByRole('button', { name: 'Agregar', exact: true }).click();
  await expect(page.getByText('Agregado a Cena')).toBeVisible();
  const cena = page.locator('.meal', { hasText: 'Cena' });
  await expect(cena.getByText('Yogurt de coco')).toBeVisible();
  await revisarPantalla(page);

  await page.getByRole('button', { name: 'Mover Yogurt de coco a otro tiempo de comida' }).click();
  const hoja = page.getByRole('dialog', { name: 'Mover Yogurt de coco' });
  await expect(hoja.getByRole('button', { name: 'Pasar a Cena' })).toHaveCount(0);
  await hoja.getByRole('button', { name: 'Pasar a Desayuno' }).click();
  await expect(page.getByText('Yogurt de coco pasó a desayuno')).toBeVisible();
  await expect(page.locator('.meal', { hasText: 'Desayuno' }).getByText('Yogurt de coco')).toBeVisible();
  await expect(cena.getByText('Yogurt de coco')).toHaveCount(0);
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(cena.getByText('Yogurt de coco')).toBeVisible();
  expect(errores).toEqual([]);
});

test('Período: al marcar un día se ofrece, sin avisos, agregarlo al calendario', async ({ page, context }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await page.getByRole('button', { name: 'Inicio', exact: true }).click();
  await page.getByRole('button', { name: /Cuerpo/ }).first().click();
  await page.getByRole('tab', { name: 'Período' }).click();
  await expect(page.getByText('¿Lo agregas a tu calendario?')).toHaveCount(0);
  await page.getByRole('button', { name: 'Marcar día' }).click();
  await expect(page.getByText('¿Lo agregas a tu calendario?')).toBeVisible();
  await expect(page.getByText(/Es opcional/)).toBeVisible();
  const enlace = page.getByRole('link', { name: 'Agregar a mi calendario' });
  const href = (await enlace.getAttribute('href'))!;
  const u = new URL(href);
  expect(u.hostname).toBe('calendar.google.com');
  expect(u.searchParams.get('text')).toBe('Período');
  const hoy = new Date(), manana = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1);
  expect(u.searchParams.get('dates')).toBe(iso(hoy).replace(/-/g, '') + '/' + iso(manana).replace(/-/g, ''));
  await revisarPantalla(page);
  // Otro calendario: baja un archivo .ics
  const bajada = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Otro calendario (archivo .ics)' }).click();
  expect((await bajada).suggestedFilename()).toMatch(/^periodo-\d{4}-\d{2}-\d{2}\.ics$/);
  void context;
  expect(errores).toEqual([]);
});

test('Acomoda la semana: una acción principal, ayudas aparte, solo lunes a viernes y quitar un plato puesto', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await page.getByRole('button', { name: 'Comida', exact: true }).click();
  await page.getByRole('button', { name: 'Menú', exact: true }).first().click();
  await page.getByRole('button', { name: 'Semana siguiente' }).click();
  await page.getByRole('button', { name: 'Planear', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Acomoda la semana', level: 2 })).toBeVisible();
  // Una sola acción principal; sugerir, repetir y fijos son ayudas del mismo grupo
  await expect(page.locator('.tj-plan .start')).toHaveCount(1);
  const ayudas = page.getByRole('group', { name: 'Otras formas de llenarla' });
  await expect(ayudas.getByRole('button')).toHaveText(['Sugerir menú', 'Repetir esta semana', 'Mis fijos']);
  await revisarPantalla(page);

  // Lunes a viernes: sábado y domingo no salen en la tabla
  await page.getByRole('radio', { name: 'Toda la semana' }).click();
  await expect(page.locator('.tj-tabla tbody tr')).toHaveCount(7);
  await page.getByRole('button', { name: 'Cambiar', exact: true }).click();
  await page.getByRole('button', { name: 'Solo lunes a viernes' }).click();
  await page.getByRole('button', { name: 'Listo', exact: true }).click();
  await expect(page.locator('.tj-tabla tbody tr')).toHaveCount(5);
  await expect(page.locator('.tj-tabla tbody th', { hasText: /^S/ })).toHaveCount(0);

  // Elegir dos recetas y ponerlas; luego quitar una de la tabla sin sacarla de las elegidas
  await page.getByRole('button', { name: /Elegir con tarjetas/ }).click();
  await page.getByRole('button', { name: 'Sí', exact: true }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: /Poner en la semana/ }).click();
  await expect(page.getByText(/receta puesta en la semana|recetas puestas en la semana/)).toBeVisible();
  const lleno = page.locator('.tj-cell.f').first();
  await lleno.click();
  const acc = page.getByRole('group', { name: 'Qué hacer con este plato' });
  await expect(acc).toBeVisible();
  await expect(acc).toBeInViewport();
  await acc.getByRole('button', { name: 'Quitar de este día' }).click();
  await expect(page.getByText(/salió de .* \(sigue en tus elegidas\)/)).toBeVisible();
  await expect(page.getByRole('group', { name: 'Tus tarjetas elegidas' }).getByRole('button')).toHaveCount(1);
  expect(errores).toEqual([]);
});

test('Acomoda la semana: «Tus elegidas» se desliza de lado', async ({ page }) => {
  await entrarConContenido(page);
  await page.getByRole('button', { name: 'Comida', exact: true }).click();
  await page.getByRole('button', { name: 'Menú', exact: true }).first().click();
  await page.getByRole('button', { name: 'Planear', exact: true }).click();
  await page.getByRole('button', { name: /Elegir con tarjetas/ }).click();
  await page.getByRole('button', { name: 'Sí', exact: true }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: 'Sí', exact: true }).click();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: /Poner en la semana/ }).click();
  // Los chips permiten el gesto de deslizar de lado (antes lo bloqueaban) y la tira se desplaza
  const chip = page.locator('.tj-bandeja .tj-chip').first();
  expect(await chip.evaluate((e) => getComputedStyle(e).touchAction)).toBe('pan-x');
  const pool = page.locator('.tj-bandeja .tj-pool');
  expect(await pool.evaluate((e) => getComputedStyle(e).overflowX)).toBe('auto');
});

test('Agregar a un tiempo de comida: buscar recetas por nombre', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await page.getByRole('button', { name: 'Comida', exact: true }).click();
  await page.getByRole('button', { name: '+ Agregar' }).last().click();
  await page.getByRole('tab', { name: 'Recetas' }).click();
  const hoja = page.getByRole('dialog', { name: 'Agregar a Cena' });
  await expect(hoja.getByRole('button', { name: /Tinga de pollo/ })).toBeVisible();
  await hoja.getByRole('searchbox', { name: 'Buscar receta por nombre' }).fill('champi');
  await expect(hoja.getByRole('button', { name: /Tinga de pollo/ })).toHaveCount(0);
  await expect(hoja.getByRole('button', { name: /Tacos de champiñón/ })).toBeVisible();
  await hoja.getByRole('searchbox', { name: 'Buscar receta por nombre' }).fill('zzz');
  await expect(hoja.getByText('No hay recetas con «zzz».')).toBeVisible();
  expect(errores).toEqual([]);
});

test('Perfiles: las sugerencias salen dentro de la hoja; Recetario: cada filtro se ve una sola vez', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await page.getByRole('button', { name: 'Comida', exact: true }).click();
  await page.getByRole('button', { name: 'Perfiles' }).click();
  await page.getByRole('tab', { name: 'Jeff' }).click();
  await page.getByRole('button', { name: '+ Algo que no me gusta' }).click();
  const hoja = page.getByRole('dialog', { name: 'Algo que no me gusta' });
  // Sin la lista del teléfono (datalist): las sugerencias son botones dentro de la hoja, bajo el campo
  await expect(page.locator('input[list]')).toHaveCount(0);
  await hoja.getByLabel('Ingrediente').fill('champi');
  const sug = hoja.getByRole('group', { name: 'Sugerencias de ingredientes' });
  await expect(sug.getByRole('button', { name: 'Champiñones' })).toBeVisible();
  await sug.getByRole('button', { name: 'Champiñones' }).click();
  await expect(hoja.getByLabel('Ingrediente')).toHaveValue('Champiñones');
  await expect(sug).toHaveCount(0);
  await hoja.getByRole('button', { name: 'Guardar', exact: true }).click();
  await page.getByRole('button', { name: 'Volver' }).click();
  await page.getByRole('button', { name: 'Recetario' }).click();
  await page.getByRole('button', { name: 'Sin lo que no le gusta a Jeff' }).click();
  await expect(page.getByText('Sin lo que no le gusta a Jeff')).toHaveCount(1);
  await expect(page.getByRole('group', { name: 'Filtros activos' })).toHaveCount(0);
  expect(errores).toEqual([]);
});
