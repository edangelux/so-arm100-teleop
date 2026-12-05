# Estación de marcado y soldadura: paquete para fabricar

Archivos para construir la estación del SO-ARM100 que se describe en
[docs/22-estacion-soldadura.md](../../docs/22-estacion-soldadura.md). Sólo trae lo que hace falta en el taller:
STL para imprimir, STEP para otros programas de CAD y planos en PDF. Los modelos de SolidWorks quedan fuera
del repositorio.

> **Estado:** nada de esto está impreso ni armado todavía. Todo se comprobó en CAD y en el gemelo digital
> de la aplicación. Las medidas marcadas *[por verificar]* hay que tomarlas antes de imprimir.

## Qué hay en cada carpeta

| Carpeta | Contenido |
|---|---|
| `imprimir/` | STL listos para el laminador (milímetros) |
| `step/` | El acople ACR-J5 en STEP, para Fusion, FreeCAD u Onshape |
| `planos/` | Plano general y planos F01–F15 de las piezas hechas a mano; vistas de la estación en PNG |
| `acople_cr/` | Parámetros, masas y comprobaciones del ACR-J5 (`acople_cr.json`) y dos imágenes |
| `piezas_estacion.json` | Lista de piezas: compradas (C01–C16) y fabricadas (F01–F15) |

## Piezas impresas

### Soporte de la webcam de muñeca

Hay dos maneras de llevar la webcam en la muñeca. Se usa **una** de las dos.

| Opción | Archivo | Material y masa | Cómo se imprime |
|---|---|---|---|
| **A. Escuadra** sobre el soporte Sharpie que ya existe | `imprimir/Escuadra_webcam_J5.stl` | ABS o PETG, 11,5 g | De costado, **sin soportes**, pared mínima 2,2 mm, 60–90 min *[estimado]* |
| **B. Acople ACR-J5** (cambio rápido): base con la cuna de la webcam | `imprimir/ACR-J5_base.stl` | PETG, 27,1 g (28,4 cm³) | Ver la nota de orientación abajo |
| B. Porta-herramienta Sharpie del ACR-J5 | `imprimir/ACR-J5_porta_sharpie.stl` | PETG, 12,2 g (12,8 cm³) | Ver la nota de orientación abajo |

**Opción A (escuadra).** El soporte Sharpie se atornilla sin cambios al horn de J5 con 4 separadores de nylon
M3 × 3 mm. La escuadra abraza el tubo Ø40 del soporte con 2 bridas que pasan por sus canales (4,5 × 2 mm), del
lado contrario al horn. La webcam va de espaldas en la U con 2 bridas más. En el programa, J5 trabaja a +20°
para que el marcador no roce la muñeca.

**Opción B (ACR-J5).** La base queda fija en J5 con la webcam atornillada; el porta-Sharpie se cambia con
2 pasadores de acero Ø3 × 10, un inserto térmico M3 y un tornillo M3 moleteado. El marcador (Ø12,3) se aprieta
con un prisionero M3. En CAD el marcador no toca la muñeca con J5 entre −35° y +35°.

**Orientación del ACR-J5.** Los dos STL del acople están en el sistema de la pinza, no apoyados sobre la cama.
Hay que girarlos en el laminador para dejar la cara plana más grande abajo y revisar los voladizos antes de
imprimir.

**Medida de la webcam.** La U de la escuadra mide 24 mm por dentro, para una webcam de 70 × 24 × 22 mm con la
espalda plana *[por verificar con la webcam real]*. Si es distinta, se ajusta la U a la medida real + 0,4 mm.
Antes de imprimir conviene comprobar que la webcam enfoca a 4–5 cm (con cinta junto al soporte y la cámara de
Windows abierta).

### Soporte de la webcam externa

| Archivo | Masa | Cuándo |
|---|---|---|
| `imprimir/Soporte_C270.stl` | 14,5 g | Sólo con la opción «segunda webcam en el perfil». Con el celular en trípode no hace falta |

## Piezas hechas a mano

El resto de la estación se arma con bajalenguas (150 × 18 × 1,8 mm), palitos de helado, MDF, cartón, silicona
caliente y bridas. Cada pieza tiene su plano acotado en `planos/`:

| Plano | Pieza |
|---|---|
| `00_Plano_general_estacion.pdf` | Vista general con la posición de cada elemento |
| F01 | Base elevadora de MDF |
| F02 | Soporte del sensor capacitivo S1 |
| F03 | Columna del sensor inductivo S2 |
| F04, F05 | Postes de la barrera de luz S3 (derecho e izquierdo) |
| F06, F07 | Soporte del servo del tope; brazo y dedo del tope |
| F08, F09 | Repisa del servo del sujetador; palanca del sujetador |
| F10 | Rampa de salida |
| F11 | Compuerta del desviador |
| F12 | Cajas de salida (aprobadas y rechazo) |
| F14 | Ménsula y poste del servo del desviador |
| F15 | Placa del servo del desviador |

Las compras (sensores, servos SG90, Arduino Mega, tornillería) están en `piezas_estacion.json`, con su
referencia.
