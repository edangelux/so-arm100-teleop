// Cámara real: intrínsecos de un sensor a partir del campo de visión diagonal, distorsión radial de
// primer orden (k1), desenfoque y ruido del sensor. La escena se dibuja con una cámara ideal algo
// más abierta y luego se deforma a la imagen que entregaría la cámara real.
// La visión trabaja con la k1 que dio la calibración (k1Calibrada), no con la verdadera.
import { fovVertical } from './disposicion.js';

const RAD = Math.PI / 180;

// Normalizado sin distorsión → normalizado con distorsión.
export function distorsionar(x, y, k1) {
  const f = 1 + k1 * (x * x + y * y);
  return [x * f, y * f];
}

// Inversa por punto fijo (converge en pocas vueltas para |k1·r²| < 0,3).
export function corregir(xd, yd, k1) {
  let x = xd, y = yd;
  for (let i = 0; i < 8; i++) { const f = 1 + k1 * (x * x + y * y); x = xd / f; y = yd / f; }
  return [x, y];
}

export class Optica {
  constructor(c) {
    this.c = c;
    this.f = (c.alto / 2) / Math.tan((fovVertical(c) / 2) * RAD);
    this.cx = c.ancho / 2 - 0.5; this.cy = c.alto / 2 - 0.5;
    // Cámara de dibujo: cubre la esquina de la imagen real ya corregida, con 3 % de margen.
    const [xu, yu] = corregir((c.ancho / 2) / this.f, (c.alto / 2) / this.f, c.k1);
    const escala = Math.max(xu / ((c.ancho / 2) / this.f), yu / ((c.alto / 2) / this.f), 1) * 1.03;
    this.fRender = this.f / escala;
    this.fovRender = 2 * Math.atan((c.alto / 2) / this.fRender) / RAD;
    this._mapa = null;
  }

  // Píxel de la imagen real → dirección normalizada (sin distorsión) con la k1 de la calibración.
  normalizar(u, v) { return corregir((u - this.cx) / this.f, (v - this.cy) / this.f, this.c.k1Calibrada ?? this.c.k1); }

  // Dirección normalizada → píxel de la imagen real, con la k1 de la calibración.
  aPixel(x, y) { const [xd, yd] = distorsionar(x, y, this.c.k1Calibrada ?? this.c.k1); return [this.cx + this.f * xd, this.cy + this.f * yd]; }

  // Para cada píxel real, la posición en la imagen dibujada (con la k1 verdadera).
  mapa() {
    if (this._mapa) return this._mapa;
    const { ancho, alto, k1 } = this.c, m = new Float32Array(ancho * alto * 2);
    for (let v = 0; v < alto; v++) {
      for (let u = 0; u < ancho; u++) {
        const [x, y] = corregir((u - this.cx) / this.f, (v - this.cy) / this.f, k1);
        const i = 2 * (v * ancho + u);
        m[i] = this.cx + this.fRender * x; m[i + 1] = this.cy + this.fRender * y;
      }
    }
    return (this._mapa = m);
  }

  // Imagen dibujada (ideal, mismo tamaño) → imagen de la cámara real.
  // sigma: desenfoque en píxeles; ruido: desviación del ruido del sensor (0–255); u: azar con .normal().
  // ventana: [u0, v0, w, h] para revelar sólo una parte (el banco de entrenamiento sólo usa el recorte).
  revelar(dibujada, u, { sigma = 0, ruido = 0, ventana = null } = {}) {
    const { ancho, alto } = this.c, src = dibujada.datos, mapa = this.mapa();
    const [u0, v0, w, h] = ventana ?? [0, 0, ancho, alto];
    let datos = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = 4 * (y * w + x), uu = u0 + x, vv = v0 + y;
        datos[o + 3] = 255;
        if (uu < 0 || vv < 0 || uu >= ancho || vv >= alto) continue;
        const i = vv * ancho + uu, sx = mapa[2 * i], sy = mapa[2 * i + 1], x0 = Math.floor(sx), y0 = Math.floor(sy);
        if (x0 < 0 || y0 < 0 || x0 >= ancho - 1 || y0 >= alto - 1) continue;
        const fx = sx - x0, fy = sy - y0, a = 4 * (y0 * ancho + x0), b = a + 4, c = a + 4 * ancho, d = c + 4;
        for (let k = 0; k < 3; k++) datos[o + k] = (src[a + k] * (1 - fx) + src[b + k] * fx) * (1 - fy) + (src[c + k] * (1 - fx) + src[d + k] * fx) * fy;
      }
    }
    if (sigma > 0.25) datos = desenfocar(datos, w, h, sigma);
    if (ruido > 0) for (let i = 0; i < datos.length; i += 4) { const e = ruido * u.normal(); datos[i] += e; datos[i + 1] += e; datos[i + 2] += e + ruido * 0.5 * u.normal(); }
    return { ancho: w, alto: h, datos };
  }

  // Punto en coordenadas de una cámara de three.js (mira a −z) → píxel real con la k1 VERDADERA.
  pixelVerdadero(pc) {
    const [xd, yd] = distorsionar(pc.x / -pc.z, -pc.y / -pc.z, this.c.k1);
    return [this.cx + this.f * xd, this.cy + this.f * yd];
  }
}

// Desenfoque gaussiano separable sobre RGB.
function desenfocar(datos, ancho, alto, sigma) {
  const r = Math.ceil(2.5 * sigma), w = [];
  let s = 0;
  for (let i = -r; i <= r; i++) { const v = Math.exp(-(i * i) / (2 * sigma * sigma)); w.push(v); s += v; }
  for (let i = 0; i < w.length; i++) w[i] /= s;
  const tmp = new Float32Array(ancho * alto * 3), sal = new Uint8ClampedArray(datos.length);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      let a = 0, b = 0, c = 0;
      for (let k = -r; k <= r; k++) { const xx = Math.min(ancho - 1, Math.max(0, x + k)), j = 4 * (y * ancho + xx), q = w[k + r]; a += datos[j] * q; b += datos[j + 1] * q; c += datos[j + 2] * q; }
      const o = 3 * (y * ancho + x); tmp[o] = a; tmp[o + 1] = b; tmp[o + 2] = c;
    }
  }
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      let a = 0, b = 0, c = 0;
      for (let k = -r; k <= r; k++) { const yy = Math.min(alto - 1, Math.max(0, y + k)), j = 3 * (yy * ancho + x), q = w[k + r]; a += tmp[j] * q; b += tmp[j + 1] * q; c += tmp[j + 2] * q; }
      const o = 4 * (y * ancho + x); sal[o] = a; sal[o + 1] = b; sal[o + 2] = c; sal[o + 3] = 255;
    }
  }
  return sal;
}

// Desenfoque (px) según la distancia al objeto (mm) y el rango de enfoque [cerca, lejos] de la cámara.
// Una webcam de foco fijo enfoca desde ≈ 30 cm: más cerca se emborrona ≈ 0,015 px por mm [propuesta].
// Tope de 6 px: más allá la imagen ya es inservible y el filtro sólo gasta tiempo.
export function desenfoque(distancia, [cerca, lejos], k = 0.015) {
  let s = 0.6;
  if (distancia < cerca) s += k * (cerca - distancia);
  else if (distancia > lejos) s += k * (distancia - lejos);
  return Math.min(6, s);
}
