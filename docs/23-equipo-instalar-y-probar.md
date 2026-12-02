# 23. Guía del equipo: tener todo el SO-ARM100 en tu computadora

Esta guía es para que cualquier integrante del equipo tenga **todo el proyecto** en su computadora, paso a paso:
el brazo SO-ARM100 con su teleoperación por visión, la plataforma **SO-ARM100 Estudio** y la **estación de marcado
y soldadura con inteligencia artificial**. También explica cómo correr las pruebas, entrenar la IA y adaptar las
medidas a tu propio equipo.

## Qué es cada cosa

| Parte | Qué es |
|---|---|
| **Brazo SO-ARM100** | Brazo robótico de 5 grados de libertad más pinza, con 6 servos Feetech STS3215 en un bus serie. Es el que armamos |
| **Teleoperación por visión** | Una cámara mide tu brazo y tu mano con MediaPipe y el robot copia los ángulos, en el brazo real, en el simulador Gazebo o en los dos. Usa ROS 2 Humble ([docs/07](07-como-funciona.md)) |
| **SO-ARM100 Estudio** (la plataforma) | La aplicación con botones y el brazo en 3D: sesión de teleoperación, mover, programar con `MoveJ` y `MoveL`, 18 lecciones, ensayos y la estación ([docs/18](18-aplicacion-estudio.md)) |
| **Estación con IA** | Una celda automática en el gemelo digital: banda, sensores, cámaras y el brazo marcando placas. Una red convolucional revisa cada punto y un modelo de machine learning aprende el error del brazo ([docs/22](22-estacion-soldadura.md)) |

## Qué ruta elegir

Hay dos formas de instalarlo:

- **Ruta rápida** (unos 15 minutos, Windows, Mac o Linux): la plataforma, el robot virtual y la estación con IA.
  **No necesita el brazo, ni ROS, ni Ubuntu**: solo Python.
- **Ruta completa** (1 a 2 horas, Ubuntu 22.04; en Windows, con WSL2): todo lo anterior más la teleoperación con
  la cámara, Gazebo, MoveIt y el brazo real.

| Qué funciona | Ruta rápida | Ruta completa |
|---|:---:|:---:|
| Aprender: las 18 lecciones | Sí | Sí |
| Programar y Mover con el robot virtual en 3D | Sí | Sí |
| Estación de marcado y soldadura con IA | Sí | Sí |
| Pruebas automáticas y entrenar la IA (con Node.js, ver § 7) | Sí | Sí |
| Teleoperación con la cámara (Sesión) | No | Sí |
| Simulador Gazebo y MoveIt | No | Sí |
| Brazo real y Ensayos | No | Sí |

## 1. Ruta rápida: la plataforma en cualquier computadora

**Paso 1. Instala Python 3** (una sola vez). Descárgalo de [python.org/downloads](https://www.python.org/downloads/).
En Windows, en la primera pantalla del instalador, **marca «Add python.exe to PATH»** antes de pulsar *Install*. Si ya
tienes Python 3.10 o más nuevo, sáltate este paso.

**Paso 2. Descarga el proyecto.** La opción fácil, sin Git: abre
[github.com/edangelux/so-arm100-teleop](https://github.com/edangelux/so-arm100-teleop), pulsa el botón verde **Code**
y después **Download ZIP**. Descomprime el ZIP, por ejemplo en Documentos; la carpeta se llama `so-arm100-teleop-main`.
Si tienes Git, también puedes clonarlo:

```bash
git clone https://github.com/edangelux/so-arm100-teleop.git
```

**Paso 3. Abre una terminal en la carpeta del proyecto.** En Windows: entra a la carpeta en el explorador de archivos,
haz clic en la barra de direcciones, escribe `cmd` y pulsa Enter. En Mac o Linux: abre la Terminal y entra con `cd`.

**Paso 4. Arranca la aplicación.** En Windows:

```bash
python app/servidor.py --sin-ros
```

En Mac o Linux:

```bash
python3 app/servidor.py --sin-ros
```

Deja esa ventana abierta mientras usas la aplicación. Si en Windows dice que `python` no se reconoce, usa `py` en lugar
de `python`.

**Paso 5. Abre la aplicación en el navegador:** **http://127.0.0.1:8642** (Chrome, Edge o Firefox). Para ir directo a
la estación: **http://127.0.0.1:8642/#estacion**.

**Paso 6. Para cerrar,** pulsa `Ctrl + C` en la terminal. La próxima vez solo repites los pasos 3, 4 y 5.

Las secciones **Sesión** y **Ensayos** avisan que falta ROS: es normal en esta ruta. Todo lo demás funciona con el
robot virtual.

## 2. Ruta completa: teleoperación, Gazebo y el brazo real

La teleoperación y el brazo real necesitan ROS 2 Humble, que solo funciona en **Ubuntu 22.04**. En Windows se usa
WSL2, que es Ubuntu dentro de Windows. Hay dos ventanas distintas y no se mezclan:

| Ventana | Cómo se abre | Se reconoce porque… |
|---|---|---|
| **PowerShell** (solo Windows) | Menú Inicio → escribir `PowerShell` → *Ejecutar como administrador* | La línea empieza con `PS C:\…>` |
| **Terminal de Ubuntu** | En Windows: menú Inicio → **Ubuntu 22.04**. En Ubuntu: `Ctrl + Alt + T` | La línea termina en `~$` |

Todo lo que empieza con `git`, `bash`, `sudo` o `soarm-` va en la **terminal de Ubuntu**.

**Paso 1. Ten Ubuntu 22.04.** En Windows 10 u 11, en **PowerShell como administrador**:

```powershell
wsl --install -d Ubuntu-22.04
```

Reinicia la computadora. Al volver, abre **Ubuntu 22.04** desde el menú Inicio y crea un usuario y una contraseña (la
contraseña no se ve mientras la escribes; es normal). Si usas Ubuntu 22.04 instalado de forma nativa o en una máquina
virtual, sáltate este paso ([docs/01](01-instalacion-maquina-virtual.md), [docs/02](02-instalacion-nativa-iso.md)).

**Paso 2. Descarga el proyecto e instálalo** (una sola vez), en la **terminal de Ubuntu**:

```bash
sudo apt update && sudo apt install -y git curl
git clone https://github.com/edangelux/so-arm100-teleop.git ~/so-arm100-teleop
cd ~/so-arm100-teleop
bash scripts/soarm.sh instalar
```

Pide tu contraseña de Ubuntu y tarda un buen rato: instala ROS 2 Humble, Gazebo, MoveIt, MediaPipe y el workspace
del brazo. Termina con el mensaje **«Instalación completa»**. Si se corta, por ejemplo por la red, vuelve a ejecutar
la última línea: continúa sin romper nada.

**Paso 3. Activa los atajos** (solo esta vez):

```bash
source ~/.bashrc
```

Para comprobarlo, `soarm-ayuda` muestra todas las órdenes.

**Paso 4. Abre la aplicación** (cada vez):

```bash
soarm-app
```

Responde `SO-ARM100 Estudio en http://127.0.0.1:8642` y abre la aplicación en una ventana. Si no se abre sola, entra a
**http://127.0.0.1:8642** en el navegador.

**Paso 5. Para apagar el servidor:**

```bash
soarm-app --parar
```

**Para actualizar a la última versión del repositorio:**

```bash
cd ~/so-arm100-teleop
git pull
bash scripts/instalar_atajos.sh
source ~/.bashrc
soarm-app --parar && soarm-app
```

`soarm-app` corre desde la copia del proyecto en la que se instaló (`~/so-arm100-teleop`). Si cambias código en otra
carpeta, por ejemplo en la de Windows, esos cambios no se ven en la aplicación hasta que los lleves a esa copia.

## 3. Conectar la cámara y el brazo (ruta completa)

**La cámara en WSL2.** Ubuntu dentro de Windows no ve las cámaras de Windows directamente. En la aplicación, en
**Sesión**, elige **Cámara de Windows** → **Buscar cámaras** → **Permitir** en el navegador y toca tu cámara. La
ventana de la aplicación debe quedar abierta; puede estar minimizada.

**El brazo real por USB en WSL2.** Instala una vez, en PowerShell como administrador, el programa que pasa el USB de
Windows a Ubuntu:

```powershell
winget install --interactive --exact dorssel.usbipd-win
```

Cada vez que conectes la placa de los servos, en PowerShell como administrador, busca su número de bus (BUSID) y pásala
a Ubuntu:

```powershell
usbipd list
usbipd bind   --busid <BUSID de la placa>
usbipd attach --wsl --busid <BUSID de la placa>
```

En la terminal de Ubuntu, comprueba que aparece:

```bash
ls -l /dev/ttyUSB* /dev/ttyACM*
```

El detalle está en [docs/11](11-instalacion-wsl2.md).

> **Antes de mover el brazo real** lee [docs/20 — Protecciones del brazo](20-protecciones-del-brazo.md) y el bloqueo 6
> de [docs/09](09-robot-fisico.md). La primera vez, sostén el brazo y no le pongas carga en la pinza. No cambies las
> velocidades de `scripts/soarm.sh` ni `scripts/poses_seguras.json`: un cambio así ya dañó un servo.

## 4. Usar la plataforma

| Para… | En la aplicación |
|---|---|
| Teleoperar con la cámara | **Sesión** → elegir modo (Gazebo, brazo o ambos) y cámara → **Iniciar** |
| Mover el brazo con deslizadores o arrastrando la pinza | **Mover** |
| Programar con `MoveJ`, `MoveL` y tomar cubos | **Programar** → *Ejemplos…* → **Ejecutar** |
| Aprender robótica | **Aprender** → elegir una lección |
| Medir el brazo real | **Ensayos** |
| Revisar que todo esté bien instalado | **Revisar** |
| Ver la estación automática con IA | **Estación** |

## 5. La estación con IA

Funciona igual en las dos rutas: es el gemelo digital y no necesita el brazo.

1. Abre la pestaña **Estación**.
2. Elige el **proceso**: *Marcado* (prueba en frío con un Sharpie) o *Soldadura* (simulada, con su red de inspección).
   Elige el **efector**: el soporte Sharpie en J5 (tal cual o corregido), EF-MAR o el acople ACR-J5 [propuesta].
   Y la **cámara externa**: el celular en trípode, que ve todo el proceso, o la webcam cenital.
3. Pulsa **«Iniciar automático»**. La banda trae la placa, la cámara la ubica, la webcam de muñeca mide cada pad, el
   brazo marca los 8 puntos y la red convolucional revisa cada uno. **Deja la pestaña visible**: si la ocultas, el
   navegador pausa la simulación.
4. Mira cómo aprende: desde la tercera placa, el modelo del error del brazo ya predice la corrección y solo verifica 2
   de los 8 pads, y el ciclo baja de unos 88 s a unos 75 s.

- **La red convolucional ya viene entrenada** (`app/web/modelos/estacion/cnn_puntos.json`): no hay que hacer nada para
  usarla. En *Soldadura*, la red de uniones se entrena sola al pulsar «Iniciar automático», en menos de un minuto.
- **Lo aprendido se guarda solo:** el servidor guarda en `ia/memoria/` el error del brazo, los detectores de anomalías
  y la red de soldaduras, uno por efector y cámara, y los recupera la próxima vez. Las fotos de cada punto
  inspeccionado quedan en `ia/datos/campo.*` para volver a entrenar la red (§ 7).

## 6. Qué se puede probar sin el robot

| Parte | Dónde está | Necesita |
|---|---|---|
| Estación completa (banda, sensores, brazo, cámaras, RAPID) en el gemelo digital | `app/web/js/estacion/`, pestaña **Estación** | Python |
| Inspección clásica y red convolucional de los puntos de tinta | `app/web/js/estacion/vision.js`, `cnn.js` | Python |
| Machine learning del error del brazo y memoria de lo aprendido | `error_brazo.js`, `memoria.js`, `app/estudio/aprendizaje.py` | Python |
| Reentrenar la red convolucional | `ia/` | Node.js y `requirements-estacion.txt` |
| Física de la herramienta (peso, contacto, rigidez de los servos) | `mujoco/` | Node.js y `requirements-estacion.txt` |
| Firmware de la estación | `arduino/estacion/estacion.ino` | Arduino IDE (Mega 2560) |
| La teleoperación del brazo real | `scripts/`, [docs/05](05-ejecucion.md) y [docs/14](14-lanzador-v13.md) | Ruta completa y el brazo |

## 7. Correr las pruebas y entrenar la IA

Esto es para quien quiera correr las pruebas, cambiar código o volver a entrenar la red. Además de Python necesitas
**Node.js 20 o más nuevo** ([nodejs.org](https://nodejs.org), versión LTS; probado con 22 y 24). Desde la carpeta del
proyecto, la primera vez:

```bash
npm ci
npx playwright install chromium
```

En Linux, la primera vez, `npx playwright install --with-deps chromium` instala también las bibliotecas del sistema.

Para la IA, MuJoCo y las pruebas de Python, en un entorno aparte:

```bash
python -m venv .venv-estacion
```

Actívalo (Windows: `.venv-estacion\Scripts\activate`; Linux o macOS: `source .venv-estacion/bin/activate`) e instala:

```bash
pip install -r requirements-estacion.txt
```

`requirements-estacion.txt` no es el de la teleoperación (`requirements.txt`), que fija NumPy 1.x para ROS 2 y se
instala con `scripts/03_vision_python.sh`. No los mezcles en el mismo entorno.

| Qué | Comando | Tiempo aprox. |
|---|---|---|
| Todo lo rápido: lint, código muerto, duplicados y las pruebas de JavaScript | `npm run calidad` | 1–2 min |
| Solo las pruebas de JavaScript | `npm test` | 30 s |
| Pruebas de Python (servidor, memoria de la IA, puente de ROS, cámara) | `pytest` | 40 s |
| Estilo del código Python | `ruff check app pruebas/py ia mujoco` | segundos |
| La app como la usa una persona (incluye una placa completa de la estación) | `npm run e2e` | 5–10 min |
| La memoria de la IA de punta a punta (con el servidor abierto) | `node ia/probar_memoria.mjs` | 4 min |
| Revisar que todo esté listo para entrenar la IA | `npm run ia -- --probar` | segundos |
| Volver a entrenar la red convolucional (con la aplicación abierta) | `npm run ia` | ≈ 10 min |
| Reentrenar sumando las fotos guardadas al operar | `npm run ia -- --desde 2` | ≈ 5 min |
| Simulación física en MuJoCo | `node mujoco/posturas.mjs` y después `python mujoco/estacion.py --kp 30 60 120 250 --imagen` | ≈ 7 min |

Si `npm run knip` se queda sin memoria en una computadora con poca RAM, córrelo con la variable
`KNIP_DISABLE_RAW_TRANSFER=1`. En una laptop que se calienta, corre una sola tarea pesada a la vez.

Las pruebas de la estación que más dicen:

| Archivo | Qué comprueba |
|---|---|
| `pruebas/js/estacion.test.js` | Para **cada efector**: la punta llega al punto pedido, el programa busca el contacto en los 8 pads (también con la placa girada y corrida), la webcam y la herramienta no tocan la placa, S1, el tope ni el sujetador |
| `pruebas/js/estacion_vision.test.js` | La cámara externa ubica la placa con menos de 0,5 mm de error; el punto de tinta se mide desenfocado con menos de 0,1 mm |
| `pruebas/js/estacion_cnn.test.js` | La red convolucional da en JavaScript lo mismo que en Python |
| `pruebas/js/estacion_error_brazo.test.js` | El proceso gaussiano predice la corrección con menos de 0,2 mm tras 3 placas y sabe dónde no sabe |
| `pruebas/js/estacion_memoria.test.js` | Lo aprendido se guarda y se recupera sin cambiar lo que predice; las fotos de operación solo se etiquetan si el clásico y la red coinciden |
| `pruebas/js/estacion_real.test.js` | Lo que hace «real» al gemelo: el lente y el desenfoque de la webcam, los servos con descalibración, juego y carga, y que existan todas las piezas STL que carga la estación |
| `pruebas/py/test_aprendizaje.py` | La memoria en disco: claves seguras, tamaños máximos, fotos alineadas con sus etiquetas |
| `e2e/estacion.spec.js` | En el navegador: la estación marca e inspecciona la primera placa y entrena la IA de soldadura |

Detalle de la IA en [ia/LEEME.md](../ia/LEEME.md); de MuJoCo, en [mujoco/LEEME.md](../mujoco/LEEME.md) y en
[docs/22](22-estacion-soldadura.md), § 9.

## 8. Adaptar las pruebas a tu equipo

Todo lo que depende del hardware está en **un solo archivo**: `app/web/js/estacion/disposicion.js`. Al cambiar un
valor ahí, la app, las pruebas, MuJoCo y la IA usan el nuevo. Lo que cada uno debería medir con su equipo:

| Qué medir | Dónde se cambia | Cómo se mide |
|---|---|---|
| La webcam de muñeca que compraste (resolución, campo de visión, distorsión, masa) | `WEBCAM_MUNECA` | Hoja de datos y una foto de una cuadrícula a 10 cm |
| Medidas de la webcam para la cuna del acople ACR-J5 (hoy 70 × 24 × 22 mm [por verificar]) | El generador del acople, en la carpeta `cad/` que se comparte aparte | Calibrador |
| Diámetro del marcador | `MARCADOR.diametro` | Calibrador |
| Tamaño del punto de tinta y tiempo de apoyo | `TAREAS.marcado.punto` y `.tiempo` | Marcar 10 pads y medirlos con una lupa |
| Rigidez de los servos (kp) | `python mujoco/estacion.py --kp <medido>` | Antebrazo horizontal, 100 g colgados en la punta, medir cuánto baja |
| Posición de los sensores, la cámara externa y la placa | `SENSOR`, `CAMARAS_EXTERNAS`, `PUESTO`, `PLACA` | Cinta métrica sobre la mesa armada |

Para **agregar tu propio efector**, añade una entrada a `EFECTORES` en `disposicion.js` (punta, eje, masas, cámara,
cómo detecta el contacto). Las pruebas de `estacion.test.js` recorren todos los efectores, así que el nuevo queda
probado solo. Si es un soporte en el horn de J5, revisa además en qué ángulos de J5 su cuerpo no toca la muñeca, con
las mallas del URDF: así se comprobó que el Sharpie del acople ACR-J5 no la toca con J5 entre −35° y +35° (`j5Libre`
en su entrada de `EFECTORES`, y su prueba en `estacion.test.js`).

Para **llevar la IA a la webcam real**: fotografía 100–200 pads marcados, mide sus desvíos con una lupa o un
microscopio USB y entrena unas pocas épocas más con esas fotos ([ia/LEEME.md](../ia/LEEME.md)). Recién ahí se conoce
la exactitud real de la red.

## 9. Qué no está en el repositorio

| Qué | Por qué | Cómo conseguirlo |
|---|---|---|
| `cad/` (SolidWorks de la estación y de los efectores, planos en PDF) | Archivos grandes y binarios | Se comparten aparte (carpeta del equipo) |
| `docs/entregables/` | Documentos de entrega | Se comparten aparte |
| `ia/datos/`, `ia/memoria/` | Pesados y propios de cada computadora | `npm run ia` y operar la estación |
| `mujoco/posturas.json` | Se genera | `node mujoco/posturas.mjs` |

## 10. Si algo falla

| Mensaje o síntoma | Qué hacer |
|---|---|
| `python` no se reconoce (Windows) | Usa `py` en lugar de `python`, o reinstala Python marcando **Add python.exe to PATH** |
| `no se reconoce como nombre de un cmdlet` | Escribiste un comando de Ubuntu en PowerShell. Ábrelo en **Ubuntu 22.04** |
| `soarm-app: command not found` | `source ~/.bashrc`; si sigue, `bash ~/so-arm100-teleop/scripts/instalar_atajos.sh` y otra vez `source ~/.bashrc` |
| `La instalación requiere Ubuntu 22.04` | Tu Ubuntu es de otra versión. Instala Ubuntu 22.04 (§ 2, paso 1) |
| La página no carga | La terminal del servidor se cerró o muestra un error. Vuelve a arrancarlo y revisa que la dirección sea **http://127.0.0.1:8642** |
| La pestaña Estación se queda quieta | El navegador pausa las pestañas ocultas: deja la pestaña visible mientras corre |
| `npm run ia` dice que la app no responde | Abre primero la aplicación (puerto 8642) y deja esa terminal abierta |
| `npm run e2e` no encuentra el navegador | Falta `npx playwright install chromium` |
| La laptop se apaga o se pone lenta | Poca RAM o calor: una tarea pesada a la vez (no navegador + entrenamiento + SolidWorks juntos) |
| Cambié código y la app no cambia | Reinicia el servidor (`Ctrl + C` y otra vez, o `soarm-app --parar && soarm-app`) y revisa que sea la misma carpeta que editaste |

Más problemas de la instalación completa: [README, «Si algo falla»](../README.md#si-algo-falla) y
[docs/06](06-solucion-de-problemas.md).
