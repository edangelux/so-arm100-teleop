// Banco de entrenamiento: una escena aparte con un trozo de placa, un pad y una unión, vista por
// una cámara igual a la webcam de muñeca del efector activo cuando inspecciona (mismo lente, mismo
// ruido, mismo desenfoque). Genera imágenes etiquetadas para entrenar la red, sin tocar la estación.
import * as THREE from 'three';
import { PLACA, Z_PLACA, CAM_EFECTOR, PUESTO, BANDA, HERRAMIENTA } from './disposicion.js';
import { marcoPinza } from './herramienta.js';
import { puntoInspeccion } from './rapid.js';
import { Optica, desenfoque } from './optica.js';

const M = 0.001;


export class Banco {
  // entorno: el mapa de entorno de la escena principal, para que el metal brille igual que en la estación.
  constructor(renderer, entorno = null) {
    this.renderer = renderer;
    this.optica = new Optica(CAM_EFECTOR);
    const e = this.escena = new THREE.Scene();
    e.environment = entorno;
    e.environmentIntensity = 0.55;
    this.cielo = new THREE.HemisphereLight(0xf0eeff, 0x150f23, 0.6); this.cielo.position.set(0, 0, 1); e.add(this.cielo);
    this.sol = new THREE.DirectionalLight(0xffffff, 2.2); this.sol.position.set(-0.6, -0.8, 1.6); e.add(this.sol);
    this.contra = new THREE.DirectionalLight(0x6a5fc1, 1.4); this.contra.position.set(0.8, 1, 0.6); e.add(this.contra);
    this.placa = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, PLACA.espesor * M), new THREE.MeshStandardMaterial({ color: 0x1e6e3c, roughness: 0.55 }));
    this.anillo = new THREE.Mesh(new THREE.RingGeometry(PLACA.rAgujero * M, PLACA.rPad * M, 32), new THREE.MeshStandardMaterial({ color: 0xd08a45, metalness: 0.5, roughness: 0.35 }));
    this.hueco = new THREE.Mesh(new THREE.CircleGeometry(PLACA.rAgujero * M, 16), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 1 }));
    this.soldadura = new THREE.MeshStandardMaterial({ color: 0xd9dbe2, metalness: 0.9, roughness: 0.18 });
    this.tinta = new THREE.MeshStandardMaterial({ color: 0x070709, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -2 });
    this.pad = new THREE.Group();
    this.pad.add(this.placa, this.anillo, this.hueco);
    this.placa.position.z = -PLACA.espesor / 2 * M;
    this.anillo.position.z = 0.03 * M; this.hueco.position.z = 0.04 * M;
    e.add(this.pad);
    this.cam = new THREE.PerspectiveCamera(this.optica.fovRender, CAM_EFECTOR.ancho / CAM_EFECTOR.alto, 0.003, 2);
    this.rt = new THREE.WebGLRenderTarget(CAM_EFECTOR.ancho, CAM_EFECTOR.alto, { colorSpace: THREE.SRGBColorSpace });
    this.crudo = new Uint8Array(CAM_EFECTOR.ancho * CAM_EFECTOR.alto * 4);
    this.unionM = null;
  }

  // Imagen recortada de una unión y su escala (mm/px). u: azar para variar pad, giro, pose y luz.
  // union = { radio, dx, dy } para una unión de soldadura, o { punto: { dx, dy, r } | null } para un punto
  // de tinta del Sharpie (null: pad sin marca). Para el punto devuelve también puntoPx: dónde cae su
  // centro respecto del centro del pad en la imagen (px), la etiqueta para la red convolucional.
  muestra(union, u) {
    const [lx, ly] = PLACA.pads[Math.floor(u() * PLACA.pads.length)];
    const ang = (u() * 2 - 1) * 0.05, c = Math.cos(ang), s = Math.sin(ang);
    const p = [PUESTO.xCentro + 4 * (u() * 2 - 1) + lx * c - ly * s, BANDA.y + 2 * (u() * 2 - 1) + lx * s + ly * c, Z_PLACA];
    this.pad.position.set(p[0] * M, p[1] * M, p[2] * M);
    this.pad.rotation.z = ang;
    if (this.unionM) { this.unionM.removeFromParent(); this.unionM = null; }
    if (union.radio) {
      const r = union.radio, h = 0.5 * r, R = (r * r + h * h) / (2 * h), th = Math.asin(Math.min(1, r / R));
      this.unionM = new THREE.Mesh(new THREE.SphereGeometry(R * M, 28, 12, 0, 2 * Math.PI, 0, th).rotateX(Math.PI / 2), this.soldadura);
      this.unionM.position.set(union.dx * M, union.dy * M, (h - R) * M);
    } else if (union.punto) {
      this.unionM = new THREE.Mesh(new THREE.CircleGeometry(union.punto.r * M, 32), this.tinta);
      this.unionM.position.set(union.punto.dx * M, union.punto.dy * M, 0.06 * M);
    }
    if (this.unionM) this.pad.add(this.unionM);
    // Endoscopio en el punto de inspección, con el error de posición del brazo (±1,5 mm por eje).
    const ruido = () => (u() * 2 - 1) * 1.5;
    const mp = marcoPinza(puntoInspeccion(p, HERRAMIENTA).map((v) => v + ruido()), HERRAMIENTA);
    const pos = mp.aBase(CAM_EFECTOR.posF), mira = mp.aBase(CAM_EFECTOR.miraF);
    this.cam.position.copy(pos).multiplyScalar(M);
    this.cam.up.copy(mp.ejes.z);
    this.cam.lookAt(mira.multiplyScalar(M));
    this.cam.updateMatrixWorld(true);
    // Variación de luz: a veces el brazo da sombra sobre la unión.
    this.sol.intensity = 2.2 * (u() < 0.35 ? 0.15 + 0.3 * u() : 0.8 + 0.4 * u());
    this.cielo.intensity = 0.6 * (0.7 + 0.6 * u());
    const rd = this.renderer, { ancho, alto } = CAM_EFECTOR;
    rd.setRenderTarget(this.rt);
    rd.render(this.escena, this.cam);
    rd.readRenderTargetPixels(this.rt, 0, 0, ancho, alto, this.crudo);
    rd.setRenderTarget(null);
    const fila = ancho * 4, datos = new Uint8ClampedArray(this.crudo.length);
    for (let y = 0; y < alto; y++) datos.set(this.crudo.subarray((alto - 1 - y) * fila, (alto - y) * fila), y * fila);
    // Píxel real (con el lente) del centro del pad y escala alrededor.
    const proy = (q) => this.optica.pixelVerdadero(new THREE.Vector3(q[0] * M, q[1] * M, q[2] * M).applyMatrix4(this.cam.matrixWorldInverse));
    const a = proy(p), b = proy([p[0] + 1, p[1], p[2]]), d = proy([p[0], p[1] + 1, p[2]]);
    const mmPx = 1 / Math.sqrt(Math.abs((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])));
    // El centro del recorte lleva el error con que la inspección ubica el pad (±3 px ≈ ±0,2 mm).
    a[0] += 3 * (u() * 2 - 1); a[1] += 3 * (u() * 2 - 1);
    const n = CAM_EFECTOR.recorte, distancia = pos.distanceTo(new THREE.Vector3(...p));
    const recorte = this.optica.revelar({ ancho, alto, datos }, u, {
      sigma: desenfoque(distancia, CAM_EFECTOR.enfoque), ruido: CAM_EFECTOR.ruido,
      ventana: [Math.round(a[0] - n / 2), Math.round(a[1] - n / 2), n, n],
    });
    let puntoPx = null;
    if (union.punto) {
      const { dx, dy } = union.punto, q = proy([p[0] + dx * c - dy * s, p[1] + dx * s + dy * c, p[2]]);
      puntoPx = [q[0] - a[0], q[1] - a[1]];     // respecto del centro del recorte (que ya lleva su error)
    }
    const padPx = [proy(p)[0] - a[0], proy(p)[1] - a[1]];
    return { recorte, mmPx, puntoPx, padPx };
  }
}
