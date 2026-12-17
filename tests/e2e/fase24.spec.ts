import { test, expect } from '@playwright/test';
import { entrarConContenido, revisarPantalla, vigilarConsola } from './ayuda';

// Botón de antojo: una pantalla calmada con tu frase y una lista que tú escribes. Sin conteos, avisos ni lenguaje de culpa.
test('Antojo: frase, lista propia, salida fácil y sin palabras de falta', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await page.getByRole('button', { name: 'Tengo un antojo' }).click();
  await expect(page.getByRole('heading', { name: 'Un momento de calma' })).toBeVisible();
  await expect(page.getByText(/bikini y tomar agua/)).toBeVisible();
  await expect(page.getByText('Todavía está vacío')).toBeVisible();
  await page.getByLabel('Algo que me ayuda').fill('Tomar un vaso de agua');
  await page.getByRole('button', { name: 'Agregar' }).click();
  await expect(page.getByText('Tomar un vaso de agua')).toBeVisible();
  await page.getByRole('button', { name: '5 minutos' }).click();
  await expect(page.getByRole('timer')).toContainText(/^[0-4]:\d\d$/);
  await page.getByRole('button', { name: 'Parar' }).click();
  await expect(page.getByRole('button', { name: '10 minutos' })).toBeVisible();
  await revisarPantalla(page);
  const texto = await page.locator('.screen').innerText();
  expect(texto).not.toMatch(/falt|culpa|fallaste|kcal|caloría|peso/i);
  await page.reload();
  await page.getByRole('button', { name: 'Tengo un antojo' }).click();
  await expect(page.getByText('Tomar un vaso de agua')).toBeVisible();
  await page.getByRole('button', { name: 'Volver', exact: true }).last().click();
  await expect(page.getByRole('button', { name: 'Tengo un antojo' })).toBeVisible();
  expect(errores).toEqual([]);
});
