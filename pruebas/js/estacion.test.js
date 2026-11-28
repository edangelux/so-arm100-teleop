// Estación de soldadura: corrección de herramienta de cada efector y programas generados por la visión.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { cadena, ejecutar } from './comun.js';
import { robtargetPunta, puntaMarcador, marcoPinza, puntaEnPinza } from '../../app/web/js/estacion/herramienta.js';
import { generarPrograma, generarMedicion, puntoInspeccion, busqueda } from '../../app/web/js/estacion/rapid.js';
import { PLACA, PUESTO, BANDA, Z_PLACA, HERRAMIENTA, EFECTORES, EFECTOR_INICIAL, SENSOR, MODULO, elegirEfector } from '../../app/web/js/estacion/disposicion.js';

// Pads de una placa en el puesto, girada `ang` grados y corrida (dx, dy) mm.
function pads(ang = 0, dx = 0, dy = 0) {
  const c = Math.cos(ang * Math.PI / 180), s = Math.sin(ang * Math.PI / 180);
  return PLACA.pads.map(([x, y], i) => ({ k: i + 1, p: [PUESTO.xCentro + dx + x * c - y * s, BANDA.y + dy + x * s + y * c, Z_PLACA] }));
}

// Error de la punta al empezar la búsqueda de contacto (sobre el pad) y en su fondo (bajo el pad).
async function errores(uniones) {
  const r = await ejecutar(generarPrograma(uniones), { senales: { di1: 1, di2: 1, di3: 1, di4: 0 } });
  const finales = r.tramos.map((t) => Array.from(t.q[t.q.length - 1]).slice(0, 5));
  const b = busqueda();
  const cerca = (obj) => Math.min(...finales.map((q) => puntaMarcador(cadena, q).multiplyScalar(1000).distanceTo({ x: obj[0], y: obj[1], z: obj[2] })));
  const err = uniones.map((u) => Math.max(cerca([u.p[0], u.p[1], u.p[2] + b.arriba]), cerca([u.p[0], u.p[1], u.p[2] - b.abajo])));
  return { r, err };
}

for (const id of Object.keys(EFECTORES)) {
  test(`${id}: el robtarget deja la punta en el punto pedido y el marco de la pinza coincide con la cinemática`, async () => {
    elegirEfector(id);
    const p = [-18, -300, Z_PLACA], v = robtargetPunta(p);
    assert.equal(v[3], HERRAMIENTA.cab);
    const r = await ejecutar(`CONST robtarget a := [${v.join(', ')}];\nPROC main()\n  MoveJ a, v200, fine;\nENDPROC\n`);
    const q = Array.from(r.tramos[0].q.at(-1)).slice(0, 5);
    assert.ok(puntaMarcador(cadena, q).multiplyScalar(1000).distanceTo({ x: p[0], y: p[1], z: p[2] }) < 0.2);
    // El marco de la pinza calculado lleva la punta de la pinza original (0, −90, 0) a la de la cinemática.
    const tcp = cadena.pose(q).p.clone().multiplyScalar(1000);
    assert.ok(tcp.distanceTo(marcoPinza(p).aBase([0, -90, 0])) < 0.2);
    assert.deepEqual(puntaEnPinza(), HERRAMIENTA.punta);
  });

  test(`${id}: el programa de una placa busca el contacto sobre los 8 pads, también girada y corrida`, async () => {
    elegirEfector(id);
    for (const [a, dx, dy] of [[0, 0, 0], [8, 6, -7], [-8, -6, 7]]) {
      const { r, err } = await errores(pads(a, dx, dy));
      assert.ok(Math.max(...err) < 0.2, `placa ${a}°, (${dx}, ${dy}): ${Math.max(...err).toFixed(3)} mm`);
      for (const que of ['BUSCAR', 'SOLDAR', 'INSPECCIONAR']) assert.equal(r.mensajes.filter((m) => m.startsWith(que)).length, 8, que);
      for (let k = 1; k <= 8; k++) assert.ok(r.mensajes.indexOf(`BUSCAR ${k}`) < r.mensajes.indexOf(`SOLDAR ${k}`));
    }
  });

  test(`${id}: la medición visita los 8 puntos de inspección, retirados sobre el eje de la herramienta`, async () => {
    elegirEfector(id);
    const r = await ejecutar(generarMedicion(pads()), { senales: { di1: 1, di2: 1, di3: 1, di4: 0 } });
    assert.deepEqual(r.mensajes, [1, 2, 3, 4, 5, 6, 7, 8].map((k) => `MEDIR ${k}`));
    const p = [-18, -300, Z_PLACA], i = puntoInspeccion(p);
    assert.ok(Math.abs(Math.hypot(i[0] - p[0], i[1] - p[1], i[2] - p[2]) - HERRAMIENTA.alejar) < 1e-9);
    assert.ok(i[2] > p[2] + 12, 'queda por encima de la placa');
  });
}

test('la búsqueda se adapta al efector: con resorte sobrepasa 1 mm; rígido se detiene al tocar', () => {
  elegirEfector('ef-mar-v3');
  assert.deepEqual(busqueda(), { arriba: 4, abajo: 5, extra: 1, vel: 5 });
  elegirEfector('sharpie-j5');
  assert.deepEqual(busqueda(), { arriba: 4, abajo: 3, extra: 0, vel: 5 });
  assert.equal(HERRAMIENTA.sensor, 'carga del servo');
  elegirEfector(EFECTOR_INICIAL);
});

test('el soporte tal cual deja el marcador a 45° del plano del brazo; corregido, en el plano', () => {
  const az = (id) => Math.atan2(-EFECTORES[id].punta[2], -EFECTORES[id].punta[0]) * 180 / Math.PI;
  assert.ok(Math.abs(az('sharpie-j5') - 45) < 0.5, `${az('sharpie-j5')}`);
  assert.ok(Math.abs(az('sharpie-j5-corregido')) < 0.5);
  assert.ok(EFECTORES['sharpie-j5'].avisos.length >= 2);
});

test('el acople ACR-J5 pone la punta donde el corregido y marca los 8 pads con J5 donde el Sharpie no toca la muñeca', async () => {
  const a = EFECTORES['acople-cr'], c = EFECTORES['sharpie-j5-corregido'];
  assert.deepEqual([a.punta, a.eje, a.cab], [c.punta, c.eje, c.cab]);
  elegirEfector('acople-cr');
  const [lo, hi] = HERRAMIENTA.j5Libre;
  for (const u of pads(8, 6, -7)) for (const alto of [0, 25]) {
    const v = robtargetPunta([u.p[0], u.p[1], u.p[2] + alto]);
    const r = await ejecutar(`CONST robtarget a := [${v.join(', ')}];\nPROC main()\n  MoveJ a, v200, fine;\nENDPROC\n`);
    const q5 = r.tramos[0].q.at(-1)[4] * 180 / Math.PI;
    assert.ok(q5 > lo + 5 && q5 < hi - 5, `pad ${u.k}: J5 = ${q5.toFixed(1)}° (libre ${lo}…${hi}°)`);
  }
  elegirEfector(EFECTOR_INICIAL);
});

test('la webcam de muñeca y su escuadra no tocan la placa en ningún pad, y el soporte tal cual trabaja con J5 a +20°', async () => {
  for (const [id, minimo] of [['sharpie-j5', 10], ['sharpie-j5-corregido', 10], ['acople-cr', 10]]) {
    elegirEfector(id);
    const c = HERRAMIENTA.camara, atras = new THREE.Vector3(...c.posF).sub(new THREE.Vector3(...c.miraF)).normalize();
    const x = new THREE.Vector3(...c.lado).normalize(), z = new THREE.Vector3().crossVectors(x, atras);
    const Mc = new THREE.Matrix4().makeBasis(x, atras, z).setPosition(...c.posF);
    const esquinas = [];
    for (const a of [-35, 35]) for (const b of [0, 23]) for (const e of [-12, 12]) esquinas.push(new THREE.Vector3(a, b, e).applyMatrix4(Mc));
    let peor = Infinity;
    for (const u of pads()) {
      const v = robtargetPunta(u.p);
      const r = await ejecutar(`CONST robtarget a := [${v.join(', ')}];\nPROC main()\n  MoveJ a, v200, fine;\nENDPROC\n`);
      const q = Array.from(r.tramos[0].q.at(-1)).slice(0, 5);
      const E = cadena.marcosEslabones([...q, 0]).Fixed_Gripper;
      peor = Math.min(peor, ...esquinas.map((p) => p.clone().multiplyScalar(0.001).applyMatrix4(E).z * 1000 - Z_PLACA));
    }
    assert.ok(peor > minimo, `${id}: la webcam queda a ${peor.toFixed(1)} mm de la placa`);
  }
  assert.equal(EFECTORES['sharpie-j5'].giro, 20);
  elegirEfector(EFECTOR_INICIAL);
});

test('al soldar, la webcam de muñeca y el marcador no tocan S1, el tope ni el sujetador', async () => {
  // Cajas de la celda en mm (marco de la base), como las dibuja mundo.js: [[x0, x1], [y0, y1], [z0, z1]].
  const s1 = SENSOR.s1, zf = BANDA.z + s1.sobreBanda, yLado = BANDA.y - BANDA.anchoMarco / 2 - 16;
  const cajas = {
    'S1 (sensor y tuercas)': [[s1.x - 10, s1.x + 10], [s1.y - 10, s1.y + 10], [zf, zf + s1.largo]],
    'placa base de S1': [[s1.x - 30, s1.x + 30], [s1.y + MODULO.eje, s1.y + MODULO.eje + MODULO.espesor + 4], [BANDA.z - 30, zf + MODULO.retiro + MODULO.largo]],
    'servo del tope': [[PUESTO.xTope + 7.8, PUESTO.xTope + 34.5], [yLado - 21, yLado - 9], [BANDA.z + 11.8, BANDA.z + 44]],
    'brazo del tope': [[PUESTO.xTope + 1.2, PUESTO.xTope + 4.8], [yLado - 21, yLado + 86], [BANDA.z + 17, BANDA.z + 28]],
    'sujetador': [[PUESTO.xCentro + 45 - 70, PUESTO.xCentro + 45 + 20], [yLado - 20, yLado + 20], [BANDA.z - 20, BANDA.z + 12]],
  };
  const dist = ([a, b, c], p) => Math.hypot(...[[a, p.x], [b, p.y], [c, p.z]].map(([[lo, hi], v]) => (v < lo ? lo - v : v > hi ? v - hi : 0)));
  for (const id of ['sharpie-j5', 'sharpie-j5-corregido', 'acople-cr']) {
    elegirEfector(id);
    const c = HERRAMIENTA.camara, atras = new THREE.Vector3(...c.posF).sub(new THREE.Vector3(...c.miraF)).normalize();
    const x = new THREE.Vector3(...c.lado).normalize(), z = new THREE.Vector3().crossVectors(x, atras);
    const Mc = new THREE.Matrix4().makeBasis(x, atras, z).setPosition(...c.posF), puntos = [];
    for (const a of [-35, 35]) for (const b of [0, 23]) for (const e of [-12, 12]) puntos.push(new THREE.Vector3(a, b, e).applyMatrix4(Mc));
    const [px, py, pz] = puntaEnPinza(HERRAMIENTA), [ex, ey, ez] = HERRAMIENTA.eje;
    for (let d = 0; d <= 70; d += 5) puntos.push(new THREE.Vector3(px - ex * d, py - ey * d, pz - ez * d));
    const peor = Object.fromEntries(Object.keys(cajas).map((k) => [k, Infinity]));
    for (const u of pads()) for (const alto of [0, 25]) {
      const v = robtargetPunta([u.p[0], u.p[1], u.p[2] + alto]);
      const r = await ejecutar(`CONST robtarget a := [${v.join(', ')}];
PROC main()
  MoveJ a, v200, fine;
ENDPROC
`);
      const E = cadena.marcosEslabones([...Array.from(r.tramos[0].q.at(-1)).slice(0, 5), 0]).Fixed_Gripper;
      for (const p of puntos) {
        const w = p.clone().multiplyScalar(0.001).applyMatrix4(E).multiplyScalar(1000);
        for (const [k, b] of Object.entries(cajas)) peor[k] = Math.min(peor[k], dist(b, w));
      }
    }
    for (const [k, d] of Object.entries(peor)) assert.ok(d > 2, `${id}: queda a ${d.toFixed(1)} mm de ${k}`);
  }
  elegirEfector(EFECTOR_INICIAL);
});
