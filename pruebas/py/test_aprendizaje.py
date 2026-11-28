"""Memoria de la IA de la estación (app/estudio/aprendizaje.py): modelos y fotos de campo en disco."""
import base64
import json

import pytest

from estudio import aprendizaje


@pytest.fixture
def carpeta(tmp_path, monkeypatch):
    monkeypatch.setattr(aprendizaje, 'MEMORIA', tmp_path / 'memoria')
    monkeypatch.setattr(aprendizaje, 'DATOS', tmp_path / 'datos')
    return tmp_path


def img(valor=7):
    return base64.b64encode(bytes([valor]) * (96 * 96 * 3)).decode()


def test_guarda_y_recupera_un_modelo(carpeta):
    assert aprendizaje.leer('estacion__sharpie-j5__celular') is None
    aprendizaje.guardar('estacion__sharpie-j5__celular', {'errorBrazo': {'x': [[1, 2]], 'y': [[0.1, 0.2]]}})
    assert aprendizaje.leer('estacion__sharpie-j5__celular')['errorBrazo']['x'] == [[1, 2]]
    assert aprendizaje.resumen()['modelos'] == ['estacion__sharpie-j5__celular']
    assert not list((carpeta / 'memoria').glob('*.tmp'))


@pytest.mark.parametrize('clave', ['../fuera', 'a/b', '', 'MAYUS', 'x' * 90])
def test_rechaza_claves_que_salen_de_la_carpeta(carpeta, clave):
    with pytest.raises(RuntimeError):
        aprendizaje.guardar(clave, {})
    with pytest.raises(RuntimeError):
        aprendizaje.leer(clave)


def test_rechaza_un_modelo_demasiado_grande(carpeta):
    with pytest.raises(RuntimeError):
        aprendizaje.guardar('grande', {'v': 'x' * (aprendizaje.MAX_MODELO + 1)})


def test_las_fotos_de_campo_quedan_alineadas_con_sus_etiquetas(carpeta):
    r1 = aprendizaje.agregar_muestra({'img': img(1), 'clase': 0, 'dPx': [3.5, -1], 'mmPx': 0.05, 'efector': 'acople-cr', 'desvio': 0.18})
    r2 = aprendizaje.agregar_muestra({'img': img(2), 'clase': 2, 'dPx': [9, 9], 'mmPx': 0.05, 'dudosa': True, 'claseReal': 2})
    assert (r1['total'], r2['total']) == (1, 2)
    datos = (carpeta / 'datos' / 'campo.bin').read_bytes()
    assert len(datos) == 2 * 96 * 96 * 3 and datos[0] == 1 and datos[-1] == 2
    m = json.loads((carpeta / 'datos' / 'campo.json').read_text(encoding='utf-8'))['muestras']
    assert m[0]['dPx'] == [3.5, -1.0] and m[0]['origen'] == 'campo' and m[0]['punto'] is True
    assert m[1]['dPx'] is None and m[1]['punto'] is None and m[1]['dudosa'] is True
    assert aprendizaje.resumen()['campo'] == 2 and aprendizaje.resumen()['campoUtiles'] == 1


def test_un_binario_mas_largo_que_el_indice_se_recorta(carpeta):
    aprendizaje.agregar_muestra({'img': img(1), 'clase': 2, 'mmPx': 0.05})
    with open(carpeta / 'datos' / 'campo.bin', 'ab') as f:
        f.write(b'\x09' * 1000)      # un corte a mitad de una escritura
    aprendizaje.agregar_muestra({'img': img(3), 'clase': 2, 'mmPx': 0.05})
    datos = (carpeta / 'datos' / 'campo.bin').read_bytes()
    assert len(datos) == 2 * 96 * 96 * 3 and datos[96 * 96 * 3] == 3


@pytest.mark.parametrize('malo', [
    {'img': base64.b64encode(b'abc').decode(), 'clase': 0, 'dPx': [0, 0], 'mmPx': 0.05},
    {'img': img(), 'clase': 5, 'mmPx': 0.05},
    {'img': img(), 'clase': 1, 'dPx': None, 'mmPx': 0.05},
    {'img': img(), 'clase': 0, 'dPx': [500, 0], 'mmPx': 0.05},
])
def test_rechaza_fotos_mal_formadas(carpeta, malo):
    with pytest.raises((RuntimeError, ValueError)):
        aprendizaje.agregar_muestra(malo)
    assert aprendizaje.resumen()['campo'] == 0
