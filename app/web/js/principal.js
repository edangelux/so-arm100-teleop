// Arranque de la aplicación: modelo, escena 3D, navegación y datos en vivo.
import { obtener, escuchar } from './api.js';
import { Cadena } from './cinematica.js';
import { Escena } from './escena.js';
import { el, aviso } from './ui.js';
import sesion from './secciones/sesion.js';
import mover from './secciones/mover.js';
import programar from './secciones/programar.js';
import estacion from './secciones/estacion.js';
import aprender from './secciones/aprender.js';
import ensayos from './secciones/ensayos.js';
import diagnostico from './secciones/diagnostico.js';
import ajustes from './secciones/ajustes.js';

const SECCIONES = [sesion, mover, programar, estacion, aprender, ensayos, diagnostico, ajustes];

class Aplicacion {
  constructor() {
    this.oyentes = {};
    this.estado = null;
    this.qVivo = { sim: null, real: null };
    this.qManual = [0, 0, 0, 0, 0, 0];
  }

  on(evento, f) { (this.oyentes[evento] ||= []).push(f); }
  emitir(evento, datos) { (this.oyentes[evento] || []).forEach((f) => f(datos)); }

  async iniciar() {
    this.modelo = await obtener('/api/modelo');
    this.cadena = new Cadena(this.modelo);
    this.escena = new Escena(document.getElementById('vista3d'), this.modelo);
    this.escena.alCambiarEfector = (p) => {
      document.getElementById('chip-efector').textContent =
        `Pinza · x ${(p.x * 1000).toFixed(0)}  y ${(p.y * 1000).toFixed(0)}  z ${(p.z * 1000).toFixed(0)} mm`;
    };
    this._herramientas();
    this._navegacion();
    await this.refrescar();
    escuchar({
      articulaciones: (d) => { this.qVivo = d; this._aplicarVivo(); },
      sesion: () => this.refrescar(),
      tarea: () => this.refrescar(),
      log: (d) => this.emitir('log', d),
      desconectado: () => this._indicadores(true),
    });
    setInterval(() => this.refrescar(), 5000);
  }

  async refrescar() {
    try {
      this.estado = await obtener('/api/estado');
    } catch {
      this._indicadores(true);
      return;
    }
    this._indicadores(false);
    this._aplicarVivo();
    this.emitir('estado', this.estado);
  }

  // Qué planta se refleja en el robot sólido.
  fuenteViva() {
    const s = this.estado?.sesion;
    if (!s || s.estado === 'detenida') return null;
    if ((s.modo === 'real' || s.modo === 'ambos') && this.qVivo.real) return 'real';
    if (this.qVivo.sim) return 'sim';
    return null;
  }

  // ¿Se puede mover el robot de verdad? Devuelve { listo, motivo } con la condición
  // que falta, para que Mover y Programar digan exactamente qué hacer.
  diagnosticoBrazo() {
    const e = this.estado;
    if (!e) return { listo: false, motivo: 'No hay conexión con el servidor de la aplicación.' };
    const s = e.sesion || {};
    const planta = s.modo === 'sim' ? 'robot de Gazebo' : s.modo === 'real' ? 'brazo físico' : 'brazo físico y Gazebo';
    switch (s.estado) {
      case 'detenida': case undefined:
        return { listo: false, motivo: 'No hay sesión en marcha. En Sesión pulse Iniciar y, cuando abra la cámara, cierre la teleoperación (Q).' };
      case 'arrancando': return { listo: false, motivo: 'La sesión está arrancando. Cuando abra la teleoperación, ciérrela (Q) y el brazo quedará en init.' };
      case 'teleop': return { listo: false, motivo: 'La teleoperación está abierta. Ciérrela con Q en la ventana de la cámara o con «Cerrar teleoperación» en Sesión.' };
      case 'moviendo': return { listo: false, motivo: 'El brazo va hacia init. Espere unos segundos.' };
      case 'cerrando': return { listo: false, motivo: 'La sesión se está cerrando.' };
      default: break;
    }
    if (!e.ros?.disponible) {
      return { listo: false, motivo: `El lanzador está en su menú (brazo en init), pero el servidor de la aplicación no tiene ROS 2 (indicador «Sin ROS»: ${e.ros?.motivo || 'sin detalle'}). Apague la sesión (Home y apagar), ejecute «soarm-app --parar» y abra otra vez con «soarm-app».` };
    }
    if (!this.fuenteViva()) {
      const topico = s.modo === 'sim' ? '/joint_states' : '/real/joint_states';
      const clave = s.modo === 'sim' ? 'sim' : 'real';
      const n = e.ros.mensajes?.[clave] ?? 0, malos = e.ros.descartados?.[clave] ?? 0;
      const detalle = n === 0 ? 'el servidor no ha recibido ningún mensaje de ese tema'
        : malos >= n ? `llegaron ${n} mensajes, pero ninguno trae las cinco articulaciones del brazo`
          : 'llegaban mensajes, pero hace más de un segundo que no llega ninguno';
      return { listo: false, motivo: `El lanzador está en su menú (brazo en init) y hay ROS 2, pero no llegan las posiciones del ${planta} (${topico}): ${detalle}. Compruebe en una terminal «ros2 topic hz ${topico}». Si publica, apague la sesión con Home y apagar, ejecute «soarm-app --parar» y «soarm-app», e inicie la sesión otra vez.` };
    }
    return { listo: true, motivo: `Se moverá el ${planta}.` };
  }

  _aplicarVivo() {
    if (this.enLeccion) return;            // las lecciones usan el robot virtual
    const f = this.fuenteViva();
    const chip = document.getElementById('chip-fuente');
    if (f) {
      this.escena.fijarPostura(this.qVivo[f]);
      chip.innerHTML = f === 'real' ? '● En vivo: <b>brazo físico</b>' : '● En vivo: <b>simulación Gazebo</b>';
      chip.style.color = 'var(--ok)';
    } else {
      chip.textContent = 'Simulación interna (sin ROS en marcha)';
      chip.style.color = '';
    }
  }

  // Postura manual: en vivo se muestra como fantasma; sin ROS mueve el robot.
  fijarManual(q, { fantasma = true } = {}) {
    this.qManual = q.slice();
    if (this.fuenteViva()) this.escena.fijarFantasma(fantasma ? q : null);
    else { this.escena.fijarFantasma(null); this.escena.fijarPostura(q, true); }
    this.emitir('manual', q);
  }

  posturaActual() {
    const f = this.fuenteViva();
    return f ? this.qVivo[f].slice() : this.escena.q.slice();
  }

  _indicadores(sinServidor) {
    const cont = document.getElementById('indicadores');
    const ind = (clase, texto, titulo = '') => el('div', { class: 'indicador', title: titulo }, el('span', { class: `punto ${clase}` }), texto);
    if (sinServidor) {
      cont.replaceChildren(ind('mal vivo', 'Sin conexión con el servidor local'));
      return;
    }
    const e = this.estado;
    const nombreEnt = { wsl: 'WSL2', vm: 'Máquina virtual', nativo: 'Ubuntu nativo' }[e.entorno] || e.entorno;
    const est = e.sesion.estado;
    const txtSesion = { detenida: 'Sesión detenida', arrancando: 'Arrancando…', teleop: 'Teleoperando', menu: 'Teleop. cerrada · en init',
      moviendo: 'Moviendo a init…', cerrando: 'Cerrando…' }[est] || est;
    const cam = e.conf.SOARM_CAM || '0';
    cont.replaceChildren(
      ind('ok', nombreEnt, 'Entorno de ejecución'),
      ind(e.ros.disponible ? 'ok' : 'aviso', e.ros.disponible ? 'ROS 2' : 'Sin ROS', e.ros.motivo || ''),
      ind(e.brazo.puertos.length ? 'ok' : '', e.brazo.puertos.length ? `Brazo ${e.brazo.puertos[0]}` : 'Brazo no conectado'),
      ind(cam.startsWith('http') ? 'ok' : '', cam.includes('/camara/video') ? `Cámara Windows · ${e.conf.SOARM_CAM_WIN_NOMBRE || e.conf.SOARM_CAM_WIN || 0}`
        : cam.startsWith('http') ? `Cámara ${cam.replace(/^https?:\/\//, '').replace(/\/video$/, '')}` : `Cámara /dev/video${cam}`),
      ind(est === 'detenida' ? '' : est === 'teleop' ? 'ok vivo' : 'aviso vivo', txtSesion),
    );
  }

  _navegacion() {
    const riel = document.getElementById('riel');
    const panel = document.getElementById('panel');
    this.botones = {};
    for (const s of SECCIONES) {
      if (s.id === 'ajustes') riel.append(el('div', { class: 'separador' }));
      const b = el('button', { title: s.titulo, onclick: () => this.mostrar(s.id), html: s.corto });
      riel.append(b);
      this.botones[s.id] = b;
      s.nodo = el('div', { class: 'oculto' });
      panel.append(s.nodo);
      s.montar(s.nodo, this);
    }
    this.mostrar(location.hash.slice(1) || 'sesion');
  }

  mostrar(id) {
    const anterior = this.actual;
    const nuevo = SECCIONES.find((s) => s.id === id);
    if (!nuevo || nuevo === anterior) return;
    anterior?.alOcultar?.(this);
    for (const s of SECCIONES) {
      s.nodo.classList.toggle('oculto', s !== nuevo);
      this.botones[s.id].classList.toggle('activo', s === nuevo);
    }
    this.actual = nuevo;
    nuevo.alMostrar?.(this);
    history.replaceState(null, '', `#${id}`);
  }

  _herramientas() {
    const barra = document.getElementById('herramientas-vista');
    const conmutador = (icono, texto, f) => {
      const b = el('button', { html: texto, onclick: () => { b.classList.toggle('activo'); f(b.classList.contains('activo')); } });
      return b;
    };
    const vista = (texto, nombre) => el('button', { onclick: () => this.escena.vista(nombre) }, texto);
    barra.append(
      vista('Iso', 'iso'),
      vista('Frente', 'frente'), vista('Lado', 'lado'), vista('Arriba', 'arriba'),
      el('div', { class: 'div' }),
      conmutador('etiqueta', 'Nombres', (v) => this.escena.verEtiquetas(v)),
      conmutador('ejes', 'Ejes', (v) => this.escena.verEjes(v)),
      conmutador('rastro', 'Rastro', (v) => this.escena.verRastro(v)),
    );
  }
}

const app = new Aplicacion();
window.estudio = app;             // útil para depurar desde la consola del navegador
app.iniciar().catch((e) => { console.error(e); aviso(`No se pudo iniciar: ${e.message}`, 'mal'); });
