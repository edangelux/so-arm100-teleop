// Aprendizaje automático de la inspección (AOI): características de la imagen de cada unión y una
// red neuronal pequeña (una capa oculta ReLU y salida softmax) entrenada en la propia aplicación,
// sin GPU ni bibliotecas externas.
import { mapaMateriales, MATERIAL, componentes } from './vision.js';

export const NOMBRES_CARACTERISTICAS = ['área de soldadura (mm²)', 'radio equivalente (mm)', 'desvío del centro (mm)',
  'cobre visible (mm²)', 'alcance máximo (mm)', 'agujero visible (mm²)', 'brillo de la soldadura'];

// Vector de características de un recorte centrado en el pad. mmPx: mm por píxel en el recorte.
export function caracteristicas(rec, mmPx) {
  const mapa = mapaMateriales(rec), n = rec.ancho, c = (n - 1) / 2, a2 = mmPx * mmPx;
  // La soldadura brilla distinto según la luz y las sombras del brazo: se toma como soldadura todo lo
  // que no es máscara verde, cobre ni agujero (en el recorte, alrededor del pad, no hay otra cosa).
  for (let i = 0; i < mapa.length; i++) if (mapa[i] === MATERIAL.otro) mapa[i] = MATERIAL.soldadura;
  const comps = componentes(mapa, n, n, MATERIAL.soldadura, 2);
  // La unión es el componente de soldadura más grande cerca del centro.
  const s = comps.filter((k) => Math.hypot(k.cx - c, k.cy - c) * mmPx < 4.5).sort((p, q) => q.area - p.area)[0];
  let cobre = 0, hueco = 0, alcance = 0, brillo = 0;
  for (let i = 0; i < mapa.length; i++) {
    const x = i % n, y = (i - x) / n, r = Math.hypot(x - c, y - c) * mmPx;
    if (mapa[i] === MATERIAL.cobre && r < 2.6) cobre++;
    if (mapa[i] === MATERIAL.oscuro && r < 0.9) hueco++;
  }
  if (s) {
    for (let y = s.y0; y <= s.y1; y++) {
      for (let x = s.x0; x <= s.x1; x++) {
        const i = y * n + x;
        if (mapa[i] !== MATERIAL.soldadura) continue;
        alcance = Math.max(alcance, Math.hypot(x - s.cx, y - s.cy) * mmPx);
        brillo += (rec.datos[4 * i] + rec.datos[4 * i + 1] + rec.datos[4 * i + 2]) / 765;
      }
    }
    brillo /= s.area;
  }
  const area = s ? s.area * a2 : 0;
  return [area, Math.sqrt(area / Math.PI), s ? Math.hypot(s.cx - c, s.cy - c) * mmPx : 3, cobre * a2, alcance, hueco * a2, brillo];
}

// Red neuronal: entrada → oculta (ReLU) → softmax. Inicialización y orden de los lotes con semilla.
export class RedNeuronal {
  constructor(entradas, ocultas, clases, u) {
    const w = (f, c, s) => Array.from({ length: f }, () => Array.from({ length: c }, () => (u() * 2 - 1) * s));
    this.W1 = w(ocultas, entradas, Math.sqrt(6 / (entradas + ocultas)));
    this.b1 = new Array(ocultas).fill(0);
    this.W2 = w(clases, ocultas, Math.sqrt(6 / (ocultas + clases)));
    this.b2 = new Array(clases).fill(0);
    this.media = new Array(entradas).fill(0);
    this.escala = new Array(entradas).fill(1);
    this.u = u;
  }

  normalizar(x) { return x.map((v, j) => (v - this.media[j]) / this.escala[j]); }

  adelante(xn) {
    const h = this.W1.map((f, i) => Math.max(0, f.reduce((s, w, j) => s + w * xn[j], this.b1[i])));
    const z = this.W2.map((f, i) => f.reduce((s, w, j) => s + w * h[j], this.b2[i]));
    const m = Math.max(...z), e = z.map((v) => Math.exp(v - m)), t = e.reduce((a, b) => a + b, 0);
    return { h, p: e.map((v) => v / t) };
  }

  predecir(x) {
    const { p } = this.adelante(this.normalizar(x));
    const clase = p.indexOf(Math.max(...p));
    return { clase, confianza: p[clase], p };
  }

  // Descenso por gradiente con lotes, entropía cruzada y regularización L2. Devuelve la pérdida por época.
  entrenar(X, y, { epocas = 250, lr = 0.05, lote = 32, l2 = 1e-4 } = {}) {
    const d = X[0].length;
    for (let j = 0; j < d; j++) {
      const col = X.map((x) => x[j]), m = col.reduce((a, b) => a + b, 0) / col.length;
      this.media[j] = m;
      this.escala[j] = Math.sqrt(col.reduce((a, b) => a + (b - m) ** 2, 0) / col.length) || 1;
    }
    const Xn = X.map((x) => this.normalizar(x)), idx = X.map((_, i) => i), perdidas = [];
    for (let ep = 0; ep < epocas; ep++) {
      for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(this.u() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
      let perdida = 0;
      for (let k = 0; k < idx.length; k += lote) {
        const parte = idx.slice(k, k + lote);
        const gW1 = this.W1.map((f) => f.map(() => 0)), gb1 = this.b1.map(() => 0);
        const gW2 = this.W2.map((f) => f.map(() => 0)), gb2 = this.b2.map(() => 0);
        for (const i of parte) {
          const { h, p } = this.adelante(Xn[i]);
          perdida -= Math.log(Math.max(p[y[i]], 1e-12));
          const dz = p.map((v, c) => v - (c === y[i] ? 1 : 0));
          const dh = h.map((hv, j) => (hv > 0 ? this.W2.reduce((s, f, c) => s + f[j] * dz[c], 0) : 0));
          dz.forEach((g, c) => { gb2[c] += g; h.forEach((hv, j) => { gW2[c][j] += g * hv; }); });
          dh.forEach((g, j) => { gb1[j] += g; Xn[i].forEach((xv, m) => { gW1[j][m] += g * xv; }); });
        }
        const s = lr / parte.length;
        this.W2.forEach((f, c) => f.forEach((w, j) => { f[j] = w - s * gW2[c][j] - lr * l2 * w; }));
        this.b2.forEach((b, c) => { this.b2[c] = b - s * gb2[c]; });
        this.W1.forEach((f, j) => f.forEach((w, m) => { f[m] = w - s * gW1[j][m] - lr * l2 * w; }));
        this.b1.forEach((b, j) => { this.b1[j] = b - s * gb1[j]; });
      }
      perdidas.push(perdida / idx.length);
    }
    return perdidas;
  }

  // Para la memoria (memoria.js): pesos y normalización.
  estado() { return { W1: this.W1, b1: this.b1, W2: this.W2, b2: this.b2, media: this.media, escala: this.escala }; }
  restaurar(e) {
    const vec = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
    const mat = (m, f, c) => Array.isArray(m) && m.length === f && m.every((r) => vec(r, c));
    const [o, d, k] = [this.W1.length, this.W1[0].length, this.W2.length];
    if (!e || !mat(e.W1, o, d) || !vec(e.b1, o) || !mat(e.W2, k, o) || !vec(e.b2, k) || !vec(e.media, d) || !vec(e.escala, d)) return false;
    for (const c of ['W1', 'W2']) this[c] = e[c].map((r) => [...r]);
    for (const c of ['b1', 'b2', 'media', 'escala']) this[c] = [...e[c]];
    return true;
  }
}

// Detector de anomalías en línea para una señal de sensor (aquí, el hundimiento del carro al
// soldar). Aprende media y desviación con las lecturas normales (algoritmo de Welford) y marca
// las que se alejan más de `umbral` desviaciones. Las anomalías no contaminan lo aprendido.
export class DetectorAnomalias {
  // resolucion: paso del sensor (mm). Una lectura cuantizada no puede tener menos dispersión que
  // resolución/√12, así que la desviación nunca baja de ahí (evita falsas alarmas por un paso).
  constructor({ umbral = 3.5, minimo = 20, resolucion = 0 } = {}) { Object.assign(this, { umbral, minimo, resolucion, n: 0, media: 0, m2: 0 }); }
  get desviacion() { return this.n > 1 ? Math.sqrt(this.m2 / (this.n - 1) + this.resolucion ** 2 / 12) : 0; }
  // Devuelve { anomalia, z } y, si la lectura es normal (o aún aprende), la incorpora.
  // Con pocas lecturas la desviación estimada es poco fiable: el umbral sube como 3/√n.
  observar(x) {
    const z = this.n >= this.minimo && this.desviacion > 0 ? (x - this.media) / this.desviacion : 0;
    const anomalia = Math.abs(z) > this.umbral + 3 / Math.sqrt(Math.max(this.n, 1));
    if (!anomalia) { this.n++; const d = x - this.media; this.media += d / this.n; this.m2 += d * (x - this.media); }
    return { anomalia, z };
  }

  // Para la memoria (memoria.js): lo aprendido son la cuenta, la media y la suma de cuadrados.
  estado() { return { n: this.n, media: this.media, m2: this.m2 }; }
  restaurar(e) {
    if (!e || ![e.n, e.media, e.m2].every(Number.isFinite) || e.n < 0 || e.m2 < 0) return false;
    Object.assign(this, { n: e.n, media: e.media, m2: e.m2 });
    return true;
  }
}

// Matriz de confusión (filas: clase real; columnas: predicha) y exactitud.
export function evaluar(red, X, y, clases) {
  const m = Array.from({ length: clases }, () => new Array(clases).fill(0));
  X.forEach((x, i) => { m[y[i]][red.predecir(x).clase]++; });
  const bien = m.reduce((s, f, i) => s + f[i], 0);
  return { matriz: m, exactitud: bien / X.length };
}

// Separa índices en entrenamiento y prueba, mezclados con semilla.
export function partir(n, fraccionPrueba, u) {
  const idx = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(u() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  const k = Math.round(n * fraccionPrueba);
  return { prueba: idx.slice(0, k), entrenamiento: idx.slice(k) };
}
