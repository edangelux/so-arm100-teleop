"""Figuras del documento: curvas de entrenamiento de la red y comparación con el método clásico.

    python ia/graficar.py      (después de ia/cnn.py y ia/comparar_clasico.mjs)

Escribe docs/img/estacion_27_cnn_curvas.png y docs/img/estacion_28_cnn_vs_clasico.png.
"""

import json
import os

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

AQUI = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(AQUI, "..", "docs", "img")
with open(os.path.join(AQUI, "resultados", "cnn_puntos.json"), encoding="utf8") as f:
    r = json.load(f)
with open(os.path.join(AQUI, "resultados", "comparacion.json"), encoding="utf8") as f:
    c = json.load(f)
h = r["historia"]
ep = [x["epoca"] for x in h]

fig, ax = plt.subplots(1, 3, figsize=(13, 3.6))
ax[0].plot(ep, [x["perdida"] for x in h], color="#7c5cff")
ax[0].set_title("Pérdida en entrenamiento")
ax[0].set_yscale("log")
ax[1].plot(ep, [x["error_mm"] for x in h], color="#e67e22")
ax[1].set_title("Error medio del desvío en prueba (mm)")
ax[2].plot(ep, [100 * x["exactitud"] for x in h], color="#27ae60")
ax[2].set_title("Exactitud en prueba (%)")
for a in ax:
    a.set_xlabel("época")
    a.grid(True, lw=0.3)
fig.suptitle(
    f"Red convolucional (NumPy, CPU): {r['entrenamiento']} imágenes de entrenamiento, {r['prueba']} de prueba, {r['segundos'] / 60:.1f} min",
    fontsize=10,
)
fig.tight_layout()
fig.savefig(os.path.join(IMG, "estacion_27_cnn_curvas.png"), dpi=110)

nombres = {"clasico": "Método clásico\n(visión geométrica)", "cnn": "Red convolucional\n(deep learning)"}
k = list(c["resumen"])
fig, ax = plt.subplots(1, 3, figsize=(13, 3.6))
col = ["#4ec2ef", "#ffb020"]
ax[0].bar([nombres[x] for x in k], [100 * c["resumen"][x]["exactitud"] for x in k], color=col)
ax[0].set_title("Exactitud: centrado / corrido / sin marca (%)")
ax[0].set_ylim(80, 100)
ax[1].bar([nombres[x] for x in k], [c["resumen"][x]["error_mm"]["medio"] for x in k], color=col, label="medio")
ax[1].bar([nombres[x] for x in k], [c["resumen"][x]["error_mm"]["p95"] for x in k], color="none", edgecolor="k", label="95 %")
ax[1].set_title("Error al medir el desvío (mm)")
ax[1].legend(fontsize=8)
ax[2].bar([nombres[x] for x in k], [c["resumen"][x]["ms"] for x in k], color=col)
ax[2].set_title("Tiempo por imagen en la CPU (ms)")
for a in ax:
    for p in a.patches:
        if p.get_height() and p.get_facecolor()[3] > 0:
            a.annotate(f"{p.get_height():.3g}", (p.get_x() + p.get_width() / 2, p.get_height()), ha="center", va="bottom", fontsize=8)
fig.suptitle(f"Las mismas {c['n']} imágenes de prueba, con la tolerancia de {c['tolerancia']} mm", fontsize=10)
fig.tight_layout()
fig.savefig(os.path.join(IMG, "estacion_28_cnn_vs_clasico.png"), dpi=110)
print("ok")
