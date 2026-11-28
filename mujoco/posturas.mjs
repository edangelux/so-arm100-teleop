// Posturas del brazo que la app usa para marcar los 8 pads con el soporte Sharpie en J5, calculadas con la
// MISMA cinemática que la estación (cinematica.js · ikPose, herramienta.js · robtargetPunta). MuJoCo las
// ejecuta después con física (mujoco/estacion.py).
//
//   node mujoco/posturas.mjs [efector, sharpie-j5]      → mujoco/posturas.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cadena } from '../pruebas/js/comun.js';
import { robtargetPunta, puntaMarcador } from '../app/web/js/estacion/herramienta.js';
import { puntoInspeccion } from '../app/web/js/estacion/rapid.js';
import { PLACA, PUESTO, BANDA, Z_PLACA, HERRAMIENTA, ESPERA, elegirEfector } from '../app/web/js/estacion/disposicion.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const ef = process.argv[2] ?? 'sharpie-j5';
elegirEfector(ef);
const RAD = Math.PI / 180;
const ik = (p, q0) => {
  const t = robtargetPunta(p, HERRAMIENTA);
  const r = cadena.ikPose({ x: t[0] / 1000, y: t[1] / 1000, z: t[2] / 1000 }, t[3] * RAD, t[4] * RAD, q0);
  if (!r.alcanzado) throw new Error(`La app no alcanza (${p.map((v) => v.toFixed(1))}) mm: error ${(r.error * 1000).toFixed(2)} mm.`);
  return r.q;
};
let q0 = ESPERA.map((g) => g * RAD);
const pads = PLACA.pads.map(([lx, ly], i) => {
  const p = [PUESTO.xCentro + lx, BANDA.y + ly, Z_PLACA];
  // Descenso de la búsqueda de contacto: de 4 mm arriba a 3 mm abajo (como rapid.js · busqueda), cada 0,25 mm.
  const bajada = [];
  for (let dz = 4; dz >= -3 - 1e-9; dz -= 0.25) {
    const q = ik([p[0], p[1], p[2] + dz], q0);
    q0 = q;
    bajada.push({ dz: Math.round(dz * 100) / 100, q: Array.from(q).slice(0, 5), punta: puntaMarcador(cadena, q).multiplyScalar(1000).toArray() });
  }
  // Postura desde la que la webcam de muñeca mide el pad (la punta retirada sobre su eje, como rapid.js).
  const pi = puntoInspeccion(p, HERRAMIENTA), qi = ik(pi, q0);
  return { k: i + 1, p, bajada, inspeccion: { q: Array.from(qi).slice(0, 5), punta: puntaMarcador(cadena, qi).multiplyScalar(1000).toArray() } };
});
const E = cadena.marcosEslabones([...pads[0].bajada[0].q, 0]);
const salida = {
  efector: ef, herramienta: { punta: HERRAMIENTA.punta, eje: HERRAMIENTA.eje, carga: HERRAMIENTA.carga, camara: HERRAMIENTA.camara, contacto: HERRAMIENTA.contacto },
  zPlaca: Z_PLACA, placa: { largo: PLACA.largo, ancho: PLACA.ancho, espesor: PLACA.espesor, centro: [PUESTO.xCentro, BANDA.y] },
  // Para comprobar que MuJoCo arma el mismo brazo: el marco de la pinza fija en la primera postura (mm).
  control: { q: pads[0].bajada[0].q, pinza: [E.Fixed_Gripper.elements[12] * 1000, E.Fixed_Gripper.elements[13] * 1000, E.Fixed_Gripper.elements[14] * 1000] },
  pads,
};
fs.writeFileSync(path.join(AQUI, 'posturas.json'), JSON.stringify(salida));
console.log(`${pads.length} pads × ${pads[0].bajada.length} posturas · efector ${ef} · pinza en la primera: ${salida.control.pinza.map((v) => v.toFixed(2)).join(', ')} mm`);
