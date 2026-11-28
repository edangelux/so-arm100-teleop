// Visión de la estación: funciones puras sobre imágenes RGBA ({ ancho, alto, datos }).
// La cámara externa localiza la placa con la máscara verde y los dos fiduciales de cobre;
// la cámara del efector recorta la unión que se inspecciona.
import { PLACA } from './disposicion.js';

// Tono (0–360), saturación y valor (0–1) de un píxel.
function hsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx / 255];
}

// Clase de material de un píxel: 0 otro, 1 máscara verde, 2 cobre, 3 soldadura, 4 oscuro.
export const MATERIAL = { otro: 0, verde: 1, cobre: 2, soldadura: 3, oscuro: 4 };
function material(r, g, b) {
  const [h, s, v] = hsv(r, g, b);
  if (v < 0.16) return MATERIAL.oscuro;
  if (s < 0.16 && v > 0.55) return MATERIAL.soldadura;
  if (h >= 95 && h <= 175 && s > 0.3) return MATERIAL.verde;
  if (h >= 12 && h <= 48 && s > 0.4 && v > 0.3) return MATERIAL.cobre;
  return MATERIAL.otro;
}

export function mapaMateriales(img) {
  const n = img.ancho * img.alto, m = new Uint8Array(n), d = img.datos;
  for (let i = 0; i < n; i++) m[i] = material(d[4 * i], d[4 * i + 1], d[4 * i + 2]);
  return m;
}

// Componentes conexas (vecindad 4) de los píxeles con valor `clase`; devuelve área y centroide.
export function componentes(mapa, ancho, alto, clase, areaMin = 1) {
  const visto = new Uint8Array(mapa.length), salida = [], pila = [];
  for (let i = 0; i < mapa.length; i++) {
    if (visto[i] || mapa[i] !== clase) continue;
    let area = 0, sx = 0, sy = 0, x0 = ancho, y0 = alto, x1 = 0, y1 = 0;
    pila.push(i); visto[i] = 1;
    while (pila.length) {
      const j = pila.pop(), x = j % ancho, y = (j - x) / ancho;
      area++; sx += x; sy += y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const k of [j - 1, j + 1, j - ancho, j + ancho]) {
        if (k < 0 || k >= mapa.length || visto[k] || mapa[k] !== clase) continue;
        if ((k === j - 1 && x === 0) || (k === j + 1 && x === ancho - 1)) continue;
        visto[k] = 1; pila.push(k);
      }
    }
    if (area >= areaMin) salida.push({ area, cx: sx / area, cy: sy / area, x0, y0, x1, y1 });
  }
  return salida;
}

// Centroide y ángulo del eje mayor de una región (momentos de segundo orden).
function momentos(mapa, ancho, clase) {
  let n = 0, sx = 0, sy = 0;
  for (let i = 0; i < mapa.length; i++) if (mapa[i] === clase) { n++; sx += i % ancho; sy += Math.floor(i / ancho); }
  if (!n) return null;
  const cx = sx / n, cy = sy / n;
  let xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < mapa.length; i++) {
    if (mapa[i] !== clase) continue;
    const dx = (i % ancho) - cx, dy = Math.floor(i / ancho) - cy;
    xx += dx * dx; yy += dy * dy; xy += dx * dy;
  }
  return { area: n, cx, cy, angulo: 0.5 * Math.atan2(2 * xy, xx - yy) };
}

// Transformación rígida (ángulo y traslación) que lleva el marco de la placa al de la base,
// a partir de los dos fiduciales medidos.
function poseDesdeFiduciales(f1, f2) {
  const [a, b] = PLACA.fiduciales;
  const angL = Math.atan2(b[1] - a[1], b[0] - a[0]), angM = Math.atan2(f2[1] - f1[1], f2[0] - f1[0]);
  const t = angM - angL, c = Math.cos(t), s = Math.sin(t);
  const cx = (f1[0] + f2[0]) / 2 - (c * (a[0] + b[0]) / 2 - s * (a[1] + b[1]) / 2);
  const cy = (f1[1] + f2[1]) / 2 - (s * (a[0] + b[0]) / 2 + c * (a[1] + b[1]) / 2);
  return { x: cx, y: cy, ang: t, escala: Math.hypot(f2[0] - f1[0], f2[1] - f1[1]) / Math.hypot(b[0] - a[0], b[1] - a[1]) };
}

export const aBase = (pose, [x, y]) => [pose.x + x * Math.cos(pose.ang) - y * Math.sin(pose.ang), pose.y + x * Math.sin(pose.ang) + y * Math.cos(pose.ang)];

// Localiza la placa en una imagen de la cámara externa.
// aPlano(u, v) → [x, y] mm en el plano de la placa. Devuelve la pose, los pads esperados,
// los pads vistos (con su error) o un motivo si no hay placa.
export function localizarPlaca(img, aPlano) {
  const mapa = mapaMateriales(img);
  const placa = momentos(mapa, img.ancho, MATERIAL.verde);
  if (!placa || placa.area < 0.02 * mapa.length) return { ok: false, motivo: 'No se ve la placa: menos del 2 % de la imagen es máscara verde.' };
  const cobre = componentes(mapa, img.ancho, img.alto, MATERIAL.cobre, 4).map((c) => ({ ...c, p: aPlano(c.cx, c.cy) }));
  // Primero, por geometría: un par de manchas de cobre separadas lo que miden los fiduciales y que
  // explique los 8 pads. No depende de ver la placa entera (sensores, dedo del tope o el brazo la tapan).
  const porPares = fiducialesPorPares(cobre);
  if (porPares) return resultado(porPares, cobre, placa);
  const centro = aPlano(placa.cx, placa.cy);
  // Estimación gruesa con el eje mayor de la máscara; los fiduciales la fijan. El eje mayor tiene
  // dos sentidos posibles: se queda el que mejor explica el cobre visto.
  const mejor = [0, Math.PI].map((extra) => {
    const u = aPlano(placa.cx + Math.cos(placa.angulo), placa.cy + Math.sin(placa.angulo));
    const ang = Math.atan2(u[1] - centro[1], u[0] - centro[0]) + extra;
    const g = { x: centro[0], y: centro[1], ang };
    const fid = PLACA.fiduciales.map((f) => {
      const e = aBase(g, f);
      let m = null, dm = 8;
      for (const c of cobre) { const d = Math.hypot(c.p[0] - e[0], c.p[1] - e[1]); if (d < dm) { dm = d; m = c; } }
      return m;
    });
    return { g, fid, falta: fid.filter((f) => !f).length };
  }).sort((p, q) => p.falta - q.falta)[0];
  if (mejor.falta) return { ok: false, motivo: 'No se encontraron los dos fiduciales de cobre.' };
  return resultado(poseDesdeFiduciales(mejor.fid[0].p, mejor.fid[1].p), cobre, placa);
}

// Pads que explica una pose: cuántas manchas de cobre caen a menos de 2 mm de cada pad esperado.
const padsExplicados = (pose, cobre) => PLACA.pads.filter((p) => { const e = aBase(pose, p); return cobre.some((c) => Math.hypot(c.p[0] - e[0], c.p[1] - e[1]) < 2); }).length;

function fiducialesPorPares(cobre) {
  const [a, b] = PLACA.fiduciales, D = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let mejor = null;
  for (let i = 0; i < cobre.length; i++) {
    for (let j = 0; j < cobre.length; j++) {
      if (i === j) continue;
      const d = Math.hypot(cobre[j].p[0] - cobre[i].p[0], cobre[j].p[1] - cobre[i].p[1]);
      if (Math.abs(d - D) > 2.5) continue;
      // Pads y fiduciales son simétricos a 180°: entre dos lecturas que explican lo mismo, la placa
      // llega casi alineada por la guía, así que gana el giro más cercano a 0.
      const pose = poseDesdeFiduciales(cobre[i].p, cobre[j].p), n = padsExplicados(pose, cobre);
      const giro = Math.abs(Math.atan2(Math.sin(pose.ang), Math.cos(pose.ang)));
      if (n >= 6 && (!mejor || n > mejor.n || (n === mejor.n && giro < mejor.giro))) mejor = { pose, n, giro };
    }
  }
  return mejor?.pose ?? null;
}

function resultado(pose, cobre, placa) {
  const pads = PLACA.pads.map((p, i) => {
    const e = aBase(pose, p);
    let dm = Infinity, visto = null;
    for (const c of cobre) { const d = Math.hypot(c.p[0] - e[0], c.p[1] - e[1]); if (d < dm) { dm = d; visto = c; } }
    return { k: i + 1, esperado: e, visto: dm < 3 ? visto.p : null, error: dm < 3 ? dm : null };
  });
  return { ok: true, pose, pads, nCobre: cobre.length, areaVerde: placa.area };
}

// Ubica un pad en la imagen de la cámara del efector: la mancha de cobre (o de cobre y soldadura,
// si ya está soldado) más cercana a (u, v) dentro de una ventana de lado n. Devuelve su centroide
// en píxeles de la imagen completa, o null si no hay una mancha del tamaño esperado.
export function ubicarPad(img, u, v, n, { areaMin = 1, conSoldadura = false } = {}) {
  const r = recortar(img, u, v, n), mapa = mapaMateriales(r);
  for (let i = 0; i < mapa.length; i++) mapa[i] = mapa[i] === MATERIAL.cobre || (conSoldadura && mapa[i] === MATERIAL.soldadura) ? 1 : 0;
  const u0 = Math.round(u - n / 2), v0 = Math.round(v - n / 2);
  let mejor = null, dm = Infinity;
  for (const c of componentes(mapa, n, n, 1, areaMin)) {
    const d = Math.hypot(c.cx - n / 2, c.cy - n / 2);
    if (d < dm) { dm = d; mejor = c; }
  }
  return mejor && { u: u0 + mejor.cx, v: v0 + mejor.cy, area: mejor.area, distancia: dm };
}

// Centro de un pad ya soldado: se ajusta un círculo de radio conocido (rPx) al borde EXTERIOR del
// anillo de cobre (cobre con máscara verde al lado). Vale aunque la soldadura tape parte del anillo,
// y no depende de dónde cree el brazo que está: así la inspección mide el desvío respecto del pad.
export function centroPad(img, u, v, n, rPx) {
  const r = recortar(img, u, v, n), mapa = mapaMateriales(r), u0 = Math.round(u - n / 2), v0 = Math.round(v - n / 2);
  const borde = [];
  for (let y = 1; y < n - 1; y++) {
    for (let x = 1; x < n - 1; x++) {
      const i = y * n + x;
      if (mapa[i] !== MATERIAL.cobre) continue;
      if ([i - 1, i + 1, i - n, i + n].some((j) => mapa[j] === MATERIAL.verde)) borde.push([x, y]);
    }
  }
  if (borde.length < 0.15 * 2 * Math.PI * rPx) return null;
  // Gauss-Newton para el centro (cx, cy) con el radio fijo, desde el centroide del borde corrido hacia
  // adentro (el arco visible está del lado opuesto a la soldadura).
  let cx = borde.reduce((s, p) => s + p[0], 0) / borde.length, cy = borde.reduce((s, p) => s + p[1], 0) / borde.length;
  for (let it = 0; it < 30; it++) {
    let a = 0, b = 0, c = 0, gx = 0, gy = 0;
    for (const [x, y] of borde) {
      const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy) || 1e-6, e = d - rPx, jx = -dx / d, jy = -dy / d;
      a += jx * jx; b += jx * jy; c += jy * jy; gx += jx * e; gy += jy * e;
    }
    const det = a * c - b * b;
    if (Math.abs(det) < 1e-9) break;
    const sx = (c * gx - b * gy) / det, sy = (a * gy - b * gx) / det;
    cx -= sx; cy -= sy;
    if (Math.hypot(sx, sy) < 0.01) break;
  }
  const residuo = Math.sqrt(borde.reduce((s, [x, y]) => s + (Math.hypot(x - cx, y - cy) - rPx) ** 2, 0) / borde.length);
  return residuo < 0.25 * rPx ? { u: u0 + cx, v: v0 + cy, puntos: borde.length, residuo } : null;
}

// Punto de tinta sobre un pad, con la imagen desenfocada de la webcam de muñeca (a 4–5 cm no enfoca
// del todo). Dos pasos, en píxeles de la imagen completa:
//  1. Centro del pad: centroide de lo que NO es máscara verde alrededor de (u, v), recentrado dos veces.
//     Dentro del pad todo (cobre, agujero, tinta) cuenta igual, así que la tinta no lo corre.
//  2. Tinta: umbral a mitad de camino entre el brillo del anillo de cobre (cerca del borde del pad, donde
//     la tinta no llega) y lo más oscuro del centro. El agujero también es oscuro: sólo cuentan los bordes
//     oscuros FUERA de su radio más el desenfoque. Con esos bordes se ajusta un círculo de radio libre
//     (método algebraico de Kåsa).
// Devuelve { pad: { u, v }, punto: { u, v, r } | null } o null si no se encontró el pad.
export function medirPunto(img, u, v, mmPx, { rPad = PLACA.rPad, rHueco = PLACA.rAgujero, desenfoque = 2 } = {}) {
  const n = Math.round((2 * rPad + 1.6) / mmPx), c = (n - 1) / 2, rP = rPad / mmPx;
  let cu = u, cv = v, area = 0;
  for (let it = 0; it < 3; it++) {
    const m = mapaMateriales(recortar(img, cu, cv, n));
    let sx = 0, sy = 0;
    area = 0;
    for (let i = 0; i < m.length; i++) {
      const x = i % n, y = (i - x) / n;
      if (m[i] === MATERIAL.verde || Math.hypot(x - c, y - c) > rP + 0.6 / mmPx) continue;
      area++; sx += x; sy += y;
    }
    if (!area) return null;
    cu += sx / area - c; cv += sy / area - c;
  }
  if (area < 0.7 * Math.PI * rP * rP || area > 1.4 * Math.PI * rP * rP) return null;
  const r = recortar(img, cu, cv, n), d = r.datos, L = new Float32Array(n * n);
  for (let i = 0; i < L.length; i++) L[i] = 0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2];
  const anillo = [], centro = [];
  for (let i = 0; i < L.length; i++) {
    const x = i % n, y = (i - x) / n, rr = Math.hypot(x - c, y - c) * mmPx;
    if (rr > 0.78 * rPad && rr < 0.9 * rPad) anillo.push(L[i]);
    else if (rr < 0.6 * rPad) centro.push(L[i]);
  }
  anillo.sort((p, q) => p - q); centro.sort((p, q) => p - q);
  const cobre = anillo[Math.floor(anillo.length / 2)], negro = centro[Math.floor(centro.length * 0.02)], T = (cobre + negro) / 2;
  const pad = { u: cu, v: cv };
  if (!(cobre - negro > 0.3 * cobre)) return { pad, punto: null };
  const oscuro = (i) => L[i] < T && Math.hypot(i % n - c, Math.floor(i / n) - c) * mmPx < 0.9 * rPad;
  const borde = [], rH = rHueco / mmPx + desenfoque;
  for (let y = 1; y < n - 1; y++) {
    for (let x = 1; x < n - 1; x++) {
      const i = y * n + x;
      if (!oscuro(i) || Math.hypot(x - c, y - c) <= rH) continue;
      if ([i - 1, i + 1, i - n, i + n].some((j) => !oscuro(j))) borde.push([x, y]);
    }
  }
  if (borde.length < 8) return { pad, punto: null };
  // Kåsa: x² + y² + D x + E y + F = 0 por mínimos cuadrados (ecuaciones normales 3 × 3, regla de Cramer).
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [0, 0, 0];
  for (const [x, y] of borde) {
    const f = [x, y, 1], z = -(x * x + y * y);
    for (let i = 0; i < 3; i++) { B[i] += f[i] * z; for (let j = 0; j < 3; j++) A[i][j] += f[i] * f[j]; }
  }
  const det = (M) => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
  const d0 = det(A);
  if (Math.abs(d0) < 1e-9) return { pad, punto: null };
  const sol = [0, 1, 2].map((k) => det(A.map((fila, i) => fila.map((w, j) => (j === k ? B[i] : w)))) / d0);
  const px = -sol[0] / 2, py = -sol[1] / 2, rad = Math.sqrt(Math.max(0, px * px + py * py - sol[2]));
  if (!(rad * mmPx > 0.8 * rHueco) || Math.hypot(px - c, py - c) * mmPx > rPad) return { pad, punto: null };
  return { pad, punto: { u: cu + px - c, v: cv + py - c, r: rad, puntos: borde.length } };
}

// Recorte rectangular (región de interés): u0, v0 de la esquina y ancho × alto en píxeles.
export function recorteRect(img, { u0, v0, ancho, alto }) {
  const datos = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y++) {
    const sy = v0 + y;
    if (sy < 0 || sy >= img.alto) continue;
    for (let x = 0; x < ancho; x++) {
      const sx = u0 + x;
      if (sx < 0 || sx >= img.ancho) continue;
      const i = 4 * (sy * img.ancho + sx), j = 4 * (y * ancho + x);
      datos[j] = img.datos[i]; datos[j + 1] = img.datos[i + 1]; datos[j + 2] = img.datos[i + 2]; datos[j + 3] = 255;
    }
  }
  return { ancho, alto, datos };
}

// Recorte cuadrado (lado n) centrado en (u, v); los píxeles fuera de la imagen quedan negros.
export function recortar(img, u, v, n) {
  const datos = new Uint8ClampedArray(n * n * 4), u0 = Math.round(u - n / 2), v0 = Math.round(v - n / 2);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const sx = u0 + x, sy = v0 + y;
      if (sx < 0 || sy < 0 || sx >= img.ancho || sy >= img.alto) continue;
      const i = 4 * (sy * img.ancho + sx), j = 4 * (y * n + x);
      datos[j] = img.datos[i]; datos[j + 1] = img.datos[i + 1]; datos[j + 2] = img.datos[i + 2]; datos[j + 3] = 255;
    }
  }
  return { ancho: n, alto: n, datos };
}
