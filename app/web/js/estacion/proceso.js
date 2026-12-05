// Proceso autónomo de la estación de soldadura. Ciclo por placa:
//   alimentar → tope (S1) y sujetador (S2) → cámara externa → medición con la webcam de muñeca →
//   soldar con búsqueda de contacto (S4) → inspección con IA → retrabajo → desviador a OK o rechazo
//   → ajuste adaptativo del tiempo de contacto.
// El brazo virtual se comporta como el real: los servos tienen descalibración, juego y resolución,
// así que la postura alcanzada no es la mandada. La medición con la webcam de muñeca lo corrige.
// Todo corre sobre el gemelo digital; no envía nada al brazo físico.
import * as THREE from 'three';
import { Ejecutor, Detenido } from '../programa/ejecutor.js';
import { analizar } from '../programa/lenguaje.js';
import { muestrear } from '../programa/movimiento.js';
import { generarPrograma, generarMedicion } from './rapid.js';
import { puntaMarcador } from './herramienta.js';
import { localizarPlaca, recortar, recorteRect, aBase, ubicarPad, centroPad, medirPunto } from './vision.js';
import { caracteristicas, RedNeuronal, evaluar, partir, DetectorAnomalias } from './aprendizaje.js';
import { azar, formarUnion, retrabajar, muestraDeClase, CLASES, T_NOMINAL, R_NOMINAL } from './soldadura.js';
import { Banco } from './banco.js';
import { CnnPuntos } from './cnn.js';
import { ErrorBrazo } from './error_brazo.js';
import { Memoria, claveMemoria, etiquetaCampo } from './memoria.js';
import { ModeloServos } from './servos.js';
import { PLACA, Z_PLACA, PUESTO, SENSOR, BANDA, SALIDA, CAM_EFECTOR, CAM_EXTERNA, ESPERA, HERRAMIENTA, TAREA, elegirEfector, elegirCamaraExterna, elegirTarea } from './disposicion.js';

// Resultado de la inspección de un punto de tinta (proceso de marcado).
export const CLASES_MARCADO = ['centrado', 'corrido', 'sin marca'];

const LIMPIEZA_CADA = 10;          // placas entre limpiezas automáticas de la punta
const CAIDA_RENDIMIENTO = 0.018;   // fracción de estaño que se pierde por placa sin limpiar
const VENTANA_MEDIR = 360;
const MIN_APRENDIDO = 16;           // observaciones antes de confiar en el modelo del error del brazo
const SIGMA_CONFIANZA = 0.25;      // mm: si la incertidumbre de un pad es mayor, ese pad se mide
const RESIDUO_MAXIMO = 0.35;       // mm: una verificación peor que esto invalida el modelo         // px: ±11 mm alrededor de donde la visión externa puso el pad
const RAD = Math.PI / 180;

export class Proceso {
  constructor(app, mundo) {
    this.app = app;
    this.mundo = mundo;
    this.ejecutor = new Ejecutor(app.cadena, app.modelo.poses);
    this.servos = new ModeloServos(app.cadena, azar(77));
    this.qCmd = null;
    this.u = azar(2026);
    this.override = 0.7;
    this.estado = 'sin entrenar';
    this.automatico = false;
    this.paro = false;
    this.tiempo = T_NOMINAL;
    this.rendimiento = 1;
    this.desdeLimpieza = 0;
    this.red = null;
    this.metricas = null;
    this.k = { placas: 0, ok: 0, rechazo: 0, uniones: 0, retrabajos: 0, inspecciones: 0, aciertos: 0, anomalias: 0, ciclos: [], errVision: [], errPunta: [], defectos: [0, 0, 0, 0], puntos: [0, 0, 0], errMedida: [], errMedidaCnn: [], aciertosCnn: [0, 0], aciertosClasico: [0, 0] };
    this.corregir = true;
    this.errorBrazo = new ErrorBrazo();
    this.aprenderError = true;
    // La altura de disparo se guarda con la postura mandada: resolución ≈ 0,1 mm [propuesta].
    this.detectorPlaca = new DetectorAnomalias({ minimo: 8, resolucion: 0.1 });
    this.detectorUnion = new DetectorAnomalias({ minimo: 24, resolucion: 0.1 });
    this.busqueda = null;
    this.lecturas = [];
    this.historial = [];
    this.alPlacaLista = null;
    this.oyentes = {};
  }

  on(ev, f) { (this.oyentes[ev] ||= []).push(f); }
  emitir(ev, d) { (this.oyentes[ev] || []).forEach((f) => f(d)); }
  log(t, tipo = '') { this.emitir('log', { t, tipo }); }
  fijarEstado(e) { this.estado = e; this.emitir('cambio'); }

  // ------------------------------------------------------------ entrenamiento de la IA
  async entrenar(n = 360) {
    this.fijarEstado('entrenando');
    this.log(`Generando ${n} imágenes etiquetadas en el banco virtual (webcam de muñeca con lente, ruido y desenfoque reales)…`);
    const banco = new Banco(this.app.escena.renderer, this.app.escena.escena.environment), u = azar(99), X = [], y = [], ejemplos = [];
    for (let i = 0; i < n; i++) {
      const m = muestraDeClase(i % 4, u);
      const { recorte, mmPx } = banco.muestra(m, u);
      X.push(caracteristicas(recorte, mmPx));
      y.push(m.clase);
      if (i < 8) ejemplos.push({ recorte, clase: m.clase });
      if (i % 20 === 19) { this.emitir('progreso', (i + 1) / n); await new Promise((r) => setTimeout(r, 0)); }
    }
    const { entrenamiento, prueba } = partir(n, 0.25, u);
    this.red = new RedNeuronal(X[0].length, 12, 4, azar(5));
    const perdidas = this.red.entrenar(entrenamiento.map((i) => X[i]), entrenamiento.map((i) => y[i]), { epocas: 160 });
    this.metricas = { ...evaluar(this.red, prueba.map((i) => X[i]), prueba.map((i) => y[i]), 4), perdidas, n, nPrueba: prueba.length, ejemplos };
    this.log(`Red entrenada: exactitud ${(this.metricas.exactitud * 100).toFixed(1)} % en ${prueba.length} imágenes que no vio al entrenar.`, 'l-ok');
    // Se recupera lo demás antes de guardar, para no pisar con vacío lo aprendido en otra sesión.
    await this.recordar();
    this.guardarMemoria();
    this.fijarEstado('listo');
  }

  // ------------------------------------------------------------ memoria de lo aprendido (memoria.js)
  // Una memoria por efector y cámara externa: el error del brazo, los detectores de anomalías y la red de
  // soldaduras. Se recupera al iniciar y se guarda al terminar cada placa y al entrenar.
  claveMemoria() { return claveMemoria('estacion', HERRAMIENTA.id, CAM_EXTERNA.id); }

  async recordar() {
    const clave = this.claveMemoria();
    if (this.memoriaDe === clave) return;
    this.memoriaDe = clave;
    const d = await Memoria.leer(clave);
    if (!d) { this.log('Memoria de la IA: nada guardado todavía para este efector y esta cámara; aprende desde cero y lo guarda al terminar cada placa.'); return; }
    const partes = [];
    if (this.errorBrazo.restaurar(d.errorBrazo) && this.errorBrazo.n) partes.push(`${this.errorBrazo.n} mediciones del error del brazo`);
    if (this.detectorPlaca.restaurar(d.detectorPlaca) && this.detectorUnion.restaurar(d.detectorUnion) && this.detectorUnion.n) partes.push(`${this.detectorUnion.n} lecturas de los detectores de anomalías`);
    if (!this.red && d.red) {
      const red = new RedNeuronal(d.red.estado?.media?.length ?? 0, 12, 4, azar(5));
      if (d.red.estado?.media?.length && red.restaurar(d.red.estado)) { this.red = red; this.metricas = { ...d.red.metricas, ejemplos: [] }; partes.push('la red de soldaduras entrenada'); }
    }
    this.log(partes.length ? `Memoria de la IA: recordé ${partes.join(', ')}. Sigue aprendiendo desde ahí.` : 'Memoria de la IA: lo guardado no sirve para esta versión; aprende desde cero.', partes.length ? 'l-ok' : 'l-aviso');
    this.emitir('cambio');
  }

  guardarMemoria() {
    this.memoriaDe = this.claveMemoria();
    const red = this.red ? { estado: this.red.estado(), metricas: { ...this.metricas, ejemplos: undefined } } : null;
    return Memoria.guardar(this.memoriaDe, {
      version: 1, efector: HERRAMIENTA.id, camara: CAM_EXTERNA.id, guardado: new Date().toISOString(),
      errorBrazo: this.errorBrazo.estado(), detectorPlaca: this.detectorPlaca.estado(), detectorUnion: this.detectorUnion.estado(), red,
    });
  }

  // ------------------------------------------------------------ marcha y paro
  async iniciar() {
    if (this.automatico || this.paro) return;
    await this.recordar();
    if (TAREA.id === 'soldadura' && !this.red) await this.entrenar();
    if (TAREA.id === 'marcado' && this.cnn === undefined) {
      try {
        this.cnn = await CnnPuntos.cargar();
        const m = this.cnn.m.metricas;
        this.log(`Red convolucional de inspección cargada (ia/cnn.py): en sus imágenes de prueba ve la tinta el ${(m.presencia * 100).toFixed(1)} % de las veces y ubica el punto con ${m.error_desvio_mm.medio.toFixed(3)} mm de error medio.`, 'l-ok');
      } catch (e) {
        this.cnn = null;
        this.log(`No se cargó la red convolucional (${e.message}); se inspecciona sólo con el método clásico.`, 'l-aviso');
      }
    }
    this.automatico = true;
    this.fijarEstado('automático');
    this.luces('verde');
    try {
      while (this.automatico && !this.paro) await this.ciclo();
    } catch (e) {
      if (!(e instanceof Detenido)) { this.log(`Falla: ${e.message}`, 'l-error'); this.luces('rojo'); this.fijarEstado('falla'); return; }
    }
    if (!this.paro) { this.luces('apagado'); this.fijarEstado('listo'); this.log('Ciclo terminado: la estación quedó en espera.'); }
  }

  // Al abrir la estación el brazo está en espera (con el Sharpie puesto, la postura de reposo de la app
  // metería la punta en la mesa).
  // Cambia el efector o la cámara externa (con la celda detenida). La IA se vuelve a entrenar: el banco
  // de imágenes depende de la cámara de muñeca y del efector.
  configurar({ efector = HERRAMIENTA.id, externa = CAM_EXTERNA.id, tarea = TAREA.id } = {}) {
    if (this.automatico) { this.log('Detenga el ciclo antes de cambiar el proceso, el efector o la cámara.', 'l-aviso'); return false; }
    elegirEfector(efector);
    elegirCamaraExterna(externa);
    elegirTarea(tarea);
    this.mundo.aplicarConfig();
    // Otro efector u otra cámara: lo aprendido ya no vale. Lo de esta configuración se recupera al iniciar.
    this.errorBrazo.olvidar();
    this.detectorPlaca = new DetectorAnomalias({ minimo: 8, resolucion: 0.1 });
    this.detectorUnion = new DetectorAnomalias({ minimo: 24, resolucion: 0.1 });
    this.memoriaDe = null;
    this.red = null; this.metricas = null;
    this.fijarEstado('sin entrenar');
    this.log(`Configuración: ${TAREA.nombre} · ${HERRAMIENTA.nombre} · cámara externa: ${CAM_EXTERNA.nombre}. Contacto por ${HERRAMIENTA.sensor}.${TAREA.id === 'soldadura' ? ' Hay que volver a entrenar la IA.' : ''}`);
    for (const a of HERRAMIENTA.avisos) this.log(a, 'l-aviso');
    this.posicionInicial();
    return true;
  }

  posicionInicial() {
    if (this.automatico) return;
    this.qCmd = ESPERA.map((g) => g * RAD);
    this.servos.ultimo = null;
    this.app.escena.fijarPostura([...this.servos.alcanzada(this.qCmd), this.app.escena.q[5] ?? 1.2]);
  }

  terminarCiclo() { if (this.automatico) { this.automatico = false; this.log('Se detendrá al terminar la placa actual.'); this.emitir('cambio'); } }

  pararEmergencia() {
    this.paro = true;
    this.automatico = false;
    this.ejecutor.parar();
    this.mundo.bandaEncendida = false;
    this.luces('rojo');
    this.fijarEstado('paro de emergencia');
    this.log('PARO DE EMERGENCIA: robot, banda y servos detenidos.', 'l-error');
  }

  rearmar() {
    if (!this.paro && this.estado !== 'falla') return;
    this.paro = false;
    for (const p of [...this.mundo.placas]) this.mundo.quitarPlaca(p);
    this.mundo.fijarSenal('do4', 0); this.mundo.sujetar(false);
    this.luces('apagado');
    this.fijarEstado(this.red ? 'listo' : 'sin entrenar');
    this.log('Rearmado: se retiraron las placas de la banda. El robot volverá a espera al iniciar.');
  }

  luces(c) {
    this.mundo.fijarSenal('do1', c === 'verde' ? 1 : 0);
    this.mundo.fijarSenal('do2', c === 'ambar' ? 1 : 0);
    this.mundo.fijarSenal('do3', c === 'rojo' ? 1 : 0);
    this.emitir('cambio');
  }

  revisar() { if (this.paro) throw new Detenido(); }

  // Espera una condición. El plazo corre en tiempo SIMULADO (el de los cuadros que dibuja la
  // escena): con la pestaña oculta no hay cuadros y todo se congela, y en un equipo lento la banda
  // avanza más despacio que el reloj; ninguna de las dos cosas es una falla de la estación.
  async esperarQue(cond, que, maxS = 60) {
    const reloj = () => this.mundo.reloj ?? 0, t0 = reloj();
    while (!cond()) {
      this.revisar();
      if (reloj() - t0 > maxS) throw new Error(`Tiempo agotado esperando ${que}.`);
      await new Promise((r) => setTimeout(r, 30));
    }
  }

  async pausa(s) { const fin = (this.mundo.reloj ?? 0) + s; await this.esperarQue(() => (this.mundo.reloj ?? 0) >= fin, 'la pausa', s + 5); }

  // Posición verdadera (mm, base) del pad k de una placa: sólo para medir errores, el proceso no la usa.
  padReal(placa, k) { return aBase(placa, PLACA.pads[k - 1]); }

  // ------------------------------------------------------------ ciclo de una placa
  async ciclo() {
    const t0 = performance.now(), m = this.mundo;
    if (this.desdeLimpieza >= LIMPIEZA_CADA) {
      this.log(`Limpieza automática de la punta tras ${LIMPIEZA_CADA} placas: el rendimiento del estaño vuelve al 100 %.`);
      this.desdeLimpieza = 0; this.rendimiento = 1;
    }
    // 1. Alimentación: el tope baja, la placa entra por la banda y S1 la ve llegar.
    const placa = m.nuevaPlaca(++this.k.placas, this.u);
    placa.inspeccion = {};
    this.emitir('cambio');
    this.log(`Placa ${placa.id}: entra por la banda.`);
    m.fijarSenal('do4', 1);
    m.desviar('ok');
    m.bandaEncendida = true;
    // S1 está en la entrada del puesto (sobre la placa en el tope pasan la webcam y la muñeca): la placa
    // llega al tope por tiempo de banda desde que S1 deja de verla, más 0,5 s que la arriman contra el dedo.
    // Sólo cuenta el tiempo con la banda andando (la barrera S3 la detiene).
    const banda = () => { m.bandaEncendida = m.senales.di3 === 1 && !this.paro; };
    await this.esperarQue(() => { banda(); return m.senales.di1 === 1; }, 'que la placa llegue a S1', 40);
    await this.esperarQue(() => { banda(); return m.senales.di1 === 0; }, 'que la placa pase S1', 20);
    const falta = (PUESTO.xTope - SENSOR.s1.x - PLACA.largo) / BANDA.velocidad + 0.5;
    let corrido = 0, antes = m.reloj;
    await this.esperarQue(() => { if (m.bandaEncendida) corrido += m.reloj - antes; antes = m.reloj; banda(); return corrido >= falta; }, 'que la placa llegue al tope', 20);
    m.bandaEncendida = false;
    placa.estado = 'en puesto';
    placa.angFinal = placa.ang * 0.15 + 0.3 * RAD * this.u.normal();
    m.sujetar(true);
    await this.esperarQue(() => m.senales.di2 === 1, 'que el sujetador cierre (S2)', 5);
    this.log(`Placa ${placa.id}: pasó S1 y la banda la llevó al tope; el sujetador la lleva contra la guía y S2 lo confirma.`);
    await this.pausa(0.3);
    // 2. Robot fuera de la vista y foto de la cámara externa. Con la vista general, la placa se busca
    // en la región de interés del puesto.
    await this.irEspera();
    const img = m.capturar('externa'), roi = this.roiExterna();
    const loc = roi ? localizarPlaca(recorteRect(img, roi), (u, v) => m.aPlano(u + roi.u0, v + roi.v0)) : localizarPlaca(img, (u, v) => m.aPlano(u, v));
    this.emitir('imagen', { cual: 'externa', img, loc, roi });
    let ok = false;
    if (!loc.ok) {
      this.log(`Placa ${placa.id}: ${loc.motivo} Se rechaza sin soldar.`, 'l-error');
    } else {
      const errores = loc.pads.map((p) => { const r = this.padReal(placa, p.k); return Math.hypot(p.esperado[0] - r[0], p.esperado[1] - r[1]); });
      this.k.errVision.push(Math.max(...errores));
      this.log(`Cámara externa: placa en (${loc.pose.x.toFixed(1)}, ${loc.pose.y.toFixed(1)}) mm, girada ${(loc.pose.ang / RAD).toFixed(2)}°; ${loc.pads.filter((p) => p.visto).length}/8 pads confirmados. Error real máximo ${Math.max(...errores).toFixed(2)} mm (lente, calibración y montaje).`);
      const uniones = loc.pads.map((p) => ({ k: p.k, p: [...p.esperado, Z_PLACA], p0: [...p.esperado] }));
      this.placa = placa; this.uniones = uniones;
      // 3. Medición: la webcam de muñeca mira cada pad y corrige su posición. Con el modelo aprendido del error
      // del brazo, sólo se verifican los pads de los que el modelo no está seguro (al menos 2).
      this.modo = 'medir';
      await this.medirUniones(placa, uniones);
      // 4. Marcado (o soldadura) de los 8 pads con búsqueda de contacto e inspección.
      const marcar = TAREA.id === 'marcado';
      this.modo = 'soldar';
      const n0 = this.k.errPunta.length;
      await this.correr(generarPrograma(uniones, { tiempo: marcar ? TAREA.tiempo : this.tiempo, titulo: `placa ${placa.id}`, marcar }), `placa ${placa.id}`);
      const ep = this.k.errPunta.slice(n0);
      if (ep.length) this.log(`Error real de la punta al apoyar: medio ${(ep.reduce((a, b) => a + b, 0) / ep.length).toFixed(2)} mm, máximo ${Math.max(...ep).toFixed(2)} mm (el pad mide ${2 * PLACA.rPad} mm).`);
      if (!marcar) this.ajustarTiempo(placa);
      this.analizarContacto(placa);
      // 5. Retrabajo de lo que la inspección marcó como defectuoso (una sola vez). Al marcar, sólo se
      // repite un punto que falta: un punto corrido no se borra y la placa se rechaza.
      const malas = uniones.filter((u) => (marcar ? placa.inspeccion[u.k].clase === 2 : placa.inspeccion[u.k].clase !== 0));
      if (malas.length) {
        this.k.retrabajos += malas.length;
        this.luces('ambar');
        const nombres = marcar ? CLASES_MARCADO : CLASES;
        this.log(`Retrabajo de ${malas.length} ${marcar ? 'punto(s)' : 'unión(es)'}: ${malas.map((u) => `${u.k} (${nombres[placa.inspeccion[u.k].clase]})`).join(', ')}.`, 'l-aviso');
        this.modo = 'retrabajo';
        await this.correr(generarPrograma(malas, { tiempo: marcar ? TAREA.tiempo : this.tiempo * 0.8, titulo: `retrabajo placa ${placa.id}`, marcar }), `retrabajo placa ${placa.id}`);
        this.luces('verde');
      }
      ok = uniones.every((u) => placa.inspeccion[u.k].clase === 0);
      if (this.alPlacaLista) await this.alPlacaLista(placa, uniones, ok);
    }
    // 6. Descarga: se abre el sujetador, sube el tope y el desviador elige la caja.
    m.sujetar(false);
    await this.esperarQue(() => m.senales.di2 === 0, 'que el sujetador abra', 5);
    m.desviar(ok ? 'ok' : 'rechazo');
    m.fijarSenal('do4', 0);
    placa.estado = 'saliendo';
    await this.pausa(0.2);
    // No hay sensor en la salida (los cuatro del laboratorio ya están en uso): el controlador corre la
    // banda el tiempo que tarda la placa en pasar el desviador y caer, más 1 s de margen, contando sólo
    // con la banda andando. La simulación revisa al final que de verdad cayó.
    const tSalida = (SALIDA.x - PUESTO.xTope + PLACA.largo) / BANDA.velocidad + 1;
    let corridoS = 0, antesS = m.reloj;
    await this.esperarQue(() => { if (m.bandaEncendida) corridoS += m.reloj - antesS; antesS = m.reloj; m.bandaEncendida = m.senales.di3 === 1 && !this.paro; return corridoS >= tSalida; }, 'que la placa salga', 60);
    m.bandaEncendida = false;
    await this.esperarQue(() => placa.estado === 'en caja', 'que la placa termine de caer', 5);
    if (ok) this.k.ok++; else this.k.rechazo++;
    if (TAREA.id === 'soldadura') {
      this.desdeLimpieza++;
      this.rendimiento = Math.max(0.6, 1 - CAIDA_RENDIMIENTO * this.desdeLimpieza);
    }
    const dt = (performance.now() - t0) / 1000;
    this.k.ciclos.push(dt);
    this.historial.push({ placa: placa.id, ok, tiempo: this.tiempo, ciclo: dt });
    this.guardarMemoria();
    this.log(`Placa ${placa.id}: ${ok ? 'APROBADA → caja OK' : 'RECHAZADA → caja roja'} · ciclo ${dt.toFixed(1)} s.`, ok ? 'l-ok' : 'l-error');
    this.emitir('cambio');
  }

  // Medición con la webcam de muñeca, ayudada por el modelo aprendido del error (error_brazo.js).
  async medirUniones(placa, uniones) {
    const t0 = this.mundo.reloj ?? 0, gp = this.errorBrazo, listo = this.aprenderError && gp.n >= MIN_APRENDIDO;
    let medir = uniones;
    if (listo) {
      for (const u of uniones) {
        const { d, sigma } = gp.predecir(u.p0);
        u.p = [u.p0[0] + d[0], u.p0[1] + d[1], Z_PLACA]; u.sigma = sigma; u.prediccion = d;
      }
      // Verificación: los pads con más incertidumbre; siempre al menos 2, en extremos opuestos de la placa.
      const ordenados = [...uniones].sort((a, b) => b.sigma - a.sigma);
      medir = uniones.filter((u) => u.sigma > SIGMA_CONFIANZA);
      for (const u of [ordenados[0], uniones.find((v) => Math.hypot(v.p0[0] - ordenados[0].p0[0], v.p0[1] - ordenados[0].p0[1]) > 50) ?? ordenados[1]]) if (!medir.includes(u)) medir.push(u);
    }
    await this.correr(generarMedicion(medir, { titulo: `placa ${placa.id}` }), `medición placa ${placa.id}`);
    if (listo) {
      const residuos = medir.filter((u) => u.correccion != null).map((u) => u.correccion), peor = residuos.length ? Math.max(...residuos) : Infinity;
      if (peor > RESIDUO_MAXIMO) {
        this.log(`Error del brazo: la verificación se aparta ${Number.isFinite(peor) ? peor.toFixed(2) : '—'} mm de lo aprendido (máximo ${RESIDUO_MAXIMO}). Se olvida el modelo y se miden todos los pads.`, 'l-aviso');
        gp.olvidar();
        const resto = uniones.filter((u) => !medir.includes(u));
        if (resto.length) await this.correr(generarMedicion(resto, { titulo: `placa ${placa.id} (resto)` }), `medición placa ${placa.id}`);
        medir = uniones;
      } else {
        this.log(`Error del brazo aprendido (${gp.n} mediciones): se verificaron ${medir.length}/8 pads con residuo máximo ${peor.toFixed(2)} mm; los otros ${8 - medir.length} usan la corrección predicha (σ ≤ ${Math.max(...uniones.map((u) => u.sigma)).toFixed(2)} mm).`, 'l-ok');
      }
    }
    // Lo medido entra al modelo: la corrección total respecto de lo que dio la cámara externa.
    for (const u of medir) if (u.correccion != null) gp.observar(u.p0, [u.p[0] - u.p0[0], u.p[1] - u.p0[1]]);
    const corr = uniones.filter((u) => u.correccion != null);
    if (corr.length && !listo) this.log(`Medición con la webcam de muñeca: ${corr.length}/8 pads ubicados; corrección aplicada de ${Math.min(...corr.map((u) => u.correccion)).toFixed(2)} a ${Math.max(...corr.map((u) => u.correccion)).toFixed(2)} mm.`);
    (this.k.medicion ||= []).push({ pads: medir.length, s: (this.mundo.reloj ?? 0) - t0 });
  }

  // Región de interés de la cámara externa (px): rectángulo que contiene la proyección del puesto.
  roiExterna() {
    const r = CAM_EXTERNA.roi;
    if (!r) return null;
    const esq = r.x.flatMap((x) => r.y.map((y) => this.mundo.proyectarExterna([x, y])));
    const us = esq.map((p) => p[0]), vs = esq.map((p) => p[1]);
    const u0 = Math.max(0, Math.floor(Math.min(...us)) - 10), v0 = Math.max(0, Math.floor(Math.min(...vs)) - 10);
    return { u0, v0, ancho: Math.min(CAM_EXTERNA.ancho, Math.ceil(Math.max(...us)) + 10) - u0, alto: Math.min(CAM_EXTERNA.alto, Math.ceil(Math.max(...vs)) + 10) - v0 };
  }

  // Ajuste adaptativo: el radio medido por la visión corrige el tiempo de contacto de la próxima placa.
  ajustarTiempo(placa) {
    const radios = Object.values(placa.inspeccion).filter((i) => i.clase !== 3).map((i) => i.x[1]).filter((r) => r > 0.5);
    if (!radios.length) return;
    radios.sort((a, b) => a - b);
    const rMed = radios[Math.floor(radios.length / 2)];
    const factor = Math.max(0.85, Math.min(1.2, Math.sqrt((R_NOMINAL / rMed) ** 3)));
    const antes = this.tiempo;
    this.tiempo = Math.max(0.8, Math.min(3.5, this.tiempo * factor));
    this.log(`Ajuste adaptativo: radio mediano medido ${rMed.toFixed(2)} mm → tiempo de contacto ${antes.toFixed(2)} → ${this.tiempo.toFixed(2)} s.`);
  }

  // Sensor de contacto en dos niveles: la mediana de la placa entra a un detector entre placas
  // (placa alabeada) y lo que cada unión se aparta de esa mediana, a un detector por unión.
  // Con la búsqueda de contacto, la lectura es la altura (mm) a la que S4 se disparó.
  analizarContacto(placa) {
    const lect = Object.entries(placa.lecturas || {});
    if (!lect.length) return;
    const valores = lect.map(([, x]) => x).sort((a, b) => a - b), med = valores[Math.floor(valores.length / 2)];
    this.lecturas.push(med);
    const p = this.detectorPlaca.observar(med);
    if (p.anomalia) {
      this.k.anomalias++;
      this.log(`Anomalía en la placa ${placa.id}: contacto mediano a ${med.toFixed(2)} mm (z = ${p.z.toFixed(1)}; normal ${this.detectorPlaca.media.toFixed(2)} ± ${this.detectorPlaca.desviacion.toFixed(2)} mm). Placa alabeada: se avisa a calidad.`, 'l-aviso');
    }
    for (const [k, x] of lect) {
      const u = this.detectorUnion.observar(x - med);
      if (u.anomalia) {
        this.k.anomalias++;
        this.log(`Anomalía de contacto en la unión ${k}: se aparta ${(x - med).toFixed(2)} mm del resto de la placa (z = ${u.z.toFixed(1)}).`, 'l-aviso');
      }
    }
  }

  async irEspera() {
    await this.correr(`CONST jointtarget espera := [${ESPERA.join(', ')}];\nPROC main()\n  MoveAbsJ espera, v500, fine;\nENDPROC\n`, 'espera');
  }

  // ------------------------------------------------------------ ejecución del RAPID
  async correr(texto, titulo) {
    this.revisar();
    const a = analizar(texto);
    if (titulo !== 'espera') this.emitir('programa', { texto, titulo });
    const q = this.qCmd ?? this.app.escena.q.slice(0, 5);
    this.variables = null;
    await this.ejecutor.ejecutar(a, {
      q0: q.slice(0, 5), pinza0: this.app.escena.q[5] ?? 1.2, senales: this.mundo.senales,
      mover: (tr) => this.animar(tr),
      pinza: async () => {},
      esperar: (s) => this.esperarSoldando(s),
      esperarEntrada: (s, v) => {
        if (this.mundo.senales[s] !== v) { this.luces('ambar'); this.log(`Esperando ${s} = ${v} (barrera S3 cortada).`, 'l-aviso'); }
        return this.esperarQue(() => this.mundo.senales[s] === v, `${s} = ${v}`, 3600).then(() => { if (this.automatico) this.luces('verde'); });
      },
      salida: (s, v) => this.mundo.fijarSenal(s, v),
      escribir: (t) => this.evento(t),
      pausa: async () => {},
      ceder: () => new Promise((r) => setTimeout(r, 0)),
    }, { override: this.override });
  }

  // Animación de un tramo: el controlador manda la postura muestreada; el brazo alcanza la que le
  // permiten sus servos. El tiempo avanza sólo con la barrera S3 libre (paro seguro de categoría 2).
  animar(tr) {
    return new Promise((ok, mal) => {
      let t = 0, prev = performance.now();
      // Un subpaso: postura mandada en el instante tt, la que alcanzan los servos, sensores y choques.
      const en = (tt) => {
        const s = muestrear(tr, Math.min(tt, tr.duracion));
        this.qCmd = Array.from(s.q).slice(0, 5);
        this.app.escena.fijarPostura([...this.servos.alcanzada(this.qCmd), this.app.escena.q[5] ?? 1.2]);
        this.app.escena.soporte?.updateMatrixWorld(true);
        this.mundo.cuadro(0);
      };
      const paso = () => {
        if (this.ejecutor.detener || this.paro) return mal(new Detenido());
        const ahora = performance.now(), t0 = t;
        if (this.mundo.senales.di3 === 1) t += (ahora - prev) / 1000;
        prev = ahora;
        // Durante la búsqueda de contacto el controlador lee el sensor cada 5 ms como mucho (0,025 mm a
        // 5 mm/s), sin depender de cuántos cuadros por segundo dibuje el equipo; si no, con un equipo
        // lento la punta rígida pasaría de largo entre un cuadro y el siguiente.
        // Fuera de la búsqueda, el modelo de los servos recibe igual la postura cada 10 ms: su juego
        // depende de por dónde vino el movimiento, y con pocos cuadros por segundo se saltaría la ida
        // y vuelta de una articulación (0,5° en J1 son 2,6 mm en la punta).
        const b = this.busqueda, n = Math.max(1, Math.ceil((t - t0) / (b ? 0.005 : 0.01)));
        for (let i = 1; i <= n; i++) {
          const ti = t0 + ((t - t0) * i) / n;
          if (!b && i < n) { this.servos.alcanzada(Array.from(muestrear(tr, Math.min(ti, tr.duracion)).q).slice(0, 5)); continue; }
          en(ti);
          // Choque: el controlador corta el movimiento (en el brazo real, sobrecorriente o el paro).
          if (this.mundo.choque) {
            const c = this.mundo.choque;
            this.ejecutor.parar();
            return mal(new Error(`CHOQUE: ${c.que} entró ${c.mm.toFixed(1)} mm en una superficie (línea ${tr.linea?.[0] ?? '?'} del RAPID).`));
          }
          // Búsqueda de contacto: al detectarse el contacto se guarda la altura mandada; el brazo se
          // detiene HERRAMIENTA.extra mm más abajo y el ejecutor sigue desde ahí.
          if (b) {
            const z = puntaMarcador(this.app.cadena, this.qCmd).z * 1000;
            if (b.zDisparo == null && this.mundo.senales.di4 === 1) b.zDisparo = z;
            if (b.zDisparo != null && z <= b.zDisparo - HERRAMIENTA.extra) {
              tr.q[tr.q.length - 1] = this.qCmd.slice(); this.busqueda = { ...b, fin: true }; return ok();
            }
          }
        }
        if (t >= tr.duracion) return ok();
        requestAnimationFrame(paso);
      };
      paso();
    });
  }

  async esperarSoldando(s) {
    const fin = performance.now() + (s * 1000) * Math.min(1, 0.7 / this.override);
    const j = this.soldando;
    while (performance.now() < fin) {
      this.revisar();
      if (j && this.mundo.senales.di3 === 1) {
        const total = (s * 1000) * Math.min(1, 0.7 / this.override), a = 1 - (fin - performance.now()) / total;
        if (j.punto) this.mundo.fijarTinta(this.placa, j.k, j.punto, a); else this.mundo.fijarUnion(this.placa, j.k, j.union, a);
      }
      await new Promise((r) => setTimeout(r, 40));
    }
    if (j) {
      if (j.punto) this.mundo.fijarTinta(this.placa, j.k, j.punto, 1); else this.mundo.fijarUnion(this.placa, j.k, j.union, 1);
      this.soldando = null;
    }
  }

  // Marco de la pinza (mm) que el controlador cree tener: cinemática de la postura mandada.
  pinzaNominal() {
    const E = this.app.cadena.marcosEslabones([...this.qCmd, 0]).Fixed_Gripper;
    return new THREE.Matrix4().makeScale(1000, 1000, 1000).multiply(E).multiply(new THREE.Matrix4().makeScale(0.001, 0.001, 0.001));
  }

  evento(t) {
    const [que, ks] = t.split(' '), k = Number(ks);
    if (que === 'MEDIR') this.medir(k);
    else if (que === 'BUSCAR') this.busqueda = { k, zDisparo: null };
    else if (que === 'SOLDAR' || que === 'MARCAR') this.soldar(k);
    else if (que === 'INSPECCIONAR') this.inspeccionar(k);
  }

  // La webcam de muñeca mira el pad desde el punto de inspección. Con la cinemática de la postura mandada
  // se proyecta el rayo del centro del pad visto: ahí debe ir la punta. Así se compensan el error de
  // la cámara externa y el del brazo (los dos vistos desde la herramienta).
  medir(k) {
    const m = this.mundo, u = this.uniones.find((x) => x.k === k), Mn = this.pinzaNominal();
    const img = m.capturar('efector');
    const [eu, ev] = m.proyectarEfector(Mn, u.p), mmPx = m.mmPorPixelEfector(Mn, u.p);
    const areaPad = Math.PI * (PLACA.rPad ** 2 - PLACA.rAgujero ** 2) / (mmPx * mmPx);
    const pad = this.corregir === false ? null : ubicarPad(img, eu, ev, VENTANA_MEDIR, { areaMin: 0.35 * areaPad });
    this.emitir('imagen', { cual: 'efector', img, caja: [pad?.u ?? eu, pad?.v ?? ev, 120], k, medir: true });
    if (!pad) { if (this.corregir !== false) this.log(`Medición del pad ${k}: no se ubicó en la imagen; se usa la posición de la cámara externa.`, 'l-aviso'); return; }
    // Lo que el pad se corre en la imagen es lo que el brazo y la cámara externa se equivocaron.
    const visto = m.rayoEfector(Mn, pad.u, pad.v, Z_PLACA), nominal = m.rayoEfector(Mn, eu, ev, Z_PLACA);
    const d = [visto[0] - nominal[0], visto[1] - nominal[1]];
    // Una corrección mayor que media separación entre pads (9 mm) es otro pad o algo que lo tapa.
    if (Math.hypot(...d) > 8) { this.log(`Medición del pad ${k}: la mancha vista está a ${Math.hypot(...d).toFixed(1)} mm de lo esperado; no es confiable y se usa la cámara externa.`, 'l-aviso'); return; }
    u.p = [u.p[0] + d[0], u.p[1] + d[1], Z_PLACA];
    u.correccion = Math.hypot(...d);
  }

  soldar(k) {
    const m = this.mundo, contacto = m.senales.di4 === 1;
    const previa = this.placa.uniones[k];
    // Dónde apoyó realmente la punta respecto del centro del pad, en el marco de la placa.
    const t = m.punta(m.hundimiento), real = this.padReal(this.placa, k), c = Math.cos(-this.placa.ang), s = Math.sin(-this.placa.ang);
    let ex = t.x - real[0], ey = t.y - real[1];
    // Holgura del soporte al apretar (HERRAMIENTA.holgura, mm): la punta se corre al azar en el plano.
    if (HERRAMIENTA.holgura) { const a = 2 * Math.PI * this.u(), r = HERRAMIENTA.holgura * Math.sqrt(this.u()); ex += r * Math.cos(a); ey += r * Math.sin(a); }
    const punta = [ex * c - ey * s, ex * s + ey * c];
    if (this.modo === 'soldar') this.k.errPunta.push(Math.hypot(ex, ey));
    if (TAREA.id === 'marcado') this.marcar(k, punta, contacto);
    else this.formar(k, previa, punta, contacto);
    // Lectura del contacto: S4 es un interruptor, así que lo que se mide es la altura MANDADA en el
    // instante del disparo, respecto de la superficie esperada. Incluye el error vertical del brazo.
    const zDisparo = this.busqueda?.zDisparo;
    this.busqueda = null;
    const altura = zDisparo == null ? null : zDisparo - Z_PLACA;
    if (this.modo === 'soldar' && altura != null) (this.placa.lecturas ||= {})[k] = altura;
    this.emitir('contacto', { k, hundimiento: m.hundimiento, fuerza: m.hundimiento * HERRAMIENTA.k, contacto, altura });
    if (!contacto) this.log(`${TAREA.id === 'marcado' ? 'Punto' : 'Unión'} ${k}: no se detectó contacto (${HERRAMIENTA.sensor}) en toda la carrera de búsqueda.`, 'l-aviso');
  }

  // Sin contacto no hay tinta. Con contacto, el fieltro deja un punto donde apoyó realmente la punta.
  marcar(k, punta, contacto) {
    const p = TAREA.punto, r = Math.max(0.6, p.radio + p.sigma * this.u.normal());
    this.soldando = contacto ? { k, punto: { dx: punta[0], dy: punta[1], r } } : null;
    if (contacto) this.placa.puntos = { ...this.placa.puntos, [k]: { dx: punta[0], dy: punta[1], r } };
    if (this.modo === 'soldar') this.k.uniones++;
  }

  formar(k, previa, punta, contacto) {
    const union = this.modo === 'retrabajo' && previa
      ? retrabajar({ ...previa, dx: punta[0] + (previa.dx - punta[0]) * 0.3, dy: punta[1] + (previa.dy - punta[1]) * 0.3 }, this.placa.inspeccion[k].clase, this.tiempo * 0.8, this.u)
      : formarUnion(this.tiempo, this.u, { rendimiento: this.rendimiento, contacto, punta });
    this.soldando = { k, union };
    if (this.modo === 'soldar') { this.k.uniones++; this.k.defectos[union.clase]++; }
  }

  // Foto de la webcam de muñeca; se ubica la unión cerca de donde se espera, se recorta y se clasifica.
  inspeccionar(k) {
    const m = this.mundo, u = this.uniones.find((x) => x.k === k), Mn = this.pinzaNominal();
    const img = m.capturar('efector');
    const [eu, ev] = m.proyectarEfector(Mn, u.p), mmPx = m.mmPorPixelEfector(Mn, u.p);
    // El recorte se centra en el PAD visto (borde exterior del cobre), no donde el brazo cree que está:
    // con la cámara en la herramienta, el error del brazo mueve igual la punta y la cámara, y la unión
    // corrida aparecería centrada. Si la soldadura tapa todo el anillo (lo normal en una unión buena),
    // se usa la posición que midió la webcam de muñeca antes de soldar.
    if (TAREA.id === 'marcado') return this.inspeccionarPunto(k, img, eu, ev, mmPx);
    const pad = centroPad(img, eu, ev, 320, PLACA.rPad / mmPx - 0.5);
    const [cu, cv] = pad ? [pad.u, pad.v] : [eu, ev];
    const rec = recortar(img, cu, cv, CAM_EFECTOR.recorte);
    const x = caracteristicas(rec, mmPx);
    const pred = this.red.predecir(x);
    const real = this.placa.uniones[k]?.clase ?? 1;
    (this.placa.inspeccion ||= {})[k] = { ...pred, x, real };
    this.k.inspecciones++;
    if (pred.clase === real) this.k.aciertos++;
    this.emitir('imagen', { cual: 'efector', img, caja: [cu, cv, CAM_EFECTOR.recorte], k, pred, real });
    this.log(`AOI unión ${k}: ${CLASES[pred.clase]} (${(pred.confianza * 100).toFixed(0)} %)${pred.clase === real ? '' : ` · real: ${CLASES[real]}`}.`, pred.clase === 0 ? '' : 'l-aviso');
  }

  // Inspección de un punto de tinta: centro del pad por su borde de cobre y centro del punto por su borde
  // con el cobre; el desvío en mm decide si quedó centrado (≤ tolerancia), corrido o si falta.
  // Dos inspectores sobre la misma foto: el clásico (vision.js · medirPunto) y la red convolucional
  // (cnn.js, entrenada en ia/). Decide el de TAREA.inspector; el otro queda en el registro para comparar.
  inspeccionarPunto(k, img, eu, ev, mmPx) {
    const med = medirPunto(img, eu, ev, mmPx), punto = med?.punto ?? null;
    const [cu, cv] = med ? [med.pad.u, med.pad.v] : [eu, ev], n = Math.round((2 * PLACA.rPad + 1.6) / mmPx);
    const clasificar = (d) => (d == null ? 2 : d <= TAREA.tolerancia ? 0 : 1);
    const clasico = { desvio: punto ? Math.hypot(punto.u - cu, punto.v - cv) * mmPx : null };
    clasico.clase = clasificar(clasico.desvio);
    let cnn = null, rec = null, p = null;
    if (this.cnn) {
      rec = recortar(img, eu, ev, 96);
      p = this.cnn.predecir(rec.datos, 4);
      cnn = { prob: p.prob, desvio: p.prob > 0.5 ? Math.hypot(p.du, p.dv) * mmPx : null, u: eu + p.du, v: ev + p.dv };
      cnn.clase = clasificar(cnn.desvio);
    }
    const usar = TAREA.inspector === 'cnn' && cnn ? cnn : clasico, { clase, desvio } = usar;
    const verdad = this.placa.puntos?.[k], dReal = verdad ? Math.hypot(verdad.dx, verdad.dy) : null;
    const real = clasificar(dReal);
    (this.placa.inspeccion ||= {})[k] = { clase, desvio, real, clasico, cnn };
    this.k.inspecciones++;
    if (this.modo === 'soldar') this.k.puntos[clase]++;
    if (clase === real) this.k.aciertos++;
    for (const [m, arr, ac] of [[clasico, this.k.errMedida, this.k.aciertosClasico], [cnn, this.k.errMedidaCnn, this.k.aciertosCnn]]) {
      if (!m) continue;
      ac[1]++; if (m.clase === real) ac[0]++;
      if (m.desvio != null && dReal != null) arr.push(Math.abs(m.desvio - dReal));
    }
    // Aprendizaje en el camino: la foto queda para reentrenar la red convolucional (npm run ia -- --desde 2),
    // etiquetada como se haría con el brazo real (clásico y red de acuerdo; si no, «dudosa»). La clase verdadera
    // se guarda aparte, sólo para medir qué tan buenas son esas etiquetas en la simulación.
    const etiqueta = rec && etiquetaCampo({ pad: med?.pad ?? null, punto }, { prob: p.prob, du: p.du, dv: p.dv }, mmPx, TAREA.tolerancia, 0.15 / mmPx);
    if (etiqueta) {
      Memoria.muestra(rec.datos, 96, { ...etiqueta, efector: HERRAMIENTA.id, mmPx, claseReal: real }).then((r) => {
        if (!r?.ok) return;
        this.k.campo = r.total;
        if (r.total % 40 === 0) this.log(`Aprendizaje en el camino: ${r.total} fotos de la operación guardadas para reentrenar la red convolucional.`);
      });
    }
    this.emitir('imagen', { cual: 'efector', img, caja: [cu, cv, n], k, punto, desvio, clase, cnn });
    const f = (m, nombre) => (m.desvio != null ? `${nombre} ${m.desvio.toFixed(2)} mm` : `${nombre}: sin tinta`);
    const txt = !med && !cnn ? 'no se ubicó el pad en la imagen' : [f(clasico, 'clásico'), cnn && f(cnn, 'CNN')].filter(Boolean).join(' · ');
    this.log(`Punto ${k}: ${CLASES_MARCADO[clase]} · ${txt} (real ${dReal?.toFixed(2) ?? 'sin tinta'})${clase === real ? '' : ` · real: ${CLASES_MARCADO[real]}`}.`, clase === 0 ? '' : 'l-aviso');
  }
}
