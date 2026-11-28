// Red convolucional de inspección de puntos de tinta: la inferencia en la app (sin bibliotecas).
// Se entrena aparte en Python/NumPy (ia/cnn.py) con imágenes del banco virtual; aquí sólo se carga el modelo
// (app/web/modelos/estacion/cnn_puntos.json) y se calcula la salida para un recorte de la webcam de muñeca.
//
// Entrada: recorte RGBA de 96 × 96 px centrado donde se espera el pad. Se reduce a 48 × 48 (promedio 2 × 2),
// se normaliza por canal y pasa por 3 convoluciones 3 × 3 (ReLU y máximo 2 × 2) y 2 capas densas.
// Salida: probabilidad de que haya tinta y dónde está el centro del punto respecto del centro del PAD
// (px del recorte de 96): la red encuentra sola el pad y el punto.

function conv3x3(x, c, h, w, pesos, sesgo, f) {
  // x: Float32Array (c, h, w); pesos: (c·9, f) por filas; salida (f, h, w) con relleno 1, ReLU y máximo 2 × 2.
  const z = new Float32Array(f * h * w);
  for (let o = 0; o < f; o++) z.fill(sesgo[o], o * h * w, (o + 1) * h * w);
  for (let ci = 0; ci < c; ci++) {
    for (let ky = 0; ky < 3; ky++) {
      for (let kx = 0; kx < 3; kx++) {
        const fila = (ci * 9 + ky * 3 + kx) * f;
        for (let y = 0; y < h; y++) {
          const yy = y + ky - 1;
          if (yy < 0 || yy >= h) continue;
          for (let xx0 = 0; xx0 < w; xx0++) {
            const xx = xx0 + kx - 1;
            if (xx < 0 || xx >= w) continue;
            const v = x[(ci * h + yy) * w + xx];
            if (v === 0) continue;
            for (let o = 0; o < f; o++) z[(o * h + y) * w + xx0] += v * pesos[fila + o];
          }
        }
      }
    }
  }
  const h2 = h / 2, w2 = w / 2, out = new Float32Array(f * h2 * w2);
  for (let o = 0; o < f; o++) {
    for (let y = 0; y < h2; y++) {
      for (let xx = 0; xx < w2; xx++) {
        const i = (o * h + 2 * y) * w + 2 * xx;
        out[(o * h2 + y) * w2 + xx] = Math.max(0, z[i], z[i + 1], z[i + w], z[i + w + 1]);
      }
    }
  }
  return out;
}

function densa(x, pesos, sesgo, nOut, relu) {
  const y = Float32Array.from(sesgo);
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    if (v === 0) continue;
    for (let o = 0; o < nOut; o++) y[o] += v * pesos[i * nOut + o];
  }
  if (relu) for (let o = 0; o < nOut; o++) y[o] = Math.max(0, y[o]);
  return y;
}

export class CnnPuntos {
  constructor(modelo) {
    this.m = modelo;
    this.c = Object.fromEntries(Object.entries(modelo.capas).map(([k, v]) => [k, Float32Array.from(v.valores)]));
  }

  static async cargar(url = '/modelos/estacion/cnn_puntos.json') {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`No se pudo cargar la red convolucional (${r.status}).`);
    return new CnnPuntos(await r.json());
  }

  // rgb: datos del recorte de 96 × 96 (RGBA si canales = 4, RGB si 3). Devuelve { prob, du, dv, salida }.
  predecir(rgb, canales = 4) {
    const { media, desv, escala } = this.m, x = new Float32Array(3 * 48 * 48);
    for (let c = 0; c < 3; c++) {
      for (let y = 0; y < 48; y++) {
        for (let xx = 0; xx < 48; xx++) {
          let s = 0;
          for (const [dy, dx] of [[0, 0], [0, 1], [1, 0], [1, 1]]) s += rgb[((2 * y + dy) * 96 + 2 * xx + dx) * canales + c];
          x[(c * 48 + y) * 48 + xx] = (s / 4 / 255 - media[c]) / desv[c];
        }
      }
    }
    const k = this.c;
    let h = conv3x3(x, 3, 48, 48, k.c1, k.b1, 8);
    h = conv3x3(h, 8, 24, 24, k.c2, k.b2, 16);
    h = conv3x3(h, 16, 12, 12, k.c3, k.b3, 32);
    const a = densa(h, k.d1, k.e1, 32, true), y = densa(a, k.d2, k.e2, 3, false);
    return { prob: 1 / (1 + Math.exp(-y[0])), du: y[1] * escala, dv: y[2] * escala, salida: Array.from(y) };
  }
}
