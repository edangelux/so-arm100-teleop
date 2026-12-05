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
| `imprimir/` | STL en milímetros: piezas de la estación; `ef_mar_v3/`, `soportes/` y `anteriores/` |
| `step/` | En STEP, para Fusion, FreeCAD u Onshape: la estación completa (`Estacion_marcado_completa.step`, 16,5 MB: mesa, MDF, banda, sensores, servos, soportes, rampa, cajas, robot con el soporte Sharpie) y el acople ACR-J5 |
| `planos/` | Plano general y planos F01–F15 de las piezas hechas a mano; vistas de la estación en PNG |
| `acople_cr/` | Parámetros, masas y comprobaciones del ACR-J5 (`acople_cr.json`) y dos imágenes |
| `piezas_estacion.json` | Lista de piezas: compradas (C01–C16) y fabricadas (F01–F15) |

## Piezas impresas

### Soporte de la webcam de muñeca

Hay dos maneras de llevar la webcam en la muñeca. Se usa **una** de las dos.

| Opción | Archivo | Material y masa | Cómo se imprime |
|---|---|---|---|
| A. Soporte Sharpie en J5 (la pieza de Eddy, sin modificar) | `imprimir/Soporte_Sharpie_J5.stl` | PETG, 33,7 cm³, 60 × 40 × 30 mm | Ya existe impreso; el STL queda por si hay que repetirlo. Se apoya sobre su cara plana grande |
| **A. Escuadra** sobre el soporte Sharpie | `imprimir/Escuadra_webcam_J5.stl` | ABS o PETG, 11,5 g | De costado, **sin soportes**, pared mínima 2,2 mm, 60–90 min *[estimado]* |
| **B. Acople ACR-J5** (cambio rápido): base con la cuna de la webcam | `imprimir/ACR-J5_base.stl` | PETG, 27,1 g (28,4 cm³) | Ver la nota de orientación abajo |
| B. Porta-herramienta Sharpie del ACR-J5 | `imprimir/ACR-J5_porta_sharpie.stl` | PETG, 12,2 g (12,8 cm³) | Ver la nota de orientación abajo |

**Opción A (escuadra).** El soporte Sharpie se atornilla sin cambios al horn de J5 con 4 separadores de nylon
M3 × 3 mm. La escuadra abraza el tubo Ø40 del soporte con 2 bridas que pasan por sus canales (4,5 × 2 mm), del
lado contrario al horn. La webcam va de espaldas en la U con 2 bridas más. En el programa, J5 trabaja a +20°
para que el marcador no roce la muñeca.

**Opción B (ACR-J5).** La base queda fija en J5 con la webcam atornillada; el porta-Sharpie se cambia con
2 pasadores de acero Ø3 × 10, un inserto térmico M3 y un tornillo M3 moleteado. El marcador (Ø12,3) se aprieta
con un prisionero M3. En CAD el marcador no toca la muñeca con J5 entre −35° y +35°.

En la aplicación (pestaña Estación, efector «Acople de cambio rápido ACR-J5») la base se ve naranja, con la
cuna de la webcam en la punta del brazo, y el porta-Sharpie se ve azul. Son estos dos STL, idénticos a los de
`app/web/modelos/estacion/acople_cr_*.stl`. Imagen: `acople_cr/acople_cr_montado.png`.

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

### Efector EF-MAR v3 (alternativa al soporte Sharpie)

Efector de marcado con carro de resorte y microinterruptor Omron D2F (S4) que avisa cuando la punta toca. Se
usa en lugar del soporte Sharpie. Detalles y lista de compras en `cad/efectores/EF-MAR.md` (fuera del
repositorio) y en [docs/22](../../docs/22-estacion-soldadura.md). PETG o ABS, boquilla de 0,4 mm,
4 perímetros, 40 % de relleno.

| Archivo (`imprimir/ef_mar_v3/`) | Volumen | Orientación | Soportes |
|---|---|---|---|
| `EF-MAR_v3_base.stl` | 19,1 cm³ | Cara delantera sobre la cama | Sí, bajo la placa del acople |
| `EF-MAR_v3_carro.stl` | 13,3 cm³ | Cara delantera sobre la cama | No (sólo puentes cortos) |
| `EF-MAR_v3_soporte_S4.stl` | 1,0 cm³ | Placa del D2F sobre la cama | No |
| `EF-MAR_leva_S4.stl` | 0,2 cm³ | Plana | No |
| `EF-MAR_perilla_x2.stl` | 0,3 cm³ | Plana; se imprimen **2** | No |
| `EF-MAR_galga_saliente.stl` | 4,7 cm³ | De pie | No. Es una herramienta para ajustar el saliente; no va en el brazo |

### Soportes de sensores y servos (diseño anterior de la celda)

En la estación actual estos soportes se hacen a mano con bajalenguas (planos F02–F08). Los STL quedan por si se
prefiere imprimirlos.

| Archivo (`imprimir/soportes/`) | Para qué | Volumen | Caja (mm) |
|---|---|---|---|
| `Soporte_LJ12A3.stl` | Sensor inductivo M12 LJ12A3-4-Z/BX | 4,3 cm³ | 26 × 28 × 24 |
| `Soporte_E18-D80NK.stl` | Sensor infrarrojo E18-D80NK | 17,2 cm³ | 40 × 87 × 26 |
| `Soporte_SG90.stl` | Servo SG90 (tope, sujetador o desviador) | 7,4 cm³ | 26 × 32 × 40 |

### Versiones anteriores

Quedan como registro; no hacen falta para armar la estación. `imprimir/anteriores/`:

| Archivo | Qué es |
|---|---|
| `EF-MAR_v2/` (6 STL) | EF-MAR v2: base, carro, leva y tres variantes del soporte del D2F. La v3 la reemplaza |
| `EF-MAR_v1.stl`, `EF-MAR_v0.stl` | Primeras versiones del efector de marcado |
| `EF-SOL_v0.stl` | Efector de soldadura con cautín Pinecil |
| `EF-PIN_v0.stl` | Efector de pintura |
| `Separador_Sharpie_corregido.stl` | Separador de la variante «Sharpie corregido» (agujeros girados 45°), que quedó sólo como comparación |
| `cupon_interfaz_mordaza.stl` | Cupón para probar el ajuste en las orejas de la mordaza antes de imprimir un efector |
| `estacion_impresa/` | Dedo del tope, palanca del sujetador, rampa de salida y compuerta del desviador en versión impresa. La estación actual los hace a mano (planos F07, F09, F10 y F11) |
| `descartadas/` | Cuna y base de la webcam con bisagra, y pinza del endoscopio. Se descartaron (la cámara quedaba sin dónde fijarse; el endoscopio se cambió por la webcam) |

**Todos los STL de efectores** (EF-MAR, EF-SOL, EF-PIN, cupón) están en el sistema de la pinza o de la pieza:
hay que orientarlos en el laminador antes de imprimir. Ninguno se ha impreso todavía.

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
