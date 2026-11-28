// Visión y aprendizaje de la estación con imágenes sintéticas dibujadas aquí (sin la escena 3D).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localizarPlaca, aBase, recortar, centroPad, medirPunto } from '../../app/web/js/estacion/vision.js';
import { caracteristicas, RedNeuronal, evaluar, partir, DetectorAnomalias } from '../../app/web/js/estacion/aprendizaje.js';
import { azar, muestraDeClase, etiquetar, formarUnion, retrabajar } from '../../app/web/js/estacion/soldadura.js';
import { PLACA } from '../../app/web/js/estacion/disposicion.js';

const COLOR = { fondo: [40, 40, 44], verde: [30, 110, 60], cobre: [205, 130, 60], soldadura: [215, 215, 222], oscuro: [10, 10, 12] };

function imagen(ancho, alto, pintar) {
  const datos = new Uint8ClampedArray(ancho * alto * 4);
  for (let v = 0; v < alto; v++) {
    for (let u = 0; u < ancho; u++) {
      const c = pintar(u, v), i = 4 * (v * ancho + u);
      datos[i] = c[0]; datos[i + 1] = c[1]; datos[i + 2] = c[2]; datos[i + 3] = 255;
    }
  }
  return { ancho, alto, datos };
}

// Cámara cenital ideal: 0,4 mm por píxel, eje v hacia −y.
const ESC = 0.4, U0 = 320, V0 = 240, CX = -18, CY = -330;
const aPlano = (u, v) => [CX + (u - U0) * ESC, CY - (v - V0) * ESC];

function vistaPlaca(pose) {
  return imagen(640, 480, (u, v) => {
    const [x, y] = aPlano(u, v);
    const c = Math.cos(-pose.ang), s = Math.sin(-pose.ang);
    const lx = (x - pose.x) * c - (y - pose.y) * s, ly = (x - pose.x) * s + (y - pose.y) * c;
    if (Math.abs(lx) > PLACA.largo / 2 || Math.abs(ly) > PLACA.ancho / 2) return COLOR.fondo;
    for (const [fx, fy] of PLACA.fiduciales) if (Math.hypot(lx - fx, ly - fy) < PLACA.rFiducial) return COLOR.cobre;
    for (const [px, py] of PLACA.pads) {
      const r = Math.hypot(lx - px, ly - py);
      if (r < PLACA.rAgujero) return COLOR.oscuro;
      if (r < PLACA.rPad) return COLOR.cobre;
    }
    return COLOR.verde;
  });
}

test('la cámara externa localiza la placa con menos de 0,5 mm de error', () => {
  for (const pose of [{ x: -18, y: -330, ang: 0 }, { x: -12, y: -337, ang: 0.14 }, { x: -24, y: -323, ang: -0.12 }]) {
    const r = localizarPlaca(vistaPlaca(pose), aPlano);
    assert.ok(r.ok, r.motivo);
    PLACA.pads.forEach((p, i) => {
      const real = aBase(pose, p);
      const e = Math.hypot(r.pads[i].esperado[0] - real[0], r.pads[i].esperado[1] - real[1]);
      assert.ok(e < 0.5, `pad ${i + 1}: ${e.toFixed(2)} mm`);
    });
    assert.ok(Math.abs(r.pose.ang - pose.ang) < 0.01);
  }
});

test('localiza la placa aunque un sensor y el dedo del tope tapen parte de ella', () => {
  const pose = { x: -18, y: -330, ang: 0.03 }, base = vistaPlaca(pose);
  // Tapa oscura sobre una esquina (el sensor S1 visto desde arriba) y una franja (el dedo del tope).
  const img = imagen(640, 480, (u, v) => {
    if (Math.hypot(u - 420, v - 300) < 45 || (u > 440 && u < 452)) return COLOR.oscuro;
    const i = 4 * (v * 640 + u);
    return [base.datos[i], base.datos[i + 1], base.datos[i + 2]];
  });
  const r = localizarPlaca(img, aPlano);
  assert.ok(r.ok, r.motivo);
  PLACA.pads.forEach((p, i) => {
    const real = aBase(pose, p);
    assert.ok(Math.hypot(r.pads[i].esperado[0] - real[0], r.pads[i].esperado[1] - real[1]) < 0.5);
  });
});

test('sin placa, la visión lo dice en vez de inventar una pose', () => {
  const r = localizarPlaca(imagen(640, 480, () => COLOR.fondo), aPlano);
  assert.equal(r.ok, false);
});

// Recorte de 64 px a 0,15 mm/px de una unión dibujada desde arriba.
function vistaUnion(union) {
  const n = 64, e = 0.15, c = (n - 1) / 2;
  return imagen(n, n, (u, v) => {
    const x = (u - c) * e, y = (v - c) * e;
    if (Math.hypot(x - union.dx, y - union.dy) < union.radio) return COLOR.soldadura;
    const r = Math.hypot(x, y);
    if (r < PLACA.rAgujero) return COLOR.oscuro;
    if (r < PLACA.rPad) return COLOR.cobre;
    return COLOR.verde;
  });
}

test('la inspección ubica el pad por su borde de cobre aunque la soldadura esté corrida', () => {
  const e = 0.06, n = 320, c = (n - 1) / 2;   // 0,06 mm/px, como el endoscopio a 7 cm
  for (const [dx, dy, radio] of [[0, 0, 1.6], [1.6, 0.4, 2.4], [-1.2, -1.4, 2.2]]) {
    const img = imagen(n, n, (u, v) => {
      const x = (u - c) * e - 0.5, y = (v - c) * e + 0.3;          // el pad está en (0,5; −0,3) mm del centro
      if (Math.hypot(x - dx, y - dy) < radio) return COLOR.soldadura;
      const r = Math.hypot(x, y);
      if (r < PLACA.rAgujero) return COLOR.oscuro;
      if (r < PLACA.rPad) return COLOR.cobre;
      return COLOR.verde;
    });
    const p = centroPad(img, c, c, 300, PLACA.rPad / e - 0.5);
    assert.ok(p, `desvío (${dx}, ${dy})`);
    const err = Math.hypot((p.u - c) * e - 0.5, (p.v - c) * e + 0.3);
    assert.ok(err < 0.1, `desvío (${dx}, ${dy}): ${err.toFixed(3)} mm`);
  }
});

test('la red neuronal aprende a clasificar las uniones con más del 90 % de exactitud', () => {
  const u = azar(7), X = [], y = [];
  for (let i = 0; i < 320; i++) {
    const m = muestraDeClase(i % 4, u);
    X.push(caracteristicas(vistaUnion(m), 0.15));
    y.push(m.clase);
  }
  const { entrenamiento, prueba } = partir(X.length, 0.25, u);
  const red = new RedNeuronal(X[0].length, 12, 4, azar(3));
  const perdidas = red.entrenar(entrenamiento.map((i) => X[i]), entrenamiento.map((i) => y[i]), { epocas: 120 });
  assert.ok(perdidas[perdidas.length - 1] < perdidas[0] / 3, 'la pérdida baja');
  const ev = evaluar(red, prueba.map((i) => X[i]), prueba.map((i) => y[i]), 4);
  assert.ok(ev.exactitud > 0.9, `exactitud ${ev.exactitud.toFixed(3)}`);
});

test('el modelo del proceso: buen tiempo da uniones buenas y el retrabajo corrige', () => {
  const u = azar(11);
  const uniones = Array.from({ length: 400 }, () => formarUnion(1.5, u));
  const buenas = uniones.filter((x) => x.clase === 0).length / uniones.length;
  assert.ok(buenas > 0.75 && buenas < 0.95, `fracción buena ${buenas}`);
  const insuf = uniones.find((x) => x.clase === 1);
  assert.ok(retrabajar(insuf, 1, 1.5, u).radio > insuf.radio, 'aportar estaño agranda la unión');
  assert.equal(etiquetar({ radio: 2.5, desvio: 2 }), 3);
  assert.equal(recortar(vistaUnion(insuf), 10, 10, 8).ancho, 8);
});

test('el detector de anomalías aprende el contacto normal y marca una placa alabeada', () => {
  const u = azar(5), d = new DetectorAnomalias();
  let falsas = 0;
  for (let i = 0; i < 300; i++) if (d.observar(2 + 0.3 * u.normal()).anomalia) falsas++;
  assert.ok(falsas <= 2, `${falsas} falsas alarmas en 300 lecturas normales`);
  assert.ok(Math.abs(d.media - 2) < 0.1 && d.desviacion > 0.2 && d.desviacion < 0.4);
  const n = d.n, alta = d.observar(4.2), baja = d.observar(0.1);
  assert.ok(alta.anomalia && alta.z > 3.5, `z ${alta.z}`);
  assert.ok(baja.anomalia && baja.z < -3.5, `z ${baja.z}`);
  assert.equal(d.n, n, 'las anomalías no se aprenden');
});

// Pad de la webcam de muñeca (0,06 mm por píxel, como a 4–5 cm) con un punto de tinta corrido (dx, dy)
// mm y desenfoque de caja de 5 px: la imagen real a esa distancia no está enfocada.
function padConTinta(dx, dy, rTinta, mmPx = 0.06) {
  const n = 160, c = (n - 1) / 2;
  const nitida = imagen(n, n, (u, v) => {
    const x = (u - c) * mmPx, y = (v - c) * mmPx, r = Math.hypot(x, y);
    if (rTinta && Math.hypot(x - dx, y - dy) < rTinta) return COLOR.oscuro;
    if (r < PLACA.rAgujero) return COLOR.oscuro;
    if (r < PLACA.rPad) return COLOR.cobre;
    return COLOR.verde;
  });
  const d = new Uint8ClampedArray(nitida.datos.length);
  for (let v = 0; v < n; v++) {
    for (let u = 0; u < n; u++) {
      for (let k = 0; k < 3; k++) {
        let s = 0, m = 0;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const uu = u + i, vv = v + j; if (uu >= 0 && vv >= 0 && uu < n && vv < n) { s += nitida.datos[4 * (vv * n + uu) + k]; m++; } }
        d[4 * (v * n + u) + k] = s / m;
      }
      d[4 * (v * n + u) + 3] = 255;
    }
  }
  return { img: { ancho: n, alto: n, datos: d }, c, mmPx };
}

test('el punto de tinta se mide desenfocado con menos de 0,1 mm de error', () => {
  for (const [dx, dy] of [[0, 0], [0.3, -0.2], [-0.45, 0.1], [0.6, 0.5]]) {
    const { img, c, mmPx } = padConTinta(dx, dy, 0.9);
    // El brazo cree que el pad está 0,4 mm corrido: el centro del pad se mide en la imagen.
    const r = medirPunto(img, c + 0.4 / mmPx, c - 0.3 / mmPx, mmPx);
    assert.ok(r?.punto, `no midió el punto en (${dx}, ${dy})`);
    const mx = (r.punto.u - r.pad.u) * mmPx, my = (r.punto.v - r.pad.v) * mmPx;
    assert.ok(Math.hypot(mx - dx, my - dy) < 0.1, `(${dx}, ${dy}) medido (${mx.toFixed(2)}, ${my.toFixed(2)})`);
    assert.ok(Math.abs(r.punto.r * mmPx - 0.9) < 0.15, `radio ${(r.punto.r * mmPx).toFixed(2)} mm`);
  }
});

test('un pad sin tinta no se confunde con un punto (el agujero también es oscuro)', () => {
  const { img, c, mmPx } = padConTinta(0, 0, 0);
  const r = medirPunto(img, c, c, mmPx);
  assert.ok(r, 'no ubicó el pad');
  assert.equal(r.punto, null);
});
