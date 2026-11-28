# Inteligencia artificial de la estación

Lo que se entrena **fuera** de la app. Todo corre en CPU (NumPy y Node); no hace falta GPU ni PyTorch.

| Archivo | Qué hace |
|---|---|
| `generar_datos.mjs` | Genera imágenes etiquetadas de pads con tinta con el banco virtual de la app (servidor en el puerto 8642). Escribe `datos/` (~120 MB, no se sube al repositorio) |
| `cnn.py` | Red convolucional en NumPy: entrena, evalúa y escribe el modelo para la app (`app/web/modelos/estacion/cnn_puntos.json`) y las métricas (`resultados/`) |
| `comparar_clasico.mjs` | Corre la red y el método clásico de la app sobre las mismas imágenes de prueba |
| `graficar.py` | Figuras del documento (`docs/img/estacion_27…28`) |

Todo de una vez, paso a paso (con la app abierta: `soarm-app`): `npm run ia`. Revisa antes que la app responda
y que Python tenga numpy y matplotlib, corre los 4 pasos en orden y, si uno falla, dice cuál y cómo retomar
(`npm run ia -- --desde N`). `npm run ia -- --probar` sólo revisa, sin entrenar. Los pasos sueltos:

```bash
node ia/generar_datos.mjs 1500 7
```

```bash
OPENBLAS_NUM_THREADS=2 python ia/cnn.py --epocas 24
```

```bash
node ia/comparar_clasico.mjs
```

```bash
python ia/graficar.py
```

## Aprendizaje en el camino (memoria)

La estación ya no olvida al recargar la página. El servidor de la app (`app/estudio/aprendizaje.py`) guarda:

- `ia/memoria/estacion__<efector>__<cámara>.json`: el error del brazo (proceso gaussiano), los detectores de
  anomalías y la red de soldaduras. Se guarda al terminar cada placa y se recupera al pulsar «Iniciar automático».
  Uno por efector y cámara externa: al volver a un efector se retoma lo que aprendió con él.
- `ia/datos/campo.bin` y `campo.json`: cada foto de un punto de tinta que la webcam de muñeca inspecciona al
  operar (hasta 5000). Se etiqueta como se haría con el brazo real: si el método clásico y la red coinciden
  (≤ 0,15 mm) entra al entrenamiento; si no, queda como «dudosa» y no se usa. En la simulación se guarda además
  la clase verdadera, sólo para medir qué tan buenas son esas etiquetas.

Para que la red convolucional aprenda de esas fotos: `npm run ia -- --desde 2` (con la app abierta, baja las
fotos del servidor y las suma a las del banco virtual). Las métricas de comparación usan sólo las imágenes del
banco, que tienen la etiqueta verdadera.

Las dos carpetas quedan en la copia del proyecto desde la que corre `soarm-app` y no se suben al repositorio.

En una laptop que se calienta, entrenar con 2 hilos (`OPENBLAS_NUM_THREADS=2`): tarda ≈ 4 min.
La explicación completa está en `docs/22-estacion-soldadura.md`, § 4, «La inteligencia artificial».
