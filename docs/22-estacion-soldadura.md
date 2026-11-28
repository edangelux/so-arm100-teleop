# Estación de soldadura autónoma

Pestaña **Estación** de SO-ARM100 Estudio. Es un gemelo digital de una celda de soldadura armada con **componentes comerciales reales**, **lo mínimo impreso** (una escuadra de 11,5 g para la webcam) y el resto **con palitos de helado, bajalenguas, silicona caliente y bridas**. Corre en el robot virtual y no mueve el brazo físico. Arriba del panel se elige **el proceso**, **el efector** y **la cámara externa** (§ 1). El proceso por defecto es la **prueba en frío con el Sharpie**: marca un punto de tinta en cada pad y mide cuánto se corrió (§ 4). La soldadura simulada queda como opción. Toda la estación está también en **SolidWorks**, con planos acotados para armarla (§ 8).

El gemelo no es ideal a propósito:

- **Los servos del brazo se equivocan**: tienen juego, descalibración y resolución.
- **Las cámaras tienen lente**, con distorsión, desenfoque y ruido.
- **Los sensores son interruptores**, no medidas perfectas.

Cada dato lleva su fuente. **[Por verificar]** marca un dato de vendedor sin hoja oficial y **[Propuesta]** un valor que elegí sin medirlo.

![Estación completa](img/estacion_1_vista.png)

## 1. Componentes

### Celda

| Elemento | Modelo y datos | Fuente |
|---|---|---|
| Mesa | `Mesa_Robótica` de la universidad: 1500 × 700 mm, 772 mm de alto | Estación de RobotStudio |
| Base elevadora | Tablero de MDF de 18 mm, 160 × 150 mm, bajo el robot | Análisis de alcance (§ 3) |
| Fijación | 2 prensas en C de 3". Aprietan robot, MDF y tabla: 16 + 18 + 25 = 59 mm de boca | [Propuesta] |
| Banda | Banda de escritorio VXB de 10 × 70 cm: banda de PVC de 80 mm, largo útil 690 mm, 73 mm de alto, 12 V, de 1,8 a 7,6 cm/s (se usa a 6 cm/s) | Ficha del vendedor; la altura de la superficie está [por verificar] |
| Actuadores | 3 servos SG90 (22,2 × 11,8 × 31 mm, 9 g, 1,8 kg·cm a 4,8 V) para el tope, el sujetador y el desviador | Hoja de datos TowerPro |
| Control | Caja de 300 × 200 × 90 mm a la izquierda de la mesa: fuente MEAN WELL LRS-75-24 (24 V, 3,2 A) con fusible de 2 A, Arduino Mega, entradas optoacopladas de 24 V a 5 V, 4 relés y reductores a 12 V y 5 V. Paro de emergencia y laptop a la derecha, fuera de la barrera S3 (§ 3) | Fuente: hoja del vendedor; el resto [Propuesta] |
| Torre de luces | Verde, ámbar y roja | [Propuesta] |

### Por qué está cada cosa

| Elemento | Sin él, qué pasaría |
|---|---|
| MDF de 18 mm bajo el robot | El brazo no alcanza los puntos de inspección sobre la banda real de 73 mm (§ 3) |
| Prensas en C | El robot no va atornillado; con la herramienta extendida se vuelca (momento ≈ 0,6 a 0,85 N·m) |
| Banda | Trae y saca las placas sin que el operador entre a la celda |
| S1 (capacitivo, en la entrada) | No se sabría cuándo llegó una placa ni cuándo parar la banda |
| Dedo del tope | La placa seguiría de largo; con él queda siempre en el mismo sitio, dentro del campo de las cámaras |
| Sujetador y guía | La placa se movería cuando apoya el marcador; además queda casi derecha, y la visión trabaja con giros chicos |
| S2 (inductivo) | El robot empezaría sin saber si la placa quedó sujeta |
| Cámara externa | Ubica la placa (posición y giro) sin que el robot recorra nada |
| Webcam de muñeca | Corrige el error de la cámara externa y el del brazo antes de apoyar, e inspecciona cada unión |
| Detección del contacto (carga del servo; S4 con EF-MAR) | El brazo bajaría a una altura fija: con una placa alabeada apretaría de más o no tocaría |
| Desviador y dos cajas | Separa las placas buenas de las malas sin el operador |
| Torre de luces | El operador ve de lejos si la celda trabaja (verde), espera o retrabaja (ámbar) o está en falla (roja) |
| Barrera de luz (S3) | Si el operador mete la mano, el robot y la banda se congelan |
| Paro de emergencia | Corta los actuadores y el brazo por cableado, aunque el programa falle |
| Caja de control | Junta fuente, fusible, Arduino, optoacopladores y relés lejos de la zona del robot |
| Canaleta y mazo en espiral | Que ningún cable cruce la banda ni se enganche con el brazo |

### Sensores (24 V, salida PNP)

Son los sensores del laboratorio, de **24 V con salida PNP**. Cada uno viene montado en un **módulo didáctico Festo**: una placa base azul oscuro con una escuadra que aprieta el sensor M12 entre dos tuercas, y bornes de 4 mm (24V · Q1 · Q2 · Q3 · 0V). La etiqueta de atrás dice `D:SEN-BG-SIEN-M12NB` (548643). Del borne Q que lleva la salida (lo indica la etiqueta del módulo) sale un cable con banana al módulo optoacoplado de 24 V a 5 V del Arduino; el 0V del módulo va al 0 V de la fuente.

| Señal | Sensor | Dónde y cómo trabaja | Fuente |
|---|---|---|---|
| di1 · S1 | **Bernstein KCN-T12PS**, capacitivo M12 de PBT azul, PNP, de 10 a 36 V, 200 mA, alcance 4 mm (no enrasado) [variante exacta por verificar en la etiqueta] | En la **entrada del puesto** (132 mm antes del centro de la placa en el tope), vertical, con la cara 5 mm sobre la banda. Un capacitivo ve cualquier material: la placa (FR-4 y cobre) pasa a 3,4 mm de la cara. El potenciómetro se ajusta para que la banda sola no lo active | Catálogo Bernstein de capacitivos M12 |
| di2 · S2 | **Festo SIEN-M12NB** (PNP), inductivo M12 de acero inoxidable con tapa azul, no enrasado, alcance 4 mm [variante por verificar] | Ve la cabeza de un tornillo M5 de acero en la palanca del sujetador, a 2 mm cuando cierra. El módulo va acostado sobre una columna de bajalenguas | Etiqueta del módulo Festo |
| di3 · S3 | **Barrera de luz Festo de un haz**: emisor SOEG-S-Q30-K-L (165352) y receptor SOEG-E-Q30-PS-K-2L (165322), cajas de 30 × 30 mm, de 10 a 30 V. El receptor es PNP de **conmutación en oscuro**: da 24 V cuando algo corta el haz; 200 mA, 1000 Hz | Cruza el frente de la mesa de lado a lado (0,84 m) a 120 mm de la tabla [Propuesta]. Si se corta, el robot y la banda se congelan. El Arduino invierte la entrada, así di3 = 1 es «haz libre» | Hoja de datos Festo 165322; el alcance (2 m o más) [por verificar]. Que tengan el receptor [por confirmar] |
| di4 · S4 | Omron D2F-01, contactos de oro (0,1 A a 30 V CC): 12,8 × 5,8 × 6,5 mm, 1,47 N, preaccionamiento ≤ 0,5 mm. Conmuta los 24 V hacia el optoacoplador | Debajo del carro de EF-MAR; lo acciona una leva (§ 2) | Hoja de datos Omron |

![S1: el capacitivo Bernstein en su módulo Festo, en la entrada del puesto y del lado del robot](img/estacion_18_s1.png)

![S2: el inductivo Festo en su módulo, frente al tornillo de la palanca del sujetador](img/estacion_19_s2.png)

**Por qué S1 no va sobre la placa, en el tope.** Ahí estaba el sensor anterior. Al revisar los choques en todos los pads, la webcam de muñeca y la escuadra lo atravesaban al soldar los pads de la derecha, y también rozaban el servo del tope. La simulación no lo marcaba porque sólo revisaba el choque con la placa. Un capacitivo de 4 mm de alcance tendría que ir con la cara a 3 mm de la placa, justo donde pasan la webcam y la muñeca. Por eso S1 va en la entrada: ve llegar la placa y, cuando deja de verla, la banda corre lo que falta hasta el dedo del tope, (32 − (−150) − 100) / 60 = 1,37 s, más 0,5 s para arrimarla. El tiempo sólo cuenta con la banda andando: si la cortina la para, espera. El módulo va del lado del robot, porque del lado del operador estorbaba la pata del trípode del celular. Queda a 39 mm o más del efector y a 57 mm o más de la muñeca.

**El servo del tope también se movió.** Ahora tiene el cuerpo aguas abajo del brazo y está 15 mm más afuera, con el brazo 15 mm más largo. Una prueba nueva, `al soldar, la webcam de muñeca y el marcador no tocan S1, el tope ni el sujetador`, recorre los 8 pads con los dos soportes Sharpie, apoyando y 25 mm arriba. Holguras mínimas: S1, 39 mm; servo del tope, 9,8 mm; brazo del tope, 3,9 mm; sujetador, 4,1 mm.

**S3: la barrera Festo en el frente de la mesa.** El Festo SOEG-S-Q30-K-L (165352) de la caja es sólo el **emisor**; con su receptor SOEG-E-Q30-PS-K-2L (165322) forman una barrera de un haz infrarrojo. No sirve para ver la placa: una placa de 1,6 mm acostada no corta el haz con seguridad. Sí sirve para ver al operador, en lugar de la cortina de luz que estaba sin modelo. Cada caja va atornillada con 2 tornillos para madera a un poste de 4 bajalenguas pegados (143 mm), con un pie en cruz y una diagonal, pegado a la mesa con cinta doble faz. El emisor va a la izquierda, junto a la caja de control; el receptor, a la derecha, junto a la laptop. El emisor lleva 2 hilos (24 V y 0 V) y el receptor 3 (24 V, salida y 0 V); los dos van por el borde delantero hasta la caja.

El receptor **conmuta en oscuro**: da 24 V con el haz cortado. El programa del Arduino invierte esa entrada para que di3 siga significando «haz libre» y el RAPID no cambie (`WaitDI di3, 1`).

![S3: barrera Festo de un haz por el frente de la mesa; a la derecha, el emisor en su poste de bajalenguas](img/estacion_20_s3.png)

**Límites de S3.** Es un solo haz a 120 mm de la mesa: una mano que entra por encima lo salta. Además, con conmutación en oscuro, si se corta el cable del receptor el Arduino lee «haz libre». Antes de cada sesión hay que tapar el haz con la mano y comprobar que la torre pasa a ámbar. Sirve para la práctica, no como protección (ver **Seguridad**, al final).

### Efector (selector)

El panel tiene un selector de efector. Cada uno se describe por su punta en el marco de la pinza fija, su eje, cómo detecta el contacto y dónde lleva la webcam; el RAPID, la búsqueda, la carga y los choques se ajustan solos. Cambiarlo borra la IA entrenada, porque la cámara del efector cambia.

| Efector | Qué es | Contacto |
|---|---|---|
| **Soporte Sharpie en J5** (por defecto) | **La pieza de Eddy, sin modificar** (`cad/efectores/marcador_prueba/sw/STS3215.SLDASM`): una sola pieza atornillada al horn del servo de giro de muñeca (J5) en lugar de la pinza | Rígido: lo nota la **carga del servo** (STS3215); cede sólo el fieltro de la punta, 0,8 mm [Propuesta]. Busca a v5 y se detiene al tocar |
| Soporte Sharpie corregido | El mismo con los agujeros girados 45° [Propuesta, queda como comparación] | Igual |
| EF-MAR v3 | Carro con resorte en la mordaza fija | Microinterruptor D2F tras 1 mm; sobrepasa 1 mm |
| Acople de cambio rápido ACR-J5 [Propuesta] | Base fija en el horn de J5 (sus 4 tornillos, con tetones que la dejan 1 mm bajo el reborde de la muñeca: sin separadores sueltos) y la cuna de la webcam atornillada a ella; el porta-Sharpie se cambia con 2 pasadores Ø 3 (agujero y ojal) y un tornillo moleteado M3. La punta queda donde la del corregido. Base 27 g y porta-Sharpie 12 g en PETG. Con las mallas del URDF: sin choques; el Sharpie no toca la muñeca con J5 entre −35° y +35° (5,3 mm de holgura con J5 = 0). Diseñado, sin imprimir | Rígido, como el soporte |

**Cómo se monta la pieza de Eddy sin cambiarla.** Medí con las mallas del URDF dos roces y los dos se resuelven sin tocar la pieza:

| Problema medido | Solución | Holgura que queda |
|---|---|---|
| La cara del soporte apoya en el reborde de la muñeca, 1,3 mm sobre el horn: no asienta | **Separadores de nylon M3 de 3 mm** en los 4 tornillos (tornillos 3 mm más largos) | 1,7 mm |
| Los agujeros en cruz contra el horn en X dejan el marcador a 45°, y con J5 = 0 su cuerpo **roza la muñeca** (0 mm) | **J5 trabaja a +20°** en el programa (giro de la herramienta) | 4,0 mm. A +10° quedaban 2,0 mm; se eligió +20° por margen ante la descalibración y el juego |

Asentado en los separadores, la holgura del conjunto queda en ≈ 0,2 mm [Propuesta]; el juego del servo ya está en el modelo de servos.

H, la distancia de la cara del horn a la punta, es **52 mm [Propuesta]**: en el CAD el Sharpie sobresale 34 mm y la esquina del soporte tocaba la placa antes que la punta. **Hay que medirla con el marcador fino real.**

### Cámaras

| | Cámara externa (selector) | Webcam de muñeca |
|---|---|---|
| Opciones | **Celular en trípode de piso con DroidCam Pro** (por defecto): 1920 × 1080, ≈ 75° [Propuesta]; ve **todo el proceso**. **Segunda webcam** cenital en el perfil 20 × 20, 400 mm sobre la placa: 1280 × 720, 70°; sólo ve el puesto | Webcam USB genérica de 1080p usada a 1280 × 720, sin marca ni modelo |
| Dónde | Celular: lente en x = 0, **85 mm delante del borde de la mesa y 1740 mm sobre el piso** (950 mm sobre el MDF), mirando al puesto | En la escuadra, con el lente a 36 mm de la punta, del lado contrario al horn |
| Imagen | 1920 × 1080 a ≈ 1 m: ≈ 0,7 mm por píxel en el puesto; un fiducial de Ø3 mm ocupa ≈ 4 píxeles. La placa se busca en una **región de interés** alrededor del puesto | ≈ 78° en diagonal, foco fijo nítido desde ≈ 30 cm, ≈ 60 g sin su pinza [Propuesta, por verificar con la que se compre] |
| Error de montaje simulado | 1,5 / −1,0 / 1,5 mm y 0,3° el trípode; 0,8 / −0,6 / 1,0 mm y 0,15° el perfil [Propuesta] | — |
| Lente | k1 = −0,03 el celular; −0,08 la webcam | k1 = −0,12; calibrada −0,118 |
| Errores simulados | Ruido, desenfoque y montaje corrido | Ruido y **desenfoque de cerca**: mira la unión a 36–53 mm, muy dentro de su foco fijo, y sale con ≈ 4 px de desenfoque |

**Por qué el celular ve todo el proceso.** Antes estaba en un trípode de mesa, a 355 mm de la placa, y sólo veía el puesto: no se veía entrar la placa, ni al robot, ni a qué caja caía. Ahora va en un **trípode de piso** delante de la mesa, con el lente a 1,74 m del piso, y en la imagen están S1 en la entrada, el puesto, el brazo, el desviador, las dos cajas y la torre de luces. El operador ve todo en la app, y la misma foto sirve para registrar cada placa.

La placa ocupa poco de esa imagen. Por eso la visión trabaja en una **región de interés**, el rectángulo que contiene la proyección del puesto (marco azul), y necesita 1920 × 1080: con la versión gratis de DroidCam (640 × 480) un fiducial mide 2 píxeles y no se encuentra. Desde 1 m, un error de montaje de 0,3° son ≈ 5 mm: la cámara externa ubica la placa con **≈ 4,3 mm** de error, y la webcam de muñeca lo corrige pad por pad antes de apoyar (ventana de ±11 mm). En las corridas, después de esa corrección la punta cae a 0,1–0,5 mm del centro del pad.

**El trípode** es de piso, de celular, de 1,5–1,8 m: tres patas de aluminio, columna telescópica, rótula y pinza de resorte para el celular en horizontal. DroidCam va **por USB** con una extensión de 3 m: el cable baja por la columna, va por el piso, sube por la pata delantera derecha de la mesa y llega a la laptop.

![Imagen del celular: toda la estación, la región de interés del puesto y los 8 pads detectados](img/estacion_24_camara_general.png)

**Por qué estas cámaras.** El endoscopio se descartó. El celular con DroidCam se presenta a la laptop como una webcam. La cámara externa da la posición gruesa y ve el proceso; la precisión la pone la webcam de muñeca.

**Soportes oficiales del SO-ARM100 para cámara.** El repositorio del brazo trae soportes opcionales: `Wrist_Cam_Mount_Vinmooog_Webcam`, dos para módulos UVC de 32 × 32 mm y `Overhead_Cam_Mount_Webcam`. Los de muñeca se fijan a **la pinza**, y con el soporte Sharpie la pinza se retira; el de la Vinmooog está hecho para la carcasa de ese modelo. Por eso no se usan: la webcam va en una escuadra sobre el soporte Sharpie.

### Cómo sostiene el robot la webcam de muñeca

![Webcam de muñeca en su escuadra, con las bridas, sobre el soporte Sharpie](img/estacion_11_efector.png)

![La escuadra abraza el tubo del soporte con dos bridas; la webcam va en la U con otras dos](img/estacion_17_webcam_bridas.png)

- **Qué la sostiene:** la escuadra impresa (11,5 g) tiene una **silla para el tubo Ø40 del soporte** y dos canales por los que pasan **dos bridas que abrazan el tubo**. La webcam va de espaldas en la U de la escuadra, sujeta con **otras dos bridas** a 22 mm del centro, lejos del lente. Gira con J5 junto con el marcador, así que la cámara siempre ve la punta desde el mismo lugar.
- **Dónde:** del lado del tubo contrario al horn. Al tocar la placa la herramienta va inclinada 15°, y ese lado es el que **sube**. Del otro lado el borde de la webcam quedaba 0,8 mm bajo la punta y la simulación dio choque.
- **Holguras medidas** (las 8 esquinas de la webcam y todos los vértices de la escuadra, en los 8 pads, con J5 a +20°): la webcam queda **12,1 mm sobre la placa** y la escuadra 20,5 mm. Contra la muñeca, la webcam queda a 38 mm y la escuadra a 22 mm. Una prueba (`pruebas/js/estacion.test.js`) exige más de 10 mm sobre la placa.
- **¿Aguanta?** Webcam y escuadra pesan 71,5 g: 0,7 N. Con un factor 3 por las aceleraciones del brazo son 2,1 N. Dos bridas apretadas a mano (≈ 20 N cada una [Propuesta]) aprietan la silla contra el tubo con ≈ 80 N, y con un rozamiento de 0,3 dan ≈ 24 N: **unas 11 veces lo necesario**. Además las bridas pasan por los canales, así que la escuadra no puede deslizar a lo largo de ellas.
- **Cable:** el USB sale de la espalda de la webcam, sube por la muñeca y se une al mazo del brazo.

### Brazo

Los servos son **Feetech STS3215**:

- **Resolución:** 12 bits, 0,088°.
- **Juego de engranes:** ≤ 0,5° (DFRobot).
- **Peso:** 55 g.
- **Par de bloqueo:** ≈ 1,9 N·m a 7,4 V.

La descalibración de cada cero tiene σ = 0,4° [Propuesta].

En la simulación, **la postura que alcanza el brazo no es la mandada**:

- El juego cede hacia donde tira la gravedad.
- En J1 y J5, que no cargan peso, el juego queda atrás del último movimiento. Es una histéresis.
- La posición se redondea a la resolución del codificador.

## Conexiones y comunicación

![Diagrama de conexiones de 24 V, 12 V, 5 V y USB](img/estacion_14_conexiones.svg)

- **Alimentación:** la fuente de 24 V, con fusible de 2 A, alimenta tres cosas:
  - los sensores, de forma permanente;
  - los actuadores, a través del paro de emergencia;
  - dos reductores: 24 → 12 V para la banda y 24 → 5 V para los servos.
- **Paro de emergencia:** tiene dos contactos NC. El primero corta por cableado los 24 V de los actuadores y la alimentación del brazo, sin depender del programa. El segundo avisa al Arduino.
- **Arduino Mega** (`arduino/estacion/estacion.ino`):
  - lee S1 a S4 y el paro por los optoacopladores;
  - maneja la torre y la banda con relés, y los tres SG90 por PWM;
  - habla con la laptop por USB serie a 115200 baudios, una orden por línea: `DO 1 1`, `BANDA 1`, `SUJ 1`, `DESV RECH`. El Arduino responde `DI 1 0 1 0 0`.
  - Si la PC no envía nada en 500 ms, o se pulsa el paro, deja todo en **estado seguro**: banda parada, sujetador abierto y torre roja.
- **USB a la laptop:** van cuatro cables: Arduino, la cámara externa (el celular puede ir por Wi-Fi), la webcam de muñeca y el adaptador del bus de servos del brazo.
- **Cables en la celda:**
  - los de sensores y servos bajan a una canaleta de 25 × 25 mm por delante de la banda y entran a la caja;
  - los cables de la barrera S3 y del paro van por el borde delantero de la mesa;
  - el USB de la cámara externa baja por el perfil o por la pata del trípode.
- **Mazo del brazo:** el USB de la webcam (y, con EF-MAR, los 2 hilos del D2F) van en una espiral sujeta a cada eslabón, con un bucle holgado en cada articulación.
- **Sin hacer:** el programa del Arduino **no se compiló ni se probó**, porque no hay compilador ni placa. Falta además el puente en la app que conecte di1–di4 y do1–do4 del RAPID con el Arduino. Hoy esas señales existen solo en el gemelo digital.

## 2. Qué se imprime y qué se hace a mano

**Impreso, sólo lo que no se puede improvisar:**

| Pieza | Archivo | Masa | Por qué impresa |
|---|---|---|---|
| Escuadra de la webcam | `cad/estacion/piezas/Escuadra_webcam_J5.SLDPRT` | 11,5 g en ABS macizo, ≈ 1 h | La silla tiene que calzar en el tubo Ø40 y fijar el ángulo de la cámara. Se imprime de costado, sin soportes; pared mínima 2,2 mm |
| Soporte de la webcam externa | `cad/estacion/piezas/Soporte_C270.SLDPRT` | 14,5 g | Sólo con la opción «segunda webcam en el perfil». Con el celular no hace falta |
| Piezas de EF-MAR v3 | `cad/efectores/ef_mar_v3/` | ≈ 40 g | Sólo si se usa EF-MAR en lugar del soporte Sharpie |

El soporte Sharpie ya existe: es la pieza de Eddy y no se vuelve a imprimir.

**A mano, con palitos de helado (114 × 10 × 2 mm), bajalenguas (150 × 18 × 1,8 mm), silicona caliente y bridas:**

| Elemento | Cómo se arma | Para qué sirve |
|---|---|---|
| Soporte de S1 | Taco de bajalenguas pegado al costado del cuerpo de la banda (lado del robot) y 2 bajalenguas parados; la placa base del módulo Festo se atornilla a ellos con 2 tornillos para madera | Deja el capacitivo vertical con la cara 5 mm sobre la banda, en la entrada del puesto |
| Soporte de S2 | Columna de bajalenguas pegados desde la mesa; el módulo Festo va acostado encima, atornillado | Deja el inductivo a 2 mm de la cabeza del tornillo M5 de la palanca cerrada |
| Bases de los 3 SG90 | Bloques de bajalenguas pegados al cuerpo de la banda; el servo se pega con silicona entre dos palitos | Fijan los servos del tope, el sujetador y el desviador sin piezas impresas |
| Dedo del tope | 2 bajalenguas pegados de canto al brazo del servo (107 mm) y un trozo vertical. El servo va con el cuerpo aguas abajo, 15 mm más afuera que el sujetador | Baja delante del borde de la placa hasta 1 mm de la banda; así el servo queda lejos de la webcam de muñeca |
| Palanca del sujetador | 4 bajalenguas pegados (7,2 mm) y un taco en la punta; el tornillo M5 de acero con tuerca y silicona | Empuja la placa contra la guía; el tornillo es lo que ve S2 |
| Compuerta del desviador | 2 bajalenguas de canto pegados al brazo del servo, **inclinada 15,7° como la rampa**, 1 mm sobre su piso. Gira ±30° | Manda la placa a la caja OK o a la de rechazo. Antes giraba sobre un eje vertical: el piso de la rampa baja y a mitad de ella la placa pasaba por debajo de la compuerta |
| Ménsula del servo del desviador | Poste de 4 bajalenguas pegado al costado de la banda (lado del robot) con la punta cortada a 15,7°, y placa de 55 × 87 mm con ranura en U para el servo, cabeza abajo | Del lado del operador está el motor de la banda; la placa va inclinada para que el eje del servo sea perpendicular al piso de la rampa |
| Rampa de salida | 5 bajalenguas de piso, 2 de baranda y 2 travesaños | Lleva la placa de la banda a las cajas |

![Puesto: dedo del tope, palanca del sujetador y S2 en su módulo Festo](img/estacion_12_puesto.png)

![Salida: rampa y compuerta de bajalenguas, y las dos cajas](img/estacion_13_salida.png)

**Cómo se llegó a la escuadra de la webcam.** Tres intentos, cada uno descartado por una medida:

1. **Cuna con bisagra y base** (`Cuna_webcam_muneca`, `Base_webcam_muneca`): la cámara, la cuna, la bisagra y la base suman 47 mm a lo largo del eje óptico, y la cámara quedaba a 48 mm del soporte, sin dónde fijarla.
2. **Escuadra en la cara plana del tubo:** con la herramienta inclinada 15° ese lado baja, y el borde de la webcam quedaba 0,8 mm bajo la punta. Choque en la simulación.
3. **Silla del lado contrario (la vigente):** ese lado sube, y la webcam queda 12 mm sobre la placa con el soporte de Eddy.

**Por qué S4 va debajo del carro.** Busqué espacio en los otros tres lados:

- **Del lado −x:** la espina de la base deja solo 1 mm de luz.
- **Del lado +x:** la mordaza fija del robot está a 1,1 mm del carro. Lo medí con la malla del URDF.
- **De frente:** el carro recorre 5 mm, y el émbolo del D2F se rompería. Por eso se acciona con una leva lateral.

**Comprobado en SolidWorks** con el ensamble `EF-MAR_v2_con_S4.SLDASM`:

- **En reposo:** no hay choques.
- **Con el carro hundido 5 mm:** el único contacto es el émbolo apretado 0,7 mm, 1,12 mm³ = 0,7 × 1 × 1,6 mm. Es el accionamiento previsto: dispara con ≤ 0,5 mm y queda dentro de su sobrerrecorrido.

![EF-MAR v2 visto de frente: soporte de S4 bajo la espina, D2F y leva bajo el carro](img/estacion_10_ef_mar_s4.png)

**EF-MAR v3, para imprimir con confianza.** Está en `cad/efectores/ef_mar_v3/`, y los detalles van en `cad/efectores/EF-MAR.md`:

- el carro desliza en varillas lisas de 3 mm, no en tornillos;
- las perillas roscan en insertos de latón, no en el plástico;
- el D2F se ajusta con ranuras;
- la pinza del endoscopio, de cuando se usaba endoscopio, queda sin uso; con EF-MAR la webcam va pegada al costado de su base con bridas [Propuesta, sin pieza];
- el acople lleva tornillos de nylon que se cortan antes que el servo si hay un choque.

Las piezas nuevas pasaron el análisis de impresión de SolidWorks (paredes de 1,2 mm o más), y el ensamble no tiene choques en reposo ni con 5 mm de hundimiento.

## 3. Disposición, alcance y cargas

- **Alcance.** Con la banda real de 73 mm, el brazo no llega a los puntos de inspección si apoya directo en la mesa. Encima de 18 mm de MDF y con la banda a 300 mm del eje, sí llega. Lo calculé con la cinemática del URDF para varias posiciones de banda.
- **Postura de espera.** La de antes dejaba la punta del Sharpie en z = −76 mm, **dentro del MDF**. La nueva, [−68,5; −80,3; 22,1; 88,1; 0]°, deja la punta en (190, −120, 160) mm, fuera del campo de la cámara externa.
- **Detección de choques.** La estación revisa en cada cuadro la punta, el cuerpo del Sharpie, las esquinas del soporte o de EF-MAR, el lente y el borde bajo de la webcam contra la mesa, el MDF, la banda y la placa. Si algo entra en una superficie, se detiene con una falla.

**Carga.** La cuenta usa la masa de cada efector, la webcam de muñeca (60 g) y su soporte; con los soportes Sharpie se descuenta la pinza retirada. Peor caso de una placa completa (medición y soldadura, de 1725 a 2066 posturas por efector):

| | Soporte Sharpie (Eddy) | Sharpie corregido | EF-MAR v3 |
|---|---|---|---|
| Carga en la muñeca | 127 g | 128 g | 124 g |
| J2 hombro | 0,69 N·m · 36 % | 0,69 N·m · 36 % | 0,89 N·m · 47 % |
| J3 codo | 0,50 N·m · 26 % | 0,50 N·m · 26 % | 0,77 N·m · 40 % |
| J4 muñeca | 0,14 N·m · 7 % | 0,15 N·m · 8 % | 0,28 N·m · 15 % |
| Prensas, fuerza mínima | 8,2 N | 8,2 N | 11 N |

Los porcentajes son del par de bloqueo (≈ 1,9 N·m). EF-MAR carga más porque conserva la pinza y su punta queda 186 mm delante del origen de la pinza.

**Vuelco.** El centro de masa queda hasta 132 mm delante del borde de la base (EF-MAR). Descontado el peso de la base, que está detrás, el momento neto es ≈ 0,85 N·m. Las prensas necesitan **≥ 11 N entre las dos**, y apretadas a mano dan mucho más.

![Prensas en C sobre la pestaña de la base, el MDF y la mesa](img/estacion_9_prensas.png)

## 4. Ciclo por placa

1. **Entrada.** El dedo del tope baja y la banda arranca. S1, en la entrada, ve pasar la placa; cuando deja de verla, la banda corre 1,37 s hasta el dedo y 0,5 s más para arrimarla.
2. **Sujeción.** El sujetador la lleva contra la guía y la endereza. S2 confirma que cerró.
3. **Cámara externa.** Con el robot en espera, la cámara externa fotografía la placa. La visión busca **pares de manchas de cobre separadas lo que miden los fiduciales, 99,9 mm**, que expliquen los 8 pads. Si hay empate por simetría, gana el giro más cercano a 0°, porque la guía alinea la placa. Así funciona aunque el sensor o el dedo tapen parte de la placa. Con el celular, la búsqueda se hace en la región de interés del puesto. Error medido: ≈ 1 mm con la webcam en el perfil y ≈ 4,3 mm con el celular a 1 m, por el lente, la calibración y el montaje.
4. **Medición con la webcam de muñeca.** Un RAPID de medición lleva la cámara a cada pad. Con la cinemática de la postura mandada se proyecta el rayo del centro del pad visto, y la diferencia corrige la posición. Así se compensan **a la vez el error de la cámara externa y el del brazo**: la corrección aplicada fue de 2,2 a 4,7 mm. Una corrección de más de 8 mm se descarta (la cámara confundió el pad) y se usa la posición de la cámara externa.
5. **Búsqueda de contacto**, como `SearchL` de ABB. Desde 4 mm sobre el pad, el brazo baja a 5 mm/s. Con EF-MAR baja hasta 5 mm por debajo; cuando S4 se dispara, guarda la altura y lo detiene 1 mm más abajo, precarga que queda en el resorte. Con los soportes Sharpie, rígidos, baja hasta 3 mm por debajo y se detiene **al notar la carga del servo**, sin sobrepasar.

   ```
   MoveJ Offs(u3, 12.38, 1.95, 25), v300, z5;   ! entrada siempre desde el mismo lado del giro de J1
   MoveL Offs(u3, 0, 0, 25), v100, z1;
   MoveL Offs(u3, 0, 0, 4), v40, fine;
   TPWrite "BUSCAR 3";                  ! se detiene al detectar el contacto (di4)
   MoveL Offs(u3, 0, 0, -5), v5, fine;
   TPWrite "SOLDAR 3";
   ```
6. **Marcado** (o soldadura). Con el Sharpie, el fieltro deja un **punto de tinta donde apoyó de verdad la punta**. Si el brazo erró 0,5 mm, el punto queda corrido 0,5 mm. En la soldadura simulada, la unión se forma en ese mismo lugar.
7. **Inspección.** La webcam de muñeca fotografía cada punto o unión. Al marcar, se mide el desvío del punto (ver abajo). Al soldar: El recorte se centra en el **pad visto**: se ajusta un círculo del radio del pad al borde exterior del cobre. No se centra donde el brazo cree que está el pad, porque con la cámara en la herramienta el error del brazo mueve igual la punta y la cámara, y una unión corrida aparecería centrada. Si una unión buena tapa todo el anillo, se usa la posición medida antes de soldar.
8. **Retrabajo y salida.** Al soldar, las uniones defectuosas se rehacen una vez. Al marcar, sólo se repite un punto que falta (sin contacto); un punto corrido no se borra y la placa se rechaza. Después el sujetador abre, el dedo sube y la compuerta manda la placa a la caja OK o a la de rechazo. **No hay sensor en la salida** (los cuatro del laboratorio ya están en uso): el controlador corre la banda el tiempo que tarda la placa en pasar el desviador y caer, (320 − 32 + 100) / 60 + 1 = 7,5 s, contando sólo con la banda andando.

### El proceso de marcado (prueba en frío)

Es lo que se hará con el brazo real **antes de poner el cautín**. Mide justo lo que importa para soldar: si la punta cae sobre el pad.

| | Valor | Fuente |
|---|---|---|
| Punta | Sharpie fino: cuerpo gris, nariz cónica oscura de 13 mm (Ø 8,4 → 2,8 mm) y fieltro negro de Ø 1,8 × 3 mm. La malla del marcador del CAD termina plana donde va la punta, así que el cuerpo se deja 16 mm atrás y la punta se dibuja aparte (también en MuJoCo) | Medidas de la punta [Propuesta] |
| Apoyo | 0,4 s por pad, con la misma búsqueda de contacto (carga del servo) | [Propuesta] |
| Punto de tinta | Ø 1,6 a 2 mm sobre el cobre | [Propuesta: medir con el marcador real] |
| Tolerancia | Desvío ≤ 0,5 mm del centro del pad: con pad de Ø 4 mm y agujero de Ø 1,2 mm, la punta del cautín sigue tocando el anillo y el terminal | [Propuesta] |
| Clases | centrado · corrido · sin marca | — |

**Cómo se mide.** La imagen de la webcam de muñeca está desenfocada a 4–5 cm, igual que lo estará la real. Por eso:

1. El **centro del pad** se toma como el centroide de todo lo que no es máscara verde alrededor del pad. Dentro del pad cuentan igual el cobre, el agujero y la tinta, así que la tinta no lo corre.
2. La **tinta** se separa con un umbral a mitad de camino entre el brillo del anillo de cobre (cerca del borde, donde la tinta no llega) y lo más oscuro del centro.
3. El agujero también es oscuro. Por eso sólo cuentan los bordes oscuros que quedan **fuera** de su radio más el desenfoque.
4. Con esos bordes se ajusta un círculo de radio libre (método algebraico de Kåsa).

El desvío es la distancia entre los dos centros.

![La webcam de muñeca mide el punto 3: centrado, a 0,39 mm del centro del pad](img/estacion_25_inspeccion_punto.png)

![La punta negra del Sharpie apoyada en un pad](img/estacion_23_marcado_punta.png)

**Resultados en el navegador** (cámara general, configuración final):

| | Placas | Desvío real de la punta | Error de la medición del desvío | Resultado |
|---|---|---|---|---|
| Sharpie J5 | 3 (dos corridas) | Medio 0,27 mm en la placa medida en detalle (máximo 0,32 mm) | ≤ 0,11 mm en 24 puntos | 2 aprobadas; 1 rechazada por un punto corrido más de 0,5 mm |
| Sharpie J5 corregido | 1 | Medio 0,11 mm, máximo 0,25 mm | ≤ 0,05 mm | Aprobada |
| EF-MAR v3 | 1 | Medio 0,79 mm, máximo 1,04 mm | ≤ 0,33 mm | Rechazada: 8 puntos corridos |

**EF-MAR se corre por diseño.** El carro de resorte va inclinado 30° y el brazo sigue bajando 1 mm después de tocar. El resorte se comprime a lo largo del eje inclinado, y la punta se arrastra de costado ≈ tan 30° · 1 mm ≈ 0,6 mm. Con la webcam en el perfil pasa lo mismo (0,87 mm), así que no es la cámara. Es un dato para el acople siguiente: frenar al tocar o compensar el arrastre.

![Marcador apoyado sobre un pad](img/estacion_2_soldando.png)

![Imagen de la webcam de muñeca durante la inspección](img/estacion_4_camara_efector.png)

### La inteligencia artificial

La estación usa cuatro modelos aprendidos, cada uno donde aporta algo que una regla fija no da:

| Modelo | Tipo | Qué decide | Datos |
|---|---|---|---|
| Red convolucional de puntos de tinta | Deep learning (CNN) | Si el punto quedó centrado, corrido o falta | 3600 imágenes del banco virtual; se entrena fuera de la app (`ia/`) |
| Error del brazo | Machine learning (proceso gaussiano) | Qué corrección necesita cada pad y si hace falta medirlo | Las mediciones de la webcam de muñeca, placa tras placa, en la app |
| Inspección de uniones | Red neuronal densa | Buena, insuficiente, exceso o desplazada (proceso Soldadura) | 360 imágenes del banco, en la app |
| Contacto anómalo | Detector estadístico | Placa alabeada o unión fuera de lo normal | Las alturas de contacto, en la app |

#### Deep learning: la red convolucional que inspecciona los puntos

**Por qué.** El método clásico (§ 4, «Cómo se mide») mide bien el desvío, pero decide si hay tinta con un umbral de brillo. Con la luz de EF-MAR, más clara, o con sombras, a veces confunde el agujero con un punto o un punto con el agujero. Una red convolucional aprende de miles de ejemplos qué es tinta y qué no, sin que nadie le dé el umbral.

**Los datos.** `ia/generar_datos.mjs` usa el banco virtual de la app: la **misma webcam de muñeca** de cada efector, con su lente, su desenfoque de cerca, su ruido y el error de pose del brazo. Fotografía un pad con un punto de tinta en un lugar al azar (desvío de 0 a 1,1 mm, Ø 1,6–2 mm) o sin tinta (15 %), y guarda el recorte de 96 × 96 px con su etiqueta: dónde quedó el centro del punto respecto del centro del pad, en la imagen. Son 4500 imágenes, 1500 por efector: 1687 centradas, 2113 corridas y 700 sin marca.

**La red** (`ia/cnn.py`) está escrita en NumPy, sin PyTorch ni GPU, como pide el proyecto (laptops sin GPU). Recibe el recorte reducido a 48 × 48 × 3 y tiene ≈ 43 000 parámetros:

```
conv 3×3, 8 filtros · ReLU · máx 2×2      48×48 → 24×24
conv 3×3, 16 filtros · ReLU · máx 2×2     24×24 → 12×12
conv 3×3, 32 filtros · ReLU · máx 2×2     12×12 → 6×6
densa 1152 → 32 · ReLU
densa 32 → 3: [¿hay tinta? (logit), du, dv]   du, dv: centro del punto respecto del pad, en px
```

No recibe dónde está el pad: lo encuentra sola en la imagen desenfocada. La pérdida suma la entropía cruzada de «hay tinta» y el error cuadrático del desvío, éste sólo cuando hay tinta. Se entrena con Adam, tasa con coseno, 24 épocas, lotes de 64 y aumentos que giran la imagen 90° y la espejan **moviendo la etiqueta igual**. Las derivadas se comprobaron con diferencias finitas. Con 2 hilos de CPU tarda 4 minutos.

![Curvas de entrenamiento de la red convolucional](img/estacion_27_cnn_curvas.png)

**Resultado, en 900 imágenes que la red no vio al entrenar** (`node ia/comparar_clasico.mjs` corre los dos métodos sobre las mismas):

| Método | Exactitud (centrado / corrido / sin marca) | Detecta si hay tinta | Error al medir el desvío: medio · 95 % | Tiempo por imagen |
|---|---|---|---|---|
| Clásico (vision.js · medirPunto) | 88,2 % | 92,9 % | 0,074 · 0,161 mm | 1,6 ms |
| **Red convolucional** | **96,3 %** | **100 %** | 0,071 · 0,186 mm | 3,1 ms |

![Red convolucional frente al método clásico en las mismas 900 imágenes](img/estacion_28_cnn_vs_clasico.png)

Las dos miden el desvío igual de bien. La diferencia está en ver la tinta: el método clásico falla en 7 de cada 100 pads, y la red en ninguno. Los 33 errores que le quedan a la red son puntos a pocas centésimas de la tolerancia de 0,5 mm, donde un error de medición de 0,07 mm basta para cambiar la clase. Por efector, la red acierta el 97,6 % con el Sharpie J5, el 99,0 % con el corregido y el 92,6 % con EF-MAR, cuya imagen es la más difícil (más luz, más lejos).

**En la app** (`app/web/js/estacion/cnn.js`), la red corre en JavaScript puro con los pesos de `app/web/modelos/estacion/cnn_puntos.json` (495 KB). Una prueba comprueba que da lo mismo que NumPy con una imagen guardada en el modelo. Cada punto se inspecciona con los dos métodos: **decide la red** (`TAREA.inspector = 'cnn'`), el clásico queda en el registro, y el panel muestra cuánto acierta cada uno. En la imagen de la webcam de muñeca, el centro que da la red se marca con un rombo naranja.

**Lo que falta para el brazo real:** la red aprendió de imágenes simuladas. Con la webcam real hay que fotografiar 100–200 pads marcados, medir sus desvíos con una lupa o un microscopio USB, y **ajustar la red con esas fotos** (*fine-tuning*: se parte de estos pesos y se entrena unas pocas épocas más). Recién ahí se sabe su exactitud real.

#### Machine learning: el error del brazo aprendido

**Por qué.** Antes de marcar, la webcam de muñeca mide los 8 pads y corrige su posición: tarda ≈ 14 s por placa. Pero la corrección se repite. El error de los servos (descalibración, juego) depende de la postura, y la cámara externa está fija, así que la corrección de un pad se parece mucho a la que tuvo ese pad en las placas anteriores.

**El modelo** (`app/web/js/estacion/error_brazo.js`) es una **regresión de proceso gaussiano** (Rasmussen y Williams, 2006). Aprende la corrección (dx, dy) en función del punto de la mesa (x, y), con un núcleo exponencial cuadrático de escala 25 mm, una desviación a priori de 3 mm y 0,15 mm de ruido de medición. A diferencia de otros modelos, **dice cuánto se equivoca**: da la corrección y su incertidumbre σ.

**Cómo lo usa la estación:**

1. Las 2 primeras placas se miden completas (16 observaciones).
2. Desde la tercera, el modelo predice la corrección de cada pad y la aplica.
3. Sólo se miden con la cámara los pads con σ > 0,25 mm, y siempre 2 de verificación, en extremos opuestos de la placa.
4. Si una verificación se aparta más de 0,35 mm de lo predicho (se golpeó el brazo, se movió la cámara, se cambió un servo), **se olvida lo aprendido** y se miden todos. Al cambiar de efector o de cámara se pasa a la memoria de esa combinación (ver «La memoria» más abajo).

**Resultado** (navegador, Sharpie J5, cámara general, 4 placas):

| Placa | Pads medidos | Tiempo de medición | Ciclo | Error real de la punta (máx.) |
|---|---|---|---|---|
| 1 | 8 (aprende) | 14,4 s | 88,2 s | 0,44 mm |
| 2 | 8 (aprende) | 14,4 s | 85,6 s | 0,40 mm |
| 3 | 2 de 8 (σ ≤ 0,11 mm; residuo 0,09 mm) | 6,1 s | 75,5 s | 0,33 mm |
| 4 | 2 de 8 (residuo 0,15 mm) | 5,9 s | 75,2 s | 0,39 mm |

**Cada placa tarda 12 s menos (−14 %)** y la punta cae igual de bien. Tres pruebas unitarias comprueban que el modelo predice con menos de 0,2 mm de error tras 3 placas, que fuera de lo visto vuelve a su incertidumbre a priori y que olvidar lo deja en cero.

#### Las otras dos

- **Red neuronal:** 7 entradas, 12 neuronas ReLU y 4 salidas, entrenada en la app con 360 imágenes de un banco virtual. El banco usa la **misma webcam de muñeca** del efector elegido: lente, ruido, desenfoque y un error de ±1,5 mm en la pose y de ±0,2 mm al centrar el pad. Exactitud del 100 % en 90 imágenes que no vio al entrenar.
- **Detector de anomalías de contacto:** S4 es un interruptor, así que lo que mide es la **altura mandada en el instante del disparo**, que incluye el error vertical del brazo. Un detector en dos niveles aprende esa altura: la mediana de la placa (para placas alabeadas) y lo que cada unión se aparta de ella. La desviación nunca baja de la resolución dividida por √12, para que un paso de cuantización no dé falsas alarmas.

#### La memoria: aprender en el camino

Lo que la estación aprende **no se pierde al recargar la página ni al cerrar la app**. El servidor (`app/estudio/aprendizaje.py`, rutas `/api/aprendizaje/…`) lo guarda en disco, en la copia del proyecto desde la que corre `soarm-app`:

| Qué | Dónde | Cuándo se guarda | Cuándo se usa |
|---|---|---|---|
| Error del brazo (proceso gaussiano), detectores de anomalías y red de soldaduras | `ia/memoria/estacion__<efector>__<cámara>.json` | Al terminar cada placa y al entrenar la red | Al pulsar «Iniciar automático»: se retoma desde ahí |
| Fotos de los puntos de tinta inspeccionados (96 × 96 px, hasta 5000) | `ia/datos/campo.bin` y `campo.json` | En cada inspección | `npm run ia -- --desde 2` las suma a las del banco virtual |

Hay una memoria por efector y cámara externa: al cambiar de efector la estación empieza con lo que aprendió con ese efector, no con el otro. Si la verificación del error del brazo falla, el modelo se olvida también en la memoria.

**Las etiquetas de las fotos de operación** se ponen como se haría con el brazo real, donde nadie sabe la verdad: si el método clásico y la red convolucional coinciden (≤ 0,15 mm, o los dos dicen «sin marca»), la foto entra al entrenamiento con la posición del clásico; si no, queda como **dudosa** y no se usa. En la simulación se guarda aparte la clase verdadera, sólo para medir qué tan buenas son esas etiquetas. Las métricas que compara `ia/comparar_clasico.mjs` usan sólo las imágenes del banco, que tienen la etiqueta verdadera.

![Panel de IA](img/estacion_5_ia.png)

## 5. Resultados

Todas las corridas son a 100 % de velocidad, en Edge, sin errores de JavaScript y sin choques.

**Versión anterior, con EF-MAR y el endoscopio** (muestra cuánto aporta la medición en la herramienta):

| Corrida | Error real de la punta al apoyar | IA en la línea | Resultado |
|---|---|---|---|
| **Sin corrección** del endoscopio, 1 placa | Medio 3,7 mm, máximo 4,6 mm. El pad mide 4 mm | Marcó 6 de las 8 uniones corridas | Placa **rechazada**, como debía |
| **Con corrección**, 3 placas | Medio de 0,39 a 0,60 mm, máximo 0,91 mm | 25 de 25 aciertos | 2 aprobadas; 1 rechazada por una unión insuficiente que el retrabajo no arregló |
| **Con corrección**, 2 placas | Medio 0,49 mm, máximo 0,73 mm | 17 de 17 aciertos | 1 aprobada y 1 rechazada |

**Soldadura simulada, con la webcam de muñeca y la cámara anterior (celular en trípode de mesa, 640 × 480)** (16 de noviembre de 2026; los resultados del marcado con la cámara general están en § 4):

| Efector | Placas | Error real de la punta al apoyar | Resultado |
|---|---|---|---|
| **Soporte Sharpie de Eddy** (separadores de 3 mm, J5 a +20°) | 3 | Medio 0,23 a 0,32 mm, máximo 0,58 mm | **3 de 3 aprobadas**; en dos se retrabajó una unión (un exceso y una desplazada, defectos simulados) y quedó bien. Localización con el celular: 1,75 a 1,95 mm |
| Soporte Sharpie de Eddy, con dibujo por software (como en WSL) | 1 | Medio 0,23 mm, máximo 0,33 mm | Aprobada |
| Soporte Sharpie corregido | 1 | Medio 0,21 mm, máximo 0,39 mm | Aprobada |
| EF-MAR v3 | 1 | Medio 0,74 mm, máximo 0,94 mm | Aprobada |

**Dos errores de la simulación que aparecieron y se corrigieron:**

1. **El resultado dependía de la velocidad del equipo.** Con dibujo por software (WSL) hay pocos cuadros por segundo: la búsqueda de contacto se revisaba una vez por cuadro y la punta rígida pasaba de largo (choque de 0,6 mm), y el modelo de juego de los servos se saltaba el camino y dejaba el juego de J1 del lado equivocado (error de 1,3 mm de media). Ahora el controlador revisa el contacto cada 5 ms y alimenta a los servos cada 10 ms de tiempo simulado, y los plazos del proceso corren en tiempo simulado. En WSL la punta erra lo mismo que en Windows.
2. **El retrabajo caía 2,1 mm corrido.** Llegaba al pad desde la postura de espera, con el juego de J1 del otro lado que al medir. Se resolvió como en la industria: **cada punto se aborda desde el mismo lado**, 12 mm antes en el sentido de giro de la base, al medir, al soldar, al inspeccionar y al retrabajar. Con eso el retrabajo apoya donde la primera pasada.

El ciclo dura de **86 a 102 s por placa** en un equipo con GPU.

![Producción](img/estacion_6_produccion.png)

![Sensores y actuadores](img/estacion_7_senales.png)

## 6. Cómo usarla

1. Abra la pestaña **Estación**. El brazo se coloca en espera.
2. Elija el **Proceso**: *Marcado con Sharpie* (por defecto, no necesita entrenar) o *Soldadura con cautín*. Para la soldadura pulse **Entrenar la IA**; tarda unos 8 s en un equipo con GPU.
3. Pulse **Iniciar automático**. **Ver el puesto de cerca** acerca la vista 3D a la punta y los puntos de tinta. **Terminar ciclo** se detiene al acabar la placa actual.
4. Use **Cortar la barrera S3** para simular que entra el operador.
5. **Paro de emergencia** detiene todo; **Rearmar** retira las placas.

## 7. Qué está comprobado y qué no

| Comprobado | Sin comprobar |
|---|---|
| `npm run calidad`: lint, código muerto, duplicados y 73 pruebas de JavaScript en verde, y 33 de Python con `pytest` (las últimas: el acople ACR-J5 marca los 8 pads con J5 dentro de su rango libre; la memoria guarda y recupera lo aprendido sin cambiar lo que predice; las fotos de operación sólo se etiquetan si el clásico y la red coinciden; el disco guarda las fotos alineadas con sus etiquetas. Antes: el punto de tinta se mide desenfocado con menos de 0,1 mm de error; un pad sin tinta no se confunde con un punto; la CNN en JavaScript reproduce a NumPy y cumple sus métricas; el proceso gaussiano aprende, sabe cuándo no sabe y olvida), con las de los tres efectores, la holgura de la webcam con la placa y la del efector con S1, el tope y el sujetador. Incluye las nuevas: lente, servos con juego e histéresis, carga, búsqueda de contacto, medición, localización con la placa tapada y centro del pad con la soldadura corrida | Nada de esto se armó ni se probó con hardware: ni la banda, ni los sensores, ni las cámaras, ni la escuadra, ni las piezas de palitos. La fuerza de las bridas y el rozamiento de la silla son [Propuesta] |
| Navegador (Edge): 3 placas de marcado con el Sharpie J5, 1 con el corregido y 1 con EF-MAR, con la cámara general; todas llegan a su caja, sin choques ni errores de JavaScript. `e2e/estacion.spec.js` en WSL con Chromium (dibujo por software): marca e inspecciona la primera placa con la cámara general, sin choques ni errores, y entrena la IA de soldadura: pasa en 3,7 min (20 de noviembre de 2026) | Las medidas marcadas [por verificar]: altura de la banda; medidas del módulo Festo y largo de los sensores (estimados de fotos); variantes exactas de S1 y S2; que la banda sola no active el capacitivo; que tengan el receptor SOEG-E-Q30-PS-K-2L y su alcance; el diámetro del punto del Sharpie y la tolerancia de 0,5 mm; la altura del trípode de piso (1,5–1,8 m) y el precio de DroidCam Pro; campo y foco de la webcam de muñeca, H del marcador fino, posición de los agujeros del brazo del SG90 |
| SolidWorks: EF-MAR con S4 sin choques en reposo y con 5 mm de hundimiento | Los valores [propuesta]: descalibración, distorsión de los lentes, error de montaje de las cámaras externas, holgura del soporte asentado en separadores (0,2 mm), umbral de carga del servo |
| Cinemática: alcance, cargas y vuelco calculados con las masas del URDF | La repetibilidad real del SO-ARM100: las fuentes dan de ±1 a ±4 mm sin una medida oficial. Conviene medirla en el brazo |

## 8. La estación en SolidWorks, con planos para armarla

Todo lo que se fabrica y todo lo que se compra está en un ensamble, en la **misma posición que en la simulación**. Las medidas salen de un solo lugar: `cad/estacion/codigo/piezas_estacion.mjs` lee `disposicion.js` y repite las fórmulas de `mundo.js`. Así, el CAD y el gemelo no pueden quedar distintos sin que se note.

| Archivo | Qué es |
|---|---|
| `cad/estacion/sw_estacion/Estacion_marcado_completa.SLDASM` (y `.step`) | Ensamble de la estación: mesa, MDF, banda, guía, placa, módulos Festo de S1 y S2, barrera S3, servos, soportes de bajalenguas, rampa, desviador, cajas, caja de control, paro, laptop, torre, celular en su trípode y el **robot oficial** de TheRobotStudio (sólidos reales, de `cad/efectores/sw_montaje/robot_sharpie.SLDPRT`) con el soporte y el Sharpie de Eddy |
| `cad/estacion/sw_estacion/F01…F15_*.SLDPRT` | Las 15 piezas que se fabrican (bajalenguas, MDF, cartón), con su árbol de operaciones |
| `cad/estacion/sw_estacion/C01…C16_*.SLDPRT` | Lo comprado, simplificado a su envolvente con medidas reales |
| `cad/estacion/planos/F*.pdf` | Un plano acotado por pieza fabricada: frente, planta, perfil e isométrica, en A4 |
| `cad/estacion/planos/00_Plano_general_estacion.pdf` | Plano general de replanteo: planta y alzado acotados, **tabla con la ubicación de cada pieza** (centro, altura de apoyo y distancia a los bordes de la mesa) y lista de corte de bajalenguas |
| `cad/estacion/codigo/piezas_estacion.json` | La lista de piezas con medidas y posiciones (la usan el ensamble y el plano general) |

![La estación en SolidWorks](img/estacion_26_solidworks.png)

![Plano general: planta acotada desde el eje J1](img/estacion_21_planta.png)

![Plano general: alzado con las alturas](img/estacion_22_alzado.png)

**Comprobado en SolidWorks:** la detección de interferencias de todo el ensamble no da choques, salvo 0,18 mm³ entre el servo del desviador y su ranura, que mide exactamente lo que el servo: al cortarla, se le da **0,4 mm de holgura**. Para medir y para los planos, las cajas de los servos y de lo comprado son envolventes, sin los detalles internos.

**Choques que encontró el CAD y se corrigieron también en la simulación:**

- El bloque del soporte del tope chocaba 4 mm con el servo del sujetador: ahora mide 20 mm y empieza 14 mm después del eje del tope.
- La palanca del sujetador se metía en su servo: el servo baja 2 mm, y los rieles con él.
- Las placas del tope y del sujetador quedaban 3,6 mm dentro del cuerpo de la banda: ahora se pegan por fuera, a su costado. La del sujetador es más baja (z 39 a 51) para no tocar la del tope.
- La guía fija rozaba la cinta: ahora queda 0,5 mm sobre ella.
- El servo del desviador estaba en el mismo lugar que la compuerta, y la compuerta giraba sobre un eje vertical sobre un piso inclinado: ahora todo va inclinado como la rampa (ver § 2).

## 9. La estación en MuJoCo: lo mismo, con física

El gemelo de la app es **cinemático**. Sus servos se equivocan (juego, descalibración, resolución), pero son rígidos, y el contacto con la placa es una regla. Una pregunta queda sin responder: con servos de verdad, que ceden bajo carga, ¿el peso del brazo y de la herramienta corre la punta? ¿La «carga del servo» detecta el contacto del Sharpie?

`mujoco/estacion.py` arma la estación en **MuJoCo 4** (física de cuerpos rígidos con contacto blando, de Google DeepMind):

- **El mismo brazo:** se lee el URDF de la app, el que usan Gazebo y MoveIt. Al empezar se comprueba que la pinza fija y la punta caen donde dice la app: la diferencia es **0,0000 mm**.
- **La misma herramienta:** el soporte Sharpie en J5 sin la pinza, con las masas y los centros de `disposicion.js` (soporte, marcador, separadores, webcam y escuadra).
- **Las mismas posturas:** `mujoco/posturas.mjs` se las pide a la app (cinemática inversa de `cinematica.js` y corrección de herramienta de `herramienta.js`). Son la postura de inspección y la bajada de 4 mm arriba a 3 mm abajo, cada 0,25 mm, para los 8 pads.
- **Servos STS3215:** actuadores de posición con el par limitado a 1,9 N·m (el de bloqueo) y una ganancia kp que **no está medida** [Propuesta]. Por eso se prueban cuatro: 30, 60, 120 y 250 N·m/rad.
- **Fieltro:** una esfera de Ø 1,2 mm en la punta, con 5 N/mm de rigidez (el mismo valor supuesto en la app).
- **Búsqueda de contacto como la de la app:** baja a 5 mm/s y se detiene cuando la carga de un servo (hombro, codo o muñeca) se aparta más de **0,02 N·m** de la que tenía en la misma bajada **hecha en el aire**. Esa bajada en el aire es necesaria: el peso del brazo cambia la carga con la postura, y sin restarlo se «detecta» contacto sin tocar nada (pasó con kp = 120 en el primer intento).

![La estación en MuJoCo: el brazo de la app con el soporte Sharpie, marcando un pad](img/estacion_29_mujoco.png)

**Resultados** (8 pads por rigidez):

| Rigidez del servo kp | Hundimiento de la punta por el peso | Corrimiento lateral en la inspección | Error lateral tras corregir con la webcam de muñeca: medio · máx | Fuerza al detectar · marcando | Arrastre al marcar |
|---|---|---|---|---|---|
| 30 N·m/rad | ≥ 4 mm (apoya antes de buscar) | 3,7 mm | 1,68 · 2,03 mm | 1,77 · 1,71 N | 0,21 mm |
| 60 N·m/rad | 3,7 mm | 1,8 mm | **0,05 · 0,11 mm** | 0,69 · 0,49 N | 0,16 mm |
| 120 N·m/rad | 2,0 mm | 0,9 mm | **0,04 · 0,07 mm** | 0,68 · 0,40 N | 0,10 mm |
| 250 N·m/rad | 1,0 mm | 0,4 mm | **0,08 · 0,13 mm** | 0,79 · 0,73 N | 0,10 mm |

![Fuerza del fieltro, carga de los servos al tocar y efecto de la rigidez](img/estacion_30_mujoco_contacto.png)

**Qué dice esto:**

1. **El peso sí corre la punta**, de 1 a 4 mm según la rigidez de los servos. El gemelo de la app no lo tiene.
2. **La webcam de muñeca lo corrige.** El corrimiento en la postura de inspección (25 mm más arriba) es casi el mismo que en la de marcado. Con kp ≥ 60 lo que queda es ≤ 0,13 mm, muy dentro de la tolerancia de 0,5 mm. Es la razón de fondo para medir con la cámara **en la herramienta**.
3. **Con servos blandos (kp ≈ 30) falla la búsqueda.** La punta cae más de 4 mm por el peso y apoya en la placa antes de empezar a buscar. Hay que empezar la búsqueda más arriba: hundimiento esperado + 2 mm.
4. **La carga del servo detecta el contacto** con 0,7 N, lo que con 5 N/mm comprime el fieltro 0,14 mm. La app supone 0,3 mm: es conservadora.
5. **Al marcar, la punta se arrastra 0,1–0,2 mm.** Es otra fuente de error pequeña, que se suma al desvío del punto.

**Lo que hay que medir en el brazo real para cerrar esto: la rigidez de los servos.**

1. Pon el brazo con el antebrazo horizontal y la punta del Sharpie sobre un comparador o una regla de acero.
2. Cuelga un peso de 100 g en la punta y mide cuánto baja.
3. Así se obtiene la rigidez equivalente kp. Con ese número, `python mujoco/estacion.py --kp <medido>` da el hundimiento y la altura a la que conviene empezar la búsqueda.

El STS3215 también informa su posición: la diferencia entre la mandada y la leída con y sin el peso da lo mismo, servo por servo.

**Seguridad.** Los sensores de proceso no son dispositivos de seguridad. La barrera S3 de un haz tampoco lo es. Para proteger de verdad hace falta una cortina de luz de tipo 2 o 4 (IEC 61496) y conectarse a un relé de seguridad, no solo al Arduino. El paro de emergencia corta los actuadores y el brazo por cableado, sin depender del programa.

La soldadura sigue siendo un modelo: EF-MAR lleva un marcador, y los defectos son simulados [Propuesta].

**Fuentes de las medidas:**

- [STS3215](https://www.dfrobot.com/product-2962.html)
- [SG90](https://www.wiltronics.com.au/wp-content/uploads/datasheets/HA9740%20Data%20Sheet.pdf)
- [Omron D2F](https://www.tme.eu/html/EN/microswitch-snap-action-d2f-omron-electronic-components/ramka_12628_EN_pelny.html)
- [Logitech C270](https://www.Intermedia.net/assets/pdf/web_camera_datasheet_final.pdf)
- [Bernstein capacitivos M12 y M18 (catálogo Altech)](https://altechcorp.com/bernstein/sensors-bernstein/pdfs/60-2021%20Altech-Bernstein%20Sensors%20-%20Capacitive%20M12&M18.pdf)
- [Festo SOEG-S-Q30-K-L, hoja de datos 165352](https://ftp.festo.com/public/PNEUMATIC/SOFTWARE_SERVICE/DataSheet/EN_US/165352.pdf)
- [Festo SOEG-E-Q30-PS-K-2L, hoja de datos 165322](https://ftp.festo.com/public/PNEUMATIC/SOFTWARE_SERVICE/DataSheet/EN_GB/165322.pdf)
- [Omron D2F-01](https://uk.rs-online.com/web/p/micro-switches/6160136)
- [MEAN WELL LRS-75-24](https://www.bravoelectro.com/lrs-75-24.html)
- [Banda VXB](https://vxb.com/products/desktop-belt-conveyor-with-stepless-speed-control)
- [DroidCam](https://droidcam.app/)
- [SO-ARM100, soportes opcionales de cámara](https://github.com/TheRobotStudio/SO-ARM100)
