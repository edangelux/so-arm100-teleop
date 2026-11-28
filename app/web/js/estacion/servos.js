// Servos reales del brazo (Feetech STS3215): la postura que alcanza el brazo no es la mandada.
//   · Descalibración: el cero de cada servo quedó corrido al calibrar (σ = SERVO.calibracion).
//   · Juego de engranes (≤ 0,5°): la salida cae hacia donde tira la gravedad; en las articulaciones
//     sin carga (J1, J5) queda atrás del último movimiento.
//   · Resolución del codificador de 12 bits (0,088°).
// También calcula el par de gravedad en cada articulación con las masas del URDF.
import * as THREE from 'three';
import { BRAZO } from '../cinematica.js';
import { SERVO, HERRAMIENTA, CAM_EFECTOR } from './disposicion.js';

const RAD = Math.PI / 180, G = 9.81;
const CADENA = ['Shoulder_Rotation_Pitch', 'Upper_Arm', 'Lower_Arm', 'Wrist_Pitch_Roll', 'Fixed_Gripper'];

// Carga de la herramienta en el marco Fixed_Gripper (mm, kg): la del efector activo (disposicion.js)
// más la webcam de muñeca (≈ 60 g sin su pinza [propuesta]) y su soporte impreso (la escuadra en J5: 11,5 g macizo; en el EF-MAR ≈ 14 g [propuesta]).
// Con el soporte Sharpie en J5 la pinza original se retira: su masa del URDF no cuenta.
function carga(h) {
  return [...h.carga, { m: CAM_EFECTOR.masa ?? 0.06, c: h.camara.posF }, h.camara.soporte ?? { m: 0.014, c: h.camara.posF.map((v) => v * 0.7) }];
}

// Par de gravedad (N·m) en cada una de las 5 articulaciones y centro de masa del brazo (m).
export function paresGravedad(cadena, q, h = HERRAMIENTA) {
  const E = cadena.marcosEslabones([...q, 0]), F = cadena.fk(q), modelo = cadena.modelo;
  const eslabones = h.reemplazaPinza ? CADENA.slice(0, 4) : CADENA;
  const masas = eslabones.map((n, i) => ({ i, m: modelo.eslabones[n].masa, p: new THREE.Vector3(...modelo.eslabones[n].cdm).applyMatrix4(E[n]) }));
  for (const c of carga(h)) masas.push({ i: 4, m: c.m, p: new THREE.Vector3(...c.c.map((v) => v / 1000)).applyMatrix4(E.Fixed_Gripper) });
  const peso = new THREE.Vector3(), brazo = new THREE.Vector3();
  const tau = BRAZO.map((nombre, k) => {
    const j = cadena.cadena.find((x) => x.nombre === nombre);
    const o = new THREE.Vector3().setFromMatrixPosition(F[nombre]);
    const eje = new THREE.Vector3(...j.eje).normalize().transformDirection(F[nombre]);
    let t = 0;
    for (const x of masas) if (x.i >= k) t += brazo.subVectors(x.p, o).cross(peso.set(0, 0, -x.m * G)).dot(eje);
    return t;
  });
  const total = masas.reduce((s, x) => s + x.m, 0);
  const cdm = masas.reduce((s, x) => s.addScaledVector(x.p, x.m), new THREE.Vector3()).multiplyScalar(1 / total);
  return { tau, cdm, masa: total };
}

export class ModeloServos {
  // u: azar con .normal(); real = false deja el brazo ideal (postura mandada = alcanzada).
  constructor(cadena, u, { calibracion = SERVO.calibracion, juego = SERVO.juego, real = true } = {}) {
    this.cadena = cadena;
    this.real = real;
    this.juego = juego * RAD;
    this.desfase = BRAZO.map(() => calibracion * RAD * u.normal());
    this.ultimo = null;
    this.sentido = BRAZO.map(() => 1);
  }

  // Postura alcanzada (rad) para una postura mandada (rad, 5 articulaciones).
  alcanzada(q) {
    if (!this.real) return q.slice(0, 5);
    const res = SERVO.resolucion * RAD;
    if (this.ultimo) q.forEach((v, k) => { if (k < 5 && Math.abs(v - this.ultimo[k]) > 1e-7) this.sentido[k] = Math.sign(v - this.ultimo[k]); });
    this.ultimo = q.slice(0, 5);
    const { tau } = paresGravedad(this.cadena, q);
    return q.slice(0, 5).map((v, k) => {
      const lado = Math.abs(tau[k]) > 0.02 ? Math.sign(tau[k]) : -this.sentido[k];
      return Math.round((v + this.desfase[k]) / res) * res + lado * this.juego / 2;
    });
  }
}
