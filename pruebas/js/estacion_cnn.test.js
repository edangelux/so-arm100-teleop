// La red convolucional de la app (estacion/cnn.js) da lo mismo que la entrenada en Python (ia/cnn.py):
// el modelo guarda una imagen de prueba y la salida que calculó NumPy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CnnPuntos } from '../../app/web/js/estacion/cnn.js';

const modelo = JSON.parse(fs.readFileSync(new URL('../../app/web/modelos/estacion/cnn_puntos.json', import.meta.url), 'utf8'));

test('la CNN en JavaScript reproduce la salida de NumPy para la imagen de prueba', () => {
  const red = new CnnPuntos(modelo);
  const { salida } = red.predecir(Uint8Array.from(modelo.prueba.entrada96), 3);
  modelo.prueba.salida.forEach((v, i) => assert.ok(Math.abs(salida[i] - v) < 1e-3, `salida ${i}: ${salida[i]} frente a ${v}`));
});

test('el modelo guardado cumple lo medido al entrenarlo: ve la tinta y ubica el punto', () => {
  const m = modelo.metricas;
  assert.ok(m.presencia > 0.97, `presencia ${m.presencia}`);
  assert.ok(m.error_desvio_mm.medio < 0.1, `error medio ${m.error_desvio_mm.medio} mm`);
});
