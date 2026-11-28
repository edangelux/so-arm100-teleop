// Corrección de herramienta para cualquier efector. El RAPID de la app no aplica tooldata: un
// robtarget es siempre la punta de la pinza original, a 90 mm del origen de la pinza. Aquí se calcula
// el robtarget que deja la punta del marcador en un punto dado, y la punta real para una postura.
// El efector se describe por su punta en el marco de la pinza fija (h.punta, mm).
import * as THREE from 'three';
import { marcoHerramienta, GRADO } from '../programa/movimiento.js';
import { HERRAMIENTA } from './disposicion.js';

const TCP_ORIGINAL = 90;   // mm, End_Effector_Joint del URDF

// Vector (m) de la punta de la pinza original a la punta del marcador. La punta está en h.punta =
// [x, y, z] del marco de la pinza: −y es el eje de la pinza; x y z se mueven con J5.
// El marco de la app gira con J5 al revés que la pinza física: entre ambos hay 2·J5.
function desplazamiento(f, q5, h) {
  const [px, py, pz] = h.punta, c2 = Math.cos(2 * q5), s2 = Math.sin(2 * q5);
  const gx = f.x.clone().multiplyScalar(c2).addScaledVector(f.y, -s2);
  const gz = f.x.clone().multiplyScalar(s2).addScaledVector(f.y, c2);
  return f.z.clone().multiplyScalar((-py - TCP_ORIGINAL) / 1000).addScaledVector(gx, px / 1000).addScaledVector(gz, pz / 1000);
}

// Robtarget [x, y, z, cabeceo, giro] (mm y grados) que lleva la punta a p = [x, y, z] mm.
export function robtargetPunta(p, h = HERRAMIENTA) {
  const v = new THREE.Vector3(p[0] / 1000, p[1] / 1000, p[2] / 1000);
  let q = v.clone();
  for (let i = 0; i < 10; i++) {
    const f = marcoHerramienta(q, h.cab * GRADO, h.giro * GRADO);
    q = v.clone().sub(desplazamiento(f, h.giro * GRADO, h));
  }
  return [q.x * 1000, q.y * 1000, q.z * 1000, h.cab, h.giro];
}

// Punta del marcador (m, marco de la base) para una postura articular q (rad).
export function puntaMarcador(cadena, q, h = HERRAMIENTA) {
  const { p, cab } = cadena.pose(q);
  return new THREE.Vector3().copy(p).add(desplazamiento(marcoHerramienta(p, cab, q[4]), q[4], h));
}

// Dirección del eje de la herramienta (hacia la punta) en el marco de la base.
export function ejeHerramienta(p, h = HERRAMIENTA) {
  return marcoHerramienta({ x: p[0] / 1000, y: p[1] / 1000 }, h.cab * GRADO, h.giro * GRADO).z;
}

// Punto de la punta del marcador en el marco de la pinza (Fixed_Gripper), en mm.
export const puntaEnPinza = (h = HERRAMIENTA) => h.punta.slice();

// Marco de la pinza (origen en mm y ejes) cuando la punta está en `punta` con la orientación de h.
// Con giro 0: x de la pinza = x de la herramienta, y de la pinza = −z (eje hacia la punta), z = y.
export function marcoPinza(punta, h = HERRAMIENTA) {
  // La orientación depende de la posición de la muñeca (la punta de la pinza original), no de la del
  // marcador: con la punta corrida a un costado, como el soporte en J5, no son la misma.
  const tcp = robtargetPunta(punta, h);
  const f = marcoHerramienta({ x: tcp[0] / 1000, y: tcp[1] / 1000 }, h.cab * GRADO, h.giro * GRADO);
  // Con J5 ≠ 0 los ejes x y z de la pinza giran 2·J5 respecto de los del marco de la app (como en desplazamiento).
  const c2 = Math.cos(2 * h.giro * GRADO), s2 = Math.sin(2 * h.giro * GRADO);
  const ejes = {
    x: f.x.clone().multiplyScalar(c2).addScaledVector(f.y, -s2),
    y: f.z.clone().negate(),
    z: f.x.clone().multiplyScalar(s2).addScaledVector(f.y, c2),
  };
  const [px, py, pz] = puntaEnPinza(h);
  const o = new THREE.Vector3(...punta).addScaledVector(ejes.x, -px).addScaledVector(ejes.y, -py).addScaledVector(ejes.z, -pz);
  const aBase = (v) => o.clone().addScaledVector(ejes.x, v[0]).addScaledVector(ejes.y, v[1]).addScaledVector(ejes.z, v[2]);
  return { o, ejes, aBase };
}
