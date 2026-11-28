"""Red convolucional de inspección de puntos de tinta, escrita en NumPy (sin GPU ni PyTorch).

Entrada: el recorte de 96 × 96 px de la webcam de muñeca alrededor de un pad, reducido a 48 × 48 × 3.
Salida: 3 números.
  - logit de «hay punto de tinta» (sigmoide → probabilidad);
  - du, dv: dónde está el centro del punto respecto del centro del PAD, en px del recorte de 96, ÷ 10.
La red encuentra sola el pad y el punto en la imagen desenfocada: no recibe dónde está el pad.

Arquitectura (≈ 43 000 parámetros):
  conv 3×3 (3→8) · ReLU · máx 2×2 → conv 3×3 (8→16) · ReLU · máx 2×2 → conv 3×3 (16→32) · ReLU · máx 2×2
  → densa 1152→32 · ReLU → densa 32→3

    python ia/cnn.py                 entrena con ia/datos/ y escribe el modelo y el informe
    python ia/cnn.py --epocas 30

Escribe app/web/modelos/estacion/cnn_puntos.json (pesos para la app), ia/resultados/cnn_puntos.json
(métricas en el conjunto de prueba) e ia/resultados/curvas.png.
"""

import argparse
import json
import os
import time

import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, ".."))
ESCALA = 10.0  # du, dv se aprenden en px ÷ 10 (valores del orden de 1)


def leer_json(ruta):
    with open(ruta, encoding="utf8") as f:
        return json.load(f)


def escribir_json(ruta, datos, **kw):
    with open(ruta, "w", encoding="utf8") as f:
        json.dump(datos, f, **kw)


# ------------------------------------------------------------------ datos
def leer_conjunto(nombre):
    ruta = os.path.join(AQUI, "datos", nombre + ".json")
    if not os.path.exists(ruta):
        return None, []
    d = leer_json(ruta)
    b = np.fromfile(os.path.join(AQUI, "datos", nombre + ".bin"), dtype=np.uint8).reshape(-1, 96, 96, 3)
    m = d["muestras"][: len(b)]
    return d, list(zip(b[: len(m)], m))


def cargar():
    """Imágenes del banco virtual (puntos.*) y, si hay, las fotos guardadas al operar la estación (campo.*,
    app/estudio/aprendizaje.py). De las de campo sólo entran las no dudosas (clásico y red de acuerdo)."""
    d, banco = leer_conjunto("puntos")
    _, campo = leer_conjunto("campo")
    campo = [(img, s) for img, s in campo if not s.get("dudosa")]
    pares = banco + campo
    b = np.stack([img for img, _ in pares])
    x = b.reshape(-1, 48, 2, 48, 2, 3).mean(axis=(2, 4)).astype(np.float32) / 255.0  # 96 → 48 (promedio 2 × 2)
    x = x.transpose(0, 3, 1, 2)  # (N, 3, 48, 48)
    m = [s for _, s in pares]
    d["campo"] = len(campo)
    d["crudas"] = b
    hay = np.array([s["punto"] is not None for s in m], dtype=np.float32)
    duv = np.array([s["dPx"] if s["dPx"] else [0.0, 0.0] for s in m], dtype=np.float32) / ESCALA
    mmpx = np.array([s["mmPx"] for s in m], dtype=np.float32)
    clase = np.array([s["clase"] for s in m])
    ef = np.array([s["efector"] for s in m])
    return x, hay, duv, mmpx, clase, ef, d


def aumentar(x, duv, u):
    """Giros de 90° y espejos, moviendo la etiqueta igual (la imagen y el desvío giran juntos)."""
    x = x.copy()
    duv = duv.copy()
    for i in range(len(x)):
        k = u.integers(4)
        for _ in range(k):  # giro de 90° antihorario: (u, v) → (v, −u) en coordenadas de imagen
            x[i] = np.rot90(x[i], 1, axes=(1, 2))
            duv[i] = [duv[i, 1], -duv[i, 0]]
        if u.random() < 0.5:  # espejo horizontal: u → −u
            x[i] = x[i][:, :, ::-1]
            duv[i, 0] = -duv[i, 0]
    return x, duv


# ------------------------------------------------------------------ capas
def im2col(x):
    """(N, C, H, W) → (N·H·W, C·9) con relleno de 1 (conv 3×3, paso 1)."""
    n, c, h, w = x.shape
    xp = np.pad(x, ((0, 0), (0, 0), (1, 1), (1, 1)))
    cols = np.lib.stride_tricks.sliding_window_view(xp, (3, 3), axis=(2, 3))  # (N, C, H, W, 3, 3)
    return cols.transpose(0, 2, 3, 1, 4, 5).reshape(n * h * w, c * 9)


def col2im(dcols, shape):
    n, c, h, w = shape
    d = dcols.reshape(n, h, w, c, 3, 3).transpose(0, 3, 1, 2, 4, 5)
    dx = np.zeros((n, c, h + 2, w + 2), dtype=dcols.dtype)
    for i in range(3):
        for j in range(3):
            dx[:, :, i : i + h, j : j + w] += d[:, :, :, :, i, j]
    return dx[:, :, 1:-1, 1:-1]


class Red:
    def __init__(self, semilla=1):
        u = np.random.default_rng(semilla)

        def he(fan_in, forma):  # inicialización de He para ReLU
            return (u.standard_normal(forma) * np.sqrt(2.0 / fan_in)).astype(np.float32)

        self.p = {
            "c1": he(27, (27, 8)),
            "b1": np.zeros(8, np.float32),
            "c2": he(72, (72, 16)),
            "b2": np.zeros(16, np.float32),
            "c3": he(144, (144, 32)),
            "b3": np.zeros(32, np.float32),
            "d1": he(1152, (1152, 32)),
            "e1": np.zeros(32, np.float32),
            "d2": (u.standard_normal((32, 3)) * 0.05).astype(np.float32),
            "e2": np.zeros(3, np.float32),
        }
        self.m = {k: np.zeros_like(v) for k, v in self.p.items()}
        self.v = {k: np.zeros_like(v) for k, v in self.p.items()}
        self.t = 0

    def adelante(self, x):
        c = {}
        h = x
        for k, (w, b) in enumerate([("c1", "b1"), ("c2", "b2"), ("c3", "b3")]):
            n, ch, hh, ww = h.shape
            cols = im2col(h)
            z = (cols @ self.p[w] + self.p[b]).reshape(n, hh, ww, -1).transpose(0, 3, 1, 2)
            a = np.maximum(z, 0)
            f = a.shape[1]
            r = a.reshape(n, f, hh // 2, 2, ww // 2, 2)
            pm = r.max(axis=(3, 5))
            c[k] = (h.shape, cols, z, r, pm)
            h = pm
        n = h.shape[0]
        flat = h.reshape(n, -1)
        z4 = flat @ self.p["d1"] + self.p["e1"]
        a4 = np.maximum(z4, 0)
        y = a4 @ self.p["d2"] + self.p["e2"]
        c["denso"] = (flat, z4, a4)
        return y, c

    def atras(self, dy, c):
        g = {}
        flat, z4, a4 = c["denso"]
        g["d2"] = a4.T @ dy
        g["e2"] = dy.sum(0)
        da4 = dy @ self.p["d2"].T
        dz4 = da4 * (z4 > 0)
        g["d1"] = flat.T @ dz4
        g["e1"] = dz4.sum(0)
        dh = (dz4 @ self.p["d1"].T).reshape(c[2][4].shape)
        for k, (w, b) in reversed(list(enumerate([("c1", "b1"), ("c2", "b2"), ("c3", "b3")]))):
            shape, cols, z, r, pm = c[k]
            mascara = r == pm[:, :, :, None, :, None]
            da = (mascara * dh[:, :, :, None, :, None]).reshape(z.shape)
            dz = da * (z > 0)
            n, f, hh, ww = dz.shape
            dzf = dz.transpose(0, 2, 3, 1).reshape(-1, f)
            g[w] = cols.T @ dzf
            g[b] = dzf.sum(0)
            if k > 0:
                dh = col2im(dzf @ self.p[w].T, shape)
        return g

    def adam(self, g, lr=1e-3, b1=0.9, b2=0.999):
        self.t += 1
        for k in self.p:
            self.m[k] = b1 * self.m[k] + (1 - b1) * g[k]
            self.v[k] = b2 * self.v[k] + (1 - b2) * g[k] ** 2
            mh = self.m[k] / (1 - b1**self.t)
            vh = self.v[k] / (1 - b2**self.t)
            self.p[k] -= (lr * mh / (np.sqrt(vh) + 1e-8)).astype(np.float32)


def perdida(y, hay, duv):
    """Entropía cruzada binaria de «hay punto» + error cuadrático del desvío (sólo si hay punto)."""
    pr = 1 / (1 + np.exp(-y[:, 0]))
    n = len(y)
    bce = -np.mean(hay * np.log(pr + 1e-7) + (1 - hay) * np.log(1 - pr + 1e-7))
    dif = (y[:, 1:] - duv) * hay[:, None]
    mse = np.sum(dif**2) / max(1.0, hay.sum())
    dy = np.zeros_like(y)
    dy[:, 0] = (pr - hay) / n
    dy[:, 1:] = 2 * dif / max(1.0, hay.sum())
    return bce + mse, bce, mse, dy


def predecir(red, x, lote=256):
    return np.concatenate([red.adelante(x[i : i + lote])[0] for i in range(0, len(x), lote)])


def evaluar(y, hay, duv, mmpx, clase, tol=0.5):
    pr = 1 / (1 + np.exp(-y[:, 0])) > 0.5
    err_mm = np.hypot(*((y[:, 1:] - duv) * ESCALA).T) * mmpx
    des_pred = np.hypot(*(y[:, 1:] * ESCALA).T) * mmpx
    clase_pred = np.where(~pr, 2, np.where(des_pred <= tol, 0, 1))
    con = hay > 0
    mat = np.zeros((3, 3), int)
    for a, b in zip(clase, clase_pred):
        mat[a, b] += 1
    return {
        "presencia": float(np.mean(pr == con)),
        "error_desvio_mm": {
            "medio": float(err_mm[con].mean()),
            "p95": float(np.percentile(err_mm[con], 95)),
            "max": float(err_mm[con].max()),
        },
        "exactitud_clase": float(np.mean(clase_pred == clase)),
        "matriz_confusion": mat.tolist(),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--epocas", type=int, default=24)
    ap.add_argument("--lote", type=int, default=64)
    ap.add_argument("--semilla", type=int, default=3)
    a = ap.parse_args()
    x, hay, duv, mmpx, clase, ef, datos = cargar()
    print(f"{len(x)} imágenes: {len(x) - datos['campo']} del banco virtual y {datos['campo']} de la operación (campo)", flush=True)
    u = np.random.default_rng(a.semilla)
    idx = u.permutation(len(x))
    corte = int(0.8 * len(x))
    tr, te = idx[:corte], idx[corte:]
    media = x[tr].mean(axis=(0, 2, 3))
    desv = x[tr].std(axis=(0, 2, 3))

    def norm(z):
        return (z - media[None, :, None, None]) / desv[None, :, None, None]

    red = Red(a.semilla)
    historia = []
    t0 = time.time()
    for ep in range(a.epocas):
        lr = 2e-3 * (0.5 * (1 + np.cos(np.pi * ep / a.epocas))) + 5e-5  # coseno
        orden = u.permutation(tr)
        tot = 0
        for i in range(0, len(orden), a.lote):
            b = orden[i : i + a.lote]
            xb, db = aumentar(x[b], duv[b], u)
            y, c = red.adelante(norm(xb))
            L, _, _, dy = perdida(y, hay[b], db)
            red.adam(red.atras(dy, c), lr)
            tot += L * len(b)
        yv = predecir(red, norm(x[te]))
        ev = evaluar(yv, hay[te], duv[te], mmpx[te], clase[te], datos["tolerancia"])
        historia.append(
            {
                "epoca": ep + 1,
                "perdida": float(tot / len(tr)),
                "error_mm": ev["error_desvio_mm"]["medio"],
                "exactitud": ev["exactitud_clase"],
            }
        )
        print(
            f"época {ep + 1:2d}  pérdida {tot / len(tr):.4f}  error medio {ev['error_desvio_mm']['medio']:.3f} mm  "
            f"exactitud {ev['exactitud_clase'] * 100:.1f} %  ({time.time() - t0:.0f} s)",
            flush=True,
        )
    yv = predecir(red, norm(x[te]))
    ev = evaluar(yv, hay[te], duv[te], mmpx[te], clase[te], datos["tolerancia"])
    ev["por_efector"] = {
        e: evaluar(
            yv[ef[te] == e], hay[te][ef[te] == e], duv[te][ef[te] == e], mmpx[te][ef[te] == e], clase[te][ef[te] == e], datos["tolerancia"]
        )
        for e in sorted(set(ef))
    }
    os.makedirs(os.path.join(AQUI, "resultados"), exist_ok=True)
    escribir_json(
        os.path.join(AQUI, "resultados", "cnn_puntos.json"),
        {
            "entrenamiento": len(tr),
            "prueba": len(te),
            "campo": datos["campo"],
            "indices_prueba": te.tolist(),
            "historia": historia,
            "prueba_metricas": ev,
            "segundos": time.time() - t0,
        },
        indent=1,
    )
    # Modelo para la app: pesos redondeados, normalización y una muestra de comprobación (entrada y salida).

    def r5(v):
        return np.round(v.astype(np.float64), 6).ravel().tolist()

    k = int(te[0])
    modelo = {
        "descripcion": "CNN de inspección de puntos de tinta (ia/cnn.py). Entrada 3×48×48 (recorte de 96 px reducido 2×2), salida [logit, du/10, dv/10] en px del recorte de 96.",
        "escala": ESCALA,
        "media": media.tolist(),
        "desv": desv.tolist(),
        "capas": {k2: {"forma": list(v.shape), "valores": r5(v)} for k2, v in red.p.items()},
        "prueba": {
            "entrada96": datos["crudas"][k].ravel().tolist(),
            "salida": red.adelante(norm(x[k : k + 1]))[0][0].tolist(),
        },
        "metricas": {kk: ev[kk] for kk in ("presencia", "error_desvio_mm", "exactitud_clase")},
    }
    salida = os.path.join(RAIZ, "app", "web", "modelos", "estacion", "cnn_puntos.json")
    escribir_json(salida, modelo, separators=(",", ":"))
    print(json.dumps(ev, indent=1, ensure_ascii=False))
    print("modelo:", salida, f"{os.path.getsize(salida) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
