# 23. Para el equipo: instalar, abrir la estación y correr las pruebas

Esta guía es para que cualquier integrante del equipo tenga el proyecto en su computadora, abra la estación de
marcado y soldadura, corra todas las pruebas y las adapte a su equipo. **No hace falta el brazo, ROS 2, Gazebo ni
Ubuntu**: la estación, la IA y las pruebas corren en Windows, Linux o macOS.

## Qué se puede probar sin el robot

| Parte | Dónde está | Necesita |
|---|---|---|
| Estación completa (banda, sensores, brazo, cámaras, RAPID) en el gemelo digital | `app/web/js/estacion/`, pestaña **Estación** | Node y Python |
| Inspección clásica y red convolucional de los puntos de tinta | `app/web/js/estacion/vision.js`, `cnn.js` | Nada más (el modelo ya está entrenado en `app/web/modelos/estacion/cnn_puntos.json`) |
| Machine learning del error del brazo y memoria de lo aprendido | `error_brazo.js`, `memoria.js`, `app/estudio/aprendizaje.py` | Nada más |
| Reentrenar la red convolucional | `ia/` | `requirements-estacion.txt` |
| Física de la herramienta (peso, contacto, rigidez de los servos) | `mujoco/` | `requirements-estacion.txt` |
| Firmware de la estación | `arduino/estacion/estacion.ino` | Arduino IDE (Mega 2560) |
| La teleoperación del brazo real | `scripts/`, `docs/05` y `docs/14` | Ubuntu 22.04, ROS 2 Humble y el brazo |

## 1. Instalar (una sola vez)

Hace falta **Git**, **Node.js 20 o más nuevo** (probado con 22 y 24) y **Python 3.10 o más nuevo**.

```bash
git clone https://github.com/edangelux/so-arm100-teleop.git
cd so-arm100-teleop
npm ci
npx playwright install chromium
```

Para la IA, MuJoCo y las pruebas de Python, en un entorno aparte:

```bash
python -m venv .venv-estacion
```

Actívalo (Windows: `.venv-estacion\Scripts\activate`; Linux o macOS: `source .venv-estacion/bin/activate`) e instala:

```bash
pip install -r requirements-estacion.txt
```

En Linux, la primera vez, `npx playwright install --with-deps chromium` instala también las bibliotecas del sistema.

## 2. Abrir la estación

```bash
python app/servidor.py --sin-ros
```

En Linux o macOS usa `python3`. Abre **http://127.0.0.1:8642/#estacion** en el navegador y pulsa
**«Iniciar automático»**. Para cerrar el servidor: `Ctrl + C`.

- **Proceso:** *Marcado* (prueba en frío con Sharpie) o *Soldadura* (simulada, con su red de inspección).
- **Efector:** el soporte Sharpie en J5 (tal cual o corregido), EF-MAR o el acople ACR-J5 [propuesta].
- **Cámara externa:** el celular en trípode (ve todo el proceso) o la webcam cenital.

Quien tenga Ubuntu con el proyecto instalado (`docs/14`) usa `soarm-app`, que abre lo mismo. Ojo: `soarm-app`
corre desde la copia del proyecto en la que se instaló; si trabajas en otra carpeta, los cambios no se ven ahí.

## 3. Correr las pruebas

| Qué | Comando | Tiempo aprox. |
|---|---|---|
| Todo lo rápido: lint, código muerto, duplicados y las pruebas de JavaScript | `npm run calidad` | 1–2 min |
| Sólo las pruebas de JavaScript | `npm test` | 30 s |
| Pruebas de Python (servidor, memoria de la IA, puente de ROS, cámara) | `pytest` | 40 s |
| Estilo del código Python | `ruff check app pruebas/py ia mujoco` | segundos |
| La app como la usa una persona (incluye una placa completa de la estación) | `npm run e2e` | 5–10 min |
| La memoria de la IA de punta a punta (con el servidor abierto) | `node ia/probar_memoria.mjs` | 4 min |

Si `npm run knip` se queda sin memoria en una computadora con poca RAM, córrelo con la variable
`KNIP_DISABLE_RAW_TRANSFER=1`. En una laptop que se calienta, corre una sola tarea pesada a la vez.

Las pruebas de la estación que más dicen:

| Archivo | Qué comprueba |
|---|---|
| `pruebas/js/estacion.test.js` | Para **cada efector**: la punta llega al punto pedido, el programa busca el contacto en los 8 pads (también con la placa girada y corrida), la webcam y la herramienta no tocan la placa, S1, el tope ni el sujetador |
| `pruebas/js/estacion_vision.test.js` | La cámara externa ubica la placa con menos de 0,5 mm de error; el punto de tinta se mide desenfocado con menos de 0,1 mm |
| `pruebas/js/estacion_cnn.test.js` | La red convolucional da en JavaScript lo mismo que en Python |
| `pruebas/js/estacion_error_brazo.test.js` | El proceso gaussiano predice la corrección con menos de 0,2 mm tras 3 placas y sabe dónde no sabe |
| `pruebas/js/estacion_memoria.test.js` | Lo aprendido se guarda y se recupera sin cambiar lo que predice; las fotos de operación sólo se etiquetan si el clásico y la red coinciden |
| `pruebas/js/estacion_real.test.js` | Lo que hace «real» al gemelo: el lente y el desenfoque de la webcam, los servos con descalibración, juego y carga, y que existan todas las piezas STL que carga la estación |
| `pruebas/py/test_aprendizaje.py` | La memoria en disco: claves seguras, tamaños máximos, fotos alineadas con sus etiquetas |
| `e2e/estacion.spec.js` | En el navegador: la estación marca e inspecciona la primera placa y entrena la IA de soldadura |

## 4. La IA

- **La red convolucional ya viene entrenada.** Para volver a entrenarla, con el servidor abierto:
  `npm run ia` (genera 4500 imágenes, entrena unos 5 min, compara con el método clásico y rehace las figuras).
  `npm run ia -- --probar` sólo revisa que esté todo listo. Detalle en `ia/LEEME.md`.
- **Aprende en el camino:** al operar, el servidor guarda lo aprendido en `ia/memoria/` y las fotos de los puntos
  inspeccionados en `ia/datos/campo.*`. `npm run ia -- --desde 2` reentrena la red sumándolas.
- `ia/datos/` e `ia/memoria/` **no se suben al repositorio** (son pesadas y propias de cada computadora). Cada
  integrante genera las suyas; el modelo entrenado y sus métricas (`ia/resultados/`) sí están en el repositorio.

## 5. MuJoCo

```bash
node mujoco/posturas.mjs
```

```bash
python mujoco/estacion.py --kp 30 60 120 250 --imagen
```

Tarda unos 7 minutos en CPU. Resultados en `mujoco/resultados.json`; explicación en `docs/22`, § 9.

## 6. Adaptar las pruebas a tu equipo

Todo lo que depende del hardware está en **un solo archivo**: `app/web/js/estacion/disposicion.js`. Al cambiar
un valor ahí, la app, las pruebas, MuJoCo y la IA usan el nuevo. Lo que cada uno debería medir con su equipo:

| Qué medir | Dónde se cambia | Cómo se mide |
|---|---|---|
| La webcam de muñeca que compraste (resolución, campo de visión, distorsión, masa) | `WEBCAM_MUNECA` | Hoja de datos y una foto de una cuadrícula a 10 cm |
| Medidas de la webcam para la cuna del acople ACR-J5 (hoy 70 × 24 × 22 mm [por verificar]) | El generador del acople, en la carpeta `cad/` que se comparte aparte | Calibrador |
| Diámetro del marcador | `MARCADOR.diametro` | Calibrador |
| Tamaño del punto de tinta y tiempo de apoyo | `TAREAS.marcado.punto` y `.tiempo` | Marcar 10 pads y medirlos con una lupa |
| Rigidez de los servos (kp) | `python mujoco/estacion.py --kp <medido>` | Antebrazo horizontal, 100 g colgados en la punta, medir cuánto baja |
| Posición de los sensores, la cámara externa y la placa | `SENSOR`, `CAMARAS_EXTERNAS`, `PUESTO`, `PLACA` | Cinta métrica sobre la mesa armada |

Para **agregar tu propio efector**, añade una entrada a `EFECTORES` en `disposicion.js` (punta, eje, masas,
cámara, cómo detecta el contacto). Las pruebas de `estacion.test.js` recorren todos los efectores, así que el
nuevo queda probado solo. Si es un soporte en el horn de J5, revisa además en qué ángulos de J5 su cuerpo no
toca la muñeca, con las mallas del URDF: así se comprobó que el Sharpie del acople ACR-J5 no la toca con J5
entre −35° y +35° (`j5Libre` en su entrada de `EFECTORES`, y su prueba en `estacion.test.js`).

Para **llevar la IA a la webcam real**: fotografía 100–200 pads marcados, mide sus desvíos con una lupa o un
microscopio USB y entrena unas pocas épocas más con esas fotos (`ia/LEEME.md`). Recién ahí se conoce la
exactitud real de la red.

## 7. Qué no está en el repositorio

| Qué | Por qué | Cómo conseguirlo |
|---|---|---|
| `cad/` (SolidWorks de la estación y de los efectores, planos en PDF) | Archivos grandes y binarios | Se comparten aparte (carpeta del equipo) |
| `docs/entregables/` | Documentos de entrega | Se comparten aparte |
| `ia/datos/`, `ia/memoria/` | Pesados y propios de cada computadora | `npm run ia` y operar la estación |
| `mujoco/posturas.json` | Se genera | `node mujoco/posturas.mjs` |

## 8. Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| `npm run ia` dice que la app no responde | El servidor no está abierto, o está en otro puerto. Ábrelo con `python app/servidor.py --sin-ros` (puerto 8642) |
| La pestaña Estación se queda quieta | El navegador pausa las pestañas ocultas: deja la pestaña visible mientras corre |
| `npm run e2e` no encuentra el navegador | Falta `npx playwright install chromium` |
| La laptop se apaga o se pone lenta | Poca RAM o calor: una tarea pesada a la vez (no navegador + entrenamiento + SolidWorks juntos) |
| Cambié código y la app de `soarm-app` no cambia | `soarm-app` corre desde su propia copia; reinícialo con `soarm-app --parar && soarm-app` y revisa que sea la misma carpeta |
