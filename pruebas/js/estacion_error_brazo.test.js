// El proceso gaussiano del error del brazo: aprende una corrección que depende de la posición, sabe dónde
// está seguro y dónde no, y su predicción coincide con la solución de mínimos cuadrados regularizada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErrorBrazo } from '../../app/web/js/estacion/error_brazo.js';
import { azar } from '../../app/web/js/estacion/soldadura.js';

// Corrección «verdadera» suave en el puesto (mm): parecida a la de la estación (3 a 4 mm, varía con x e y).
const verdad = ([x, y]) => [3.2 + 0.012 * x - 0.004 * y, -1.1 + 0.008 * y + 0.00005 * x * x];
const PADS = [-27, -9, 9, 27].flatMap((x) => [[x - 18, -318], [x - 18, -282]]);

test('con 3 placas medidas, predice la corrección de un pad con menos de 0,2 mm de error y poca incertidumbre', () => {
  const m = new ErrorBrazo(), u = azar(11);
  for (let placa = 0; placa < 3; placa++) {
    for (const p of PADS) {
      const q = [p[0] + 0.8 * u.normal(), p[1] + 0.8 * u.normal()], v = verdad(q);
      m.observar(q, [v[0] + 0.1 * u.normal(), v[1] + 0.1 * u.normal()]);
    }
  }
  for (const p of PADS) {
    const { d, sigma } = m.predecir(p), v = verdad(p);
    assert.ok(Math.hypot(d[0] - v[0], d[1] - v[1]) < 0.2, `pad (${p}): error ${Math.hypot(d[0] - v[0], d[1] - v[1]).toFixed(3)} mm`);
    assert.ok(sigma < 0.15, `pad (${p}): σ ${sigma.toFixed(3)} mm`);
  }
});

test('lejos de lo que vio, el modelo dice que no sabe (σ vuelve a la del prior)', () => {
  const m = new ErrorBrazo();
  for (const p of PADS) m.observar(p, verdad(p));
  const lejos = m.predecir([200, -100]), cerca = m.predecir(PADS[3]);
  assert.ok(lejos.sigma > 0.9 * m.sigmaF, `σ lejos ${lejos.sigma}`);
  assert.ok(cerca.sigma < 0.2, `σ cerca ${cerca.sigma}`);
});

test('sin datos predice 0 con la incertidumbre del prior, y olvidar lo deja así', () => {
  const m = new ErrorBrazo();
  assert.deepEqual(m.predecir([0, 0]).d, [0, 0]);
  m.observar([0, 0], [1, 1]);
  m.olvidar();
  assert.equal(m.n, 0);
  assert.equal(m.predecir([0, 0]).sigma, m.sigmaF);
});
