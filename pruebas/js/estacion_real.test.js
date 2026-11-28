// Estación realista: lente de las cámaras, servos del brazo con juego y descalibración, carga en los
// servos y detector con sensor cuantizado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cadena } from './comun.js';
import { Optica, distorsionar, corregir, desenfoque } from '../../app/web/js/estacion/optica.js';
import { ModeloServos, paresGravedad } from '../../app/web/js/estacion/servos.js';
import { DetectorAnomalias } from '../../app/web/js/estacion/aprendizaje.js';
import { azar } from '../../app/web/js/estacion/soldadura.js';
import { CAM_EXTERNA, CAM_EFECTOR, SERVO, ESPERA, fovVertical } from '../../app/web/js/estacion/disposicion.js';

const RAD = Math.PI / 180;

test('cada pieza STL que carga la estación existe con su nombre exacto (Linux distingue mayúsculas)', () => {
  const raiz = new URL('../../app/web/', import.meta.url);
  const mundo = fs.readFileSync(new URL('js/estacion/mundo.js', raiz), 'utf-8');
  const piezas = [...mundo.matchAll(/pieza\('([^']+\.stl)'/g)].map((m) => m[1]);
  assert.ok(piezas.length >= 5, `${piezas.length} piezas`);
  const hay = fs.readdirSync(new URL('modelos/estacion/', raiz));
  for (const p of piezas) assert.ok(hay.includes(p), `falta modelos/estacion/${p} (hay: ${hay.filter((h) => h.toLowerCase() === p.toLowerCase()).join(', ') || 'nada'})`);
});

test('el lente: corregir deshace distorsionar y la calibración devuelve el mismo píxel', () => {
  for (const k1 of [CAM_EXTERNA.k1, CAM_EFECTOR.k1]) {
    for (const [x, y] of [[0.3, 0.1], [-0.5, 0.25], [0.05, -0.3]]) {
      const [xd, yd] = distorsionar(x, y, k1), [xu, yu] = corregir(xd, yd, k1);
      assert.ok(Math.hypot(xu - x, yu - y) < 1e-6);
    }
  }
  const o = new Optica(CAM_EFECTOR), [u, v] = o.aPixel(0.2, -0.1), [x, y] = o.normalizar(u, v);
  assert.ok(Math.hypot(x - 0.2, y + 0.1) < 1e-6);
  // Con barril (k1 < 0) la cámara de dibujo abre más que la real para cubrir las esquinas.
  assert.ok(o.fovRender > fovVertical(CAM_EFECTOR));
  // Una cámara de 55° en diagonal a 1280 × 720 (la C270) tiene 28,7° vertical.
  assert.ok(Math.abs(fovVertical({ ancho: 1280, alto: 720, diagonal: 55 }) - 28.7) < 0.2);
});

test('el revelado aplica el lente: un punto blanco en el centro sigue en el centro', () => {
  const c = { ...CAM_EXTERNA, ancho: 64, alto: 36, k1: -0.2 }, o = new Optica(c);
  const datos = new Uint8ClampedArray(64 * 36 * 4);
  for (let i = 3; i < datos.length; i += 4) datos[i] = 255;
  for (const [u, v] of [[31, 17], [32, 17], [31, 18], [32, 18]]) datos.fill(255, 4 * (v * 64 + u), 4 * (v * 64 + u) + 3);
  const r = o.revelar({ ancho: 64, alto: 36, datos }, azar(1));
  let su = 0, sv = 0, s = 0;
  for (let v = 0; v < 36; v++) for (let u = 0; u < 64; u++) { const w = r.datos[4 * (v * 64 + u)]; su += u * w; sv += v * w; s += w; }
  assert.ok(Math.hypot(su / s - 31.5, sv / s - 17.5) < 0.3);
});

test('la webcam de foco fijo se desenfoca de cerca', () => {
  // Webcam de foco fijo: nítida desde 30 cm; a 8 cm (la distancia de inspección) ≈ 4 px de desenfoque.
  assert.equal(desenfoque(400, CAM_EFECTOR.enfoque), 0.6);
  const cerca = desenfoque(80, CAM_EFECTOR.enfoque);
  assert.ok(cerca > 3 && cerca < 5, `${cerca}`);
  assert.ok(desenfoque(0, CAM_EFECTOR.enfoque) > 4);
});

test('los servos: el brazo ideal no se equivoca; el real queda dentro de descalibración + juego + resolución', () => {
  const q = ESPERA.map((g) => g * RAD);
  assert.deepEqual(new ModeloServos(cadena, azar(1), { real: false }).alcanzada(q), q);
  const s = new ModeloServos(cadena, azar(2)), r = s.alcanzada(q);
  r.forEach((v, k) => {
    const cota = Math.abs(s.desfase[k]) + (SERVO.juego / 2 + SERVO.resolucion / 2) * RAD + 1e-12;
    assert.ok(Math.abs(v - q[k]) <= cota, `J${k + 1}: ${((v - q[k]) / RAD).toFixed(3)}°`);
  });
  // Sin descalibración, el error es sólo juego y cuantización: a lo sumo ≈ 0,29°.
  const j = new ModeloServos(cadena, azar(3), { calibracion: 0 }).alcanzada(q);
  j.forEach((v, k) => assert.ok(Math.abs(v - q[k]) <= (SERVO.juego / 2 + SERVO.resolucion / 2) * RAD + 1e-12));
});

test('el juego de las articulaciones sin carga sigue al último movimiento (histéresis)', () => {
  const s = new ModeloServos(cadena, azar(4), { calibracion: 0 }), q = ESPERA.map((g) => g * RAD);
  s.alcanzada(q);
  const sube = s.alcanzada(q.map((v, k) => (k === 0 ? v + 0.01 : v)))[0];
  s.alcanzada(q.map((v, k) => (k === 0 ? v + 0.02 : v)));
  const baja = s.alcanzada(q.map((v, k) => (k === 0 ? v + 0.01 : v)))[0];
  assert.ok(Math.abs(Math.abs(sube - baja) - SERVO.juego * RAD) < SERVO.resolucion * RAD, 'a la ida y a la vuelta difiere el juego completo');
});

test('la carga en espera queda muy por debajo del par de bloqueo del STS3215', () => {
  const { tau, masa } = paresGravedad(cadena, ESPERA.map((g) => g * RAD));
  assert.ok(masa > 0.6 && masa < 0.7, `masa móvil ${masa.toFixed(3)} kg`);
  for (const t of tau) assert.ok(Math.abs(t) < 0.5 * SERVO.parBloqueo);
});

test('el detector con sensor cuantizado no da falsas alarmas por un paso de resolución', () => {
  const d = new DetectorAnomalias({ minimo: 8, resolucion: 0.5 }), u = azar(6);
  let falsas = 0;
  for (let i = 0; i < 200; i++) if (d.observar(Math.round((2 + 0.1 * u.normal()) / 0.5) * 0.5).anomalia) falsas++;
  assert.equal(falsas, 0);
  assert.ok(d.observar(5).anomalia, 'un salto grande sí es anomalía');
});
