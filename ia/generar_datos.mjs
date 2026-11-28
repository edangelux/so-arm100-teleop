// Genera el conjunto de datos de la red convolucional de inspección de puntos de tinta.
// Usa el banco virtual de la app (app/web/js/estacion/banco.js): la MISMA webcam de muñeca de cada efector,
// con su lente, su desenfoque de cerca y su ruido, y el error de pose del brazo. Cada muestra es el recorte
// de 96 × 96 px alrededor de un pad con un punto de tinta (o sin él) y su etiqueta.
//
//   1. Servidor de la app en el puerto 8642 (o SOARM_URL).
//   2. node ia/generar_datos.mjs [muestras por efector, 1200] [semilla, 7]
//
// Escribe ia/datos/puntos.bin (uint8 RGB, 96 × 96 × 3 por muestra) e ia/datos/puntos.json (etiquetas).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(AQUI, '..', 'package.json'));
const { chromium } = require('@playwright/test');
const URL = process.env.SOARM_URL ?? 'http://127.0.0.1:8642';
const N = Number(process.argv[2] ?? 1200), SEMILLA = Number(process.argv[3] ?? 7);
const EFECTORES = ['sharpie-j5', 'sharpie-j5-corregido', 'ef-mar-v3'];
const LOTE = 50;

const navegador = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : undefined, args: ['--use-angle=d3d11'] });
const page = await navegador.newPage({ viewport: { width: 1280, height: 800 } });
const errores = [];
page.on('pageerror', (e) => errores.push(e.message));
await page.goto(`${URL}/?v=${Date.now()}#estacion`);
await page.waitForFunction(() => window.estudio?.estado, null, { timeout: 90000 });
await page.waitForTimeout(2000);

fs.mkdirSync(path.join(AQUI, 'datos'), { recursive: true });
const binario = fs.openSync(path.join(AQUI, 'datos', 'puntos.bin'), 'w');
const etiquetas = [];
for (const [i, ef] of EFECTORES.entries()) {
  for (let hechas = 0; hechas < N; hechas += LOTE) {
    const lote = await page.evaluate(async ({ ef, n, semilla }) => {
      const D = await import('/js/estacion/disposicion.js');
      const { Banco } = await import('/js/estacion/banco.js');
      const { azar } = await import('/js/estacion/soldadura.js');
      if (window._ef !== ef) { D.elegirEfector(ef); window._banco = new Banco(window.estudio.escena.renderer, window.estudio.escena.escena.environment); window._ef = ef; }
      const u = azar(semilla), salida = [];
      for (let k = 0; k < n; k++) {
        // 15 % sin marca; el resto con el desvío uniforme entre 0 y 1,1 mm (la mitad cae bajo la tolerancia de
        // 0,5 mm) en una dirección al azar, y el radio del punto como en la estación (0,9 ± 0,07 mm, ≥ 0,6).
        const sin = u() < 0.15, d = 1.1 * u(), a = 2 * Math.PI * u();
        const punto = sin ? null : { dx: d * Math.cos(a), dy: d * Math.sin(a), r: Math.max(0.6, 0.9 + 0.07 * u.normal()) };
        const m = window._banco.muestra({ punto }, u), dat = m.recorte.datos, rgb = new Uint8Array(96 * 96 * 3);
        for (let j = 0; j < 96 * 96; j++) { rgb[3 * j] = dat[4 * j]; rgb[3 * j + 1] = dat[4 * j + 1]; rgb[3 * j + 2] = dat[4 * j + 2]; }
        let b = ''; for (let j = 0; j < rgb.length; j += 0x8000) b += String.fromCharCode(...rgb.subarray(j, j + 0x8000));
        salida.push({ img: btoa(b), mmPx: m.mmPx, punto, puntoPx: m.puntoPx, padPx: m.padPx });
      }
      return salida;
    }, { ef, n: Math.min(LOTE, N - hechas), semilla: SEMILLA * 1000 + i * 100 + hechas / LOTE });
    for (const m of lote) {
      fs.writeSync(binario, Buffer.from(m.img, 'base64'));
      const des = m.punto ? Math.hypot(m.punto.dx, m.punto.dy) : null;
      etiquetas.push({ efector: ef, mmPx: m.mmPx, padPx: m.padPx, punto: m.punto, desvio: des,
        // Etiqueta de la red: dónde está el punto respecto del pad EN LA IMAGEN (px del recorte de 96).
        dPx: m.puntoPx ? [m.puntoPx[0] - m.padPx[0], m.puntoPx[1] - m.padPx[1]] : null,
        clase: m.punto == null ? 2 : des <= 0.5 ? 0 : 1 });
    }
    // Las etiquetas se guardan en cada lote: si se corta, lo hecho sirve (mismo número de imágenes y etiquetas).
    fs.writeFileSync(path.join(AQUI, 'datos', 'puntos.json'), JSON.stringify({ tam: 96, clases: ['centrado', 'corrido', 'sin marca'], tolerancia: 0.5, muestras: etiquetas }));
    process.stdout.write(`\r${ef}: ${Math.min(hechas + LOTE, N)}/${N}   `);
  }
  process.stdout.write('\n');
}
fs.closeSync(binario);
fs.writeFileSync(path.join(AQUI, 'datos', 'puntos.json'), JSON.stringify({ tam: 96, clases: ['centrado', 'corrido', 'sin marca'], tolerancia: 0.5, muestras: etiquetas }));
console.log(`${etiquetas.length} muestras en ia/datos/ · errores JS: ${JSON.stringify(errores)}`);
await navegador.close();
