// Memoria de la IA de la estación: lo aprendido se guarda en el servidor (ia/memoria/ e ia/datos/campo.*) y se
// recupera al volver a abrir la app. Sin servidor (pruebas, página suelta) todo sigue funcionando, sin memoria.

// Clave de lo aprendido con un efector y una cámara externa: si cambia cualquiera de los dos, es otro modelo.
export const claveMemoria = (tipo, efector, camara) => `${tipo}__${efector}__${camara}`.toLowerCase().replace(/[^a-z0-9_-]/g, '-');

const json = async (r) => {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

export const Memoria = {
  disponible: typeof fetch === 'function' && typeof location !== 'undefined',

  async leer(clave) {
    if (!this.disponible) return null;
    try {
      return (await json(await fetch(`/api/aprendizaje/${clave}`))).datos ?? null;
    } catch {
      return null;
    }
  },

  async guardar(clave, datos) {
    if (!this.disponible) return false;
    try {
      await json(await fetch('/api/aprendizaje/guardar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clave, datos }) }));
      return true;
    } catch {
      return false;
    }
  },

  // Recorte de la webcam de muñeca (RGBA de lado × lado) con su etiqueta, para reentrenar la red convolucional.
  async muestra(rgba, lado, etiqueta) {
    if (!this.disponible) return null;
    try {
      const rgb = new Uint8Array(lado * lado * 3);
      for (let j = 0; j < lado * lado; j++) { rgb[3 * j] = rgba[4 * j]; rgb[3 * j + 1] = rgba[4 * j + 1]; rgb[3 * j + 2] = rgba[4 * j + 2]; }
      let b = '';
      for (let j = 0; j < rgb.length; j += 0x8000) b += String.fromCharCode(...rgb.subarray(j, j + 0x8000));
      return await json(await fetch('/api/aprendizaje/muestra', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ img: btoa(b), ...etiqueta }) }));
    } catch {
      return null;
    }
  },

  async resumen() {
    if (!this.disponible) return null;
    try {
      return await json(await fetch('/api/aprendizaje'));
    } catch {
      return null;
    }
  },
};

// Etiqueta de campo de un punto de tinta, como se haría con el brazo real (allí no se sabe la verdad): se
// aceptan sólo las fotos en que el método clásico y la red convolucional coinciden; las otras quedan como
// «dudosas» (se guardan, pero no se usan para entrenar hasta que alguien las revise).
//   clasico: { pad: {u, v} | null, punto: {u, v} | null } (px de la imagen)
//   cnn: { prob, du, dv } | null (desvío del punto respecto del pad, px)    tolPx: diferencia aceptada (px)
// La etiqueta de posición es la del método clásico (centro del pad y del punto por ajuste de círculo).
export function etiquetaCampo(clasico, cnn, mmPx, tolerancia, tolPx) {
  if (!cnn || !clasico.pad) return null;
  const hayC = !!clasico.punto, hayN = cnn.prob > 0.5;
  if (!hayC) return { clase: 2, dPx: null, desvio: null, dudosa: hayN };
  const dPx = [clasico.punto.u - clasico.pad.u, clasico.punto.v - clasico.pad.v];
  const desvio = Math.hypot(...dPx) * mmPx;
  const dudosa = !hayN || Math.hypot(dPx[0] - cnn.du, dPx[1] - cnn.dv) > tolPx;
  return { clase: desvio <= tolerancia ? 0 : 1, dPx, desvio, dudosa };
}
