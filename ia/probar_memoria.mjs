// Prueba de punta a punta de la memoria de la IA con la app abierta (soarm-app): marca 2 placas, comprueba que
// el servidor guardó lo aprendido y las fotos, recarga la página y comprueba que la estación lo recuerda.
//
//   node ia/probar_memoria.mjs            (tarda unos 4 minutos)
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(AQUI, '..', 'package.json'));
const { chromium } = require('@playwright/test');
const URL = process.env.SOARM_URL ?? 'http://127.0.0.1:8642';
const resumen = async () => (await fetch(`${URL}/api/aprendizaje`)).json();
const registro = (page) => page.evaluate(() => document.body.innerText.split('Registro').at(-1));

const antes = await resumen();
const navegador = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined, args: ['--use-angle=d3d11'] });
const page = await navegador.newPage({ viewport: { width: 1280, height: 800 } });
const errores = [];
page.on('pageerror', (e) => errores.push(e.message));
const abrir = async () => {
  await page.goto(`${URL}/?v=${Date.now()}#estacion`);
  await page.waitForFunction(() => window.estudio?.estado, null, { timeout: 90000 });
  await page.getByRole('button', { name: 'Iniciar automático' }).click();
};
try {
  await abrir();
  console.log('Marcando placas…');
  const t0 = Date.now();
  let r = antes;
  while (Date.now() - t0 < 600_000) {
    await page.waitForTimeout(5000);
    r = await resumen();
    const placas = ((await registro(page)).match(/APROBADA|RECHAZADA/g) ?? []).length;
    process.stdout.write(`\r  placas terminadas ${placas} · memorias ${r.modelos.length} · fotos ${r.campo} (${r.campoUtiles} útiles)   `);
    if (placas >= 2 && r.modelos.length) break;
  }
  console.log();
  await page.getByRole('button', { name: 'Terminar ciclo' }).click().catch(() => {});
  const despues = await resumen();
  if (!despues.modelos.length) throw new Error('El servidor no guardó ninguna memoria.');
  if (despues.campo <= antes.campo) throw new Error('No se guardaron fotos de la operación.');
  console.log(`Guardado: ${despues.modelos.join(', ')} · ${despues.campo - antes.campo} fotos nuevas`);
  await abrir();
  await page.waitForFunction(() => document.body.innerText.includes('Memoria de la IA:'), null, { timeout: 60000 });
  const linea = (await registro(page)).split('\n').find((l) => l.includes('Memoria de la IA:'));
  console.log(`Al recargar: ${linea.trim()}`);
  if (!linea.includes('recordé')) throw new Error('Después de recargar la estación no recordó lo aprendido.');
  console.log(`Errores JS: ${JSON.stringify(errores)}`);
  console.log('OK: la estación guarda lo aprendido y lo recupera al recargar.');
} finally {
  await navegador.close();
}
