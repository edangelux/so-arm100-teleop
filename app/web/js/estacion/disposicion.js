// Disposición de la estación de soldadura autónoma, con componentes comerciales reales.
// Marco de la base del robot (URDF), en mm: x a la derecha, el brazo trabaja hacia −y,
// z hacia arriba con z = 0 en la cara de apoyo del robot (encima de la base elevadora).
// Cada medida lleva su fuente; «[por verificar]» es un dato de vendedor o una propuesta sin medir.

// Mesa_Robótica de la estación de RobotStudio de la universidad: 1500 × 700 mm, 772 mm de alto.
// El robot va contra el borde trasero (eje a 35 mm), sujeto con dos prensas en C.
export const MESA = { largo: 1500, fondo: 700, alto: 772, cx: 0, cy: 35 - 350, tabla: 25 };

// Base elevadora: tablero de MDF de 18 mm bajo el robot. Con la banda real (73 mm) el brazo no
// alcanza los puntos de inspección si apoya directo en la mesa; con 18 mm sí (análisis de alcance).
export const ELEVADOR = { espesor: 18, largo: 160, fondo: 150 };
export const Z_MESA = -ELEVADOR.espesor;

// Prensas en C sobre la pestaña plana de la base (z = 16 mm). Aprietan robot, MDF y tabla juntos:
// boca mínima 16 + 18 + 25 = 59 mm → prensas de 3" (≈ 75 mm).
export const PRENSAS = { x: [-42, 42], y: 6, zPestana: 16, momentoVuelco: 0.44, bordeDelantero: -71 };

// Banda de escritorio comercial (VXB «Desktop Belt Conveyor», 10 × 70 cm): banda de 80 mm, largo
// útil 690 mm, 73 mm de alto [altura de la superficie por verificar], 12 V, 1,8–7,6 cm/s.
export const BANDA = { y: -300, x0: -380, x1: 320, ancho: 80, anchoMarco: 100, alto: 73, velocidad: 60 };
BANDA.z = Z_MESA + BANDA.alto;                                   // superficie de la banda, marco del robot

// Placa de circuito: 100 × 70 mm, 8 pads pasantes en dos filas y 2 fiduciales de cobre.
export const PLACA = {
  largo: 100, ancho: 70, espesor: 1.6,
  pads: [-27, -9, 9, 27].flatMap((x) => [[x, -18], [x, 18]]),
  rPad: 2.0, rAgujero: 0.6,
  fiduciales: [[-42, -27], [42, 27]], rFiducial: 1.5,
};
export const Z_PLACA = BANDA.z + PLACA.espesor;            // superficie de cobre de los pads

// Puesto de trabajo: el dedo del tope detiene el borde delantero en xTope; el sujetador empuja la
// placa contra la guía fija del lado del robot (yGuia).
export const PUESTO = { xTope: 32, xCentro: -18, yGuia: BANDA.y + PLACA.ancho / 2 + 1 };

// Desviador al final de la banda: una compuerta con servo manda la placa a la caja OK o a la de rechazo.
export const SALIDA = { x: BANDA.x1, caja: { largo: 150, fondo: 110, alto: 30 }, yOk: BANDA.y + 62, yRechazo: BANDA.y - 62 };

// Servos SG90 de los actuadores (hoja de datos TowerPro): 22,2 × 11,8 × 31 mm, 9 g, 1,8 kg·cm a 4,8 V.
export const SG90 = { largo: 22.2, ancho: 11.8, alto: 31, orejas: 32.2, masa: 9, par: 1.8 };

// Sensores industriales de 24 V con salida PNP: los del laboratorio, cada uno en su módulo didáctico Festo
// (placa base azul oscuro con escuadra para M12 y bornes de 4 mm 24V · Q1 · Q2 · Q3 · 0V; etiqueta
// D:SEN-BG-SIEN-M12NB, 548643). Los bornes van al Arduino por un módulo optoacoplado de 24 V a 5 V.
// MODULO: medidas estimadas de las fotos [por medir]: placa de 100 × 60 × 15 mm; el eje del sensor corre
// paralelo a la cara, a 25 mm de ella, y la cara activa sobresale 25 mm del borde de la placa.
export const MODULO = { largo: 100, ancho: 60, espesor: 15, eje: 25, retiro: 25 };
export const SENSOR = {
  // S1: Bernstein KCN-T12PS, capacitivo M12 de PBT azul, PNP, 10–36 V, 200 mA, alcance 4 mm (no enrasado)
  // [variante exacta por verificar en la etiqueta]. Detecta cualquier material: ve la placa (FR-4 y cobre)
  // con la cara 5 mm sobre la banda (3,4 mm sobre la placa); el potenciómetro se ajusta para que la banda
  // sola no lo active. Va a la ENTRADA del puesto, no sobre la placa en el tope: ahí pasan la webcam de
  // muñeca y la muñeca al soldar los pads de la derecha. La placa llega al tope por tiempo de banda
  // desde que S1 deja de verla (ver proceso.js).
  s1: { modelo: 'Bernstein KCN-T12PS', tipo: 'capacitivo M12', diametro: 12, largo: 70, alcance: 4, x: -150, y: BANDA.y + 24, sobreBanda: 5 },
  // S2: Festo SIEN-M12NB (PNP), inductivo M12 de acero inoxidable con tapa azul, no enrasado, alcance 4 mm
  // [variante por verificar]: ve la cabeza de un tornillo M5 de acero de la palanca del sujetador, a 2 mm.
  s2: { modelo: 'Festo SIEN-M12NB', tipo: 'inductivo M12', diametro: 12, largo: 50, alcance: 4 },
  // S4: Omron D2F-01, contactos de oro para señal (0,1 A a 30 V CC), 12,8 × 5,8 × 6,5 mm, 1,47 N.
  // Contacto seco: conmuta los 24 V hacia el optoacoplador.
  s4: { modelo: 'D2F-01', largo: 12.8, ancho: 5.8, alto: 6.5, fuerza: 1.47 },
  // S3: barrera de luz infrarroja de un haz (Festo, del laboratorio): emisor SOEG-S-Q30-K-L (165352) y receptor
  // SOEG-E-Q30-PS-K-2L (165322), cajas de 30 × 30 × 15 mm, 10–30 V. El receptor es PNP de CONMUTACIÓN EN OSCURO:
  // da 24 V cuando algo corta el haz, 200 mA, 1000 Hz (hoja de datos 165322; alcance de 2 m o más [por verificar],
  // la mesa pide 0,84 m). Cruza el frente de la mesa a 120 mm de la tabla [Propuesta]: si el operador mete la mano,
  // el robot y la banda se congelan. El Arduino invierte la entrada: di3 = 1 es «haz libre». NO es un dispositivo
  // de seguridad (un solo haz, sin OSSD ni relé de seguridad; un cable cortado se lee como «libre»).
  s3: { emisor: 'Festo SOEG-S-Q30-K-L', receptor: 'Festo SOEG-E-Q30-PS-K-2L', caja: [30, 30, 15], x: 420, y: MESA.cy - MESA.fondo / 2 + 25, alto: 120 },
};

// Ubicación sobre la mesa (mm): caja de control a la izquierda, fuera de la barrera S3; laptop y paro de
// emergencia a la derecha, al alcance del operador; torre de luces detrás de las cajas de salida.
export const CONTROL = { x: -595, y: -540, pc: [600, -520], paro: [690, -385], torre: [560, -20] };

// Tablero eléctrico (caja de control). [Propuesta salvo lo indicado]
export const ELECTRICO = {
  fuente: { modelo: 'MEAN WELL LRS-75-24', v: 24, a: 3.2, medidas: [99, 97, 30], fusible: '2 A en la salida de 24 V' },   // hoja del vendedor
  reductores: [{ de: 24, a: 12, para: 'banda (motor de 12 V)' }, { de: 24, a: 5, para: 'servos SG90' }],
  controlador: { modelo: 'Arduino Mega 2560', medidas: [101.5, 53.3, 15], enlace: 'USB serie a la PC, 115200 baudios' },
  entradas: { modelo: 'módulo optoacoplado PC817 de 4 canales, 24 V → 5 V (verificar que admita PNP)', medidas: [56, 36, 15] },
  salidas: { modelo: 'módulo de 4 relés de 5 V (torre de luces 24 V y banda)', medidas: [75, 55, 19] },
  torre: { modelo: 'torre de 3 luces LED de 24 V, Ø40 mm', diametro: 40, alto: 215 },
  paro: 'hongo de 40 mm con contacto NC: corta los 24 V de los actuadores y la fuente del brazo por cableado, y avisa al Arduino',
};

// ---------------------------------------------------------------- efectores
// Marcador fino, modelo por definir: el diámetro cambia dónde queda su eje en la V de EF-MAR.
const MARCADOR = { diametro: 12.3 };

// Cámara web genérica en la muñeca (sin marca ni modelo): valores típicos de una webcam USB de 1080p
// usada a 1280 × 720, ≈ 78° en diagonal y foco fijo desde ≈ 30 cm; unos 60 g sin su pinza.
// [por verificar con la cámara que se compre]
const WEBCAM_MUNECA = { ancho: 1280, alto: 720, diagonal: 78, k1: -0.12, k1Calibrada: -0.118, ruido: 3, enfoque: [300, 5000], masa: 0.060, recorte: 96 };

// Cada efector se describe en el marco de la pinza fija (Fixed_Gripper, mm): dónde queda la punta del
// marcador, hacia dónde apunta, cómo se inclina la herramienta (cab) y cómo detecta el contacto.
// El soporte Sharpie va en el horn de J5 en lugar de toda la pinza (cad/efectores/marcador_prueba,
// montaje calculado en montaje_j5.json); EF-MAR va en la mordaza fija.
export const EFECTORES = {
  'sharpie-j5': {
    nombre: 'Soporte Sharpie en J5 (la pieza de Eddy, sin modificar)',
    corto: 'Sharpie J5',
    // H = 52 mm de la cara del horn a la punta [propuesta: medir con el marcador fino]. En el CAD el
    // Sharpie sobresale sólo 34 mm y la esquina del soporte toca la placa antes que la punta.
    // La pieza no se toca. Se monta con dos cosas que no son impresas:
    //  - separadores de nylon M3 de 3 mm en los 4 tornillos: sin ellos la cara del soporte apoya en el
    //    reborde de la muñeca (1,3 mm sobre el horn) y no asienta; con ellos queda 1,7 mm libre;
    //  - J5 a +20° en el programa: los agujeros en cruz contra el horn en X dejan el marcador a 45°, y
    //    con J5 = 0 su cuerpo roza la muñeca (0 mm); a +20° quedan 4 mm (medido con las mallas).
    punta: [-19.37, -56.0, -19.37], eje: [0, -1, 0], cab: -75, giro: 20, alejar: 25, H: 52, corrimientoMarcador: -18,
    // Asentado en los separadores con 4 tornillos: juego del conjunto ≈ 0,2 mm [propuesta]; el juego
    // del servo ya está en el modelo de servos.
    holgura: 0.2,
    reemplazaPinza: true, mallas: 'sin',
    // Rígido: sin resorte; el contacto se nota por la carga del servo del codo (el STS3215 la informa)
    // y sólo cede el fieltro de la punta. [Propuesta: umbral y fieltro sin medir]
    contacto: { sensor: 'carga del servo', carrera: 0.8, disparo: 0.3, extra: 0, vel: 5, k: 5 },
    carga: [{ m: 0.043, c: [-14, -15.7, -14] }, { m: 0.010, c: [-19.4, -24.7, -19.4] }, { m: 0.002, c: [0, -2.5, 0] }],
    // La webcam va en la escuadra sujeta al tubo del soporte con dos bridas, del lado contrario al horn.
    // Es la misma que la del corregido, girada −45° en y con el soporte.
    camara: { posF: [-42.43, -42, -42.43], miraF: [-19.37, -81, -19.37], lado: [-0.70711, 0, 0.70711],
      bajo: [[-73.69, -49.7, -24.19], [-24.19, -49.7, -73.69]], soporte: { pos: [0, 0, 0], giro: -45, m: 0.0115, c: [-42.77, -21.7, -42.77] } },
    avisos: [
      'Pieza sin modificar. Montaje: separadores de nylon M3 × 3 mm en los 4 tornillos (tornillos 3 mm más largos).',
      'J5 trabaja a +20°: con J5 = 0 el marcador roza la muñeca; a +20° quedan 4 mm.',
    ],
  },
  'sharpie-j5-corregido': {
    nombre: 'Soporte Sharpie en J5 · corregido',
    corto: 'Sharpie J5 (corregido)',
    punta: [-27.4, -56.0, 0], eje: [0, -1, 0], cab: -75, giro: 0, alejar: 25, H: 52, corrimientoMarcador: -18,
    reemplazaPinza: true, mallas: 'corr',
    contacto: { sensor: 'carga del servo', carrera: 0.8, disparo: 0.3, extra: 0, vel: 5, k: 5 },
    carga: [{ m: 0.043, c: [-20, -16, 0] }, { m: 0.003, c: [0, -17.7, 0] }, { m: 0.010, c: [-27.4, -23, 0] }],
    // Escuadra rígida (cad/estacion/piezas/Escuadra_webcam_J5) con silla para el tubo Ø40 del soporte,
    // del lado −x, sujeta con dos bridas que abrazan el tubo: no hay que perforar el soporte. Al tocar,
    // la herramienta va inclinada 15° y el lado +x baja: por eso la webcam va del lado −x, donde su
    // borde bajo queda 17 mm sobre la punta. La webcam va de espaldas en su U (otras dos bridas), con
    // el ancho a lo largo de z; lente a 36 mm de la punta.
    camara: { posF: [-60, -42, 0], miraF: [-27.4, -81.0, 0], lado: [0, 0, 1],
      bajo: [[-69.21, -49.7, 35], [-69.21, -49.7, -35]], soporte: { pos: [0, 0, 0], giro: 0, m: 0.0115, c: [-60.49, -21.7, 0] } },
    avisos: ['Corrección [propuesta]: agujeros girados 45° y separador de 3 mm. Holgura mínima con la muñeca: 2 mm.'],
  },
  // Acople de cambio rápido ACR-J5 [Propuesta] (cad/efectores/acople_cr, generado con CadQuery): base fija en el
  // horn de J5 con sus 4 tornillos (tetones de 2,5 mm: la placa queda 1 mm bajo el reborde de la muñeca, sin
  // separadores sueltos) y la cuna de la webcam atornillada a la base; el porta-Sharpie se cambia con 2 pasadores
  // Ø 3 (agujero y ojal) y un tornillo moleteado M3. La punta queda donde la del corregido. Holgura con la muñeca
  // (mallas del URDF): 5,3 mm con J5 = 0; el marcador no toca la muñeca entre −35° y +35° de J5.
  'acople-cr': {
    nombre: 'Acople de cambio rápido ACR-J5 · porta-Sharpie (propuesta)',
    corto: 'Acople ACR-J5',
    punta: [-27.4, -56.0, 0], eje: [0, -1, 0], cab: -75, giro: 0, alejar: 25, H: 52, corrimientoMarcador: -18,
    // Pasador en agujero + pasador en ojal: el juego que queda es el del agujero (3,1 sobre 3,0) [propuesta].
    holgura: 0.05, j5Libre: [-35, 35],
    reemplazaPinza: true, mallas: 'acr',
    contacto: { sensor: 'carga del servo', carrera: 0.8, disparo: 0.3, extra: 0, vel: 5, k: 5 },
    // Base 27,1 g y porta-Sharpie 12,2 g (PETG, 4 paredes y 40 % de relleno), marcador 10 g.
    carga: [{ m: 0.0271, c: [-52.13, -19.35, -2.57] }, { m: 0.0122, c: [-19.52, -18.99, 0.02] }, { m: 0.010, c: [-27.4, -20, 0] }],
    // La webcam entra de costado en la cuna (canal en U con tope) y la aprieta un prisionero M3 con punta de
    // nylon: no se mueve respecto de la herramienta. La cuna es parte de la base (su masa ya está en carga).
    camara: { posF: [-60, -42, 0], miraF: [-27.4, -81.0, 0], lado: [0, 0, 1],
      bajo: [[-69.21, -49.7, 35], [-69.21, -49.7, -35], [-74.37, -48.8, 38.4], [-74.37, -48.8, -38.4]],
      soporte: { propio: true, m: 0, c: [-60, -42, 0] } },
    avisos: ['Propuesta: base fija en el horn (sin separadores) y porta-herramientas intercambiable; el Sharpie no toca la muñeca con J5 entre −35° y +35°.'],
  },
  'ef-mar-v3': {
    nombre: 'EF-MAR v3 · carro con resorte',
    corto: 'EF-MAR v3',
    punta: null, eje: [0, -1, 0], cab: -60, giro: 0, alejar: 30, frente: 86, saliente: 100,
    reemplazaPinza: false, mallas: 'efmar',
    contacto: { sensor: 'microinterruptor D2F', carrera: 5, disparo: 1, extra: 1, vel: 5, k: 0.7 },
    carga: [{ m: 0.038, c: [0, -70, 0] }, { m: 0.0022, c: [-10, -78, -17] }, { m: 0.010, c: [0, -150, 0] }],
    // Al costado (60 mm del eje): desde arriba, el propio Sharpie tapaba el pad que se mide.
    camara: { posF: [-60, -90, 0], miraF: [0, -216, 0] },
    avisos: [],
  },
};
EFECTORES['ef-mar-v3'].punta = [0, -186, (MARCADOR.diametro - 12) / Math.SQRT2];   // la V sube el centro

// Efector activo: un objeto que se rellena con elegirEfector (los módulos lo leen siempre al día).
export const HERRAMIENTA = {};
// Cámara de la muñeca del efector activo.
export const CAM_EFECTOR = {};
export function elegirEfector(id) {
  const e = EFECTORES[id];
  if (!e) throw new Error(`Efector desconocido: ${id}`);
  for (const k of Object.keys(HERRAMIENTA)) delete HERRAMIENTA[k];
  Object.assign(HERRAMIENTA, structuredClone(e), { id }, e.contacto);
  for (const k of Object.keys(CAM_EFECTOR)) delete CAM_EFECTOR[k];
  Object.assign(CAM_EFECTOR, structuredClone(WEBCAM_MUNECA), structuredClone(e.camara));
  return HERRAMIENTA;
}
export const EFECTOR_INICIAL = 'sharpie-j5';
elegirEfector(EFECTOR_INICIAL);

// ---------------------------------------------------------------- proceso
// Los tres efectores llevan un Sharpie: la prueba en frío MARCA un punto de tinta en cada pad y la
// webcam de muñeca mide cuánto se corrió del centro del pad. Es lo que se hará con el brazo real antes
// de poner el cautín. La soldadura simulada (estaño, AOI con red neuronal y retrabajo) queda como opción.
// Punto del Sharpie fino: Ø 1,6–2 mm con 0,4 s de apoyo sobre cobre [Propuesta: medir con el marcador real].
export const TAREAS = {
  marcado: {
    nombre: 'Marcado con Sharpie (prueba en frío)', corto: 'Marcado', tiempo: 0.4,
    punto: { radio: 0.9, sigma: 0.07 },
    // Tolerancia: la punta del cautín tiene que tocar el pad y el terminal a la vez; con pad de Ø 4 mm y
    // agujero de Ø 1,2 mm, un desvío de hasta 0,5 mm todavía deja la punta sobre el anillo [Propuesta].
    tolerancia: 0.5,
    // Quién decide centrado / corrido / sin marca: la red convolucional (ia/cnn.py). En 900 imágenes de prueba
    // acierta el 96,3 % frente al 88,2 % del método clásico (vision.js · medirPunto), que se sigue calculando.
    inspector: 'cnn',
  },
  soldadura: { nombre: 'Soldadura con cautín (estaño simulado)', corto: 'Soldadura' },
};
export const TAREA = {};
export function elegirTarea(id) {
  const t = TAREAS[id];
  if (!t) throw new Error(`Proceso desconocido: ${id}`);
  for (const k of Object.keys(TAREA)) delete TAREA[k];
  Object.assign(TAREA, structuredClone(t), { id });
  return TAREA;
}
elegirTarea('marcado');

// ---------------------------------------------------------------- cámara externa
// Dos opciones: un celular en trípode de piso que ve TODO el proceso (entrada, puesto, brazo y cajas), o
// una segunda webcam genérica cenital en un perfil 20 × 20 que sólo ve el puesto.
// El celular va 285 mm delante del borde de la mesa, con el lente 1,49 m sobre el piso (trípode de
// celular de piso de 1,5–1,7 m) mirando hacia el puesto. Con la vista general la placa ocupa poco de la
// imagen: la localización trabaja en una REGIÓN DE INTERÉS alrededor del puesto (roi, mm de la base) y
// necesita 1920 × 1080 (DroidCam Pro, según droidcam.app). Con la versión gratis (640 × 480) un
// fiducial de Ø 3 mm mide 2 px y no se puede localizar. Lente, ruido y montaje: [propuesta].
const ROI_PUESTO = { x: [PUESTO.xCentro - 85, PUESTO.xCentro + 85], y: [BANDA.y - 60, BANDA.y + 60] };
export const CAMARAS_EXTERNAS = {
  celular: {
    nombre: 'Celular con DroidCam Pro (1920 × 1080) en trípode de piso: ve todo el proceso', soporte: 'tripodePiso',
    pos: [0, -750, 950], mira: [30, -230, Z_PLACA], arriba: [0, 0, 1], roi: ROI_PUESTO,
    ancho: 1920, alto: 1080, diagonal: 75, k1: -0.03, k1Calibrada: -0.029, ruido: 2.5, desenfoque: 0.9,
    montaje: { dx: 1.5, dy: -1.0, dz: 1.5, inclinacion: 0.3 },
  },
  webcam: {
    nombre: 'Webcam genérica cenital en el perfil (sólo el puesto)', soporte: 'perfil',
    pos: [PUESTO.xCentro, BANDA.y, Z_PLACA + 400], mira: [PUESTO.xCentro, BANDA.y, Z_PLACA], arriba: [0, 1, 0],
    ancho: 1280, alto: 720, diagonal: 70, k1: -0.08, k1Calibrada: -0.078, ruido: 2.5, desenfoque: 0.7,
    montaje: { dx: 0.8, dy: -0.6, dz: 1.0, inclinacion: 0.15 },
  },
};
export const CAM_EXTERNA = {};
export function elegirCamaraExterna(id) {
  const c = CAMARAS_EXTERNAS[id];
  if (!c) throw new Error(`Cámara desconocida: ${id}`);
  for (const k of Object.keys(CAM_EXTERNA)) delete CAM_EXTERNA[k];
  Object.assign(CAM_EXTERNA, structuredClone(c), { id });
  return CAM_EXTERNA;
}
const CAMARA_INICIAL = 'celular';
elegirCamaraExterna(CAMARA_INICIAL);

// Campo de visión vertical (grados) de una cámara 16:9 a partir del diagonal.
export const fovVertical = (c) => 2 * Math.atan(Math.tan((c.diagonal / 2) * Math.PI / 180) * c.alto / Math.hypot(c.ancho, c.alto)) * 180 / Math.PI;

// Servos del brazo: Feetech STS3215, 12 bits (0,088°), juego de engranes ≤ 0,5° (DFRobot), 55 g,
// par de bloqueo ≈ 1,9 N·m a 7,4 V («19 kg·cm»). La descalibración (σ por articulación) es [propuesta].
export const SERVO = { resolucion: 360 / 4096, juego: 0.5, calibracion: 0.4, parBloqueo: 1.9 };

// Postura de espera (grados): punta en (190, −120, 160) mm, fuera del campo de la cámara externa y lejos de la
// mesa. La anterior dejaba la punta en z = −76 mm, dentro del MDF.
export const ESPERA = [-68.5, -80.3, 22.1, 88.1, 0];

// Sensores y actuadores. Las señales di1–di4 y do1–do4 son las del lenguaje RAPID de la app;
// en la celda real las lee y escribe el Arduino (arduino/estacion/estacion.ino) por USB serie.
export const SENALES = {
  di1: 'S1 · Bernstein KCN-T12PS capacitivo 24 V PNP: placa en la entrada',
  di2: 'S2 · Festo SIEN-M12NB inductivo 24 V PNP: sujetador cerrado',
  di3: 'S3 · barrera Festo SOEG (emisor y receptor) 24 V: haz libre',
  di4: 'S4 · Omron D2F-01 en el carro: punta apoyada',
  do1: 'Torre 24 V verde: automático',
  do2: 'Torre 24 V ámbar: retrabajo o espera',
  do3: 'Torre 24 V roja: falla o paro',
  do4: 'Servo SG90 del tope (5 V, PWM)',
};
