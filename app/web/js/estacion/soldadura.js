// Modelo del proceso de unión. La estación es un gemelo digital: EF-MAR lleva un marcador,
// pero en la escena cada contacto deja una unión de soldadura con su volumen y su desvío.
// Así se ejercita el ciclo completo de visión, clasificación y retrabajo.

export const CLASES = ['buena', 'insuficiente', 'exceso', 'desplazada'];
export const R_NOMINAL = 2.5;          // mm: radio de una unión buena con el tiempo nominal
export const T_NOMINAL = 1.5;          // s de contacto que dan el volumen nominal

// Generador pseudoaleatorio con semilla (mulberry32): las corridas se pueden repetir.
export function azar(semilla = 1) {
  let a = semilla >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  u.normal = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
  return u;
}

// Clase verdadera de una unión según su geometría (radio y desvío en mm).
export function etiquetar({ radio, desvio }) {
  if (desvio >= 1.2) return 3;
  if (radio < 1.9) return 1;
  if (radio > 3.1) return 2;
  return 0;
}

const radioDesdeVolumen = (v) => R_NOMINAL * Math.cbrt(Math.max(v, 0.01));

// Forma una unión. rendimiento: fracción del estaño que llega (baja si la punta se ensucia).
// contacto: si la punta no apoyó, casi no hay unión. punta: dónde apoyó la punta respecto del
// centro del pad (mm, marco de la placa): el error real de posición del brazo corre la unión.
export function formarUnion(tiempo, u, { rendimiento = 1, contacto = true, punta = [0, 0] } = {}) {
  let v = (tiempo / T_NOMINAL) * rendimiento * (1 + 0.12 * u.normal());
  const r = u();
  if (r < 0.05) v *= 0.3;                 // falla de alimentación: unión insuficiente
  else if (r < 0.09) v *= 2.8;            // doble alimentación: exceso
  if (!contacto) v *= 0.1;
  const ang = 2 * Math.PI * u();
  const d = u() < 0.05 ? 1.4 + u() * 1.2 : Math.abs(0.35 * u.normal());   // vibración ocasional
  const union = { volumen: v, radio: radioDesdeVolumen(v), dx: punta[0] + d * Math.cos(ang), dy: punta[1] + d * Math.sin(ang) };
  union.desvio = Math.hypot(union.dx, union.dy);
  union.clase = etiquetar(union);
  return union;
}

// Retrabajo según el defecto detectado: aportar estaño, quitar con malla o refundir en el centro.
export function retrabajar(union, claseDetectada, tiempo, u) {
  const r = { ...union };
  if (claseDetectada === 1) r.volumen += (tiempo / T_NOMINAL) * 0.8 * (1 + 0.1 * u.normal());
  if (claseDetectada === 2) r.volumen *= 0.45;
  if (claseDetectada === 3) { r.dx *= 0.15; r.dy *= 0.15; r.volumen *= 1.05; }
  r.radio = radioDesdeVolumen(r.volumen);
  r.desvio = Math.hypot(r.dx, r.dy);
  r.clase = etiquetar(r);
  return r;
}

// Muestra equilibrada para entrenar: parámetros de cada clase lejos de los bordes ambiguos.
export function muestraDeClase(clase, u) {
  const ang = 2 * Math.PI * u();
  const radio = [2.05 + 0.9 * u(), 0.9 + 0.85 * u(), 3.25 + 0.8 * u(), 2.05 + 0.9 * u()][clase];
  const desvio = clase === 3 ? 1.35 + 1.2 * u() : 0.9 * u() * (clase === 2 ? 0.8 : 1);
  return { radio, volumen: (radio / R_NOMINAL) ** 3, dx: desvio * Math.cos(ang), dy: desvio * Math.sin(ang), desvio, clase };
}
