// Programas RAPID de una placa, generados a partir de lo que vieron las cámaras.
// Los eventos del proceso viajan como TPWrite: «MEDIR k» cuando la cámara del efector mira el pad k
// antes de soldar, «SOLDAR k» (o «MARCAR k», con el Sharpie) con la punta apoyada e «INSPECCIONAR k» al
// fotografiar la unión o el punto de tinta.
import { robtargetPunta, ejeHerramienta } from './herramienta.js';
import { HERRAMIENTA, ESPERA } from './disposicion.js';

const n2 = (v) => (Math.abs(v) < 0.005 ? '0' : v.toFixed(2));
const rt = (v) => `[${v.map(n2).join(', ')}]`;

// Búsqueda de contacto, como SearchL de ABB: desde ARRIBA mm sobre la superficie esperada baja en un
// solo movimiento lento hasta ABAJO mm bajo ella. «BUSCAR k» avisa al controlador: cuando el sensor del
// efector detecta el contacto, guarda la altura y detiene el brazo EXTRA mm más abajo.
// Con resorte (EF-MAR) busca 5 mm y sobrepasa 1 mm; rígido (soporte en J5) busca 3 mm y se detiene al tocar.
export const busqueda = (h = HERRAMIENTA) => ({ arriba: 4, abajo: h.carrera > 2 ? 5 : 3, extra: h.extra, vel: h.vel });

// Punto desde el que la cámara del efector mira el pad: la punta retirada sobre su eje.
export function puntoInspeccion(p, h = HERRAMIENTA) {
  const z = ejeHerramienta(p, h);
  return [p[0] - z.x * h.alejar, p[1] - z.y * h.alejar, p[2] - z.z * h.alejar];
}

// Entrada unidireccional: cada punto se aborda desde el mismo lado del giro de la base (12 mm antes,
// en el sentido de J1), para que el juego de J1 quede siempre del mismo lado al medir, al soldar y al
// retrabajar. Sin esto, un retrabajo que llega desde la espera encuentra el juego del otro lado
// (0,5° de J1 son ≈ 2,6 mm a 300 mm) y la corrección medida ya no vale.
const ANTES = 12;
function entrada(p) {
  const r = Math.hypot(p[0], p[1]) || 1;
  return [n2((ANTES * p[1]) / r), n2((-ANTES * p[0]) / r)];
}

const encabezado = (titulo, texto, h = HERRAMIENTA) => [`! Estación de soldadura autónoma · ${titulo}`, `! ${texto}`,
  `! Herramienta ${h.nombre}: los puntos ya incluyen la corrección de la punta (la app no aplica tooldata).`, '',
  `CONST jointtarget espera := [${ESPERA.join(', ')}];`];

// Medición previa: la cámara del efector mira cada pad desde el punto de inspección. Con lo que ve se
// corrige la posición de cada unión (error de la cámara externa y del propio brazo).
export function generarMedicion(uniones, { h = HERRAMIENTA, titulo = 'placa' } = {}) {
  const L = encabezado(`medición ${titulo}`, `La cámara del efector ubica los ${uniones.length} pads antes de soldar.`);
  for (const u of uniones) L.push(`CONST robtarget i${u.k} := ${rt(robtargetPunta(puntoInspeccion(u.p, h), h))};`);
  L.push('', 'PROC main()', '  MoveAbsJ espera, v500, fine;');
  for (const u of uniones) {
    const [ax, ay] = entrada(u.p);
    L.push('  WaitDI di3, 1;', `  MoveJ Offs(i${u.k}, ${ax}, ${ay}, 0), v200, z5;`, `  MoveL i${u.k}, v50, fine;`, `  TPWrite "MEDIR ${u.k}";`, '  WaitTime 0.2;');
  }
  L.push('  MoveAbsJ espera, v500, fine;', 'ENDPROC', '');
  return L.join('\n');
}

// uniones: [{ k, p: [x, y, z] mm de la superficie del pad }]; tiempo: s de contacto; titulo: comentario.
export function generarPrograma(uniones, { tiempo = 1.5, h = HERRAMIENTA, inspeccionar = true, titulo = 'placa', marcar = false } = {}) {
  const b = busqueda(h), accion = marcar ? 'MARCAR' : 'SOLDAR';
  const L = encabezado(titulo, `Generado por la visión: ${uniones.length} ${marcar ? 'puntos de tinta' : 'uniones'}, ${tiempo.toFixed(2)} s de contacto; búsqueda de contacto (${h.sensor}) de +${b.arriba} a −${b.abajo} mm.`, h);
  for (const u of uniones) {
    L.push(`CONST robtarget u${u.k} := ${rt(robtargetPunta(u.p, h))};`);
    if (inspeccionar) L.push(`CONST robtarget i${u.k} := ${rt(robtargetPunta(puntoInspeccion(u.p, h), h))};`);
  }
  L.push('', 'PROC main()', '  MoveAbsJ espera, v500, fine;');
  for (const u of uniones) {
    const [ax, ay] = entrada(u.p);
    L.push('  WaitDI di3, 1;',
      `  MoveJ Offs(u${u.k}, ${ax}, ${ay}, 25), v300, z5;`,
      `  MoveL Offs(u${u.k}, 0, 0, 25), v100, z1;`,
      `  MoveL Offs(u${u.k}, 0, 0, ${b.arriba}), v40, fine;`,
      `  TPWrite "BUSCAR ${u.k}";                  ! se detiene al detectar el contacto (di4)`,
      `  MoveL Offs(u${u.k}, 0, 0, ${-b.abajo}), v${b.vel}, fine;`,
      `  TPWrite "${accion} ${u.k}";`,
      `  WaitTime ${tiempo.toFixed(2)};`,
      `  MoveL Offs(u${u.k}, 0, 0, 25), v100, z5;`);
  }
  if (inspeccionar) {
    L.push('  ! Inspección automática con la cámara del efector');
    for (const u of uniones) {
      const [ax, ay] = entrada(u.p);
      L.push(`  MoveJ Offs(i${u.k}, ${ax}, ${ay}, 0), v200, z5;`, `  MoveL i${u.k}, v50, fine;`, `  TPWrite "INSPECCIONAR ${u.k}";`, '  WaitTime 0.2;');
    }
  }
  L.push('  MoveAbsJ espera, v500, fine;', 'ENDPROC', '');
  return L.join('\n');
}
