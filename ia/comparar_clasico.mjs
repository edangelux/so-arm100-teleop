// Compara, en las MISMAS imágenes de prueba, la red convolucional (ia/cnn.py) con el método clásico de la app
// (vision.js · medirPunto: centro del pad por la máscara verde y ajuste de círculo al borde de la tinta).
//
//   node ia/comparar_clasico.mjs        (después de python ia/cnn.py)
//
// Escribe ia/resultados/comparacion.json e imprime la tabla.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { medirPunto } from '../app/web/js/estacion/vision.js';
import { CnnPuntos } from '../app/web/js/estacion/cnn.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const datos = JSON.parse(fs.readFileSync(path.join(AQUI, 'datos', 'puntos.json'), 'utf8'));
const bin = fs.readFileSync(path.join(AQUI, 'datos', 'puntos.bin'));
const res = JSON.parse(fs.readFileSync(path.join(AQUI, 'resultados', 'cnn_puntos.json'), 'utf8'));
const red = new CnnPuntos(JSON.parse(fs.readFileSync(path.join(AQUI, '..', 'app', 'web', 'modelos', 'estacion', 'cnn_puntos.json'), 'utf8')));
const T = 96 * 96 * 3, TOL = datos.tolerancia;

const metodos = { clasico: [], cnn: [] };
// Sólo las imágenes del banco virtual, que tienen la etiqueta verdadera: las de campo (operación) van después en
// los índices y están etiquetadas con el propio método clásico, así que no sirven para compararlo.
for (const i of res.indices_prueba.filter((j) => j < datos.muestras.length)) {
  const s = datos.muestras[i], rgb = bin.subarray(i * T, (i + 1) * T), rgba = new Uint8ClampedArray(96 * 96 * 4);
  for (let j = 0; j < 96 * 96; j++) { rgba[4 * j] = rgb[3 * j]; rgba[4 * j + 1] = rgb[3 * j + 1]; rgba[4 * j + 2] = rgb[3 * j + 2]; rgba[4 * j + 3] = 255; }
  const t0 = performance.now(), m = medirPunto({ ancho: 96, alto: 96, datos: rgba }, 47.5, 47.5, s.mmPx), t1 = performance.now();
  const p = red.predecir(rgba, 4), t2 = performance.now();
  const est = {
    clasico: m?.punto ? [m.punto.u - m.pad.u, m.punto.v - m.pad.v] : null,
    cnn: p.prob > 0.5 ? [p.du, p.dv] : null,
  };
  for (const [k, d] of Object.entries(est)) {
    const des = d ? Math.hypot(...d) * s.mmPx : null, clase = d == null ? 2 : des <= TOL ? 0 : 1;
    const err = d && s.dPx ? Math.hypot(d[0] - s.dPx[0], d[1] - s.dPx[1]) * s.mmPx : null;
    metodos[k].push({ clase, real: s.clase, err, efector: s.efector, ms: k === 'cnn' ? t2 - t1 : t1 - t0 });
  }
}
const resumen = {};
const pct = (a) => (a * 100).toFixed(1);
console.log('Método    Exactitud   Presencia   Error del desvío (mm): medio · p95 · máx   Tiempo por imagen');
for (const [k, l] of Object.entries(metodos)) {
  const errs = l.map((r) => r.err).filter((e) => e != null).sort((a, b) => a - b);
  const mat = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const r of l) mat[r.real][r.clase]++;
  resumen[k] = {
    exactitud: l.filter((r) => r.clase === r.real).length / l.length,
    presencia: l.filter((r) => (r.clase === 2) === (r.real === 2)).length / l.length,
    error_mm: { medio: errs.reduce((a, b) => a + b, 0) / errs.length, p95: errs[Math.floor(0.95 * errs.length)], max: errs.at(-1) },
    ms: l.reduce((a, r) => a + r.ms, 0) / l.length, matriz: mat,
    por_efector: Object.fromEntries([...new Set(l.map((r) => r.efector))].map((e) => [e, l.filter((r) => r.efector === e && r.clase === r.real).length / l.filter((r) => r.efector === e).length])),
  };
  const r = resumen[k];
  console.log(`${k.padEnd(9)} ${pct(r.exactitud).padStart(7)} %  ${pct(r.presencia).padStart(7)} %      ${r.error_mm.medio.toFixed(3)} · ${r.error_mm.p95.toFixed(3)} · ${r.error_mm.max.toFixed(3)}        ${r.ms.toFixed(1)} ms`);
}
fs.writeFileSync(path.join(AQUI, 'resultados', 'comparacion.json'), JSON.stringify({ n: res.indices_prueba.length, tolerancia: TOL, resumen }, null, 1));
