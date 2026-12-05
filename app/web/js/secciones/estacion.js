// Estación: celda industrial de soldadura autónoma sobre la mesa de la estación de robótica de la
// universidad (la misma de RobotStudio), con dos cámaras, sensores de 24 V, visión, una red
// neuronal para la inspección y un RAPID generado por placa. Corre en el robot virtual.
import * as THREE from 'three';
import { el, aviso, confirmar } from '../ui.js';
import { Ejecutor } from '../programa/ejecutor.js';
import { generarProgramaReal, ejecutarProgramaReal, generarProgramaEspera } from '../estacion/puente_real.js';
import { MundoEstacion } from '../estacion/mundo.js';
import { Proceso, CLASES_MARCADO } from '../estacion/proceso.js';
import { CLASES } from '../estacion/soldadura.js';
import { MESA, SENALES, CAM_EFECTOR, CAM_EXTERNA, HERRAMIENTA, EFECTORES, CAMARAS_EXTERNAS, TAREA, TAREAS } from '../estacion/disposicion.js';
import { NOMBRES_CARACTERISTICAS } from '../estacion/aprendizaje.js';

const pct = (v) => `${(v * 100).toFixed(1)} %`;
const prom = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

const seccion = {
  id: 'estacion', titulo: 'Estación de soldadura autónoma', corto: 'Estación', icono: 'estacion',

  montar(nodo, app) {
    this.app = app;
    this.mundo = new MundoEstacion(app.escena);
    this.proceso = new Proceso(app, this.mundo);
    this.ejecutorReal = new Ejecutor(app.cadena, app.modelo.poses);
    this.autoReal = false;
    this.proceso.alPlacaLista = (placa, uniones, ok) => this.repetirPlacaAutomatica(placa, uniones, ok);
    const anterior = app.escena.alCuadro;
    app.escena.alCuadro = (dt) => { anterior?.(dt); this.mundo.cuadro(dt); };
    this.construir(nodo);
    const p = this.proceso;
    p.on('log', ({ t, tipo }) => this.escribir(t, tipo));
    p.on('cambio', () => this.pintar());
    p.on('progreso', (f) => { this.estadoTxt.textContent = `Entrenando la red: imágenes ${Math.round(f * 100)} %`; });
    p.on('imagen', (d) => this.dibujarImagen(d));
    p.on('programa', ({ texto, titulo }) => { this.rapid.textContent = texto; this.rapidTitulo.textContent = `RAPID generado · ${titulo}`; });
    p.on('contacto', (d) => { this.ultimoContacto = d; });
    setInterval(() => { if (this.visible) this.pintarSenales(); }, 200);
  },
  async repetirEnBrazo() {
    const uniones = this.proceso.uniones;
    if (!uniones || !uniones.length) return aviso('Corra al menos una placa antes de repetir en el brazo real.', 'mal');
    const d = this.app.diagnosticoBrazo();
    if (!d.listo) return aviso(d.motivo, 'mal');
    if (this.app.estado.sesion.modo === 'sim') return aviso('La sesión está en modo Sim: cámbiela a Real o Ambos para mover el brazo físico.', 'mal');
    const titulo = `placa ${this.proceso.placa?.id ?? '?'}`;
    const texto = generarProgramaReal(uniones, { tiempo: 1.5, titulo });
    this.rapid.textContent = texto;
    this.rapidTitulo.textContent = 'RAPID generado · repetición en el brazo real';
    const ok = await confirmar('Repetir en el brazo real',
      `El brazo físico va a visitar y bajar sobre los ${uniones.length} puntos que calculó la Estación. Entre cada punto se resincroniza con la postura real antes de seguir. Verifique que la zona esté despejada y tenga a mano la fuente. ¿Continuar?`,
      { aceptar: 'Ejecutar' });
    if (!ok) return;
    await this.repetirUniones(uniones, titulo);
  },

  // Activa o desactiva la repetición automática: si está activada, cada placa que la Estación
  // termine en el ciclo automático se repite sola en el brazo real (repetirPlacaAutomatica), y el
  // ciclo automático espera a que termine antes de pasar a la siguiente placa.
  async alternarAutoReal() {
    if (!this.autoReal) {
      const ok = await confirmar('Repetir automáticamente en el brazo real',
        'Cada placa que la Estación termine en el ciclo automático se repetirá sola en el brazo físico, sin pedir confirmación en cada placa. El ciclo automático espera a que el brazo termine antes de pasar a la siguiente. Verifique que la zona esté despejada y tenga a mano la fuente. ¿Activar?',
        { aceptar: 'Activar' });
      if (!ok) return;
      this.autoReal = true;
    } else {
      this.autoReal = false;
    }
    this.bAutoReal.classList.toggle('activo', this.autoReal);
    this.bAutoReal.textContent = this.autoReal ? 'Repetición automática: ACTIVADA (clic para desactivar)' : 'Repetir automáticamente en el brazo real';
  },

  // Llamado por Proceso al terminar de marcar/soldar cada placa, sólo si autoReal está activado.
  // No lanza error: si el brazo no está listo, se avisa y se sigue con la simulación.
  async repetirPlacaAutomatica(placa, uniones, ok) {
    if (!this.autoReal || !uniones?.length) return;
    const d = this.app.diagnosticoBrazo();
    if (!d.listo) { this.escribir(`Repetición automática omitida (placa ${placa.id}): ${d.motivo}`, 'l-aviso'); return; }
    if (this.app.estado.sesion.modo === 'sim') { this.escribir(`Repetición automática omitida (placa ${placa.id}): la sesión está en modo Sim.`, 'l-aviso'); return; }
    const titulo = `placa ${placa.id}`;
    this.rapid.textContent = generarProgramaReal(uniones, { tiempo: 1.5, titulo });
    this.rapidTitulo.textContent = `RAPID generado · repetición automática ${titulo}`;
    await this.repetirUniones(uniones, titulo);
  },

  // Repite un conjunto de uniones en el brazo real, punto por punto, resincronizando con la
  // postura real antes de cada uno. Usado tanto por el botón manual como por la repetición automática.
  async repetirUniones(uniones, titulo) {
    this.bRepetir.disabled = true;
    let hechos = 0;
    const omitidos = [];
    try {
      for (const u of uniones) {
        const textoU = generarProgramaReal([u], { tiempo: 1.5, titulo: `${titulo} · punto ${u.k}` });
        try {
          await ejecutarProgramaReal(this.app, this.ejecutorReal, textoU, { override: 0.7, onLog: (t) => this.escribir(t, '') });
          hechos++;
        } catch (e) {
          omitidos.push(u.k);
          this.escribir(`Punto ${u.k} omitido: ${e.message}`, '');
        }
      }
      try {
        await ejecutarProgramaReal(this.app, this.ejecutorReal, generarProgramaEspera(), { override: 0.5, onLog: (t) => this.escribir(t, '') });
      } catch (e) {
        this.escribir(`No volvió a la posición inicial: ${e.message}`, '');
      }
      if (omitidos.length) {
        aviso(`${titulo}: ${hechos} de ${uniones.length} puntos. Omitidos: ${omitidos.join(', ')}.`, hechos ? 'ok' : 'mal');
      } else {
        aviso(`${titulo}: el brazo repitió todos los puntos.`, 'ok');
      }
    } finally {
      this.bRepetir.disabled = false;
    }
  },
  alMostrar() {
    this.visible = true;
    document.body.classList.add('panel-ancho');
    this.app.enLeccion = true;          // el robot sólido lo mueve la estación, no la sesión en vivo
    this.mundo.mostrar(true);
    this.proceso.posicionInicial();
    this.app.escena.fijarFantasma(null);
    this.app.escena._animarCamara(...this.vistaGeneral());
    this.pintar();
  },

  alOcultar() {
    this.visible = false;
    document.body.classList.remove('panel-ancho');
    this.app.enLeccion = false;
    this.mundo.mostrar(false);
  },

  // Vista de la estación desde el frente y arriba, en el mundo de three.js (y hacia arriba;
  // el frente del robot, −y de la base, queda hacia +x).
  vistaGeneral() { return [new THREE.Vector3(1.3, 0.8, 0.35), new THREE.Vector3(0.3, -0.05, 0)]; },

  // Vista cercana del puesto (desde el operador y un poco a la derecha) para ver la punta y los puntos de tinta.
  vistaPuesto() {
    const r = this.app.escena.raiz, w = (x, y, z) => r.localToWorld(new THREE.Vector3(x / 1000, y / 1000, z / 1000));
    return [w(80, -470, 200), w(-18, -300, 57)];
  },

  construir(nodo) {
    const b = (t, f, c = '') => el('button', { class: `boton ${c}`, onclick: f }, t);
    this.estadoTxt = el('span', {}, '');
    this.estadoBig = el('div', { class: 'estado-grande' }, el('strong', {}, 'Sin entrenar'), this.estadoTxt);
    this.bEntrenar = b('Entrenar la IA', () => this.proceso.entrenar().catch((e) => aviso(e.message, 'mal')));
    this.bIniciar = b('Iniciar automático', () => this.proceso.iniciar(), 'primario');
    this.bTerminar = b('Terminar ciclo', () => this.proceso.terminarCiclo());
    this.bParo = b('PARO DE EMERGENCIA', () => this.proceso.pararEmergencia(), 'peligro');
    this.bRearmar = b('Rearmar', () => this.proceso.rearmar());
    this.bRepetir = b('Repetir en el brazo real', () => this.repetirEnBrazo(), 'primario');
    this.bAutoReal = b('Repetir automáticamente en el brazo real', () => this.alternarAutoReal(), 'primario');
    this.bCortina = b('Cortar la barrera S3 (entra el operador)', () => this.mundo.abrirCortina(!this.mundo.cortinaAbierta));
    this.bVista = b('Ver el puesto de cerca', () => {
      this.cerca = !this.cerca;
      this.app.escena._animarCamara(...(this.cerca ? this.vistaPuesto() : this.vistaGeneral()));
      this.bVista.textContent = this.cerca ? 'Ver toda la estación' : 'Ver el puesto de cerca';
    });
    // Selectores: efector (cambia herramienta, contacto, carga y webcam de muñeca) y cámara externa.
    const opciones = (lista, actual) => Object.entries(lista).map(([id, x]) => el('option', { value: id, ...(id === actual ? { selected: '' } : {}) }, x.nombre));
    const cambiar = () => {
      if (!this.proceso.configurar({ efector: this.selEfector.value, externa: this.selCamara.value, tarea: this.selTarea.value })) {
        this.selEfector.value = HERRAMIENTA.id; this.selCamara.value = CAM_EXTERNA.id; this.selTarea.value = TAREA.id;
      }
      this.pintar();
    };
    this.selTarea = el('select', { class: 'sel-estacion', 'aria-label': 'Proceso', onchange: cambiar }, ...opciones(TAREAS, TAREA.id));
    this.selEfector = el('select', { class: 'sel-estacion', 'aria-label': 'Efector', onchange: cambiar }, ...opciones(EFECTORES, HERRAMIENTA.id));
    this.selCamara = el('select', { class: 'sel-estacion', 'aria-label': 'Cámara externa', onchange: cambiar }, ...opciones(CAMARAS_EXTERNAS, CAM_EXTERNA.id));
    this.avisosEfector = el('div', { class: 'nota' });
    this.vel = el('input', { type: 'range', min: 30, max: 100, step: 10, value: 70, oninput: (e) => { this.proceso.override = e.target.value / 100; this.velTxt.textContent = `${e.target.value} %`; } });
    this.velTxt = el('span', { class: 'etq' }, '70 %');
    this.cExt = el('canvas', { width: CAM_EXTERNA.ancho, height: CAM_EXTERNA.alto, class: 'cam-estacion' });
    this.cEf = el('canvas', { width: CAM_EFECTOR.ancho, height: CAM_EFECTOR.alto, class: 'cam-estacion' });
    this.pieExt = el('div', { class: 'etq' }, 'Sin foto todavía.');
    this.pieEf = el('div', { class: 'etq' }, 'Sin foto todavía.');
    this.senalesNodo = el('div', { class: 'senales' });
    this.carro = el('div', { class: 'etq' });
    this.kpi = el('div');
    this.ia = el('div');
    this.rapidTitulo = el('span', { class: 'etq' }, 'RAPID generado');
    this.rapid = el('pre', { class: 'rapid-estacion' }, 'Se genera al localizar cada placa.');
    this.consola = el('div', { class: 'consola' });
    nodo.append(
      el('h2', {}, 'Estación de soldadura autónoma'),
      el('p', { class: 'sub' }, `Gemelo digital sobre la mesa de la estación de robótica (${MESA.largo} × ${MESA.fondo} mm, ${MESA.alto} mm de alto, la de RobotStudio). Componentes reales: banda de escritorio de 70 cm, servos SG90, los sensores de 24 V PNP del laboratorio en sus módulos Festo (capacitivo Bernstein en la entrada, inductivo Festo en el sujetador, barrera Festo SOEG al frente), cámara externa (webcam o celular con DroidCam) y webcam genérica en la muñeca. Proceso por defecto: la prueba en frío, que marca un punto de tinta en cada pad con el Sharpie y mide cuánto se corrió; la soldadura simulada queda como opción. Efector: el soporte Sharpie de Eddy en J5 (por defecto, sin modificar: separadores de 3 mm y J5 a +20°), una variante corregida o EF-MAR v3. Los soportes se arman con bajalenguas, silicona y bridas. El brazo virtual tiene el juego y la descalibración de sus servos; la webcam de muñeca mide cada pad y corrige la posición antes de apoyar. Corre en el robot virtual: no mueve el brazo físico.`),
      this.estadoBig,
      el('div', { class: 'fila' }, this.bEntrenar, this.bIniciar, this.bTerminar),
      el('div', { class: 'fila' }, this.bParo, this.bRearmar, this.bCortina, this.bVista),
      el('div', { class: 'fila' }, el('span', { class: 'etq' }, 'Proceso'), this.selTarea),
      el('div', { class: 'fila' }, el('span', { class: 'etq' }, 'Efector'), this.selEfector),
      el('div', { class: 'fila' }, el('span', { class: 'etq' }, 'Cámara externa'), this.selCamara),
      this.avisosEfector,
      el('div', { class: 'fila' }, el('span', { class: 'etq' }, 'Velocidad del robot'), this.vel, this.velTxt),
      el('div', { class: 'tarjeta' }, el('h3', {}, 'Cámaras'),
        el('div', { class: 'camaras-estacion' },
          el('figure', {}, this.cExt, el('figcaption', {}, el('b', {}, 'Cámara externa · '), this.pieExt)),
          el('figure', {}, this.cEf, el('figcaption', {}, el('b', {}, 'Cámara en el efector · '), this.pieEf)))),
      el('div', { class: 'tarjeta' }, el('h3', {}, 'Sensores y actuadores'), this.senalesNodo, this.carro),
      el('div', { class: 'tarjeta' }, el('h3', {}, 'Producción'), this.kpi),
      el('div', { class: 'tarjeta' }, el('h3', {}, 'Inteligencia artificial'), this.ia),
      el('div', { class: 'tarjeta' }, this.rapidTitulo, el('div', { class: 'fila' }, b('Copiar RAPID', () => navigator.clipboard?.writeText(this.rapid.textContent).then(() => aviso('RAPID copiado: péguelo en Programar.')), 'pequeno')), this.rapid),
      el('div', { class: 'tarjeta' }, el('h3', {}, 'Registro'), this.consola),
      el('div', { class: 'tarjeta' },
        el('h3', {}, 'Repetir en el brazo real'),
        el('p', { class: 'nota' }, 'Toma las posiciones de la última placa procesada (ya corregidas por la cámara externa y la webcam de muñeca) y las repite con el brazo físico, bajando a la altura exacta que calculó la Estación.'),
        el('div', { class: 'fila', style: 'margin-top:8px' }, this.bRepetir),
        el('p', { class: 'nota' }, 'Con el botón de abajo, cada placa que la Estación termine en el ciclo automático se repite sola, sin tener que pulsar nada: el ciclo espera a que el brazo termine antes de seguir con la próxima.'),
        el('div', { class: 'fila', style: 'margin-top:8px' }, this.bAutoReal)),
    );
  },

  escribir(t, tipo) {
    const hora = new Date().toLocaleTimeString();
    this.consola.append(el('div', { class: tipo }, `${hora}  ${t}`));
    while (this.consola.children.length > 400) this.consola.firstChild.remove();
    this.consola.scrollTop = this.consola.scrollHeight;
  },

  pintar() {
    const p = this.proceso, k = p.k;
    const marcar = TAREA.id === 'marcado';
    const txt = { 'sin entrenar': marcar ? ['Lista', 'Pulse «Iniciar automático». La inspección de los puntos no necesita entrenamiento.'] : ['Sin entrenar', 'Pulse «Entrenar la IA» o «Iniciar automático» (entrena primero).'], entrenando: ['Entrenando la IA', ''],
      listo: ['Lista', 'Pulse «Iniciar automático».'], 'automático': ['Automático', marcar ? 'Las placas llegan, se marcan, se inspeccionan y salen solas.' : 'Las placas llegan, se sueldan, se inspeccionan y salen solas.'],
      'paro de emergencia': ['PARO DE EMERGENCIA', 'Revise la celda y pulse «Rearmar».'], falla: ['Falla', 'Revise el registro y pulse «Rearmar».'] }[p.estado] || [p.estado, ''];
    this.estadoBig.firstChild.textContent = txt[0];
    if (p.estado !== 'entrenando') this.estadoTxt.textContent = txt[1];
    this.bIniciar.disabled = p.automatico || p.paro || p.estado === 'entrenando';
    this.bEntrenar.disabled = p.automatico || p.estado === 'entrenando';
    this.bTerminar.disabled = !p.automatico;
    this.bRearmar.disabled = !(p.paro || p.estado === 'falla');
    this.selTarea.disabled = this.selEfector.disabled = this.selCamara.disabled = p.automatico || p.estado === 'entrenando';
    const h = HERRAMIENTA;
    this.avisosEfector.replaceChildren(el('div', {}, `Contacto por ${h.sensor}: cede ${h.carrera} mm, detecta a ${h.disparo} mm. Webcam de muñeca a ${Math.round(Math.hypot(...h.camara.posF.map((v, i) => v - h.camara.miraF[i])))} mm de la unión.`),
      ...h.avisos.map((a) => el('div', { class: 'aviso-efector' }, `⚠ ${a}`)));
    const fila = (a, v) => el('tr', {}, el('td', {}, a), el('td', { class: 'd' }, v));
    const insp = k.inspecciones ? `${pct(k.aciertos / k.inspecciones)} (${k.aciertos}/${k.inspecciones})` : '—';
    const comunes = [
      fila('Placas procesadas', `${k.ok + k.rechazo} · aprobadas ${k.ok} · rechazadas ${k.rechazo}`),
      fila('Error de la cámara externa', k.errVision.length ? `máx ${Math.max(...k.errVision).toFixed(2)} mm · medio ${prom(k.errVision).toFixed(2)} mm` : '—'),
      fila('Error real de la punta al apoyar', k.errPunta.length ? `máx ${Math.max(...k.errPunta).toFixed(2)} mm · medio ${prom(k.errPunta).toFixed(2)} mm (pad de 4 mm)` : '—'),
      fila('Anomalías de contacto', `${k.anomalias} · placas: ${p.detectorPlaca.media.toFixed(2)} ± ${p.detectorPlaca.desviacion.toFixed(2)} mm (${p.detectorPlaca.n}) · puntos: ±${p.detectorUnion.desviacion.toFixed(2)} mm (${p.detectorUnion.n})`),
      fila('Tiempo de ciclo medio', k.ciclos.length ? `${prom(k.ciclos).toFixed(1)} s` : '—'),
      fila('Error del brazo aprendido (proceso gaussiano)', k.medicion?.length ? `${p.errorBrazo.n} mediciones · última placa: ${k.medicion.at(-1).pads}/8 pads medidos en ${k.medicion.at(-1).s.toFixed(1)} s (primera: ${k.medicion[0].s.toFixed(1)} s)` : '—')];
    if (marcar) {
      this.kpi.replaceChildren(el('table', { class: 'tabla' }, ...comunes,
        fila('Puntos marcados', `${k.uniones} · ${CLASES_MARCADO.map((c, i) => `${c} ${k.puntos[i]}`).join(' · ')} · remarcados ${k.retrabajos}`),
        fila('Acierto de la inspección (decide)', insp),
        ...[['clásico', k.aciertosClasico, k.errMedida], ['red convolucional', k.aciertosCnn, k.errMedidaCnn]].map(([n, a, e]) => fila(`Inspector ${n}`,
          a[1] ? `acierta ${pct(a[0] / a[1])} · error del desvío medio ${prom(e).toFixed(2)} mm, máx ${e.length ? Math.max(...e).toFixed(2) : '—'} mm` : '—')),
        fila('Tolerancia de centrado', `${TAREA.tolerancia} mm · punto de Ø ${(2 * TAREA.punto.radio).toFixed(1)} mm [Propuesta]`)));
      this.pintarIA(); this.pintarSenales(); return;
    }
    this.kpi.replaceChildren(el('table', { class: 'tabla' },
      fila('Placas procesadas', `${k.ok + k.rechazo} · aprobadas ${k.ok} · rechazadas ${k.rechazo}`),
      fila('Rendimiento a la primera', k.uniones ? pct(k.defectos[0] / k.uniones) : '—'),
      fila('Uniones · retrabajos', `${k.uniones} · ${k.retrabajos}`),
      fila('Defectos reales al soldar', CLASES.slice(1).map((c, i) => `${c} ${k.defectos[i + 1]}`).join(' · ')),
      fila('Acierto de la IA en la línea', insp),
      fila('Anomalías de contacto (sensor S4)', `${k.anomalias} · placas: ${p.detectorPlaca.media.toFixed(2)} ± ${p.detectorPlaca.desviacion.toFixed(2)} mm (${p.detectorPlaca.n}) · uniones: ±${p.detectorUnion.desviacion.toFixed(2)} mm (${p.detectorUnion.n})`),
      fila('Error de la cámara externa', k.errVision.length ? `máx ${Math.max(...k.errVision).toFixed(2)} mm · medio ${prom(k.errVision).toFixed(2)} mm` : '—'),
      fila('Error real de la punta al apoyar', k.errPunta.length ? `máx ${Math.max(...k.errPunta).toFixed(2)} mm · medio ${prom(k.errPunta).toFixed(2)} mm (pad de 4 mm)` : '—'),
      fila('Tiempo de ciclo medio', k.ciclos.length ? `${prom(k.ciclos).toFixed(1)} s` : '—'),
      fila('Tiempo de contacto (adaptativo)', `${p.tiempo.toFixed(2)} s`),
      fila('Rendimiento del estaño', `${(p.rendimiento * 100).toFixed(0)} % · limpieza cada 10 placas`)));
    this.pintarIA();
    this.pintarSenales();
  },

  pintarIA() {
    if (TAREA.id === 'marcado') {
      this.ia.replaceChildren(el('p', { class: 'nota' }, 'Prueba en frío: la webcam de muñeca ubica el centro del pad por el borde exterior del cobre y el del punto de tinta por su borde con el cobre (ajuste de círculo). El desvío entre los dos dice si la punta caería sobre el pad al soldar. Con "Soldadura" se entrena además la red neuronal de inspección de uniones. Los datos de esta prueba son los que alimentarán el aprendizaje del error del brazo.'));
      return;
    }
    const m = this.proceso.metricas;
    if (!m) { this.ia.replaceChildren(el('p', { class: 'nota' }, 'Red neuronal sin entrenar. Se entrena aquí mismo con imágenes del banco virtual: una cámara igual a la del efector fotografía uniones de las cuatro clases.')); return; }
    const w = 300, h = 60, mx = Math.max(...m.perdidas);
    const pts = m.perdidas.map((v, i) => `${(i / (m.perdidas.length - 1)) * w},${h - (v / mx) * (h - 4)}`).join(' ');
    const curva = el('div', { html: `<svg viewBox="0 0 ${w} ${h}" class="curva-perdida"><polyline points="${pts}" /></svg>` });
    const tabla = el('table', { class: 'tabla matriz-confusion' }, el('tr', {}, el('th', {}, 'real ↓ / IA →'), ...CLASES.map((c) => el('th', {}, c))),
      ...m.matriz.map((f, i) => el('tr', {}, el('th', {}, CLASES[i]), ...f.map((v, j) => el('td', { class: i === j ? 'diag' : v ? 'error' : '' }, String(v))))));
    this.ia.replaceChildren(
      el('p', { class: 'nota' }, `Red neuronal de ${NOMBRES_CARACTERISTICAS.length} entradas, 12 neuronas ReLU y 4 salidas softmax. Entrenada con ${m.n - m.nPrueba} imágenes y probada con ${m.nPrueba} que no vio: `, el('b', {}, `exactitud ${pct(m.exactitud)}`), '.'),
      el('div', { class: 'etq' }, 'Pérdida (entropía cruzada) por época'), curva, tabla,
      el('p', { class: 'nota' }, `Entradas: ${NOMBRES_CARACTERISTICAS.join(', ')}. Además, el radio medido ajusta el tiempo de contacto de la placa siguiente.`));
  },

  pintarSenales() {
    const s = this.mundo.senales;
    const fila = (n) => el('span', { class: `senal ${n.startsWith('do') ? `salida ${n}` : ''} ${s[n] ? 'on' : ''}` }, el('i'), `${n} ${SENALES[n]}`);
    this.senalesNodo.replaceChildren(
      el('div', { class: 'grupo-senales' }, el('span', { class: 'etq' }, 'Entradas'), ...['di1', 'di2', 'di3', 'di4'].map(fila)),
      el('div', { class: 'grupo-senales' }, el('span', { class: 'etq' }, 'Salidas'), ...['do1', 'do2', 'do3', 'do4'].map(fila)));
    const hd = this.mundo.hundimiento;
    this.carro.textContent = `${HERRAMIENTA.corto}: punta hundida ${hd.toFixed(1)} de ${HERRAMIENTA.carrera} mm · fuerza ≈ ${(hd * HERRAMIENTA.k).toFixed(1)} N [Propuesta: ${HERRAMIENTA.k} N/mm] · banda ${this.mundo.bandaEncendida ? 'en marcha' : 'detenida'}.`;
    this.bCortina.textContent = this.mundo.cortinaAbierta ? 'Liberar la barrera S3 (sale el operador)' : 'Cortar la barrera S3 (entra el operador)';
  },

  dibujarImagen(d) {
    const c = d.cual === 'externa' ? this.cExt : this.cEf;
    if (c.width !== d.img.ancho || c.height !== d.img.alto) { c.width = d.img.ancho; c.height = d.img.alto; }
    const g = c.getContext('2d');
    g.putImageData(new ImageData(d.img.datos, d.img.ancho, d.img.alto), 0, 0);
    g.lineWidth = 2;
    if (d.cual === 'externa') {
      if (d.roi) { g.strokeStyle = '#4ec2ef'; g.lineWidth = 3; g.strokeRect(d.roi.u0, d.roi.v0, d.roi.ancho, d.roi.alto); g.lineWidth = 2; }
      if (!d.loc.ok) { this.pieExt.textContent = d.loc.motivo; return; }
      // Dibuja los pads que la visión espera, en verde los confirmados.
      for (const pd of d.loc.pads) {
        const [u, v] = this.mundo.proyectarExterna(pd.esperado);
        g.strokeStyle = pd.visto ? '#c2ef4e' : '#fd44b0';
        g.beginPath(); g.arc(u, v, 7, 0, 2 * Math.PI); g.stroke();
        g.fillStyle = '#fff'; g.font = '12px monospace'; g.fillText(String(pd.k), u + 8, v - 8);
      }
      this.pieExt.textContent = `placa en (${d.loc.pose.x.toFixed(1)}, ${d.loc.pose.y.toFixed(1)}) mm, ${(d.loc.pose.ang * 180 / Math.PI).toFixed(1)}° · ${d.loc.pads.filter((p) => p.visto).length}/8 pads confirmados`;
    } else if (d.medir) {
      const [u, v, n] = d.caja;
      g.strokeStyle = '#4ec2ef';
      g.beginPath(); g.arc(u, v, n / 2, 0, 2 * Math.PI); g.stroke();
      g.fillStyle = g.strokeStyle; g.font = 'bold 26px monospace';
      g.fillText(`pad ${d.k}: medición`, Math.max(4, u - n / 2), Math.max(28, v - n / 2 - 8));
      this.pieEf.textContent = `midiendo el pad ${d.k} antes de soldar`;
    } else if (d.clase != null) {
      const [u, v, n] = d.caja;
      g.strokeStyle = d.clase === 0 ? '#c2ef4e' : '#fd44b0';
      g.strokeRect(u - n / 2, v - n / 2, n, n);
      if (d.punto) { g.beginPath(); g.arc(d.punto.u, d.punto.v, d.punto.r, 0, 2 * Math.PI); g.stroke(); }
      if (d.cnn?.desvio != null) {           // centro del punto según la red convolucional (rombo naranja)
        g.save(); g.strokeStyle = '#ffb020'; g.beginPath();
        g.moveTo(d.cnn.u, d.cnn.v - 7); g.lineTo(d.cnn.u + 7, d.cnn.v); g.lineTo(d.cnn.u, d.cnn.v + 7); g.lineTo(d.cnn.u - 7, d.cnn.v); g.closePath(); g.stroke(); g.restore();
      }
      g.beginPath(); g.moveTo(u - 6, v); g.lineTo(u + 6, v); g.moveTo(u, v - 6); g.lineTo(u, v + 6); g.stroke();
      g.fillStyle = g.strokeStyle; g.font = 'bold 26px monospace';
      g.fillText(`${d.k}: ${CLASES_MARCADO[d.clase]}${d.desvio != null ? ` ${d.desvio.toFixed(2)} mm` : ''}`, Math.max(4, u - n / 2), Math.max(28, v - n / 2 - 8));
      this.pieEf.textContent = `punto ${d.k}: ${CLASES_MARCADO[d.clase]}${d.desvio != null ? ` · desvío ${d.desvio.toFixed(2)} mm del centro del pad` : ''}`;
    } else {
      const [u, v, n] = d.caja;
      const malo = d.pred.clase !== 0;
      g.strokeStyle = malo ? '#fd44b0' : '#c2ef4e';
      g.strokeRect(u - n / 2, v - n / 2, n, n);
      g.fillStyle = g.strokeStyle; g.font = 'bold 13px monospace';
      g.fillText(`${d.k}: ${CLASES[d.pred.clase]} ${(d.pred.confianza * 100).toFixed(0)}%`, Math.max(2, u - n / 2), Math.max(14, v - n / 2 - 4));
      this.pieEf.textContent = `unión ${d.k}: IA dice ${CLASES[d.pred.clase]} (${(d.pred.confianza * 100).toFixed(0)} %) · real ${CLASES[d.real]}`;
    }
  },
};

export default seccion;
