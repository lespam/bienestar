import { test, expect, type Page } from '@playwright/test';
import { entrarConContenido, revisarPantalla, vigilarConsola } from './ayuda';

// Inicio: la tarjeta «Hoy» que cambia con la hora, el botón «Más» y el feed «Para ti» con scroll sin fin.

async function sembrar(page: Page, tabla: string, filas: object[]) {
  await page.evaluate(({ tabla, filas }) => new Promise<void>((ok, mal) => {
    const abrir = indexedDB.open('bienestar');
    abrir.onerror = () => mal(abrir.error);
    abrir.onsuccess = () => {
      const bd = abrir.result, tx = bd.transaction(tabla, 'readwrite');
      for (const f of filas) tx.objectStore(tabla).put(f);
      tx.oncomplete = () => { bd.close(); ok(); };
      tx.onerror = () => mal(tx.error);
    };
  }), { tabla, filas });
}
const hoyIso = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

const PAQUETE = {
  tarjetas: [
    { id: 'p1', tipo: 'paper', titulo: 'Un paper de prueba', resumen: 'Resumen corto del paper.', autores: 'Autora Uno, 2026.', fuente: 'NBER', url: 'https://www.nber.org/papers/w00000', barras: [{ t: 'Un modelo', pct: 14, txt: '14%' }, { t: 'Otro modelo', pct: 60, txt: 'casi 60%' }], analogia: 'algo parecido pasa en otra parte' },
    { id: 'g1', tipo: 'gre', titulo: 'Resuelve x', pregunta: 'Si 3x + 2 = 5x − 6, ¿cuánto vale x?', respuesta: 'x = 4.' },
    { id: 'v1', tipo: 'vocab', palabra: 'idiosyncratic', significado: 'Propio y particular.', ejemplo: 'Her method was idiosyncratic.' },
    { id: 'e1', tipo: 'reto', etiqueta: 'Ejercicio', titulo: 'Dos minutos', texto: 'Haz 10 sentadillas a la caja. Si hoy no, está bien.' },
    { id: 'c1', tipo: 'texto', etiqueta: 'Cazzu', titulo: 'Un chisme de prueba', texto: 'Resumen de una línea.', rumor: true, url: 'javascript:alert(1)' },
    { id: 'malo', tipo: 'gre', pregunta: 'sin respuesta' }
  ]
};

test('Sin paquete: «Para ti» lo dice con calma y no inventa tarjetas', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await expect(page.getByRole('heading', { name: 'Para ti', level: 3 })).toBeVisible();
  await expect(page.getByText('Aún no hay tarjetas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cargar un paquete' })).toBeVisible();
  await revisarPantalla(page);
  expect(errores).toEqual([]);
});

test('Para ti: tarjetas del paquete, enlaces seguros, respuesta escondida y reto que se marca y se queda', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await sembrar(page, 'contenido', [{ parte: 'feed', datos: PAQUETE }]);
  await page.reload();
  const feed = page.getByRole('region', { name: 'Para ti' });
  // La tarjeta mala no entra: la primera vuelta trae 5, y solo después se repite
  await expect(feed.locator('article').first()).toBeVisible();
  const ids = await feed.locator('article').evaluateAll((a) => a.slice(0, 5).map((x) => x.getAttribute('aria-label')));
  expect(new Set(ids).size).toBe(5);
  // Paper: etiqueta, barras con texto accesible, enlace a otra pestaña y la analogía marcada como no del paper
  const paper = feed.getByRole('article', { name: 'Paper: Un paper de prueba' }).first();
  await expect(paper.getByRole('img', { name: 'Otro modelo: casi 60%' })).toBeVisible();
  const enlace = paper.getByRole('link', { name: /Fuente: NBER/ });
  await expect(enlace).toHaveAttribute('href', 'https://www.nber.org/papers/w00000');
  await expect(enlace).toHaveAttribute('target', '_blank');
  await expect(paper.getByText('Analogía (no es del paper): algo parecido pasa en otra parte')).toBeVisible();
  // GRE: la respuesta está escondida hasta que la pides
  const gre = feed.getByRole('article', { name: /GRE Quant/ }).first();
  await expect(gre.getByText('x = 4.')).toBeHidden();
  await gre.getByText('Ver respuesta').click();
  await expect(gre.getByText('x = 4.')).toBeVisible();
  // Texto libre: se marca como rumor y el enlace que no es web no se muestra
  const cazzu = feed.getByRole('article', { name: /Cazzu/ }).first();
  await expect(cazzu.getByText('Cazzu · rumor')).toBeVisible();
  await expect(cazzu.getByRole('link')).toHaveCount(0);
  await revisarPantalla(page);
  // Reto: se marca sin cuentas ni castigos y se queda al volver a abrir
  const reto = feed.getByRole('article', { name: /Ejercicio: Dos minutos/ }).first();
  const hecho = reto.getByRole('button', { name: /^Hecho/ });
  await expect(hecho).toHaveAttribute('aria-pressed', 'false');
  await hecho.click();
  await expect(hecho).toHaveAttribute('aria-pressed', 'true');
  // Espera a que quede escrito antes de recargar
  await expect.poll(() => page.evaluate(() => new Promise<boolean>((ok) => {
    const a = indexedDB.open('bienestar');
    a.onsuccess = () => {
      const bd = a.result;
      const r = bd.transaction('parati').objectStore('parati').getAll();
      r.onsuccess = () => { bd.close(); ok(r.result.some((x: { k: string }) => x.k.startsWith('hechos:'))); };
    };
  }))).toBe(true);
  await page.reload();
  await expect(page.getByRole('article', { name: /Ejercicio: Dos minutos/ }).first().getByRole('button', { name: /^Hecho/ })).toHaveAttribute('aria-pressed', 'true');
  expect(errores).toEqual([]);
});

test('Para ti: el scroll no se acaba, una vuelta empieza otra', async ({ page }) => {
  await entrarConContenido(page);
  await sembrar(page, 'contenido', [{ parte: 'feed', datos: { tarjetas: PAQUETE.tarjetas.slice(1, 4) } }]);
  await page.reload();
  const tarjetas = page.getByRole('region', { name: 'Para ti' }).locator('article');
  await expect(tarjetas.first()).toBeVisible();
  for (let i = 0; i < 3; i++) {
    const antes = await tarjetas.count();
    await page.locator('.pt-fin').scrollIntoViewIfNeeded();
    await page.evaluate(() => document.querySelector('.pt-fin')?.scrollIntoView({ block: 'end' }));
    await expect.poll(() => tarjetas.count()).toBeGreaterThan(antes);
  }
});

test('Para ti: una receta con foto se abre en la misma tarjeta, con ingredientes y pasos', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await page.evaluate(() => new Promise<void>((ok, mal) => {
    const abrir = indexedDB.open('bienestar');
    abrir.onerror = () => mal(abrir.error);
    abrir.onsuccess = () => {
      const bd = abrir.result, tx = bd.transaction('recetas', 'readwrite');
      const r = { id: 'molletes', n: 'Molletes fit', cat: 'Desayuno', y: 1, t: '10 min', src: '', u1: '1 porción', k: 400, p: 20, c: 40, g: 10, ing: [[2, 'rebanada', 'Pan integral', 'C'], [30, 'g', 'Queso panela', 'P']], steps: ['Tuesta el pan.', 'Agrega el queso.'], img: new Blob(['x'], { type: 'image/svg+xml' }), img_tipo: 'ilustracion' };
      tx.objectStore('recetas').put(r);
      tx.oncomplete = () => { bd.close(); ok(); };
      tx.onerror = () => mal(tx.error);
    };
  }));
  await page.reload();
  const receta = page.getByRole('article', { name: 'Receta: Molletes fit' }).first();
  await expect(receta).toBeVisible();
  // Por defecto los números van ocultos; aparecen cuando los pides en Comida
  await expect(receta.getByText(/kcal/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Comida', exact: true }).click();
  await page.getByRole('button', { name: 'Ver números' }).click();
  await page.getByRole('button', { name: 'Inicio', exact: true }).click();
  await expect(receta.getByText(/aprox\. 400 kcal por porción/)).toBeVisible();
  await expect(receta.getByText('Tuesta el pan.')).toHaveCount(0);
  await receta.getByRole('button', { name: 'Ver receta completa' }).click();
  await expect(receta.getByText('Tuesta el pan.')).toBeVisible();
  await expect(receta.getByText(/pan integral/i)).toBeVisible();
  // «Ocultar números» también esconde las calorías de la tarjeta
  await page.getByRole('button', { name: 'Comida', exact: true }).click();
  await page.getByRole('button', { name: 'Ocultar números' }).click();
  await page.getByRole('button', { name: 'Inicio', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Receta: Molletes fit' }).first().getByText(/kcal/)).toHaveCount(0);
  expect(errores).toEqual([]);
});

test('Hoy cambia con la hora y «Más» guarda lo demás', async ({ page }) => {
  const errores = vigilarConsola(page);
  await entrarConContenido(page);
  await sembrar(page, 'registro', [{ fecha: hoyIso(), comida: 0, n: 'Yogurt de coco', por: '1 taza', k: 180, p: 8, c: 20, g: 5 }, { fecha: hoyIso(), comida: 1, n: 'Tinga', por: '1 taza', k: 290, p: 28, c: 12, g: 14 }]);
  // Media jornada: el siguiente paso de la rutina, con lo de la vez pasada
  await page.goto('/?hora=14');
  const hoy = page.getByRole('region', { name: 'Lo principal de hoy' });
  await expect(hoy.getByRole('heading', { name: 'Rutina A' })).toBeVisible();
  await expect(hoy.getByText('Tu primera serie ya trae lo de la vez pasada: un toque la guarda.')).toBeVisible();
  // «Más» empieza cerrado y guarda lo demás
  await expect(page.getByRole('button', { name: 'Tareas de la casa' })).toHaveCount(0);
  await page.getByRole('button', { name: /^Más/ }).click();
  await expect(page.getByRole('button', { name: 'Tareas de la casa' })).toBeVisible();
  await page.getByRole('button', { name: /^Menos/ }).click();
  await expect(page.getByRole('button', { name: 'Tareas de la casa' })).toHaveCount(0);
  await revisarPantalla(page);
  // Tarde: ánimo, calorías aproximadas que se pueden ocultar, sin avisos de más, e ideas con lo que hay
  await page.goto('/?hora=18');
  const tarde = page.getByRole('region', { name: 'Lo principal de hoy' });
  await expect(tarde.getByText('Esta tarde')).toBeVisible();
  // Por defecto los números van ocultos; se ven solo si tú lo pides
  await expect(tarde.getByText('Ya anotaste 2 cosas hoy.')).toBeVisible();
  await expect(tarde.getByText(/kcal/)).toHaveCount(0);
  await tarde.getByRole('button', { name: 'Ver números' }).click();
  await expect(tarde.getByText('Hasta ahora anotaste aprox. 470 kcal. Lo que sigue lo decides tú.')).toBeVisible();
  await expect(page.getByText(/te pasaste|exceso|límite|debes|falta|culpa|mal\b/i)).toHaveCount(0);
  await revisarPantalla(page);
  await tarde.getByRole('button', { name: 'Ocultar números' }).click();
  await expect(tarde.getByText('Ya anotaste 2 cosas hoy.')).toBeVisible();
  await expect(tarde.getByText(/kcal/)).toHaveCount(0);
  await tarde.getByRole('button', { name: 'Ideas con lo que hay en casa' }).click();
  await expect(page.getByRole('heading', { name: 'Con lo que tengo', level: 2 })).toBeVisible();
  expect(errores).toEqual([]);
});
