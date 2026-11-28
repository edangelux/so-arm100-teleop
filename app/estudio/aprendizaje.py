"""Memoria de la IA de la estación: lo que aprende queda en disco y no se pierde al recargar la página.

  · ia/memoria/<clave>.json — modelos que aprenden en línea (error del brazo, detectores de anomalías,
    red de soldaduras), uno por efector y cámara externa.
  · ia/datos/campo.bin + campo.json — recortes de 96 × 96 px de la webcam de muñeca tomados al operar, con su
    etiqueta, para reentrenar la red convolucional (ia/cnn.py los suma a los del banco virtual).

Todo en la carpeta del proyecto (ia/memoria y ia/datos no se suben al repositorio).
"""
import base64
import json
import re
import threading

from .rutas import REPO

MEMORIA = REPO / 'ia' / 'memoria'
DATOS = REPO / 'ia' / 'datos'
MAX_MODELO = 2_000_000      # bytes de un modelo guardado
MAX_CAMPO = 5_000           # recortes de campo (≈ 140 MB; la laptop tiene 8 GB): pasado eso se dejan de guardar
LADO = 96
_cerrojo = threading.Lock()


def _clave(clave):
    clave = str(clave)
    if not re.fullmatch(r'[a-z0-9][a-z0-9_-]{0,80}', clave):
        raise RuntimeError('Clave de memoria no válida.')
    return clave


def leer(clave):
    ruta = MEMORIA / f'{_clave(clave)}.json'
    if not ruta.is_file():
        return None
    try:
        return json.loads(ruta.read_text(encoding='utf-8'))
    except (json.JSONDecodeError, OSError):
        return None


def guardar(clave, datos):
    texto = json.dumps(datos, ensure_ascii=False, separators=(',', ':'))
    if len(texto.encode()) > MAX_MODELO:
        raise RuntimeError('El modelo es demasiado grande para la memoria.')
    MEMORIA.mkdir(parents=True, exist_ok=True)
    ruta = MEMORIA / f'{_clave(clave)}.json'
    tmp = ruta.with_suffix('.tmp')
    with _cerrojo:
        tmp.write_text(texto, encoding='utf-8')
        tmp.replace(ruta)      # atómico: un corte a mitad no deja un archivo roto
    return {'ok': True, 'bytes': len(texto)}


def _indice():
    ruta = DATOS / 'campo.json'
    if ruta.is_file():
        try:
            return json.loads(ruta.read_text(encoding='utf-8'))
        except (json.JSONDecodeError, OSError):
            pass
    return {'tam': LADO, 'clases': ['centrado', 'corrido', 'sin marca'], 'tolerancia': 0.5, 'muestras': []}


def agregar_muestra(d):
    """Agrega un recorte RGB de 96 × 96 (base64) con su etiqueta. Mantiene campo.bin y campo.json alineados."""
    img = base64.b64decode(str(d.get('img', '')), validate=True)
    if len(img) != LADO * LADO * 3:
        raise RuntimeError(f'El recorte debe ser RGB de {LADO} × {LADO}.')
    clase = int(d['clase'])
    if clase not in (0, 1, 2):
        raise RuntimeError('Clase no válida.')
    dpx = d.get('dPx')
    if clase == 2:
        dpx = None
    elif not (isinstance(dpx, list) and len(dpx) == 2 and all(isinstance(v, (int, float)) and abs(v) < LADO for v in dpx)):
        raise RuntimeError('dPx no válido.')
    m = {
        'origen': 'campo',
        'efector': re.sub(r'[^a-z0-9-]', '', str(d.get('efector', '')))[:40] or 'desconocido',
        'mmPx': float(d['mmPx']),
        'dPx': [float(v) for v in dpx] if dpx else None,
        'punto': True if clase != 2 else None,
        'desvio': None if d.get('desvio') is None else float(d['desvio']),
        'clase': clase,
        'dudosa': bool(d.get('dudosa', False)),
        # Sólo en la simulación: la clase verdadera, para medir qué tan buenas son las etiquetas de campo.
        'claseReal': None if d.get('claseReal') is None else int(d['claseReal']),
    }
    with _cerrojo:
        indice = _indice()
        if len(indice['muestras']) >= MAX_CAMPO:
            return {'ok': False, 'total': len(indice['muestras']), 'motivo': 'lleno'}
        DATOS.mkdir(parents=True, exist_ok=True)
        binario = DATOS / 'campo.bin'
        # Si un corte dejó el binario más largo que el índice, se recorta antes de escribir.
        largo = len(indice['muestras']) * LADO * LADO * 3
        with open(binario, 'ab') as f:
            f.truncate(largo)
            f.seek(largo)
            f.write(img)
        indice['muestras'].append(m)
        tmp = DATOS / 'campo.json.tmp'
        tmp.write_text(json.dumps(indice, ensure_ascii=False), encoding='utf-8')
        tmp.replace(DATOS / 'campo.json')
        return {'ok': True, 'total': len(indice['muestras'])}


def resumen():
    muestras = _indice()['muestras']
    modelos = sorted(p.stem for p in MEMORIA.glob('*.json')) if MEMORIA.is_dir() else []
    return {'modelos': modelos, 'campo': len(muestras), 'campoUtiles': sum(not m['dudosa'] for m in muestras)}
