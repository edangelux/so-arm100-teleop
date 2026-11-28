import { test, expect } from '@playwright/test';
import { abrir, pestana } from './ayuda.js';

// La estación de soldadura en su proceso por defecto, la prueba en frío con el Sharpie: procesa la
// primera placa (cámara externa con la vista general, medición con la webcam de muñeca, búsqueda de
// contacto, punto de tinta en cada pad e inspección del desvío) sin errores de JavaScript y sin choques.
// Después cambia a la soldadura simulada y entrena la red neuronal de inspección.
test('la estación marca e inspecciona la primera placa y entrena la IA de soldadura', async ({ page }) => {
  test.setTimeout(900_000);   // cámaras de 1920 × 1080 y 1280 × 720 con lente y ruido, renderizado por software en WSL
  const errores = await abrir(page);
  await pestana(page, 'Estación');
  await page.getByRole('button', { name: 'Iniciar automático' }).click();
  await expect(page.locator('#panel')).toContainText('8/8 pads confirmados', { timeout: 120_000 });
  await expect(page.locator('#panel')).toContainText('Medición con la webcam de muñeca: 8/8 pads ubicados', { timeout: 300_000 });
  await expect(page.locator('.rapid-estacion')).toContainText('TPWrite "MARCAR 8"', { timeout: 60_000 });
  await expect(page.locator('#panel')).toContainText(/Punto 8: (centrado|corrido)/, { timeout: 600_000 });
  await expect(page.locator('#panel')).not.toContainText('CHOQUE');
  await page.getByRole('button', { name: 'PARO DE EMERGENCIA' }).click();
  await expect(page.locator('#panel')).toContainText('PARO DE EMERGENCIA');
  await page.getByRole('button', { name: 'Rearmar' }).click();
  await page.getByRole('combobox', { name: 'Proceso' }).selectOption('soldadura');
  await page.getByRole('button', { name: 'Entrenar la IA' }).click();
  await expect(page.locator('#panel')).toContainText(/exactitud \d+[.,]\d %/, { timeout: 240_000 });
  expect(errores).toEqual([]);
});
