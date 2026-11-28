# La estación en MuJoCo

El gemelo de la app es cinemático: los servos se equivocan (juego, descalibración), pero son rígidos y el
contacto es una regla. Aquí el **mismo brazo** (el URDF de la app), la **misma herramienta** (soporte Sharpie
en J5, con las masas de `disposicion.js`) y las **mismas posturas** (las calcula la app) corren con física:
gravedad, inercia, servos con el par de bloqueo del STS3215 y un fieltro con rigidez.

| Archivo | Qué hace |
|---|---|
| `posturas.mjs` | Pide a la app las posturas de inspección y de bajada para los 8 pads → `posturas.json` |
| `estacion.py` | Arma la escena en MuJoCo, comprueba que los marcos coinciden con la app y ensaya cada pad con varias rigideces de servo → `resultados.json` y las figuras `docs/img/estacion_29…30` |

```bash
node mujoco/posturas.mjs
```

```bash
python mujoco/estacion.py --kp 30 60 120 250 --imagen
```

Requiere `pip install mujoco numpy matplotlib pillow` (probado con MuJoCo 4.0.1, en CPU, ≈ 7 min).
La explicación está en `docs/22-estacion-soldadura.md`, § 9.
