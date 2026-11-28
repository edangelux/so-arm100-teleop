// Memoria de la IA: lo aprendido se puede guardar y recuperar sin cambiar lo que predice, y las fotos de la
// operación se etiquetan sólo cuando el método clásico y la red convolucional están de acuerdo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ErrorBrazo } from '../../app/web/js/estacion/error_brazo.js';
import { RedNeuronal, DetectorAnomalias } from '../../app/web/js/estacion/aprendizaje.js';
import { azar } from '../../app/web/js/estacion/soldadura.js';
import { etiquetaCampo, claveMemoria } from '../../app/web/js/estacion/memoria.js';

// Ida y vuelta por JSON, como pasa por el servidor.
const viaje = (o) => JSON.parse(JSON.stringify(o));

test('el error del brazo recuperado predice lo mismo que el original y sigue aprendiendo', () => {
  const a = new ErrorBrazo(), u = azar(3);
  for (let i = 0; i < 24; i++) a.observar([-60 + 5 * i, -300 + 2 * (i % 5)], [3 + 0.1 * u.normal(), -1 + 0.1 * u.normal()]);
  const b = new ErrorBrazo();
  assert.ok(b.restaurar(viaje(a.estado())));
  assert.equal(b.n, 24);
  for (const p of [[-40, -298], [10, -305]]) {
    const pa = a.predecir(p), pb = b.predecir(p);
    assert.ok(Math.abs(pa.d[0] - pb.d[0]) < 1e-12 && Math.abs(pa.sigma - pb.sigma) < 1e-12);
  }
  b.observar([0, -300], [3, -1]);
  assert.equal(b.n, 25);
});

test('lo guardado roto o de otra forma no se acepta', () => {
  const g = new ErrorBrazo();
  for (const malo of [null, {}, { x: [[1, 2]], y: [] }, { x: [[1, 'a']], y: [[0, 0]] }]) assert.equal(g.restaurar(malo), false);
  assert.equal(g.n, 0);
  assert.equal(new DetectorAnomalias().restaurar({ n: -1, media: 0, m2: 0 }), false);
  assert.equal(new RedNeuronal(5, 12, 4, azar(1)).restaurar({ ...new RedNeuronal(6, 12, 4, azar(1)).estado() }), false);
});

test('la red de soldaduras y el detector recuperados dan las mismas respuestas', () => {
  const u = azar(8), X = [], y = [];
  for (let i = 0; i < 80; i++) { const c = i % 4; X.push([c + 0.3 * u.normal(), 2 * c + 0.3 * u.normal(), u()]); y.push(c); }
  const red = new RedNeuronal(3, 12, 4, azar(5));
  red.entrenar(X, y, { epocas: 40 });
  const otra = new RedNeuronal(3, 12, 4, azar(9));
  assert.ok(otra.restaurar(viaje(red.estado())));
  for (const x of X.slice(0, 10)) assert.deepEqual(otra.predecir(x), red.predecir(x));
  const d = new DetectorAnomalias({ minimo: 8 });
  for (let i = 0; i < 30; i++) d.observar(1 + 0.05 * u.normal());
  const e = new DetectorAnomalias({ minimo: 8 });
  assert.ok(e.restaurar(viaje(d.estado())));
  assert.deepEqual(e.observar(1.5), d.observar(1.5));
});

test('etiqueta de campo: acuerdo → se usa; desacuerdo → dudosa; sin pad o sin red → no se guarda', () => {
  const pad = { u: 48, v: 48 }, mmPx = 0.05, tol = 0.5, tolPx = 3;
  const centrado = etiquetaCampo({ pad, punto: { u: 52, v: 48 } }, { prob: 0.9, du: 4.5, dv: 0.5 }, mmPx, tol, tolPx);
  assert.deepEqual(centrado, { clase: 0, dPx: [4, 0], desvio: 0.2, dudosa: false });
  const corrido = etiquetaCampo({ pad, punto: { u: 60, v: 48 } }, { prob: 0.9, du: 12, dv: 1 }, mmPx, tol, tolPx);
  assert.equal(corrido.clase, 1); assert.equal(corrido.dudosa, false);
  assert.equal(etiquetaCampo({ pad, punto: { u: 60, v: 48 } }, { prob: 0.9, du: 2, dv: 0 }, mmPx, tol, tolPx).dudosa, true);
  assert.equal(etiquetaCampo({ pad, punto: { u: 60, v: 48 } }, { prob: 0.1, du: 0, dv: 0 }, mmPx, tol, tolPx).dudosa, true);
  assert.deepEqual(etiquetaCampo({ pad, punto: null }, { prob: 0.1, du: 0, dv: 0 }, mmPx, tol, tolPx), { clase: 2, dPx: null, desvio: null, dudosa: false });
  assert.equal(etiquetaCampo({ pad, punto: null }, { prob: 0.8, du: 3, dv: 0 }, mmPx, tol, tolPx).dudosa, true);
  assert.equal(etiquetaCampo({ pad: null, punto: null }, { prob: 0.1, du: 0, dv: 0 }, mmPx, tol, tolPx), null);
  assert.equal(etiquetaCampo({ pad, punto: null }, null, mmPx, tol, tolPx), null);
});

test('la clave de memoria separa efector y cámara y sólo usa caracteres seguros', () => {
  assert.equal(claveMemoria('estacion', 'acople-cr', 'celular'), 'estacion__acople-cr__celular');
  assert.notEqual(claveMemoria('estacion', 'sharpie-j5', 'celular'), claveMemoria('estacion', 'sharpie-j5', 'webcam'));
  assert.match(claveMemoria('estacion', 'A/../b', 'c d'), /^[a-z0-9_-]+$/);
});
