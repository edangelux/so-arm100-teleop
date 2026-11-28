// Machine learning del error de posicionamiento: un proceso gaussiano aprende, placa tras placa, la
// corrección que mide la webcam de muñeca en cada punto de la mesa.
//
// Esa corrección junta dos errores que se repiten: el del brazo (descalibración y juego de sus servos, que
// dependen de la postura) y el de la cámara externa (su montaje está fijo). Como las placas llegan siempre
// al mismo puesto, la corrección de un pad se parece mucho a la que tuvo ese pad en placas anteriores.
// El modelo la predice CON SU INCERTIDUMBRE: donde está seguro no hace falta medir, y la estación sólo
// verifica unos pocos pads. Si la verificación no coincide (se golpeó el brazo, se movió la cámara), el
// modelo deja de usarse y se miden todos.
//
// Regresión de proceso gaussiano (Rasmussen y Williams, 2006, cap. 2) con núcleo exponencial cuadrático
// sobre (x, y) en mm, una salida por eje con la misma matriz y ruido de observación σn.

function cholesky(A) {
  const n = A.length, L = A.map(() => new Float64Array(n));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      if (i === j) { if (s <= 0) throw new Error('La matriz del proceso gaussiano no es definida positiva.'); L[i][i] = Math.sqrt(s); } else L[i][j] = s / L[j][j];
    }
  }
  return L;
}
// Resuelve L·Lᵀ·x = b.
function resolver(L, b) {
  const n = L.length, y = new Float64Array(n), x = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i][k] * y[k]; y[i] = s / L[i][i]; }
  for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k]; x[i] = s / L[i][i]; }
  return x;
}

export class ErrorBrazo {
  // largo: escala del núcleo (mm); sigmaF: desviación a priori de la corrección (mm); sigmaN: ruido de una
  // medición de la webcam de muñeca (mm); maximo: observaciones que se guardan (las más nuevas).
  constructor({ largo = 25, sigmaF = 3, sigmaN = 0.15, maximo = 120 } = {}) {
    Object.assign(this, { largo, sigmaF, sigmaN, maximo });
    this.x = []; this.y = [];
    this.L = null;
  }

  get n() { return this.x.length; }

  nucleo(a, b) { const d2 = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2; return this.sigmaF ** 2 * Math.exp(-d2 / (2 * this.largo ** 2)); }

  // Agrega una observación: en el punto p = [x, y] (mm) la corrección medida fue d = [dx, dy] (mm).
  observar(p, d) {
    this.x.push([p[0], p[1]]); this.y.push([d[0], d[1]]);
    if (this.x.length > this.maximo) { this.x.shift(); this.y.shift(); }
    this.L = null;
  }

  olvidar() { this.x = []; this.y = []; this.L = null; }

  // Para la memoria (memoria.js): las observaciones bastan, el modelo se vuelve a ajustar al predecir.
  estado() { return { x: this.x, y: this.y }; }
  restaurar(e) {
    const ok = (v) => Array.isArray(v) && v.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite));
    if (!e || !ok(e.x) || !ok(e.y) || e.x.length !== e.y.length) return false;
    this.x = e.x.slice(-this.maximo).map((p) => [...p]); this.y = e.y.slice(-this.maximo).map((p) => [...p]); this.L = null;
    return true;
  }

  ajustar() {
    const K = this.x.map((a, i) => this.x.map((b, j) => this.nucleo(a, b) + (i === j ? this.sigmaN ** 2 : 0)));
    this.L = cholesky(K);
    this.alfa = [0, 1].map((e) => resolver(this.L, this.y.map((v) => v[e])));
  }

  // Corrección esperada en p y su desviación (mm, la misma para los dos ejes).
  predecir(p) {
    if (!this.n) return { d: [0, 0], sigma: this.sigmaF };
    if (!this.L) this.ajustar();
    const k = this.x.map((a) => this.nucleo(a, p));
    const d = this.alfa.map((al) => k.reduce((s, v, i) => s + v * al[i], 0));
    const w = resolver(this.L, k), varianza = this.sigmaF ** 2 - k.reduce((s, v, i) => s + v * w[i], 0);
    return { d, sigma: Math.sqrt(Math.max(varianza, 0)) };
  }
}
