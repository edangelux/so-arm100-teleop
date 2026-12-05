// Puente entre la Estación virtual y el brazo real.
//
// Toma las posiciones (uniones) que la Estación calculó para una placa — ya corregidas por la
// cámara externa y la webcam de muñeca — y genera un programa para repetirlas en el brazo físico.
//
// Se asume que el montaje físico final es el mismo que el modelo virtual de la Estación (misma
// mesa, misma pieza, misma disposición de cámaras), así que las posiciones y alturas que calculó
// la Estación se usan tal cual, sin ajuste manual de altura.
//
// Única diferencia respecto al RAPID que genera la Estación (rapid.js): sin búsqueda de contacto
// ("BUSCAR k"). Esa búsqueda, en la simulación, depende del sensor virtual di4; aquí se reemplaza
// por un descenso directo hasta la posición calculada, ya que el supuesto de montaje idéntico hace
// innecesaria la búsqueda.

import { analizar } from '../programa/lenguaje.js';
import { Detenido } from '../programa/ejecutor.js';
import { muestrear, puntosParaRobot } from '../programa/movimiento.js';
import { enviar } from '../api.js';
import { ESPERA, HERRAMIENTA } from '../estacion/disposicion.js';

const n2 = (v) => (Math.abs(v) < 0.005 ? '0' : v.toFixed(2));
const rt = (v) => `[${v.map(n2).join(', ')}]`;

export function generarProgramaEspera(velocidad = 'v200') {
  return `CONST jointtarget espera := [${ESPERA.join(', ')}];\nPROC main()\n  MoveAbsJ espera, ${velocidad}, fine;\nENDPROC\n`;
}

export function generarProgramaReal(uniones, { alturaAcercarse = HERRAMIENTA.alejar, cabeceo = HERRAMIENTA.cab, tiempo = 1.5, titulo = 'placa' } = {}) {
  const L = [
    `! Repetición en el brazo real · ${titulo}`,
    '! Generado a partir de las posiciones que calculó la Estación virtual (cámara externa + webcam de muñeca).',
    '! El montaje físico final replica el de la Estación: las alturas se usan tal cual, sin ajuste manual.',
    '',
  ];
  for (const u of uniones) L.push(`CONST robtarget u${u.k} := ${rt([u.p[0], u.p[1], u.p[2] + alturaAcercarse, cabeceo, 0])};`);
  L.push('', 'PROC main()');
  for (const u of uniones) {
    L.push(
      `  MoveJ u${u.k}, v250, z5;`,
      `  MoveL Offs(u${u.k}, 0, 0, ${n2(-alturaAcercarse)}), v80, fine;`,
      `  WaitTime ${tiempo.toFixed(2)};`,
      `  MoveL u${u.k}, v120, z5;`,
    );
  }
  L.push('ENDPROC', '');
  return L.join('\n');
}

async function moverRobotReal(app, ejecutor, tr) {
  const { puntos, mueve } = puntosParaRobot(tr);
  const qf = tr.q[tr.q.length - 1];
  let duracion = tr.duracion;
  if (puntos.length && mueve) duracion = (await enviar('/api/trayectoria', { puntos })).duracion ?? tr.duracion;
  const fin = Array.from(qf).slice(0, 5);
  const t0 = performance.now();
  let quieto = 0, previo = null;
  await new Promise((resolver, rechazar) => {
    const paso = () => {
      if (ejecutor.detener) return rechazar(new Detenido());
      const t = (performance.now() - t0) / 1000;
      muestrear(tr, Math.min(t, tr.duracion));
      const medida = app.posturaActual().slice(0, 5);
      const error = Math.max(...medida.map((v, j) => Math.abs(v - fin[j])));
      const mov = previo ? Math.max(...medida.map((v, j) => Math.abs(v - previo[j]))) : 1;
      previo = medida;
      quieto = mov < 0.002 ? quieto + 1 : 0;
      if (t >= duracion && (error < 0.03 || (quieto > 25 && error < 0.05))) { setTimeout(resolver, 250); return; }
      if (t > duracion * 8 + 8) return rechazar(new Error('El robot no llegó al final del movimiento. Revise la sesión y la fuente.'));
      requestAnimationFrame(paso);
    };
    paso();
  });
}

export async function ejecutarProgramaReal(app, ejecutor, texto, { override = 0.4, onLog } = {}) {
  const analisis = analizar(texto);
  if (analisis.errores.length) throw new Error(`Línea ${analisis.errores[0].linea}: ${analisis.errores[0].mensaje}`);
  const q0 = app.posturaActual().slice(0, 5);
  const pinza0 = app.posturaActual()[5] ?? 1.2;
  await ejecutor.ejecutar(analisis, {
    q0, pinza0, senales: {},
    mover: (tr) => moverRobotReal(app, ejecutor, tr),
    pinza: async () => {},
    esperar: (s) => new Promise((r) => setTimeout(r, s * 1000)),
    esperarEntrada: async () => {},
    salida: () => {},
    escribir: (t) => onLog?.(t),
    pausa: async () => {},
    ceder: () => new Promise((r) => setTimeout(r, 0)),
  }, { override });
}
