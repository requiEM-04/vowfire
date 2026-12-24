// Dateien laden: vom Server oder (Einzeldatei) aus window.__VW_ASSETS (Base64)
import * as THREE from 'three';

export async function rohdaten(datei) {
  const eingebettet = typeof window !== 'undefined' && window.__VW_ASSETS && window.__VW_ASSETS[datei];
  if (eingebettet) {
    const bin = atob(eingebettet), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  const r = await fetch(`assets/${datei}?v=0.11.0`);
  if (!r.ok) throw new Error(`${datei} fehlt (${r.status})`);
  return r.arrayBuffer();
}

// Bild außerhalb des Hauptfadens entpacken; Alpha bleibt unverrechnet (trägt bei der Licht-Textur den Schmutz)
export async function textur(datei, { srgb = true, kacheln = true, mip = true, aniso = 4 } = {}) {
  const bild = await createImageBitmap(new Blob([await rohdaten(datei)], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'flipY' });
  const t = new THREE.Texture(bild); t.flipY = false; t.premultiplyAlpha = false;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = kacheln ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true;
  t.name = datei; return t;
}
