"""La estación de marcado en MuJoCo: el mismo brazo, la misma herramienta y las mismas posturas que la app,
pero con física (gravedad, inercia, servos con par limitado y contacto con fuerza).

Comprueba lo que en el gemelo de la app es un supuesto:
  1. Cuánto se hunde la punta por el peso del brazo y la herramienta con servos de rigidez finita.
  2. Si la «carga del servo» detecta el contacto del Sharpie, a qué profundidad y con qué fuerza.
  3. Cuánto se arrastra la punta sobre el pad mientras marca.

    node mujoco/posturas.mjs                  (posturas de la app → mujoco/posturas.json)
    python mujoco/estacion.py [--kp 30] [--umbral 0.02] [--imagen]

El brazo sale del URDF de la app (entrega/.../so_arm_100_5dof_arm.urdf.xacro, el que usan Gazebo y MoveIt),
así que sus marcos coinciden con los de la app: se comprueba con la pinza en una postura conocida.
Escribe mujoco/resultados.json y, con --imagen, docs/img/estacion_29_mujoco.png y estacion_30_mujoco_contacto.png.
Requiere: pip install mujoco numpy matplotlib (MuJoCo 3.2 o más nuevo).
"""

import argparse
import json
import os
import re

import mujoco
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, ".."))
DESC = os.path.join(RAIZ, "entrega", "src", "SO-100-arm", "so_arm_100_description")
URDF = os.path.join(DESC, "urdf", "so_arm_100_5dof_arm.urdf.xacro")
MALLAS = os.path.join(DESC, "models", "so_arm_100_5dof", "meshes")
MODELOS = os.path.join(RAIZ, "app", "web", "modelos", "estacion")
BRAZO = ["Shoulder_Rotation", "Shoulder_Pitch", "Elbow", "Wrist_Pitch", "Wrist_Roll"]
PAR_BLOQUEO = 1.9  # N·m, STS3215 a 7,4 V («19 kg·cm», fabricante); el mismo dato que disposicion.js · SERVO
MM = 0.001


def leer_json(ruta):
    with open(ruta, encoding="utf8") as f:
        return json.load(f)


def urdf_para_mujoco():
    """El URDF de la app (un xacro con dos sustituciones) con las mallas apuntando a su carpeta."""
    with open(URDF, encoding="utf8") as f:
        s = f.read()
    s = s.replace("${prefix}", "").replace("${meshes_file_directory}", "")
    s = re.sub(r'xmlns:xacro="[^"]*"', "", s)
    s = re.sub(r"</?xacro:[^>]*>", "", s)
    s = re.sub(r'filename="[^"]*?([^/"]+\.(?:STL|stl))"', r'filename="\1"', s)
    malla = MALLAS.replace("\\", "/")
    extra = f'<mujoco><compiler meshdir="{malla}" balanceinertia="true" discardvisual="false" fusestatic="false"/></mujoco>'
    return re.sub(r"(<robot[^>]*>)", lambda mt: mt.group(1) + extra, s, count=1)


def construir(pos, kp, kv_rel=1.0, rigidez_fieltro=5000.0):
    """Escena: mesa, MDF, banda, placa y el brazo con el soporte Sharpie en J5 (sin pinza)."""
    h = pos["herramienta"]
    spec = mujoco.MjSpec.from_string(urdf_para_mujoco())
    spec.option.timestep = 0.0005
    spec.option.gravity = [0, 0, -9.81]
    spec.visual.global_.offwidth, spec.visual.global_.offheight = 1280, 720
    # La pinza original se retira: el soporte Sharpie va en el horn de J5 (disposicion.js · reemplazaPinza).
    spec.delete(spec.body("Moving_Jaw"))
    fija = spec.body("Fixed_Gripper")
    for g in spec.worldbody.find_all(mujoco.mjtObj.mjOBJ_GEOM):
        g.contype, g.conaffinity = 0, 0  # el brazo no choca con nada en esta prueba: sólo la punta toca la placa
    for g in fija.find_all(mujoco.mjtObj.mjOBJ_GEOM):
        g.rgba = [0, 0, 0, 0]  # la mordaza fija tampoco se ve: el soporte la reemplaza
    fija.explicitinertial = True
    fija.fullinertia = [np.nan] * 6  # el URDF trae el tensor completo de la mordaza: se reemplaza
    fija.mass, fija.ipos, fija.inertia = 1e-4, [0, 0, 0], [1e-8, 1e-8, 1e-8]
    # Soporte, marcador, webcam y escuadra con las masas y centros de disposicion.js (mm → m).
    cargas = list(h["carga"]) + [{"m": 0.060, "c": h["camara"]["posF"]}]
    if h["camara"].get("soporte"):
        cargas.append({"m": h["camara"]["soporte"]["m"], "c": h["camara"]["soporte"]["c"]})
    for i, c in enumerate(cargas):
        b = fija.add_body(name=f"carga_{i}", pos=[v * MM for v in c["c"]])
        b.explicitinertial = True
        b.mass, b.inertia = c["m"], [1e-6, 1e-6, 1e-6]
    for nombre, archivo, desplazado in (
        ("soporte", "sharpie_j5_soporte_sin.stl", 0),
        ("marcador", "sharpie_j5_marcador_sin.stl", 1),
    ):
        spec.add_mesh(name=nombre, file=os.path.join(MODELOS, archivo), scale=[MM] * 3)
        # El marcador sale 18 mm más que en el CAD (H = 52 mm); su malla termina plana donde va la punta, así que el
        # cuerpo se deja 16 mm atrás y abajo se agregan la nariz cónica y el fieltro (como en mundo.js).
        o = [-c * (-18 + 16) * MM * desplazado for c in h["eje"]]
        fija.add_geom(
            type=mujoco.mjtGeom.mjGEOM_MESH,
            meshname=nombre,
            pos=o,
            contype=0,
            conaffinity=0,
            rgba=[0.95, 0.55, 0.2, 1] if nombre == "soporte" else [0.75, 0.75, 0.78, 1],
            density=0,
        )
    # Nariz cónica (13 mm, Ø 8,4 → 2,8) y fieltro (Ø 1,8 × 3 mm) del Sharpie fino, sólo para verlos.
    t, e = np.array(h["punta"], float), -np.array(h["eje"], float)
    u = np.cross(e, [1.0, 0, 0]) if abs(e[0]) < 0.9 else np.cross(e, [0, 0, 1.0])
    u /= np.linalg.norm(u)
    w2 = np.cross(e, u)
    anillo = lambda c, rr: [c + rr * (np.cos(a) * u + np.sin(a) * w2) for a in np.linspace(0, 2 * np.pi, 24, endpoint=False)]  # noqa: E731
    vert = np.array(anillo(t + 3 * e, 1.4) + anillo(t + 16 * e, 4.2)) * MM
    spec.add_mesh(name="nariz", uservert=vert.ravel().tolist())
    fija.add_geom(type=mujoco.mjtGeom.mjGEOM_MESH, meshname="nariz", contype=0, conaffinity=0, density=0, rgba=[0.17, 0.17, 0.19, 1])
    vert = np.array(anillo(t, 0.75) + anillo(t + 3 * e, 0.9)) * MM
    spec.add_mesh(name="fieltro_visible", uservert=vert.ravel().tolist())
    fija.add_geom(
        type=mujoco.mjtGeom.mjGEOM_MESH, meshname="fieltro_visible", contype=0, conaffinity=0, density=0, rgba=[0.01, 0.01, 0.01, 1]
    )
    # Punta de fieltro: una esfera de Ø 1,2 mm en la punta, con contacto blando de rigidez dada (N/m).
    fija.add_site(name="punta", pos=[v * MM for v in h["punta"]], size=[0.0006, 0, 0])
    fija.add_geom(
        name="fieltro",
        type=mujoco.mjtGeom.mjGEOM_SPHERE,
        size=[0.0006, 0, 0],
        # El centro de la esfera va 0,6 mm detrás de la punta, sobre su eje: así lo más bajo del fieltro es la punta.
        pos=[(v - e * 0.6) * MM for v, e in zip(h["punta"], h["eje"])],
        contype=1,
        conaffinity=1,
        solref=[-rigidez_fieltro, -20.0],
        solimp=[0.99, 0.99, 0.0001, 0.5, 2],
        friction=[0.4, 0.005, 0.0001],
        condim=3,
        rgba=[0.02, 0.02, 0.02, 1],
        density=0,
    )
    # Mesa (z = −18 mm), MDF bajo el robot, banda y placa en el puesto (disposicion.js).
    w = spec.worldbody
    w.add_light(pos=[0.2, -0.6, 1.0], dir=[-0.2, 0.5, -1.0], diffuse=[0.9, 0.9, 0.9], type=mujoco.mjtLightType.mjLIGHT_DIRECTIONAL)
    w.add_geom(
        type=mujoco.mjtGeom.mjGEOM_BOX,
        size=[0.75, 0.35, 0.0125],
        pos=[0, -0.315, -0.0305],
        contype=0,
        conaffinity=0,
        rgba=[0.55, 0.56, 0.6, 1],
    )
    w.add_geom(
        type=mujoco.mjtGeom.mjGEOM_BOX,
        size=[0.08, 0.075, 0.009],
        pos=[0, -0.04, -0.009],
        contype=0,
        conaffinity=0,
        rgba=[0.66, 0.53, 0.35, 1],
    )
    w.add_geom(
        type=mujoco.mjtGeom.mjGEOM_BOX,
        size=[0.35, 0.05, 0.0365],
        pos=[-0.03, -0.3, 0.0185],
        contype=0,
        conaffinity=0,
        rgba=[0.12, 0.12, 0.13, 1],
    )
    cx, cy = (v * MM for v in pos["placa"]["centro"])
    zp = pos["zPlaca"] * MM
    w.add_geom(
        name="placa",
        type=mujoco.mjtGeom.mjGEOM_BOX,
        size=[pos["placa"]["largo"] * MM / 2, pos["placa"]["ancho"] * MM / 2, pos["placa"]["espesor"] * MM / 2],
        pos=[cx, cy, zp - pos["placa"]["espesor"] * MM / 2],
        contype=1,
        conaffinity=1,
        friction=[0.4, 0.005, 0.0001],
        rgba=[0.12, 0.43, 0.24, 1],
    )
    for p in pos["pads"]:
        w.add_geom(
            type=mujoco.mjtGeom.mjGEOM_CYLINDER,
            size=[0.002, 0.00003, 0],
            pos=[p["p"][0] * MM, p["p"][1] * MM, zp + 0.00003],
            contype=0,
            conaffinity=0,
            rgba=[0.82, 0.54, 0.27, 1],
        )
    # Servos STS3215 como actuadores de posición: par limitado al de bloqueo, ganancia kp [Propuesta].
    for n in BRAZO:
        j = spec.joint(n)
        j.armature, j.frictionloss = 0.02, 0.03  # [Propuesta]: reductora y rozamiento
        j.damping = [0.05, 0, 0]
        a = spec.add_actuator(name=n, target=n, trntype=mujoco.mjtTrn.mjTRN_JOINT)
        a.set_to_position(kp=kp, kv=kv_rel * 2 * np.sqrt(kp * 0.02))
        a.forcelimited = mujoco.mjtLimited.mjLIMITED_TRUE
        a.forcerange = [-PAR_BLOQUEO, PAR_BLOQUEO]
    m = spec.compile()
    return spec, m


def punta(m, d):
    return d.site_xpos[mujoco.mj_name2id(m, mujoco.mjtObj.mjOBJ_SITE, "punta")] / MM


def fuerza_contacto(m, d):
    """Fuerza normal total (N) entre el fieltro y la placa."""
    f, tot = np.zeros(6), 0.0
    g = mujoco.mj_name2id(m, mujoco.mjtObj.mjOBJ_GEOM, "fieltro")
    for i in range(d.ncon):
        c = d.contact[i]
        if g in (c.geom1, c.geom2):
            mujoco.mj_contactForce(m, d, i, f)
            tot += abs(f[0])
    return tot


def asentar(m, d, q, segundos):
    d.ctrl[:] = q
    for _ in range(int(segundos / m.opt.timestep)):
        mujoco.mj_step(m, d)


def mandada(m, q):
    """Punta que la app cree tener con la postura q (cinemática, sin física)."""
    d2 = mujoco.MjData(m)
    d2.qpos[:5] = q
    mujoco.mj_forward(m, d2)
    return punta(m, d2)


def bajar(m, d, b, v_mm_s, alcanzar=None):
    """Recorre las posturas de la bajada a v_mm_s. alcanzar(dz, dpar) → True detiene. Devuelve la serie."""
    par_cero = d.actuator_force.copy()
    serie = []
    n = int(0.25 / v_mm_s / m.opt.timestep)
    for k in range(1, len(b)):
        q0, q1 = np.array(b[k - 1]["q"]), np.array(b[k]["q"])
        for i in range(n):
            d.ctrl[:] = q0 + (q1 - q0) * (i + 1) / n
            mujoco.mj_step(m, d)
            if i % 20 == 0 or i == n - 1:
                dz = b[k - 1]["dz"] + (b[k]["dz"] - b[k - 1]["dz"]) * (i + 1) / n
                dpar = d.actuator_force - par_cero
                serie.append({"dz_mandado": dz, "fuerza": fuerza_contacto(m, d), "dpar": dpar.tolist(), "punta": punta(m, d).tolist()})
                if alcanzar and alcanzar(dz, dpar):
                    return serie
    return serie


def ensayar_pad(m, d, pad, umbral, v_mm_s=5.0, marcar_s=0.4):
    """1. Postura de inspección: cuánto se corre la punta (y con ella la webcam) por el peso.
    2. Postura 4 mm arriba → bajada a 5 mm/s mandando las posturas de la app → la «carga del servo» detecta el
       contacto (cambio del par respecto del que tenía en el aire) → se detiene y marca 0,4 s.
    Lo que la webcam de muñeca corrige es el corrimiento en la postura de inspección; lo que queda en la punta
    es la diferencia entre ese corrimiento y el de la postura de marcado."""
    qi = pad["inspeccion"]["q"]
    mujoco.mj_resetData(m, d)
    d.qpos[:5] = qi
    asentar(m, d, qi, 1.5)
    e_insp = punta(m, d) - mandada(m, qi)
    b = pad["bajada"]
    # Bajada en el aire (la placa no choca): cómo cambia la carga de cada servo sólo por la postura.
    g = mujoco.mj_name2id(m, mujoco.mjtObj.mjOBJ_GEOM, "placa")
    m.geom_contype[g] = m.geom_conaffinity[g] = 0
    mujoco.mj_resetData(m, d)
    d.qpos[:5] = b[0]["q"]
    asentar(m, d, b[0]["q"], 1.5)
    aire = bajar(m, d, b, v_mm_s)
    m.geom_contype[g] = m.geom_conaffinity[g] = 1
    ref_dz = np.array([x["dz_mandado"] for x in aire])
    ref = np.array([x["dpar"] for x in aire])
    # Bajada de verdad: el contacto es lo que la carga se aparta de la bajada en el aire.
    mujoco.mj_resetData(m, d)
    d.qpos[:5] = b[0]["q"]
    asentar(m, d, b[0]["q"], 1.5)
    hundimiento = punta(m, d) - np.array(b[0]["punta"])  # error estático por gravedad, 4 mm sobre el pad (mm)
    detectado = None

    def alcanzar(dz, dpar):
        nonlocal detectado
        esperado = np.array([np.interp(-dz, -ref_dz, ref[:, j]) for j in range(ref.shape[1])])
        dif = np.abs(dpar - esperado)[1:4]
        if np.max(dif) > umbral:
            detectado = {
                "dz_mandado": dz,
                "fuerza": fuerza_contacto(m, d),
                "servo": BRAZO[1 + int(np.argmax(dif))],
                "dpar": float(np.max(dif)),
            }
            return True
        return False

    serie = bajar(m, d, b, v_mm_s, alcanzar)
    for x in serie:
        x["dpar_aire"] = [float(np.interp(-x["dz_mandado"], -ref_dz, ref[:, j])) for j in range(ref.shape[1])]
    base = {"k": pad["k"], "e_insp_mm": e_insp.tolist(), "hundimiento_mm": hundimiento.tolist(), "serie": serie}
    if not detectado:
        return {**base, "detectado": None}
    # Marca 0,4 s quieto en el punto de detección: fuerza y arrastre de la punta sobre el pad.
    p_ini, fuerzas = punta(m, d), []
    for _ in range(int(marcar_s / m.opt.timestep)):
        mujoco.mj_step(m, d)
        fuerzas.append(fuerza_contacto(m, d))
    p_fin = punta(m, d)
    e_marca = p_fin - mandada(m, d.ctrl.copy())
    return {
        **base,
        "detectado": detectado,
        "e_marca_mm": e_marca.tolist(),
        # Lo que queda después de la corrección de la webcam de muñeca (sólo en el plano de la placa).
        "residuo_xy_mm": float(np.hypot(*(e_marca - e_insp)[:2])),
        "fuerza_marcando_N": float(np.mean(fuerzas[len(fuerzas) // 2 :])),
        "arrastre_mm": float(np.hypot(*(p_fin - p_ini)[:2])),
    }


def resumen(res):
    det = [r for r in res if r["detectado"]]
    h = np.array([r["hundimiento_mm"] for r in res])
    ei = np.array([r["e_insp_mm"] for r in res])
    return {
        "detectados": f"{len(det)}/{len(res)}",
        "hundimiento_z_mm": float(np.mean(h[:, 2])),
        "corrimiento_xy_inspeccion_mm": float(np.mean(np.hypot(ei[:, 0], ei[:, 1]))),
        "residuo_xy_medio_mm": float(np.mean([r["residuo_xy_mm"] for r in det])) if det else None,
        "residuo_xy_max_mm": float(np.max([r["residuo_xy_mm"] for r in det])) if det else None,
        "fuerza_deteccion_N": float(np.mean([r["detectado"]["fuerza"] for r in det])) if det else None,
        "fuerza_marcando_N": float(np.mean([r["fuerza_marcando_N"] for r in det])) if det else None,
        "arrastre_mm": float(np.mean([r["arrastre_mm"] for r in det])) if det else None,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--kp", type=float, nargs="+", default=[30.0, 60.0, 120.0], help="ganancias de los servos a probar (N·m/rad) [Propuesta]"
    )
    ap.add_argument("--umbral", type=float, default=0.02, help="cambio de carga que detecta el contacto (N·m) [Propuesta]")
    ap.add_argument("--imagen", action="store_true")
    ap.add_argument("--solo-figuras", action="store_true", help="rehace las figuras con mujoco/resultados.json")
    a = ap.parse_args()
    pos = leer_json(os.path.join(AQUI, "posturas.json"))
    if a.solo_figuras:
        salida = leer_json(os.path.join(AQUI, "resultados.json"))
        kps = list(salida["por_kp"])
        kp_fig = kps[len(kps) // 2]
        _, m = construir(pos, float(kp_fig))
        figuras(m, pos, salida["por_kp"][kp_fig]["pads"], salida)
        return
    salida = {"umbral": a.umbral, "por_kp": {}}
    for kp in a.kp:
        _, m = construir(pos, kp)
        d = mujoco.MjData(m)
        # Los marcos coinciden con los de la app: la pinza fija en la postura de control.
        d.qpos[:5] = pos["control"]["q"]
        mujoco.mj_forward(m, d)
        pinza = d.xpos[mujoco.mj_name2id(m, mujoco.mjtObj.mjOBJ_BODY, "Fixed_Gripper")] / MM
        dif = float(np.linalg.norm(pinza - np.array(pos["control"]["pinza"])))
        dif_punta = float(np.linalg.norm(mandada(m, pos["pads"][0]["bajada"][0]["q"]) - np.array(pos["pads"][0]["bajada"][0]["punta"])))
        if dif > 0.1 or dif_punta > 0.1:
            raise SystemExit(f"El brazo de MuJoCo no coincide con el de la app ({dif:.3f} / {dif_punta:.3f} mm): no se sigue.")
        res = [ensayar_pad(m, d, p, a.umbral) for p in pos["pads"]]
        r = resumen(res)
        salida["por_kp"][str(kp)] = {"marcos_mm": [dif, dif_punta], "resumen": r, "pads": res}
        f = lambda v, n=2: "—" if v is None else f"{v:.{n}f}"  # noqa: E731
        print(
            f"kp {kp:5.0f} N·m/rad · marcos {dif:.4f} mm · contacto {r['detectados']} · hundimiento {f(r['hundimiento_z_mm'])} mm · "
            f"corrimiento en inspección {f(r['corrimiento_xy_inspeccion_mm'])} mm · tras corregir: medio {f(r['residuo_xy_medio_mm'])}, "
            f"máx {f(r['residuo_xy_max_mm'])} mm · fuerza al detectar {f(r['fuerza_deteccion_N'])} N, marcando {f(r['fuerza_marcando_N'])} N · "
            f"arrastre {f(r['arrastre_mm'], 3)} mm",
            flush=True,
        )
    with open(os.path.join(AQUI, "resultados.json"), "w", encoding="utf8") as fj:
        json.dump(salida, fj, indent=1)
    if a.imagen:
        kp_fig = a.kp[len(a.kp) // 2]
        _, m = construir(pos, kp_fig)
        figuras(m, pos, salida["por_kp"][str(kp_fig)]["pads"], salida)


def figuras(m, pos, res, salida):
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from PIL import Image

    d = mujoco.MjData(m)
    d.qpos[:5] = pos["pads"][2]["bajada"][16]["q"]
    mujoco.mj_forward(m, d)
    r = mujoco.Renderer(m, 540, 640)
    vistas = []
    # Vista general y acercamiento a la punta apoyada en el pad 3 (la punta del Sharpie tiene que verse).
    pad = np.array(pos["pads"][2]["p"]) * MM
    for lookat, dist, azim, elev in (([-0.03, -0.22, 0.08], 0.55, -120, -22), (pad + [0, 0, 0.012], 0.075, -150, -12)):
        cam = mujoco.MjvCamera()
        cam.lookat[:] = lookat
        cam.distance, cam.azimuth, cam.elevation = dist, azim, elev
        r.update_scene(d, cam)
        vistas.append(r.render())
    Image.fromarray(np.concatenate(vistas, axis=1)).save(os.path.join(RAIZ, "docs", "img", "estacion_29_mujoco.png"))
    r.close()
    s = res[2]["serie"]
    if not s:
        return
    fig, ax = plt.subplots(1, 3, figsize=(15, 3.8))
    dz = [x["dz_mandado"] for x in s]
    ax[0].plot(dz, [x["fuerza"] for x in s], color="#e67e22")
    ax[0].set_xlabel("altura mandada de la punta sobre el pad (mm)")
    ax[0].invert_xaxis()
    ax[0].set_ylabel("fuerza de contacto (N)")
    ax[0].set_title("Fieltro contra el pad")
    for i, n in enumerate(BRAZO[1:4]):
        ax[1].plot(dz, [x["dpar"][i + 1] - x["dpar_aire"][i + 1] for x in s], label=n)
    ax[1].axhline(0.02, color="k", lw=0.6, ls="--")
    ax[1].axhline(-0.02, color="k", lw=0.6, ls="--")
    ax[1].set_xlabel("altura mandada de la punta sobre el pad (mm)")
    ax[1].invert_xaxis()
    ax[1].set_ylabel("carga del servo menos la de la bajada en el aire (N·m)")
    ax[1].set_title("La «carga del servo» que detecta el contacto")
    ax[1].legend(fontsize=8)
    kps = sorted(float(k) for k in salida["por_kp"])
    rs = [salida["por_kp"][str(k)]["resumen"] for k in kps]
    ax[2].plot(kps, [-x["hundimiento_z_mm"] for x in rs], "o-", label="hundimiento de la punta (z)")
    ax[2].plot(kps, [x["corrimiento_xy_inspeccion_mm"] for x in rs], "s-", label="corrimiento lateral (xy)")
    ax[2].plot(kps, [x["residuo_xy_medio_mm"] for x in rs], "^-", label="lo que queda tras la webcam de muñeca")
    ax[2].axhline(0.5, color="k", lw=0.6, ls="--")
    ax[2].set_xscale("log")
    ax[2].set_xlabel("rigidez de los servos kp (N·m/rad)")
    ax[2].set_ylabel("mm")
    ax[2].set_title("El peso del brazo según la rigidez de los servos")
    ax[2].legend(fontsize=7)
    for a in ax:
        a.grid(True, lw=0.3)
    fig.tight_layout()
    fig.savefig(os.path.join(RAIZ, "docs", "img", "estacion_30_mujoco_contacto.png"), dpi=110)
    print("figuras: docs/img/estacion_29_mujoco.png, estacion_30_mujoco_contacto.png")


if __name__ == "__main__":
    main()
