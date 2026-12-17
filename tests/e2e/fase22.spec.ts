import { test, expect } from '@playwright/test';
import { entrarConContenido, revisarPantalla, vigilarConsola } from './ayuda';

// Comida sin registro obligatorio: desayuno de siempre, «Con lo que tengo» con lo que ya sabes, y lo que no usas, oculto.
test('Desayuno de siempre: lo escribes una vez, cuenta solo y un toque lo corrige', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await page.getByRole('button', { name: 'Comida', exact: true }).click();
  await page.getByRole('button', { name: 'Mi desayuno' }).click();
  await expect(page.getByRole('dialog', { name: 'Mi desayuno de siempre' })).toBeVisible();
  // La app no trae números: tú los escribes
  await expect(page.locator('#sp-k0')).toHaveValue('');
  await page.locator('#sp-n0').fill('Chobani de coco');
  await page.locator('#sp-k0').fill('150');
  await page.locator('#sp-n1').fill('Latte con leche 2%');
  await page.locator('#sp-k1').fill('120');
  await revisarPantalla(page);
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Desde mañana tu desayuno de siempre cuenta solo.')).toBeVisible();

  // En la tarde cuenta solo, sin pedirte nada
  await page.goto('/?hora=18');
  const tarde = page.getByRole('region', { name: 'Lo principal de hoy' });
  await expect(tarde.getByText('Ya anotaste 2 cosas hoy.')).toBeVisible();
  await expect(tarde.getByText('Tu desayuno de siempre cuenta solo.')).toBeVisible();
  await tarde.getByRole('button', { name: 'Ver números' }).click();
  await expect(tarde.getByText('Hasta ahora anotaste aprox. 270 kcal. Lo que sigue lo decides tú.')).toBeVisible();
  await expect(page.getByText(/te pasaste|exceso|límite|debes|falta|culpa|mal\b/i)).toHaveCount(0);
  await revisarPantalla(page);

  // Ya está en Comida, con su propio botón de corrección
  await page.getByRole('button', { name: 'Comida', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Editar o quitar Chobani de coco' })).toBeVisible();
  await expect(page.getByText('Es tu desayuno de siempre; cuenta solo.')).toBeVisible();
  await page.getByRole('button', { name: 'Inicio', exact: true }).click();

  // Un toque: hoy fue otro. Deshacer lo devuelve
  await page.getByRole('region', { name: 'Lo principal de hoy' }).getByRole('button', { name: 'Hoy fue otro' }).click();
  await expect(page.getByText('Listo, hoy desayunaste otra cosa')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Lo principal de hoy' }).getByText(/anotaste/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(page.getByRole('region', { name: 'Lo principal de hoy' }).getByText('Hasta ahora anotaste aprox. 270 kcal. Lo que sigue lo decides tú.')).toBeVisible();
  expect(errores).toEqual([]);
});

test('Con lo que tengo: primero lo que ya sabes, con una nota sobre Jeff', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await page.getByRole('button', { name: /^Con lo que tengo/ }).click();
  await page.locator('#nv-txt').fill('pollo, 3 jitomates');
  await page.getByRole('button', { name: 'Agregar a la lista' }).click();
  const cruce = page.getByRole('region', { name: 'Lo que puedes hacer con eso' });
  await expect(cruce.getByRole('heading', { name: 'Para probar' })).toBeVisible();
  await expect(cruce.getByText('Tinga de pollo')).toBeVisible();
  await expect(cruce.getByRole('heading', { name: 'Las que ya sabes' })).toHaveCount(0);
  await expect(cruce.getByText('Tienes todo lo que lleva.')).toBeVisible();
  // Ya la sé: pasa al grupo de las que sabes y se queda
  await cruce.getByRole('button', { name: 'Ya la sé: Tinga de pollo' }).click();
  await expect(cruce.getByRole('heading', { name: 'Las que ya sabes' })).toBeVisible();
  await expect(cruce.getByRole('button', { name: 'Ya la sé: Tinga de pollo' })).toHaveAttribute('aria-pressed', 'true');
  // Nota sobre Jeff
  await cruce.getByRole('button', { name: 'Nota sobre Jeff: Tinga de pollo' }).click();
  await page.getByLabel('¿Qué dice Jeff de esta?').fill('le gusta más picosa');
  await page.getByRole('button', { name: 'Guardar nota' }).click();
  await expect(cruce.getByText('Nota sobre Jeff: le gusta más picosa')).toBeVisible();
  await revisarPantalla(page);
  expect(errores).toEqual([]);
});

test('Ya la sé también se marca desde la receta', async ({ page }) => {
  await entrarConContenido(page);
  await page.getByRole('button', { name: 'Comida', exact: true }).click();
  await page.getByRole('button', { name: 'Recetario' }).click();
  await page.getByRole('button', { name: /Tinga de pollo/ }).first().click();
  const marca = page.getByRole('button', { name: /^Ya la sé/ });
  await expect(marca).toHaveAttribute('aria-pressed', 'false');
  await marca.click();
  await expect(marca).toHaveAttribute('aria-pressed', 'true');
});

test('Mente, período y la lista de Hogar vienen ocultos; «¿Qué hago ahora?» decide una sola cosa', async ({ page }) => {
  const errores = vigilarConsola(page);
  await page.goto('/?hora=10&mas=1');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await page.getByRole('button', { name: 'Lo hago después' }).click();
  await expect(page.getByRole('heading', { level: 2 })).toContainText('Les');
  // Por defecto: sin Mente, sin la lista de Hogar y sin la pestaña Período
  await expect(page.getByRole('heading', { name: 'Mente', level: 3 })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Tareas de la casa/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Cuerpo Medidas y fotos/ })).toBeVisible();
  await page.getByRole('button', { name: /^Cuerpo Medidas y fotos/ }).click();
  await expect(page.getByRole('tab', { name: 'Medidas' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Período' })).toHaveCount(0);
  await page.getByRole('button', { name: /Volver/ }).click();
  // Hogar: un solo botón que ya trae una capacidad de partida
  await page.getByRole('button', { name: /^¿Qué hago ahora\?/ }).click();
  await expect(page.getByRole('heading', { name: 'Hogar', level: 2 })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Media' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('radio', { name: '15 min' })).toHaveAttribute('aria-checked', 'true');
  await revisarPantalla(page);
  await page.getByRole('button', { name: /Volver/ }).click();
  // Se encienden en Ajustes y no se pierde nada
  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  for (const n of ['Mente', 'Período', 'Lista de Hogar']) await page.getByRole('switch', { name: n }).click();
  await page.getByRole('button', { name: /Volver/ }).click();
  await expect(page.getByRole('heading', { name: 'Mente', level: 3 })).toBeVisible();
  await expect(page.getByRole('button', { name: /Tareas de la casa/ })).toBeVisible();
  await page.getByRole('button', { name: /^Cuerpo Medidas, fotos y período/ }).click();
  await expect(page.getByRole('tab', { name: 'Período' })).toBeVisible();
  expect(errores).toEqual([]);
});

test('Tarde: una tarea corta para moverte, con Hecho y Otra', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await page.goto('/?hora=18');
  const m = page.getByTestId('movimiento');
  await expect(m).toContainText('Para moverte un rato');
  const antes = await m.locator('p').first().innerText();
  await m.getByRole('button', { name: 'Otra' }).click();
  await expect(m.locator('p').first()).not.toHaveText(antes);
  await m.getByRole('button', { name: 'Hecho' }).click();
  await expect(m.getByText('Listo, tu cuerpo lo agradece.')).toBeVisible();
  await expect(m.getByRole('button', { name: 'Otra' })).toHaveCount(0);
  await expect(page.getByText(/falta|debes|culpa|te pasaste/i)).toHaveCount(0);
  await revisarPantalla(page);
  expect(errores).toEqual([]);
});
