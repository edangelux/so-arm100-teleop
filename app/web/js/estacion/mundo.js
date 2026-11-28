// Mundo 3D de la estación de soldadura con componentes reales: mesa de la universidad, base de MDF,
// prensas en C, banda de escritorio con tope, sujetador y desviador movidos por servos SG90,
// sensores de 24 V PNP en módulos Festo (capacitivo Bernstein e inductivo Festo), barrera de luz Festo, torre de luces, caja de control, webcam en
// un perfil 20 × 20 o celular en trípode, y webcam genérica en la muñeca del efector elegido.
// Todo cuelga de escena.raiz: marco de la base del robot, en metros, z hacia arriba.
import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  MESA, ELEVADOR, Z_MESA, BANDA, PLACA, Z_PLACA, PUESTO, SALIDA, SG90, SENSOR, MODULO, HERRAMIENTA,
  CAM_EXTERNA, CAM_EFECTOR, PRENSAS, CONTROL, ELECTRICO, EFECTORES, CAMARAS_EXTERNAS,
} from './disposicion.js';
import { puntaEnPinza } from './herramienta.js';
import { Optica, desenfoque } from './optica.js';
import { azar } from './soldadura.js';

const M = 0.001;
const RAD = Math.PI / 180;
const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05, ...extra });
const MAT = {
  aluminio: mat(0xb9bec6, { metalness: 0.6, roughness: 0.35 }), tabla: mat(0x8d9096, { roughness: 0.8 }),
  mdf: mat(0xa8865a, { roughness: 0.9 }), inox: mat(0xc9ccd2, { metalness: 0.7, roughness: 0.3 }),
  oscuro: mat(0x2b2b2e, { roughness: 0.9 }), banda: mat(0x1d1d20, { roughness: 0.95 }), petg: mat(0xff8a2a, { roughness: 0.5 }),
  pla: mat(0x3a7bd5, { roughness: 0.55 }), sg90: mat(0x2f62c8, { roughness: 0.5 }),
  placa: mat(0x1e6e3c, { roughness: 0.55 }), cobre: mat(0xd08a45, { metalness: 0.5, roughness: 0.35 }),
  agujero: mat(0x0a0a0a, { roughness: 1 }), chip: mat(0x161616, { roughness: 0.7 }),
  soldadura: mat(0xd9dbe2, { metalness: 0.9, roughness: 0.18 }), acero: mat(0x9aa0a8, { metalness: 0.8, roughness: 0.3 }),
  laton: mat(0xc8a24a, { metalness: 0.8, roughness: 0.3 }), madera: mat(0xdcb983, { roughness: 0.85 }), nylon: mat(0xf1eee4, { roughness: 0.7 }),
  sharpie: mat(0x9a9aa2, { roughness: 0.5 }), negro: mat(0x111111, { roughness: 0.6 }), suelo: mat(0x3a3646, { roughness: 1 }),
  tinta: mat(0x070709, { roughness: 0.35, metalness: 0.0, polygonOffset: true, polygonOffsetFactor: -2 }),
  verdeCaja: mat(0x2f8f4f), rojoCaja: mat(0xb03030), camara: mat(0x24242a, { roughness: 0.4 }),
};

function caja(dx, dy, dz, material, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(dx * M, dy * M, dz * M), material);
  m.position.set(x * M, y * M, z * M);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cilindro(r, h, material, x, y, z, eje = 'z', seg = 24) {
  const g = new THREE.CylinderGeometry(r * M, r * M, h * M, seg);
  if (eje === 'z') g.rotateX(Math.PI / 2); else if (eje === 'x') g.rotateZ(Math.PI / 2);
  const m = new THREE.Mesh(g, material);
  m.position.set(x * M, y * M, z * M);
  m.castShadow = true;
  return m;
}
const cilindroZ = (r, h, material, x, y, z, seg) => cilindro(r, h, material, x, y, z, 'z', seg);
// Las mismas, en mm, para lo que cuelga de un grupo que ya está en mm (efector, cámaras por dentro).
function cajaMm(dx, dy, dz, material, x, y, z, r = 0) {
  const g = r > 0 ? new RoundedBoxGeometry(dx, dy, dz, 3, Math.min(r, dx / 2, dy / 2, dz / 2)) : new THREE.BoxGeometry(dx, dy, dz);
  const m = new THREE.Mesh(g, material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cilindroMm(r, h, material, x, y, z, eje = 'z', seg = 24) {
  const g = new THREE.CylinderGeometry(r, r, h, seg);
  if (eje === 'z') g.rotateX(Math.PI / 2); else if (eje === 'x') g.rotateZ(Math.PI / 2);
  const m = new THREE.Mesh(g, material);
  m.position.set(x, y, z); m.castShadow = true;
  return m;
}
// Webcam USB genérica de 1080p sin marca, en mm: lente en el origen mirando a −y; cuerpo de 70 × 22 × 24
// detrás, cristal negro al frente, anillo del lente, LED de actividad y micrófonos. Sin su pinza de
// monitor: se le quita (va de espaldas en la U de la escuadra o en el soporte del perfil).
function webcamGenerica() {
  const g = new THREE.Group();
  const cuerpo = mat(0x2a2b30, { roughness: 0.45 }), cristal = mat(0x050608, { roughness: 0.08, metalness: 0.3 });
  g.add(cajaMm(70, 21, 24, cuerpo, 0, 11.5, 0, 6),
    cajaMm(58, 1.4, 17, cristal, 0, 0.9, 0, 3),
    cilindroMm(7, 1.6, mat(0x8d9199, { metalness: 0.8, roughness: 0.25 }), 0, 0.2, 0, 'y', 32),
    cilindroMm(5, 1.0, mat(0x0b1a2e, { roughness: 0.02, metalness: 0.6 }), 0, -0.3, 0, 'y', 32),
    cilindroMm(2.2, 0.6, mat(0x1d3d6b, { roughness: 0.02, metalness: 0.8 }), 0, -0.7, 0, 'y', 20),
    cilindroMm(0.9, 0.6, mat(0x30ff70, { emissive: 0x30ff70, emissiveIntensity: 1.5 }), 14, 0.1, 4, 'y', 12));
  for (const x of [-24, 24]) for (const dz of [-1.5, 0, 1.5]) g.add(cilindroMm(0.45, 0.6, MAT.negro, x, 0.1, dz, 'y', 8));
  return g;
}
// Módulo didáctico Festo con su sensor M12, en mm: cara activa del sensor en el origen mirando a +x; la placa
// base queda debajo (−z), paralela al eje, con la escuadra que aprieta el sensor entre dos tuercas y los
// bornes de 4 mm en el otro extremo. tipo: 'capacitivo' (PBT azul, Bernstein) o 'inductivo' (inox, tapa azul).
function moduloFesto(tipo, largo) {
  const g = new THREE.Group(), { largo: L, ancho: A, espesor: e, eje: h, retiro: r } = MODULO;
  const azulOsc = mat(0x1d2a4a, { roughness: 0.55 }), celeste = mat(0x4fb3e8, { roughness: 0.5 }), azul = mat(0x2f7fd0, { roughness: 0.45 });
  g.add(cajaMm(L, A, e, azulOsc, -r - L / 2, 0, -h - e / 2, 2),
    cajaMm(4, 32, h + 10, azulOsc, -r - 10, 0, -h / 2 + 5), cajaMm(22, 32, 4, azulOsc, -r - 19, 0, -h + 2),
    cajaMm(18, 14, 6, celeste, -r - 45, A / 2 - 9, -h + 3), cajaMm(26, 30, 0.4, mat(0xf2f2f2), -r - 70, -8, -h + 0.2));
  for (const dx of [-6, 6]) g.add(cilindroMm(10, 4, MAT.acero, -r - 10 + dx, 0, 0, 'x', 6));
  for (let i = 0; i < 5; i++) g.add(cilindroMm(4, 3, MAT.negro, -r - L + 12, -24 + 12 * i, -h + 1.5, 'z', 16), cilindroMm(2, 3.2, MAT.laton, -r - L + 12, -24 + 12 * i, -h + 1.6, 'z', 12));
  if (tipo === 'capacitivo') g.add(cilindroMm(6, 48, azul, -24, 0, 0, 'x', 24), cilindroMm(6.2, 20, MAT.inox, -58, 0, 0, 'x', 24));
  else g.add(cilindroMm(5.6, 5, azul, -2.5, 0, 0, 'x', 24), cilindroMm(6, largo - 9, MAT.inox, -5 - (largo - 9) / 2, 0, 0, 'x', 24), cilindroMm(5, 4, MAT.inox, -largo + 2, 0, 0, 'x', 20));
  const led = cilindroMm(1.6, 2, new THREE.MeshBasicMaterial({ color: 0x443a11 }), -largo + 6, 0, 6.2, 'z', 12);
  g.add(led, cable([[-largo - 2, 0, 0], [-largo - 14, 0, -6], [-r - 40, 18, -h + 2], [-r - 60, 20, -h + 1]], 0x8f949c, 2.2, 1));
  return { g, led };
}
// Coloca un grupo en mm con su +x en u y su +z en w (mundo, mm), con el origen en p.
function orientar(g, u, w, p) {
  const U = new THREE.Vector3(...u), W = new THREE.Vector3(...w), V = new THREE.Vector3().crossVectors(W, U);
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(U, V, W));
  g.position.set(...p);
  return g;
}
// Brida de nylon negra como lazo plano: esquinas (y, z) del rectángulo que abraza, en x.
function brida(esquinas, x) {
  const negro = mat(0x161616, { roughness: 0.6 }), out = [];
  for (let i = 0; i < 4; i++) {
    const [y1, z1] = esquinas[i], [y2, z2] = esquinas[(i + 1) % 4];
    out.push(barraMm([x, y1, z1], [x, y2, z2], 0.7, negro, 6));
  }
  out.push(cajaMm(4, 5, 4.5, negro, x, esquinas[1][0] + 1.5, 0, 1));   // cabeza de la brida
  return out;
}
// Subgrupo en mm dentro de un padre en metros (para armar piezas de palitos con medidas en mm).
function enMm(padre) {
  const g = new THREE.Group(); g.scale.setScalar(M); padre.add(g); return g;
}
// Barra recta (tubo) entre dos puntos en mm, para patas y columnas.
function barraMm(a, b, r, material, seg = 16) {
  const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), material);
  m.position.copy(va).add(vb).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.castShadow = true;
  return m;
}

// Cable como tubo suave por puntos (en mm × k): k = M para el grupo de la celda, 1 si el padre ya está
// en las unidades de los puntos (EF-MAR en mm, eslabones del robot en m).
function cable(puntos, color, r, k = M) {
  const curva = new THREE.CatmullRomCurve3(puntos.map((p) => new THREE.Vector3(...p).multiplyScalar(k)), false, 'catmullrom', 0.3);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curva, Math.max(24, puntos.length * 16), r * k, 8, false), mat(color, { roughness: 0.75 }));
  m.castShadow = true;
  return m;
}

// Piezas impresas diseñadas en SolidWorks (escuadra de la webcam, soporte del perfil y EF-MAR), en STL
// y en mm. pos: posición en las unidades del padre (mm × k); base: giro (columnas = adónde va cada eje
// de la pieza); k = M si el padre está en metros, 1 si ya está en mm (el efector).
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const BASE = {
  ciclica: new THREE.Matrix4().makeBasis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0)),     // x→y, y→z, z→x
  ciclicaInv: new THREE.Matrix4().makeBasis(V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)),  // x→z, y→x, z→y
  rx90: new THREE.Matrix4().makeRotationX(Math.PI / 2),                          // y→z, z→−y
  rxm90: new THREE.Matrix4().makeRotationX(-Math.PI / 2),                        // y→−z, z→y
};
// SolidWorks exporta el STL trasladado al octante positivo: se devuelve cada pieza a su origen con
// el mínimo de su caja envolvente en el modelo (mm).
const MINIMO = {
  'ef_mar_leva_s4.stl': [-2.5, -86, -15], 'ef_mar_soporte_d2f.stl': [-28, -85, -25], 'omron_d2f.stl': [-2.9, -80.4, -22.9],
  'escuadra_webcam.stl': [-87.48, -45.16, -13],
};
function pieza(archivo, material, padre, pos = [0, 0, 0], base = null, k = M) {
  const g = new THREE.Group();
  g.position.set(pos[0] * k, pos[1] * k, pos[2] * k);
  if (base) g.quaternion.setFromRotationMatrix(base);
  g.scale.setScalar(k);
  padre.add(g);
  new STLLoader().load(`/modelos/estacion/${archivo}`, (geo) => {
    // Sólo las exportadas por SolidWorks vienen trasladadas; las de trimesh (soporte en J5) no.
    if (!archivo.startsWith('sharpie_j5_') && !archivo.startsWith('acople_cr_')) {
      geo.computeBoundingBox();
      const [mx, my, mz] = MINIMO[archivo] ?? [0, 0, 0], b = geo.boundingBox.min;
      geo.translate(mx - b.x, my - b.y, mz - b.z);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, material); m.castShadow = true; m.receiveShadow = true; g.add(m);
  });
  return g;
}

// Servo SG90 (22,2 × 11,8 × 31 mm con orejas de 32,2 mm) con el eje de salida hacia +z local.
function sg90() {
  const g = new THREE.Group();
  g.add(caja(SG90.largo, SG90.ancho, 22.7, MAT.sg90, 0, 0, -22.7 / 2), caja(SG90.orejas, SG90.ancho, 2.5, MAT.sg90, 0, 0, -4.5),
    caja(SG90.largo, SG90.ancho, 4, MAT.sg90, 0, 0, 2), cilindroZ(2.4, 3, MAT.negro, -5.9, 0, 5.5));
  return g;
}

// Matriz de cámara (mm, marco de la base) que mira de pos a mira con «arriba» = up.
function matrizCamara(pos, mira, up) {
  const m = new THREE.Matrix4().lookAt(pos, mira, up);
  m.setPosition(pos);
  return m;
}

export class MundoEstacion {
  constructor(escena) {
    this.escena = escena;
    this.grupo = new THREE.Group();
    this.grupo.visible = false;
    escena.raiz.add(this.grupo);
    this.placas = [];
    this.senales = { di1: 0, di2: 0, di3: 1, di4: 0, do1: 0, do2: 0, do3: 0, do4: 0 };
    this.hundimiento = 0;
    this.bandaEncendida = false;
    this.cortinaAbierta = false;
    // Ángulos de los servos SG90 (grados): actual y objetivo. 0,1 s / 60° → 600 °/s.
    this.servos = { tope: { a: 70, obj: 70 }, sujetador: { a: 0, obj: 0 }, desviador: { a: 0, obj: 0 } };
    this.uCamara = azar(4242);
    this._mesa(); this._elevador(); this._prensas(); this._banda(); this._actuadores(); this._salida(); this._sensores();
    this._torre(); this._control(); this._camaras(); this._efector(); this._cables();
    this.aplicarConfig();
  }

  // ------------------------------------------------------------ construcción
  _mesa() {
    const g = new THREE.Group();
    const { largo, fondo, alto, cx, cy, tabla } = MESA;
    g.add(caja(largo, fondo, tabla, MAT.tabla, cx, cy, Z_MESA - tabla / 2));
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) g.add(caja(60, 60, alto - tabla, MAT.aluminio, cx + sx * (largo / 2 - 50), cy + sy * (fondo / 2 - 50), Z_MESA - tabla - (alto - tabla) / 2));
    for (const sy of [-1, 1]) g.add(caja(largo - 100, 40, 60, MAT.aluminio, cx, cy + sy * (fondo / 2 - 50), Z_MESA - alto + 160));
    const suelo = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), MAT.suelo);
    suelo.position.set(cx * M, cy * M, (Z_MESA - alto) * M);
    suelo.receiveShadow = true;
    g.add(suelo);
    this.grupo.add(g);
  }

  // Tablero de MDF de 18 mm bajo el robot, enrasado con el borde trasero de la mesa.
  _elevador() {
    const borde = MESA.cy + MESA.fondo / 2;
    this.grupo.add(caja(ELEVADOR.largo, ELEVADOR.fondo, ELEVADOR.espesor, MAT.mdf, 0, borde - ELEVADOR.fondo / 2, -ELEVADOR.espesor / 2));
  }

  // Dos prensas en C de 3": el tornillo baja sobre la pestaña de la base y la otra mordaza aprieta
  // por debajo de la tabla, detrás del borde trasero. Aprietan robot, MDF y mesa juntos.
  _prensas() {
    const hierro = mat(0x2456a6, { roughness: 0.5, metalness: 0.3 }), borde = MESA.cy + MESA.fondo / 2;
    const yS = borde + 18, zA = 40, zB = Z_MESA - MESA.tabla - 12;
    for (const x of PRENSAS.x) {
      const y0 = PRENSAS.y;
      this.grupo.add(
        caja(14, yS - y0 + 7, 12, hierro, x, (y0 + yS) / 2, zA),
        caja(14, 12, zA - zB + 12, hierro, x, yS, (zA + zB) / 2),
        caja(14, yS - borde + 30, 12, hierro, x, yS - (yS - borde + 30) / 2 + 6, zB),
        cilindroZ(4, zA - PRENSAS.zPestana + 8, MAT.acero, x, y0, (zA + PRENSAS.zPestana) / 2 + 4),
        cilindroZ(8, 4, MAT.acero, x, y0, PRENSAS.zPestana + 2),
        caja(36, 5, 5, MAT.acero, x, y0, zA + 10));
    }
  }

  // Banda de escritorio: cuerpo de aluminio de 100 mm, banda de PVC negra de 80 mm, rodillos en los
  // extremos, patas de acero inoxidable y motorreductor de 12 V en el extremo de salida.
  _banda() {
    const { y, x0, x1, ancho, anchoMarco, z } = BANDA, L = x1 - x0, cx = (x0 + x1) / 2;
    const g = new THREE.Group(), cuerpo = 28;
    g.add(caja(L, anchoMarco, cuerpo, MAT.aluminio, cx, y, z - 2 - cuerpo / 2));
    this.cinta = caja(L, ancho, 2, MAT.banda, cx, y, z - 1);
    g.add(this.cinta);
    for (const x of [x0, x1]) g.add(cilindro(13, ancho + 4, MAT.banda, x, y, z - 14, 'y'), cilindro(5, anchoMarco + 6, MAT.acero, x, y, z - 14, 'y'));
    const zPata = (Z_MESA + z - 2 - cuerpo) / 2, hPata = z - 2 - cuerpo - Z_MESA;
    for (const x of [x0 + 40, x1 - 40]) for (const s of [-1, 1]) g.add(caja(20, 2, hPata, MAT.inox, x, y + s * (anchoMarco / 2 + 1), zPata), caja(20, 30, 2, MAT.inox, x, y + s * (anchoMarco / 2 + 14), Z_MESA + 1));
    g.add(cilindro(18.5, 60, MAT.oscuro, x1 - 20, y - anchoMarco / 2 - 30, z - 16, 'y'), caja(30, 20, 20, MAT.oscuro, x1 - 60, y - anchoMarco / 2 - 10, z - 16));
    // Guía fija del lado del robot (ángulo de aluminio): contra ella aprieta el sujetador.
    g.add(caja(L - 40, 3, 12, MAT.aluminio, cx, PUESTO.yGuia + 1.5, z + 6.5));   // 0,5 mm sobre la cinta
    this.grupo.add(g);
  }

  // Tope y sujetador con servos SG90 en bases de bajalenguas, del lado del operador (−y).
  _actuadores() {
    const { y, anchoMarco, z } = BANDA, yLado = y - anchoMarco / 2 - 16;
    // Tope: el servo gira un brazo sobre la banda; el dedo baja delante del borde de la placa.
    const tope = new THREE.Group();
    // 15 mm más afuera que la repisa del sujetador y con el cuerpo aguas abajo: así la webcam de muñeca pasa
    // a más de 9 mm del servo con los dos soportes Sharpie (pruebas/js/estacion.test.js).
    tope.position.set(PUESTO.xTope * M, (yLado - 15) * M, (z + 22) * M);
    // Servo con el eje a lo largo de la banda (x); el dedo (Dedo_tope) va atornillado a su brazo.
    const st = sg90(); st.rotation.y = -Math.PI / 2; st.position.set(11.8 * M, 0, 5.9 * M);
    this.brazoTope = new THREE.Group();
    // Dedo: dos bajalenguas pegados (3,6 mm) atornillados al brazo del servo, y un trozo vertical que
    // baja hasta 1 mm sobre la banda delante del borde de la placa.
    enMm(this.brazoTope).add(cajaMm(3.6, 107, 10, MAT.madera, 3, 47.5, 1), cajaMm(3.6, 12, 25, MAT.madera, 3, 95, -8.5));
    tope.add(st, this.brazoTope);
    // Bloque de 4 bajalenguas pegados bajo el servo y dos palitos a los costados, todo con silicona
    // caliente, y una placa pegada al costado del cuerpo de la banda (por fuera). Empiezan en x + 14 para
    // dejar 2 mm libres al servo del sujetador.
    enMm(tope).add(cajaMm(20, 51, 7.2, MAT.madera, 24, 5.5, -20.9), cajaMm(20, 1.8, 17.3, MAT.madera, 24, 6.8, -8.65), cajaMm(20, 1.8, 17.3, MAT.madera, 24, -6.8, -8.65),
      cajaMm(20, 3.6, 30, MAT.madera, 24, 29.2, -10));
    this.grupo.add(tope);
    // Sujetador: palanca que gira en un plano horizontal y empuja el borde −y de la placa contra la
    // guía. Lleva un tornillo M5 de acero que S2 ve con la palanca cerrada.
    const suj = new THREE.Group();
    suj.position.set((PUESTO.xCentro + 45) * M, yLado * M, (z + 4) * M);
    // El cuerpo del servo queda bajo la palanca (tapa a z − 4 mm); el eje entra en ella.
    const ss = sg90(); ss.position.set(5.9 * M, 0, -8 * M);
    // Palanca_sujetador (8 mm de alto, centrada en el plano del pivote) con el tornillo M5 de acero
    // que ve S2: cabeza de Ø8,5 mm sobre la cara −y, a 20 mm del eje.
    this.palanca = new THREE.Group();
    // Palanca: cuatro bajalenguas pegados (7,2 mm) atornillados al brazo del servo; en la punta, un taco
    // que empuja el borde de la placa. El tornillo M5 de acero va con tuerca y silicona.
    enMm(this.palanca).add(cajaMm(70, 18, 7.2, MAT.madera, -29, 3, 0), cajaMm(10, 20, 7.2, MAT.madera, -59, 22, 0));
    this.palanca.add(cilindro(4.25, 3.5, MAT.acero, -20, -5.75, 0, 'y'));
    suj.add(ss, this.palanca);
    // Repisa de palitos: dos rieles bajo las orejas del servo y una placa de dos bajalenguas pegada al
    // costado del cuerpo de la banda.
    enMm(suj).add(cajaMm(5, 28, 3.6, MAT.madera, 5.9 - 13.6, 2, -15.55), cajaMm(5, 28, 3.6, MAT.madera, 5.9 + 13.6, 2, -15.55),
      cajaMm(32, 3.6, 12, MAT.madera, 6, 14.2, -14));   // placa baja (z −20 a −8): no toca la del tope
    this.grupo.add(suj);
    this.pivoteSujetador = suj;
  }

  // Desviador al final de la banda: compuerta con servo y dos cajas, OK (lado del robot) y rechazo.
  _salida() {
    const { x, caja: c, yOk, yRechazo } = SALIDA, z = BANDA.z;
    const g = new THREE.Group();
    g.add(caja(c.largo, c.fondo, c.alto, MAT.verdeCaja, x + 75, yOk, Z_MESA + c.alto / 2), caja(c.largo, c.fondo, c.alto, MAT.rojoCaja, x + 75, yRechazo, Z_MESA + c.alto / 2));
    // Rampa_salida (canal en U de 100 mm) inclinada desde el final de la banda hasta las cajas, y
    // Compuerta_desviador sobre ella, girando alrededor de un eje vertical.
    const zIni = z - 8, zFin = Z_MESA + c.alto + 4, pend = Math.atan2(zIni - zFin, 110);
    const rampa = new THREE.Group();
    rampa.position.set((x + 2) * M, (BANDA.y - 50) * M, zIni * M);
    rampa.rotation.y = pend;
    // Rampa de bajalenguas: cinco de piso, dos de baranda y dos travesaños por debajo.
    const rm = enMm(rampa);
    for (const yy of [9, 29.5, 50, 70.5, 91]) rm.add(cajaMm(110, 18, 1.8, MAT.madera, 55, yy, 0.9));
    rm.add(cajaMm(110, 1.8, 15, MAT.madera, 55, 0.9, 7.5), cajaMm(110, 1.8, 15, MAT.madera, 55, 99.1, 7.5),
      cajaMm(10, 100, 1.8, MAT.madera, 10, 50, -0.9), cajaMm(10, 100, 1.8, MAT.madera, 100, 50, -0.9));
    // Compuerta, servo y placa de la ménsula van INCLINADOS como la rampa (mismo marco): el eje del servo es
    // perpendicular al piso de la rampa y la compuerta barre paralela a él, a 1 mm. Con un eje vertical, a
    // mitad de la rampa la placa pasaba por debajo de la compuerta (el piso baja 15,7°).
    const inclinado = new THREE.Group();
    inclinado.position.copy(rampa.position);
    inclinado.rotation.y = pend;
    // Compuerta: dos bajalenguas pegados de canto (96 × 18 mm), con un buje arriba donde entra el eje del
    // servo. Pivote a 6 mm del inicio de la rampa, en el centro, con el borde de abajo 1 mm sobre el piso.
    this.compuerta = new THREE.Group();
    this.compuerta.position.set(6 * M, 50 * M, 2.8 * M);
    enMm(this.compuerta).add(cajaMm(96, 3.6, 18, MAT.madera, 42, 0, 9), cajaMm(12, 8, 4, MAT.madera, 0, 0, 18));
    // Servo cabeza abajo: el eje baja al buje y el cuerpo queda arriba, fuera del paso de la placa.
    const sv = sg90();
    sv.position.set(6 * M, 50 * M, (2.8 + 20 + 7) * M);
    sv.rotation.x = Math.PI;
    // Placa de la ménsula (2 × 2 bajalenguas, 55 × 87 mm) bajo las orejas del servo, con una ranura en U
    // abierta hacia el lado del operador. Se apoya en un poste de 4 bajalenguas pegados (18 × 7,2 mm) que
    // sube desde la mesa pegado al costado del cuerpo de la banda, del lado del robot (del otro lado está el
    // motor), con la punta cortada a 15,7°.
    enMm(inclinado).add(cajaMm(55, 87, 3.6, MAT.madera, -3.5, 63.5, 37.35));
    inclinado.add(this.compuerta, sv);
    const yP = BANDA.y + BANDA.anchoMarco / 2 + 3.6;
    enMm(g).add(cajaMm(18, 7.2, 87 + 18, MAT.madera, x - 9, yP, (87 - 18) / 2));
    g.add(rampa, inclinado);
    this.grupo.add(g);
  }

  _sensores() {
    const { z, anchoMarco } = BANDA, s1 = SENSOR.s1, s2 = SENSOR.s2, mm = enMm(this.grupo);
    // S1: capacitivo en su módulo Festo, vertical y mirando hacia abajo en la entrada del puesto. La placa
    // base queda de pie del lado del robot, fuera del marco de la banda, atornillada a dos palitos sobre un
    // taco de bajalenguas pegado al costado del cuerpo de la banda.
    const zf = z + s1.sobreBanda, m1 = moduloFesto('capacitivo', s1.largo);
    mm.add(orientar(m1.g, [0, 0, -1], [0, -1, 0], [s1.x, s1.y, zf]));
    this.led1 = m1.led;
    const yb = s1.y + MODULO.eje + MODULO.espesor, yLado = BANDA.y + anchoMarco / 2, zb = zf + MODULO.retiro;
    mm.add(cajaMm(40, yb - yLado, zb - (z - 30), MAT.madera, s1.x, (yLado + yb) / 2, (zb + z - 30) / 2));
    for (const dx of [-20, 20]) mm.add(cajaMm(18, 3.6, zb + MODULO.largo - (z - 30), MAT.madera, s1.x + dx, yb + 1.8, (zb + MODULO.largo + z - 30) / 2));
    this.s1Bornes = [s1.x, yb - MODULO.espesor - 3, zb + MODULO.largo - 12];
    // S2: inductivo en su módulo Festo, horizontal frente a la cabeza del tornillo M5 de la palanca cerrada, a
    // 2 mm (alcance 4 mm). La placa base va acostada sobre una columna de bajalenguas pegados desde la mesa.
    const ps = this.pivoteSujetador.position, cara = ps.y / M - 4 - 3.5 - 2;
    this.s2Pos = [ps.x / M - 20, cara - s2.largo / 2, ps.z / M];
    const [sx, , sz] = this.s2Pos, m2 = moduloFesto('inductivo', s2.largo);
    mm.add(orientar(m2.g, [0, 1, 0], [0, 0, 1], [sx, cara, sz]));
    this.led2 = m2.led;
    const zc = sz - MODULO.eje - MODULO.espesor, yc0 = cara - MODULO.retiro - MODULO.largo / 2;
    mm.add(cajaMm(50, MODULO.largo - 10, zc - Z_MESA, MAT.madera, sx, yc0, (zc + Z_MESA) / 2));
    this.s2Bornes = [sx, cara - MODULO.retiro - MODULO.largo + 12, sz - MODULO.eje + 3];
    // S3: barrera Festo de un haz por el frente de la mesa. Emisor (izquierda) y receptor (derecha), cada uno
    // atornillado con 2 tornillos para madera a un poste de 4 bajalenguas pegados, con un pie de bajalenguas
    // en cruz y una diagonal, pegado a la tabla con cinta doble faz. El haz infrarrojo se dibuja en rojo.
    const s3 = SENSOR.s3, [cx3, cy3, cz3] = s3.caja, zh = Z_MESA + s3.alto, gris = mat(0x9aa3ad, { roughness: 0.5 });
    for (const lado of [-1, 1]) {
      const x = lado * s3.x, xp = x + lado * (cz3 / 2 + 3.6);
      mm.add(cajaMm(7.2, 18, s3.alto + cy3 / 2 + 8, MAT.madera, xp, s3.y, Z_MESA + (s3.alto + cy3 / 2 + 8) / 2),     // poste
        cajaMm(50, 18, 3.6, MAT.madera, xp - lado * 16, s3.y, Z_MESA + 1.8),                                         // pie en cruz, dentro
        cajaMm(18, 60, 3.6, MAT.madera, xp, s3.y + 8, Z_MESA + 5.4),                                                  // de la mesa
        barraMm([xp, s3.y + 9, Z_MESA + 60], [xp, s3.y + 36, Z_MESA + 9], 1.8, MAT.madera));                          // diagonal
      mm.add(cajaMm(cz3, cx3, cy3, gris, x, s3.y, zh, 2),                                                           // caja Q30
        cilindroMm(6, 1, mat(0x3a0a0a, { roughness: 0.15 }), x - lado * (cz3 / 2 + 0.5), s3.y, zh, 'x', 24),          // lente
        cilindroMm(3, 12, MAT.negro, x, s3.y, zh - cy3 / 2 - 6, 'z', 12));                                              // salida del cable
      const led = cilindroMm(1.6, 1.2, new THREE.MeshBasicMaterial({ color: lado < 0 ? 0x30e060 : 0x443a11 }), x + lado * 3, s3.y - cx3 / 2 - 0.4, zh + 8, 'y', 12);
      mm.add(led);
      if (lado > 0) this.led3 = led;
    }
    this.cortina = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 2 * s3.x - cz3 - 2, 12).rotateZ(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff3a3a, transparent: true, opacity: 0.35, depthWrite: false }));
    this.cortina.position.set(0, s3.y * M, zh * M);
    this.cortina.scale.setScalar(M);
    this.grupo.add(this.cortina);
  }

  _torre() {
    const g = new THREE.Group();
    g.add(cilindroZ(10, 300, MAT.aluminio, 0, 0, 150), cilindroZ(25, 10, MAT.oscuro, 0, 0, 5));
    this.luces = {};
    [['do3', 0xff2a2a], ['do2', 0xffb020], ['do1', 0x30e060]].forEach(([s, c], i) => {
      const m = cilindroZ(20, 36, new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0, transparent: true, opacity: 0.6 }), 0, 0, 318 + i * 38);
      this.luces[s] = m; g.add(m);
    });
    g.position.set(CONTROL.torre[0] * M, CONTROL.torre[1] * M, Z_MESA * M);
    this.grupo.add(g);
  }

  // Caja de control (300 × 200 × 90 mm, tapa de acrílico) con lo de ELECTRICO: fuente de 24 V, Arduino
  // Mega, entradas optoacopladas 24 → 5 V, relés, reductores a 12 y 5 V y borneras. Paro de emergencia
  // en una caja aparte sobre la mesa, al alcance del operador.
  _control() {
    const { x, y } = CONTROL, z0 = Z_MESA, E = ELECTRICO, g = new THREE.Group();
    const placa = (dx, dy, dz, color, px, py) => caja(dx, dy, dz, mat(color, { roughness: 0.6 }), x + px, y + py, z0 + 4 + dz / 2);
    g.add(caja(300, 200, 3, MAT.oscuro, x, y, z0 + 1.5),                                             // fondo
      ...[[0, 98.5, 300, 3], [0, -98.5, 300, 3]].map(([px, py, l, a]) => caja(l, a, 90, MAT.oscuro, x + px, y + py, z0 + 45)),
      ...[[148.5, 0], [-148.5, 0]].map(([px]) => caja(3, 200, 90, MAT.oscuro, x + px, y, z0 + 45)),
      placa(...E.fuente.medidas, 0xb8bcc4, -85, 40),                                                  // MEAN WELL LRS-75-24
      placa(...E.controlador.medidas, 0x1b5fa8, 45, 45),                                              // Arduino Mega
      placa(...E.entradas.medidas, 0x2e7d4f, 105, -20), placa(...E.salidas.medidas, 0x1e4fa0, 20, -40),
      placa(43, 21, 14, 0x24427a, -110, -55), placa(43, 21, 14, 0x24427a, -60, -55),                   // reductores 24→12 y 24→5
      ...Array.from({ length: 12 }, (_, i) => caja(6, 12, 14, mat(0x6a6f78), x - 40 + i * 6.5, y - 85, z0 + 11)));   // borneras
    const tapa = caja(300, 200, 3, new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.18, roughness: 0.1 }), x, y, z0 + 91.5);
    tapa.castShadow = false;
    g.add(tapa);
    // Paro de emergencia: caja amarilla de un pulsador con hongo rojo de 40 mm.
    const [xp, yp] = CONTROL.paro;
    this.paro = cilindroZ(20, 14, mat(0xd01818), xp, yp, z0 + 75 + 7);
    g.add(caja(68, 68, 75, mat(0xf2c400), xp, yp, z0 + 37.5), this.paro, cilindroZ(11, 12, MAT.oscuro, xp, yp, z0 + 75 - 2));
    // Laptop con la app: cámaras, Arduino y bus del brazo llegan por USB.
    const [xl, yl] = CONTROL.pc;
    const pantalla = caja(300, 6, 190, mat(0x202228), 0, 0, 95);
    const bisagra = new THREE.Group(); bisagra.position.set(xl * M, (yl + 100) * M, (z0 + 18) * M); bisagra.rotation.x = -0.25; bisagra.add(pantalla);
    g.add(caja(300, 200, 18, mat(0x2a2c33), xl, yl, z0 + 9), bisagra);
    this.grupo.add(g);
  }

  // Cables fijos de la celda (mm, marco de la base). Los sensores y servos bajan a una canaleta de
  // 25 × 25 mm que corre por delante de la banda y entra a la caja de control por su pared trasera.
  _cables() {
    const { y, z, x1, anchoMarco } = BANDA, zc = Z_MESA + 12.5, yc = y - anchoMarco / 2 - 25, zm = Z_MESA + 3;
    const C = CONTROL, entrada = [C.x + 60, C.y + 100, Z_MESA + 40], yf = MESA.cy - MESA.fondo / 2 + 10;
    const xa = C.x + 80, xb = x1 + 40;
    this.grupo.add(caja(xb - xa, 25, 25, mat(0x8f949c, { roughness: 0.8 }), (xa + xb) / 2, yc, zc));
    const alCanal = (x) => [[x, yc, zc + 14], [Math.max(x - 60, xa + 20), yc, zc + 2], [xa, yc, zc + 2], [xa - 10, C.y + 120, zc], entrada];
    const [b1x, b1y, b1z] = this.s1Bornes, [b2x, b2y, b2z] = this.s2Bornes;
    const [xt, yt] = C.torre, [xe, ye] = C.paro, [xl, yl] = C.pc;
    const tendido = [
      // Sensores PNP de 24 V (3 hilos, cubierta gris de PVC).
      // Desde los bornes de 4 mm de cada módulo Festo: tres cables con banana (24V, Q, 0V) juntos. El de S1
      // baja del lado del robot y cruza por debajo de la banda hasta la canaleta.
      { color: 0x6a707a, p: [[b1x, b1y, b1z], [b1x, b1y - 2, b1z + 22], [b1x, b1y + 25, b1z + 22], [b1x + 30, b1y + 25, Z_MESA + 8], [b1x + 30, y, Z_MESA + 6], [b1x + 30, yc + 8, zc + 14], ...alCanal(b1x + 30).slice(1)] },
      { color: 0x6a707a, p: [[b2x, b2y, b2z], [b2x, b2y, b2z + 20], [b2x - 40, b2y + 20, Z_MESA + 30], [b2x - 40, yc - 6, zc + 14], ...alCanal(b2x - 40).slice(1)] },
      // Servos SG90 (cable plano marrón, rojo y naranja).
      { color: 0x6b3f22, r: 1.6, p: [[PUESTO.xTope - 8, y - anchoMarco / 2 - 16, z + 10], [PUESTO.xTope - 8, yc + 8, z - 10], ...alCanal(PUESTO.xTope - 8)] },
      { color: 0x6b3f22, r: 1.6, p: [[PUESTO.xCentro + 45, y - anchoMarco / 2 - 22, z - 10], [PUESTO.xCentro + 45, yc + 6, zc + 25], ...alCanal(PUESTO.xCentro + 45)] },
      { color: 0x6b3f22, r: 1.6, p: [[x1 + 8, y - 6, z - 20], [x1 + 8, yc, Z_MESA + 40], ...alCanal(x1 + 5).slice(1)] },
      // Motor de la banda (12 V) y torre de luces (24 V, 4 hilos).
      { color: 0x15151a, p: [[x1 - 20, y - anchoMarco / 2 - 60, z - 16], [x1 - 20, yc - 5, Z_MESA + 30], ...alCanal(x1 - 25).slice(1)] },
      { color: 0x6a707a, p: [[xt, yt - 25, zm], [xt, yc + 40, zm], [xb, yc, zc + 14], ...alCanal(xb - 10).slice(1)] },
      // USB del Arduino hasta la laptop (el de la cámara externa va con su soporte).
      { color: 0x0d0d10, r: 2, p: [[C.x + 150, C.y - 60, Z_MESA + 40], [C.x + 170, C.y - 60, zm], [C.x + 170, yf, zm], [xl - 170, yf, zm], [xl - 150, yl - 60, Z_MESA + 10]] },
      // Paro de emergencia (2 contactos NC) hasta la caja, por el borde delantero.
      { color: 0x6a707a, p: [[xe, ye - 34, Z_MESA + 20], [xe, yf - 4, zm], [C.x + 160, yf - 4, zm], [C.x + 140, C.y - 100, Z_MESA + 30]] },
      // Mazo del brazo: sale por el costado de la base, baja del MDF y va a la caja (bus de servos y D2F)
      // y a la laptop (webcam de muñeca).
      { color: 0x0d0d10, r: 3.5, p: [[-55, 0, 25], [-90, 10, 3], [-110, 20, zm], [-300, 20, zm], [C.x + 20, C.y + 130, zm], [C.x + 20, C.y + 100, Z_MESA + 40]] },
      { color: 0x0d0d10, r: 2, p: [[-110, 20, zm], [90, 25, zm], [620, 0, zm], [690, -300, zm], [xl + 40, yl + 100, Z_MESA + 10]] },
    ];
    // Barrera S3: el emisor (2 hilos) y el receptor (3 hilos) bajan de la caja y van por el borde delantero.
    const s3 = SENSOR.s3, zs3 = Z_MESA + s3.alto - s3.caja[1] / 2 - 12;
    for (const x of [-s3.x, s3.x]) tendido.push({ color: 0x6a707a, p: [[x, s3.y, zs3], [x, s3.y, Z_MESA + 20], [x, yf - 8, zm], [C.x + 120, yf - 8, zm], [C.x + 100, C.y - 100, Z_MESA + 30]] });
    const g = new THREE.Group();
    for (const t of tendido) g.add(cable(t.p, t.color, t.r ?? 2.5));
    this.grupo.add(g);
  }

  // Mazo que recorre el brazo: el USB de la webcam de muñeca (y los 2 hilos del D2F con EF-MAR), con
  // espiral negra. Va por cada eslabón, de una articulación a la siguiente (con su URDF).
  _cablesBrazo() {
    if (this._mazo) return;
    this._mazo = true;
    const robot = this.escena.robot, juntas = this.escena.modelo?.juntas ?? [];
    for (const j of juntas) {
      const padre = robot.eslabones[j.padre];
      if (!padre || !robot.eslabones[j.hijo] || j.hijo === 'Moving_Jaw' || j.hijo === 'End_Effector') continue;
      const a = new THREE.Vector3(0.006, 0.006, 0.006), b = new THREE.Vector3(...j.xyz).add(a);
      if (b.distanceTo(a) < 0.01) continue;
      padre.add(cable([[a.x, a.y, a.z], [(a.x + b.x) / 2 + 0.008, (a.y + b.y) / 2, (a.z + b.z) / 2 + 0.008], [b.x, b.y, b.z]], 0x0d0d10, 0.0035, 1));
    }
  }

  // Cámara externa: (a) webcam genérica en un perfil 20 × 20, poste detrás de la entrada de la banda y
  // brazo hasta el puesto; (b) celular en un trípode de mesa delante del puesto, mirando en diagonal.
  _camaras() {
    const cw = CAMARAS_EXTERNAS.webcam, xp = cw.pos[0] - 260, yp = BANDA.y - BANDA.anchoMarco / 2 - 60, zc = cw.pos[2];
    this.soportePerfil = new THREE.Group();
    this.soportePerfil.add(caja(20, 20, zc + 40 - Z_MESA, MAT.aluminio, xp, yp, (zc + 40 + Z_MESA) / 2),
      caja(80, 60, 6, MAT.aluminio, xp, yp, Z_MESA + 3),
      caja(20, cw.pos[1] - yp + 10, 20, MAT.aluminio, xp, (yp + cw.pos[1]) / 2, zc + 30),
      caja(cw.pos[0] - xp + 10, 20, 20, MAT.aluminio, (xp + cw.pos[0]) / 2, cw.pos[1], zc + 30),
    );
    // Webcam genérica mirando hacia abajo: lente en cw.pos, cuerpo hacia arriba, ancho a lo largo de x.
    const wc = webcamGenerica();
    wc.scale.setScalar(M);
    wc.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(1, 0, 0), V(0, 0, 1), V(0, -1, 0)));
    wc.position.set(cw.pos[0] * M, cw.pos[1] * M, cw.pos[2] * M);
    this.soportePerfil.add(wc);
    pieza('soporte_c270.stl', MAT.pla, this.soportePerfil, [cw.pos[0] - 57, cw.pos[1] - 15, zc + 20], BASE.rxm90);
    // USB de la webcam: sube al perfil, baja por él y va por la mesa a la laptop.
    this.soportePerfil.add(cable([[cw.pos[0], cw.pos[1], zc + 24], [cw.pos[0] - 30, cw.pos[1], zc + 42], [xp + 12, yp + 12, zc + 30], [xp + 12, yp + 12, Z_MESA + 8],
      [xp + 60, yp - 40, Z_MESA + 4], [CONTROL.pc[0] - 120, CONTROL.pc[1] + 60, Z_MESA + 4], [CONTROL.pc[0] - 60, CONTROL.pc[1], Z_MESA + 8]], 0x111114, 1.8));
    this.soporteTripode = this._tripodeCelular(CAMARAS_EXTERNAS.celular);
    this.grupo.add(this.soportePerfil, this.soporteTripode);
    this.camExterna = new THREE.PerspectiveCamera(50, 16 / 9, 0.02, 3);
    this.camEfector = new THREE.PerspectiveCamera(50, 16 / 9, 0.003, 2);
    this.escena.escena.add(this.camExterna, this.camEfector);
  }

  // Trípode de piso para celular (de 1,5–1,7 m, como los de selfi): tres patas de aluminio con regatones
  // de goma, columna telescópica, rótula y pinza de resorte que aprieta los cantos largos del celular,
  // en horizontal. Va en el piso, 285 mm delante del borde de la mesa. El lente de la cámara trasera
  // queda en cc.pos mirando al proceso. DroidCam va por USB (más estable que el Wi-Fi): el cable baja
  // por la columna hasta el piso, sube por la pata de la mesa y va por la tabla a la laptop.
  _tripodeCelular(cc) {
    const g = new THREE.Group(), k = M;
    const alu = mat(0x30333a, { metalness: 0.6, roughness: 0.4 }), goma = mat(0x111111, { roughness: 0.9 });
    const cel = new THREE.Group();
    cel.add(cajaMm(160, 75, 8, mat(0x3b3e45, { metalness: 0.5, roughness: 0.35 }), 0, 0, 0, 7),
      cajaMm(152, 68, 0.6, mat(0x0d1424, { roughness: 0.45, emissive: 0x0a1c3c, emissiveIntensity: 0.5 }), 0, 0, -4.1, 5),
      cajaMm(36, 30, 1.6, mat(0x2a2c31, { roughness: 0.3 }), -55, 20, 4.6, 6));
    for (const yy of [26, 14]) cel.add(cilindroMm(4.2, 1.4, mat(0x05070a, { roughness: 0.05, metalness: 0.6 }), -62, yy, 5.6, 'z', 24));
    cel.add(cilindroMm(1.6, 0.8, mat(0xfff2c0, { emissive: 0x332200 }), -46, 26, 5.4, 'z', 12));
    // Pinza de resorte detrás del celular, en su centro, y vástago a la rótula.
    cel.add(cajaMm(20, 86, 5, goma, 0, 0, 7, 2), cajaMm(20, 4, 14, goma, 0, 39.5, 2, 1.5), cajaMm(20, 4, 14, goma, 0, -39.5, 2, 1.5),
      cilindroMm(4, 14, alu, 0, 0, 15, 'z'), new THREE.Mesh(new THREE.SphereGeometry(9, 24, 16), alu));
    cel.children.at(-1).position.set(0, 0, 27);
    const haciaPuesto = new THREE.Vector3(cc.mira[0] - cc.pos[0], cc.mira[1] - cc.pos[1], cc.mira[2] - cc.pos[2]).normalize();
    const Mq = new THREE.Matrix4().lookAt(new THREE.Vector3(), haciaPuesto.clone().negate(), new THREE.Vector3(0, 0, 1));
    cel.quaternion.setFromRotationMatrix(Mq);
    const lente = new THREE.Vector3(-62, 26, 6.3).applyQuaternion(cel.quaternion);
    const o = new THREE.Vector3(...cc.pos).sub(lente);
    cel.position.copy(o);
    const bola = new THREE.Vector3(0, 0, 27).applyQuaternion(cel.quaternion).add(o);
    const enchufe = new THREE.Vector3(80, 0, 0).applyQuaternion(cel.quaternion).add(o);
    const zPiso = Z_MESA - MESA.alto, zCubo = zPiso + 560, cubo = [bola.x, bola.y, zCubo], abre = 330;
    const mm = new THREE.Group();
    mm.add(cel, barraMm([bola.x, bola.y, bola.z - 8], [bola.x, bola.y, zCubo], 7, alu),
      cilindroMm(17, 30, mat(0x1c1d21, { roughness: 0.6 }), bola.x, bola.y, zCubo, 'z', 24));
    for (let i = 0; i < 3; i++) {
      const a = i * 2 * Math.PI / 3 - Math.PI / 2, pie = [bola.x + abre * Math.cos(a), bola.y + abre * Math.sin(a), zPiso + 6];
      mm.add(barraMm([cubo[0] + 14 * Math.cos(a), cubo[1] + 14 * Math.sin(a), zCubo - 6], pie, 7, alu, 12),
        cilindroMm(9, 12, goma, pie[0], pie[1], zPiso + 6, 'z', 16));
    }
    mm.scale.setScalar(k);
    g.add(mm);
    // USB-C del celular (extensión de 3 m): baja por la columna, va por el piso, sube por la pata
    // delantera derecha de la mesa y por la tabla hasta la laptop.
    const pc = CONTROL.pc, xp = MESA.cx + MESA.largo / 2 - 50 - 30, yp = MESA.cy - MESA.fondo / 2 + 50 - 30;
    g.add(cable([[enchufe.x, enchufe.y, enchufe.z], [enchufe.x + 15, enchufe.y, enchufe.z - 25], [bola.x + 9, bola.y, bola.z - 30], [bola.x + 9, bola.y, zCubo + 20],
      [bola.x + 12, bola.y + 10, zPiso + 3], [xp, yp, zPiso + 3], [xp, yp, Z_MESA - MESA.tabla - 5], [xp, yp - 10, Z_MESA + 4],
      [pc[0] - 120, pc[1] + 20, Z_MESA + 4], [pc[0] - 60, pc[1], Z_MESA + 8]], 0xe8e8e8, 1.6));
    return g;
  }

  // Aplica el efector y la cámara externa elegidos (disposicion.js): ópticas, cámaras de dibujo,
  // qué soporte y qué efector se ven, y si la pinza original queda o se retira.
  aplicarConfig() {
    this.opticaExt = new Optica(CAM_EXTERNA);
    this.opticaEf = new Optica(CAM_EFECTOR);
    for (const [cam, o, c] of [[this.camExterna, this.opticaExt, CAM_EXTERNA], [this.camEfector, this.opticaEf, CAM_EFECTOR]]) {
      cam.fov = o.fovRender; cam.aspect = c.ancho / c.alto; cam.updateProjectionMatrix();
    }
    for (const rt of Object.values(this._rt ?? {})) rt.dispose();
    this._rt = {};
    this.soportePerfil.visible = CAM_EXTERNA.soporte === 'perfil';
    this.soporteTripode.visible = CAM_EXTERNA.soporte === 'tripodePiso';
    for (const [id, g] of Object.entries(this.efectores)) g.fijo.visible = id === HERRAMIENTA.id;
    this.movil = this.efectores[HERRAMIENTA.id].movil;
    this._mostrarPinza();
  }

  // La pinza original (Fixed_Gripper y mordaza móvil) se oculta mientras se ve la estación; con el
  // soporte en J5 también la parte fija, porque el soporte la reemplaza en el horn.
  _mostrarPinza() {
    const robot = this.escena.robot, v = this.grupo.visible;
    robot.eslabones.Moving_Jaw?.traverse((o) => { if (o.isMesh) o.visible = !v; });
    const pinza = robot.eslabones.Fixed_Gripper, quitar = v && HERRAMIENTA.reemplazaPinza;
    const recorrer = (o) => {
      for (const h of o.children) {
        if (h === this.efector || h === robot.eslabones.Moving_Jaw) continue;
        if (h.isMesh) h.visible = !quitar;
        recorrer(h);
      }
    };
    if (pinza) recorrer(pinza);
  }

  // Los tres efectores en el marco de la pinza fija (mm → m). Cada uno tiene una parte fija y otra
  // móvil (la que se hunde contra la placa; vacía en los rígidos), su webcam de muñeca y su cable.
  _efector() {
    this.efector = new THREE.Group();
    this.efector.scale.setScalar(M);
    this.efectores = {};
    for (const [id, e] of Object.entries(EFECTORES)) {
      const fijo = new THREE.Group(), movil = new THREE.Group();
      fijo.add(movil);
      this.efector.add(fijo);
      this.efectores[id] = { fijo, movil };
      if (e.mallas === 'efmar') this._efMar(fijo, movil, e);
      else this._sharpieJ5(fijo, e);
      this._webcamMuneca(fijo, e);
    }
    this.movil = this.efectores[HERRAMIENTA.id].movil;
  }

  // EF-MAR v3: base con varillas lisas, carro con perillas y Sharpie, leva y D2F de S4.
  _efMar(fijo, movil, e) {
    const cargar = (archivo, material, padre) => new STLLoader().load(`/modelos/${archivo}`, (g) => {
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, material); m.castShadow = true; padre.add(m);
    });
    cargar('ef_mar_v2_base.stl', MAT.petg, fijo);
    cargar('ef_mar_v2_carro.stl', MAT.petg, movil);
    for (const z of [7, -7]) {
      const v = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 43, 12), MAT.acero); v.position.set(-15, -71.5, z); fijo.add(v);
      const r = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 10, 12, 1, true), MAT.acero); r.position.set(-15, -59, z); fijo.add(r);
    }
    for (const y of [-67.5, -82.5]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 6, 16).rotateX(Math.PI / 2), MAT.negro); p.position.set(0, y, 20); movil.add(p); }
    const [, yp, ez] = e.punta;
    const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(6.15, 6.15, 105, 24), MAT.sharpie);
    cuerpo.position.set(0, yp + 18 + 52.5, ez);
    const cono = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 0.6, 18, 20), MAT.negro);
    cono.position.set(0, yp + 9, ez);
    movil.add(cuerpo, cono);
    pieza('ef_mar_soporte_d2f.stl', MAT.pla, fijo, [0, 0, 0], null, 1);
    pieza('omron_d2f.stl', MAT.negro, fijo, [0, 0, 0], null, 1);
    pieza('ef_mar_leva_s4.stl', MAT.pla, movil, [0, 0, 0], null, 1);
    fijo.add(cable([[-1, -68, -23], [-8, -66, -24], [-24, -60, -16], [-27, -40, 12], [-26, -30, 20]], 0x8a2020, 0.8, 1));
  }

  // Soporte Sharpie de Eddy en el horn de J5 (mallas ya en el marco de la pinza): la pieza sin modificar, en separadores de 3 mm, o la corregida.
  _sharpieJ5(fijo, e) {
    const v = e.mallas;
    const NARIZ = 13, FIELTRO = 3;
    const atras = new THREE.Vector3(...e.eje).negate(), giro = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), atras);
    if (v === 'acr') {
      // Acople ACR-J5: base (con la cuna de la webcam) y porta-Sharpie, ya en el marco de la pinza; cuerpo del
      // marcador Ø 12,3 × 120 mm detrás de la nariz; tornillo moleteado y pasadores de acero.
      pieza('acople_cr_base.stl', MAT.petg, fijo, [0, 0, 0], null, 1);
      pieza('acople_cr_porta_sharpie.stl', MAT.pla, fijo, [0, 0, 0], null, 1);
      const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(6.15, 6.15, 120, 32), MAT.sharpie);
      cuerpo.quaternion.copy(giro); cuerpo.position.set(...e.punta).addScaledVector(atras, NARIZ + FIELTRO + 60); cuerpo.castShadow = true;
      fijo.add(cuerpo, cilindroMm(4, 4, MAT.acero, 9, -17, 0, 'y'));
      for (const z of [10, -10]) fijo.add(cilindroMm(1.5, 10, MAT.acero, -14, -10, z, 'y'));
    } else {
      pieza(`sharpie_j5_soporte_${v}.stl`, MAT.petg, fijo, [0, 0, 0], null, 1);
      // El marcador se desliza en el soporte hasta sacar H mm de punta (en el CAD sobresale 34 mm). La malla del CAD es
      // un cilindro que termina plano donde va la punta: su cuerpo se deja 16 mm atrás y se dibuja la punta del
      // Sharpie fino: nariz cónica de 13 mm (Ø 8,4 → 2,8 mm) y fieltro negro de Ø 1,8 × 3 mm que termina en la punta.
      const o = e.eje.map((c) => -c * (e.corrimientoMarcador + NARIZ + FIELTRO));
      pieza(`sharpie_j5_marcador_${v}.stl`, MAT.sharpie, fijo, o, null, 1);
    }
    const enEje = (geo, material, d) => {
      const malla = new THREE.Mesh(geo, material);
      malla.quaternion.copy(giro);
      malla.position.set(...e.punta).addScaledVector(atras, d);
      malla.castShadow = true;
      fijo.add(malla);
    };
    enEje(new THREE.CylinderGeometry(4.2, 1.4, NARIZ, 32), mat(0x2b2b30, { roughness: 0.35, metalness: 0.15 }), FIELTRO + NARIZ / 2);
    enEje(new THREE.CylinderGeometry(0.9, 0.75, FIELTRO, 20), mat(0x050505, { roughness: 0.95 }), FIELTRO / 2);
    if (v === 'acr') return;
    pieza(`sharpie_j5_prisioneros_${v}.stl`, MAT.acero, fijo, [0, 0, 0], null, 1);
    if (v === 'corr') pieza('sharpie_j5_separador_corr.stl', MAT.pla, fijo, [0, 0, 0], null, 1);
    // Separadores de nylon M3 × 3 mm en los 4 tornillos del horn (agujeros en X a 7 mm del eje), entre la
    // cara del horn (y = −1) y la del soporte (y = −4).
    else for (const a of [45, 135, 225, 315]) fijo.add(cilindroMm(2.6, 3, MAT.nylon, 7 * Math.cos(a * RAD), -2.5, 7 * Math.sin(a * RAD), 'y'));
  }

  // Webcam genérica de muñeca (≈ 70 × 24 × 22 mm sin su pinza [propuesta]) con el lente en
  // camara.posF mirando a camara.miraF y su ancho a lo largo de camara.lado. En los soportes Sharpie va
  // de espaldas en la U de la escuadra impresa (dos bridas), y la escuadra abraza el tubo del soporte
  // con otras dos bridas. El USB sube por la muñeca y se une al mazo del brazo.
  _webcamMuneca(fijo, e) {
    const { posF, miraF, lado = [1, 0, 0], soporte } = e.camara;
    const cam = webcamGenerica();
    const atras = new THREE.Vector3(...posF).sub(new THREE.Vector3(...miraF)).normalize();   // +y de la cámara
    const x = new THREE.Vector3(...lado).normalize(), z = new THREE.Vector3().crossVectors(x, atras);
    cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, atras, z));
    cam.position.set(...posF);
    fijo.add(cam);
    if (soporte && !soporte.propio) {
      // Dos bridas alrededor de la webcam y la U (a 22 mm del centro, lejos del lente).
      for (const bx of [-22, 22]) cam.add(...brida([[1, -15.4], [26.4, -15.4], [26.4, 15.4], [1, 15.4]], bx));
      const g = new THREE.Group();
      g.position.set(...soporte.pos); g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeRotationY(soporte.giro * RAD));
      fijo.add(g);
      pieza('escuadra_webcam.stl', MAT.pla, g, [0, 0, 0], null, 1);
      // Bridas por los canales del pie (x = −51,5) que abrazan el tubo Ø40 del soporte (eje en x = −28,17).
      for (const y of [-23.75, -15.25]) {
        const arco = [];
        for (let t = 145; t >= -145; t -= 10) arco.push([-28.17 + 20.7 * Math.cos(t * RAD), y, 20.7 * Math.sin(t * RAD)]);
        g.add(cable([[-51.5, y, 13], ...arco, [-51.5, y, -13], [-51.5, y, 0], [-51.5, y, 12.9]], 0x1a1a1a, 0.7, 1));
      }
    }
    const p = new THREE.Vector3(0, 23, 0).applyMatrix4(cam.matrix);
    const q = new THREE.Vector3(0, 40, 0).applyMatrix4(cam.matrix);
    fijo.add(cable([[p.x, p.y, p.z], [q.x, q.y + 10, q.z], [q.x * 0.5, 4, q.z * 0.5 + 10], [-20, 8, 26]], 0x0d0d10, 1.6, 1));
  }

  // ------------------------------------------------------------ estado visible
  mostrar(v) {
    this.grupo.visible = v;
    const pinza = this.escena.robot.eslabones.Fixed_Gripper;
    if (v && this.efector.parent !== pinza) pinza.add(this.efector);
    if (v) this._cablesBrazo();
    this.efector.visible = v;
    this._mostrarPinza();
    this.escena.suelo?.forEach((o) => { o.visible = !v; });
    const e = this.escena.escena;
    if (v) { this._niebla = e.fog; e.fog = new THREE.Fog(0x2a1850, 3, 9); this.escena.orbita.maxDistance = 4; } else if (this._niebla) { e.fog = this._niebla; this.escena.orbita.maxDistance = 2.5; }
  }

  fijarSenal(s, v) {
    this.senales[s] = v ? 1 : 0;
    if (this.luces[s]) { this.luces[s].material.emissiveIntensity = v ? 2 : 0; this.luces[s].material.opacity = v ? 1 : 0.6; }
    if (s === 'do4') this.servos.tope.obj = v ? 0 : 70;
  }

  sujetar(cerrar) { this.servos.sujetador.obj = cerrar ? 1 : 0; }
  desviar(destino) { this.servos.desviador.obj = destino === 'rechazo' ? -30 : 30; }   // ±30°: la punta no toca las barandas

  // El operador corta el haz de S3: el receptor (conmutación en oscuro) enciende su LED y da 24 V; el
  // Arduino lo invierte y di3 pasa a 0.
  abrirCortina(abierta) {
    this.cortinaAbierta = abierta;
    this.cortina.scale.set(abierta ? 0.45 * M : M, M, M);
    this.cortina.position.x = abierta ? -0.55 * SENSOR.s3.x * M : 0;
    this.led3.material.color.set(abierta ? 0xffc020 : 0x443a11);
    this.senales.di3 = abierta ? 0 : 1;
  }

  // ------------------------------------------------------------ placas y uniones
  nuevaPlaca(id, u) {
    const g = new THREE.Group();
    g.add(caja(PLACA.largo, PLACA.ancho, PLACA.espesor, MAT.placa, 0, 0, PLACA.espesor / 2));
    g.add(caja(44, 14, 3, MAT.chip, 0, 0, PLACA.espesor + 1.5), caja(8, 30, 6, MAT.negro, -44 + 4, 0, PLACA.espesor + 3));
    const zc = PLACA.espesor + 0.03;
    for (const [x, y] of PLACA.pads) {
      const anillo = new THREE.Mesh(new THREE.RingGeometry(PLACA.rAgujero * M, PLACA.rPad * M, 32), MAT.cobre);
      anillo.position.set(x * M, y * M, zc * M);
      const hueco = new THREE.Mesh(new THREE.CircleGeometry(PLACA.rAgujero * M, 16), MAT.agujero);
      hueco.position.set(x * M, y * M, (zc + 0.01) * M);
      g.add(anillo, hueco);
    }
    for (const [x, y] of PLACA.fiduciales) {
      const f = new THREE.Mesh(new THREE.CircleGeometry(PLACA.rFiducial * M, 24), MAT.cobre);
      f.position.set(x * M, y * M, zc * M);
      g.add(f);
    }
    // La placa cae en la banda con algo de giro; la guía la limita del lado del robot.
    const p = { id, grupo: g, x: BANDA.x0 + 60, ang: Math.max(-0.08, Math.min(0.08, 2.5 * RAD * u.normal())), uniones: {}, estado: 'entrando', z: BANDA.z };
    p.y = Math.min(PUESTO.yGuia - MundoEstacion.medioAnchoY(p.ang) - 0.5, BANDA.y - 2 + 2 * u.normal());
    // Alabeo de la placa en mm: normalmente ±0,3; una de cada 15, muy torcida (el detector debe verla).
    p.alabeo = u() < 0.07 ? (u() < 0.5 ? -1 : 1) * (1.6 + 0.6 * u()) : 0.3 * u.normal();
    g.position.set(p.x * M, p.y * M, BANDA.z * M);
    g.rotation.z = p.ang;
    this.grupo.add(g);
    this.placas.push(p);
    return p;
  }

  quitarPlaca(p) { p.grupo.removeFromParent(); this.placas = this.placas.filter((x) => x !== p); }

  static medioLargoX(ang) { return (PLACA.largo / 2) * Math.abs(Math.cos(ang)) + (PLACA.ancho / 2) * Math.abs(Math.sin(ang)); }
  static medioAnchoY(ang) { return (PLACA.largo / 2) * Math.abs(Math.sin(ang)) + (PLACA.ancho / 2) * Math.abs(Math.cos(ang)); }

  fijarUnion(p, k, union, avance = 1) {
    const prev = p.uniones[k];
    if (prev) prev.malla.removeFromParent();
    const r = union.radio * Math.cbrt(Math.max(avance, 0.02)), h = 0.5 * r;
    const R = (r * r + h * h) / (2 * h), th = Math.asin(Math.min(1, r / R));
    const geo = new THREE.SphereGeometry(R * M, 28, 12, 0, 2 * Math.PI, 0, th).rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, MAT.soldadura);
    const [x, y] = PLACA.pads[k - 1];
    m.position.set((x + union.dx) * M, (y + union.dy) * M, (PLACA.espesor + h - R) * M);
    m.castShadow = true;
    p.grupo.add(m);
    p.uniones[k] = { ...union, malla: m };
  }

  // Punto de tinta del Sharpie sobre el pad k: disco negro mate apenas sobre el cobre, en (dx, dy) mm del
  // centro del pad y de radio r mm. Crece mientras la punta está apoyada (avance de 0 a 1).
  fijarTinta(p, k, punto, avance = 1) {
    const prev = p.tinta?.[k];
    if (prev) prev.removeFromParent();
    const r = punto.r * Math.sqrt(Math.max(avance, 0.15));
    const m = new THREE.Mesh(new THREE.CircleGeometry(r * M, 32), MAT.tinta);
    const [x, y] = PLACA.pads[k - 1];
    m.position.set((x + punto.dx) * M, (y + punto.dy) * M, (PLACA.espesor + 0.06) * M);
    p.grupo.add(m);
    (p.tinta ||= {})[k] = m;
  }

  // Placa (en la banda o en el puesto) que cubre el punto (x, y) de la base, con sus coordenadas locales.
  placaEn(x, y) {
    for (const p of this.placas) {
      if (p.estado === 'cayendo' || p.estado === 'en caja') continue;
      const c = Math.cos(-p.ang), s = Math.sin(-p.ang);
      const lx = (x - p.x) * c - (y - p.y) * s, ly = (x - p.x) * s + (y - p.y) * c;
      if (Math.abs(lx) <= PLACA.largo / 2 && Math.abs(ly) <= PLACA.ancho / 2) return { p, lx, ly };
    }
    return null;
  }

  // Altura de la superficie (mm) bajo un punto de la base: placa, banda, MDF o mesa.
  superficie(x, y) {
    const h = this.placaEn(x, y);
    if (h) return Z_PLACA + h.p.alabeo * (1 - (2 * h.lx / PLACA.largo) ** 2);
    if (x > BANDA.x0 && x < BANDA.x1 && Math.abs(y - BANDA.y) < BANDA.anchoMarco / 2) return BANDA.z;
    return Z_MESA;
  }

  // Punta del marcador en el marco de la base (mm); hundido: mm que el carro retrocedió.
  punta(hundido = 0) {
    this.escena.soporte.updateMatrixWorld(true);
    const [x, y, z] = puntaEnPinza(HERRAMIENTA), [ex, ey, ez] = HERRAMIENTA.eje;
    return new THREE.Vector3(x - ex * hundido, y - ey * hundido, z - ez * hundido).applyMatrix4(this.matrizPinza());
  }

  // Marco real de la pinza (Fixed_Gripper) en la base, en mm.
  matrizPinza() {
    const pinza = this.escena.robot.eslabones.Fixed_Gripper;
    const inv = new THREE.Matrix4().copy(this.escena.raiz.matrixWorld).invert();
    const Mx = new THREE.Matrix4().multiplyMatrices(inv, pinza.matrixWorld);
    const s = new THREE.Matrix4().makeScale(1000, 1000, 1000);
    return s.multiply(Mx).multiply(new THREE.Matrix4().makeScale(M, M, M));
  }

  // Choque de la herramienta con la mesa, el MDF, la banda o la placa: la punta bajó más que la
  // carrera del carro, o el cuerpo del Sharpie o una esquina de EF-MAR entró en una superficie.
  revisarChoque(penPunta) {
    const h = HERRAMIENTA;
    if (penPunta > h.carrera + 0.5) return { que: h.carrera > 2 ? 'la punta del marcador (carro a fondo)' : 'la punta rígida del marcador', mm: penPunta - h.carrera };
    const Mp = this.matrizPinza(), [px, py, pz] = puntaEnPinza(h), [ex, ey, ez] = h.eje;
    const sobreEje = (d) => [px - ex * d, py - ey * d, pz - ez * d];
    const puntos = [[...sobreEje(25), 'el cuerpo del marcador'], [...h.camara.posF, 'la webcam de muñeca']];
    for (const b of h.camara.bajo ?? []) puntos.push([...b, 'el borde bajo de la webcam']);
    if (h.mallas === 'efmar') puntos.push([...sobreEje(70), 'el cuerpo del marcador'], [-30, -90, 24, 'EF-MAR'], [-30, -90, -24, 'EF-MAR'], [10, -90, 12, 'EF-MAR'], [10, -90, -12, 'EF-MAR']);
    else if (h.mallas === 'acr') {
      // Esquinas del porta-Sharpie, fondo de la abrazadera y esquinas de la cuna de la webcam.
      for (const z of [14, -14]) puntos.push([-44, -15, z, 'el porta-Sharpie'], [14, -15, z, 'el porta-Sharpie']);
      puntos.push([-37.7, -40, 0, 'la abrazadera del Sharpie'], [-17.1, -40, 0, 'la abrazadera del Sharpie']);
      for (const z of [38.4, -38.4]) puntos.push([-88.1, -32.4, z, 'la cuna de la webcam']);
    } else if (h.mallas === 'sin') puntos.push([-39.8, -32.3, -39.8, 'el soporte'], [12, -32.3, 12, 'el soporte'], [-39.8, -32.3, 12, 'el soporte'], [12, -32.3, -39.8, 'el soporte']);
    else puntos.push([-48, -34, 20, 'el soporte'], [-48, -34, -20, 'el soporte'], [12, -34, 20, 'el soporte'], [12, -34, -20, 'el soporte']);
    for (const [x, y, z, que] of puntos) {
      const p = new THREE.Vector3(x, y, z).applyMatrix4(Mp);
      const d = this.superficie(p.x, p.y) - p.z;
      if (d > 0.5) return { que, mm: d };
    }
    return null;
  }

  _servos(dt) {
    const v = 600 * dt;
    for (const s of Object.values(this.servos)) s.a += Math.max(-v, Math.min(v, s.obj - s.a));
    this.brazoTope.rotation.x = this.servos.tope.a * RAD;
    // El sujetador usa una fracción 0–1: a 1 la palanca toca la placa (o queda en su tope si no hay).
    this.palanca.rotation.z = -(1 - Math.min(1, this.servos.sujetador.a)) * 50 * RAD;
    this.compuerta.rotation.z = this.servos.desviador.a * RAD;
  }

  // Avance de un cuadro: servos, banda, placas, carro con resorte y sensores.
  cuadro(dt) {
    if (!this.grupo.visible) return;
    this.reloj = (this.reloj ?? 0) + dt;   // tiempo simulado (s): los plazos del proceso lo usan
    this._servos(dt);
    const v = this.bandaEncendida ? BANDA.velocidad : 0;
    const topeAbajo = this.servos.tope.a < 20;
    for (const p of [...this.placas]) {
      if (p.estado === 'cayendo') {
        p.t += dt / 0.6;
        const t = Math.min(1, p.t), [x0, y0, z0] = p.desde, [x1, y1, z1] = p.hacia;
        p.x = x0 + (x1 - x0) * t; p.y = y0 + (y1 - y0) * t; p.z = z0 + (z1 - z0) * t - 30 * Math.sin(Math.PI * t) * 0;
        if (t >= 1) p.estado = 'en caja';
      } else if (p.estado !== 'en caja' && v) {
        let nx = p.x + v * dt;
        if (topeAbajo && p.x < PUESTO.xTope) nx = Math.min(nx, PUESTO.xTope - MundoEstacion.medioLargoX(p.ang));
        p.x = nx;
        if (p.x - PLACA.largo / 2 > BANDA.x1 - 20) {
          const y = this.servos.desviador.a < 0 ? SALIDA.yRechazo : SALIDA.yOk;
          const enCaja = this.placas.filter((q) => q.estado === 'en caja' && q.hacia[1] === y);
          if (enCaja.length >= 5) this.quitarPlaca(enCaja[0]);
          Object.assign(p, { estado: 'cayendo', t: 0, desde: [p.x, p.y, p.z], hacia: [SALIDA.x + 75, y, Z_MESA + 4 + 2 * enCaja.length] });
        }
      }
      // El sujetador cerrado lleva la placa contra la guía y la endereza contra el tope.
      if (p.estado === 'en puesto' && this.servos.sujetador.a > 0.5) {
        const f = Math.min(1, 8 * dt);
        p.ang += ((p.angFinal ?? p.ang) - p.ang) * f;
        p.y += (PUESTO.yGuia - MundoEstacion.medioAnchoY(p.ang) - 0.2 - p.y) * f;
        p.x = PUESTO.xTope - MundoEstacion.medioLargoX(p.ang);
      }
      p.grupo.position.set(p.x * M, p.y * M, p.z * M);
      p.grupo.rotation.z = p.ang;
    }
    this.cinta.material.color.setHex(v ? 0x232328 : 0x1d1d20);
    const t = this.punta();
    const pen = this.superficie(t.x, t.y) - t.z;
    this.hundimiento = Math.max(0, Math.min(HERRAMIENTA.carrera, pen));
    this.movil.position.set(-HERRAMIENTA.eje[0] * this.hundimiento, -HERRAMIENTA.eje[1] * this.hundimiento, -HERRAMIENTA.eje[2] * this.hundimiento);
    this.choque = this.revisarChoque(pen);
    // S1 ve una placa debajo de él (en la entrada); S2 ve el tornillo con la palanca cerrada (a menos de 4 mm).
    const vista = this.placaEn(SENSOR.s1.x, SENSOR.s1.y);
    this.senales.di1 = vista ? 1 : 0;
    this.led1.material.color.set(vista ? 0xffc020 : 0x443a11);
    this.senales.di2 = this.servos.sujetador.a > 0.97 ? 1 : 0;
    this.led2.material.color.set(this.senales.di2 ? 0xffc020 : 0x443a11);
    this.senales.di4 = this.hundimiento >= HERRAMIENTA.disparo ? 1 : 0;   // D2F a 1 mm; carga del servo a 0,3 mm
  }

  // ------------------------------------------------------------ cámaras
  // Pose calibrada (la que usa la visión) y pose real (la que dibuja) de la cámara externa, en mm.
  _matrizExterna(real = false) {
    const ce = CAM_EXTERNA, pos = new THREE.Vector3(...ce.pos), mira = new THREE.Vector3(...ce.mira);
    if (real) {
      // El montaje real difiere del calibrado: corrida y un giro de «inclinacion» grados.
      const e = ce.montaje;
      pos.add(new THREE.Vector3(e.dx, e.dy, e.dz));
      mira.add(new THREE.Vector3(e.dx, e.dy, 0)).add(new THREE.Vector3(0, Math.tan(e.inclinacion * RAD) * pos.distanceTo(mira), 0));
    }
    return matrizCamara(pos, mira, new THREE.Vector3(...ce.arriba));
  }

  // Webcam de muñeca para un marco de pinza (mm): va fija al efector, no al carro.
  _matrizEfector(Mpinza) {
    const a = (v) => new THREE.Vector3(...v).applyMatrix4(Mpinza);
    const up = new THREE.Vector3(0, 0, 1).transformDirection(Mpinza);
    return matrizCamara(a(CAM_EFECTOR.posF), a(CAM_EFECTOR.miraF), up);
  }

  // Coloca una cámara de three.js (mundo) según una matriz de cámara en el marco de la base (mm).
  _colocar(cam, Mc) {
    const r = this.escena.raiz;
    r.updateMatrixWorld(true);
    const pos = new THREE.Vector3().setFromMatrixPosition(Mc), fwd = new THREE.Vector3(0, 0, -1).transformDirection(Mc), up = new THREE.Vector3(0, 1, 0).transformDirection(Mc);
    cam.position.copy(r.localToWorld(pos.clone().multiplyScalar(M)));
    cam.up.copy(up.transformDirection(r.matrixWorld));
    cam.lookAt(r.localToWorld(pos.addScaledVector(fwd, 100).multiplyScalar(M)));
    cam.updateMatrixWorld(true);
  }

  // Imagen RGBA ({ ancho, alto, datos }, fila 0 arriba) de una cámara real: se dibuja la escena con la
  // pose real y se le aplica el lente (distorsión), el desenfoque y el ruido del sensor.
  capturar(cual) {
    const ext = cual === 'externa', cfg = ext ? CAM_EXTERNA : CAM_EFECTOR, optica = ext ? this.opticaExt : this.opticaEf;
    let sigma = cfg.desenfoque ?? 0.6;
    if (ext) this._colocar(this.camExterna, this._matrizExterna(true));
    else {
      this.escena.soporte.updateMatrixWorld(true);
      const Mc = this._matrizEfector(this.matrizPinza());
      this._colocar(this.camEfector, Mc);
      sigma = desenfoque(this.distanciaEje(Mc), CAM_EFECTOR.enfoque);
    }
    const rd = this.escena.renderer;
    const rt = (this._rt ||= {})[cual] ||= new THREE.WebGLRenderTarget(cfg.ancho, cfg.alto, { colorSpace: THREE.SRGBColorSpace });
    const ayudas = [this.escena.control.getHelper?.() ?? this.escena.control, this.escena.fantasma.grupo];
    const vis = ayudas.map((a) => a.visible);
    ayudas.forEach((a) => { a.visible = false; });
    rd.setRenderTarget(rt);
    rd.render(this.escena.escena, ext ? this.camExterna : this.camEfector);
    const crudo = new Uint8Array(cfg.ancho * cfg.alto * 4);
    rd.readRenderTargetPixels(rt, 0, 0, cfg.ancho, cfg.alto, crudo);
    rd.setRenderTarget(null);
    ayudas.forEach((a, i) => { a.visible = vis[i]; });
    const datos = new Uint8ClampedArray(crudo.length), fila = cfg.ancho * 4;
    for (let y = 0; y < cfg.alto; y++) datos.set(crudo.subarray((cfg.alto - 1 - y) * fila, (cfg.alto - y) * fila), y * fila);
    return optica.revelar({ ancho: cfg.ancho, alto: cfg.alto, datos }, this.uCamara, { sigma, ruido: cfg.ruido });
  }

  // Distancia (mm) de la webcam de muñeca a la superficie, sobre su eje óptico.
  distanciaEje(Mc) {
    const o = new THREE.Vector3().setFromMatrixPosition(Mc), d = new THREE.Vector3(0, 0, -1).transformDirection(Mc);
    let t = 0;
    for (let i = 0; i < 6; i++) { const p = o.clone().addScaledVector(d, t); t += (p.z - this.superficie(p.x, p.y)) / Math.max(0.2, -d.z); }
    return t;
  }

  // Rayo de un píxel (u, v) de una cámara con matriz Mc → punto [x, y] mm sobre el plano z.
  static rayoAPlano(optica, Mc, u, v, z) {
    const [x, y] = optica.normalizar(u, v);
    const o = new THREE.Vector3().setFromMatrixPosition(Mc), d = new THREE.Vector3(x, -y, -1).transformDirection(Mc);
    const t = (z - o.z) / d.z;
    return [o.x + t * d.x, o.y + t * d.y];
  }

  // Punto de la base (mm) → píxel de una cámara con matriz Mc; w = profundidad.
  static proyectar(optica, Mc, p) {
    const c = new THREE.Vector3(...p).applyMatrix4(new THREE.Matrix4().copy(Mc).invert());
    const [u, v] = optica.aPixel(c.x / -c.z, -c.y / -c.z);
    return [u, v, -c.z];
  }

  // Píxel (u, v) de la cámara externa → punto [x, y] mm sobre el plano z de la placa (pose calibrada).
  aPlano(u, v, z = Z_PLACA) { return MundoEstacion.rayoAPlano(this.opticaExt, this._matrizExterna(), u, v, z); }

  // Punto [x, y] mm del plano de la placa → píxel (u, v) de la cámara externa (pose calibrada).
  proyectarExterna(p, z = Z_PLACA) { return MundoEstacion.proyectar(this.opticaExt, this._matrizExterna(), [p[0], p[1], z]).slice(0, 2); }

  // Cámara del efector según la postura MANDADA (Mpinza nominal, mm): lo que el controlador cree.
  rayoEfector(Mpinza, u, v, z = Z_PLACA) { return MundoEstacion.rayoAPlano(this.opticaEf, this._matrizEfector(Mpinza), u, v, z); }
  proyectarEfector(Mpinza, p) { return MundoEstacion.proyectar(this.opticaEf, this._matrizEfector(Mpinza), p); }

  // mm por píxel en el plano de la placa para la cámara del efector, cerca del punto p.
  mmPorPixelEfector(Mpinza, p) {
    const a = this.proyectarEfector(Mpinza, p), b = this.proyectarEfector(Mpinza, [p[0] + 1, p[1], p[2]]), c = this.proyectarEfector(Mpinza, [p[0], p[1] + 1, p[2]]);
    return 1 / Math.sqrt(Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])));
  }
}
