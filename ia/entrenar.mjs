// Entrena la red convolucional de los puntos de tinta de principio a fin, un paso tras otro:
//   1. genera las imágenes con el banco virtual de la app   (ia/generar_datos.mjs)
//   2. entrena la red                                        (ia/cnn.py)
//   3. la compara con el método clásico                      (ia/comparar_clasico.mjs)
//   4. rehace las figuras del documento                      (ia/graficar.py)
// Si un paso falla, se detiene y dice cuál; con --desde N se retoma desde ese paso sin repetir los anteriores.
//
//   npm run ia                                  (con la app abierta: soarm-app)
//   npm run ia -- --desde 2                     (las imágenes ya están: sólo entrena, compara y grafica)
//   npm run ia -- --muestras 1500 --semilla 7 --epocas 24
//   npm run ia -- --probar                      (sólo revisa que todo esté listo, sin entrenar)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.join(AQUI, '..');
const URL = process.env.SOARM_URL ?? 'http://127.0.0.1:8642';
const PYTHON = process.env.PYTHON ?? (process.platform === 'win32' ? 'python' : 'python3');

const args = process.argv.slice(2);
const opcion = (nombre, porDefecto) => {
  const i = args.indexOf(`--${nombre}`);
  return i >= 0 && args[i + 1] !== undefined ? Number(args[i + 1]) : porDefecto;
};
const desde = opcion('desde', 1), muestras = opcion('muestras', 1500), semilla = opcion('semilla', 7), epocas = opcion('epocas', 24);
const probar = args.includes('--probar');
// Laptop que se calienta: 2 hilos para NumPy (ver ia/LEEME.md).
const env = { ...process.env, OPENBLAS_NUM_THREADS: process.env.OPENBLAS_NUM_THREADS ?? '2', OMP_NUM_THREADS: process.env.OMP_NUM_THREADS ?? '2' };

const PASOS = [
  { n: 1, que: `Generar ${muestras} imágenes por efector (banco virtual de la app)`, cmd: process.execPath, args: ['ia/generar_datos.mjs', String(muestras), String(semilla)], app: true },
  { n: 2, que: `Entrenar la red convolucional (${epocas} épocas, 2 hilos)`, cmd: PYTHON, args: ['ia/cnn.py', '--epocas', String(epocas)], datos: true },
  { n: 3, que: 'Comparar la red con el método clásico', cmd: process.execPath, args: ['ia/comparar_clasico.mjs'], datos: true },
  { n: 4, que: 'Rehacer las figuras del documento', cmd: PYTHON, args: ['ia/graficar.py'] },
];

const minutos = (ms) => `${(ms / 60000).toFixed(1)} min`;
const datosListos = () => ['puntos.bin', 'puntos.json'].every((f) => fs.existsSync(path.join(AQUI, 'datos', f)));

async function appAbierta() {
  try {
    const r = await fetch(URL, { signal: AbortSignal.timeout(4000) });
    return r.ok;
  } catch {
    return false;
  }
}

function revisarPython() {
  const r = spawnSync(PYTHON, ['-c', 'import numpy, matplotlib'], { cwd: RAIZ, env, encoding: 'utf8' });
  return r.status === 0 ? null : (r.error?.message ?? r.stderr.trim().split('\n').at(-1));
}

const pendientes = PASOS.filter((p) => p.n >= desde);
if (!pendientes.length) {
  console.error(`--desde ${desde}: no hay paso ${desde} (son 1 a ${PASOS.length}).`);
  process.exit(2);
}

// Revisión previa: así no se descubre a mitad de camino que falta algo.
const problemas = [];
if (pendientes.some((p) => p.app) && !(await appAbierta())) problemas.push(`La app no responde en ${URL}. Ábrela en Ubuntu con «soarm-app» y vuelve a correr esto.`);
if (desde > 1 && pendientes.some((p) => p.datos) && !datosListos()) problemas.push('No están las imágenes (ia/datos/puntos.bin y puntos.json). Empieza desde el paso 1.');
const errPy = revisarPython();
if (errPy) problemas.push(`Python (${PYTHON}) no tiene numpy o matplotlib: ${errPy}`);
console.log(`Entrenamiento de la red convolucional · pasos ${pendientes.map((p) => p.n).join(', ')} de ${PASOS.length}`);
for (const p of pendientes) console.log(`  ${p.n}. ${p.que}`);
// Fotos guardadas al operar la estación (aprendizaje en el camino): el paso 2 las suma a las del banco. Las guarda
// el servidor de la app, que puede correr en otra copia del proyecto (la de WSL): se bajan de ahí si responde.
if (!probar && pendientes.some((p) => p.n === 2) && (await appAbierta())) {
  try {
    const bajar = async (nombre) => {
      const r = await fetch(`${URL}/api/aprendizaje/${nombre}`);
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    };
    const [indice, binario] = [await bajar('campo.json'), await bajar('campo.bin')];
    if (indice && binario) {
      fs.mkdirSync(path.join(AQUI, 'datos'), { recursive: true });
      fs.writeFileSync(path.join(AQUI, 'datos', 'campo.bin'), binario);
      fs.writeFileSync(path.join(AQUI, 'datos', 'campo.json'), indice);
    }
  } catch (e) {
    console.log(`No se pudieron bajar las fotos de la operación de la app (${e.message}); se usan las que haya en ia/datos/.`);
  }
}
try {
  const campo = JSON.parse(fs.readFileSync(path.join(AQUI, 'datos', 'campo.json'), 'utf8')).muestras;
  const utiles = campo.filter((m) => !m.dudosa).length;
  console.log(`Fotos de la operación (ia/datos/campo.*): ${campo.length}, de las que ${utiles} entran al entrenamiento (las otras son dudosas).`);
} catch {
  console.log('Fotos de la operación: todavía ninguna (se guardan solas al marcar con la estación).');
}
if (problemas.length) {
  console.error('\nFalta algo antes de empezar:');
  for (const m of problemas) console.error(`  - ${m}`);
  process.exit(1);
}
if (probar) {
  console.log('\nTodo listo (--probar: no se entrenó nada).');
  process.exit(0);
}

const inicio = Date.now();
for (const p of pendientes) {
  console.log(`\n=== Paso ${p.n} de ${PASOS.length}: ${p.que} ===`);
  const t0 = Date.now();
  const r = spawnSync(p.cmd, p.args, { cwd: RAIZ, env, stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`\nFalló el paso ${p.n} (${p.que})${r.error ? `: ${r.error.message}` : `, código ${r.status}`}.`);
    console.error(`Corrige el error y retoma desde ahí:  npm run ia -- --desde ${p.n}`);
    process.exit(1);
  }
  console.log(`Paso ${p.n} listo en ${minutos(Date.now() - t0)}.`);
}
console.log(`\nTerminado en ${minutos(Date.now() - inicio)}.`);
console.log('  Modelo para la app: app/web/modelos/estacion/cnn_puntos.json (recarga la página de la app para usarlo)');
console.log('  Métricas: ia/resultados/ · Figuras: docs/img/estacion_27_cnn_curvas.png y estacion_28_cnn_vs_clasico.png');
