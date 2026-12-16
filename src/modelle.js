// Modelle aus Blender (GLB). In der Einzeldatei liegen sie als Base64 in window.__VW_ASSETS.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const NAMEN = ['hauer', 'bot', 'kartusche', 'bolzengeraet', 'hammer', 'sprengladung'];
export const M = {};

async function puffer(name) {
  const eingebettet = typeof window !== 'undefined' && window.__VW_ASSETS && window.__VW_ASSETS[name];
  if (eingebettet) {
    const bin = atob(eingebettet); const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  const r = await fetch(`assets/${name}.glb`);
  return r.arrayBuffer();
}

export async function modelleLaden() {
  const lader = new GLTFLoader();
  await Promise.all(NAMEN.map(async (n) => {
    const buf = await puffer(n);
    const gltf = await new Promise((ok, fehl) => lader.parse(buf, '', ok, fehl));
    gltf.scene.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true; o.receiveShadow = true;
        const m = o.material;
        if (m && m.name === 'Visier_Glas') { m.transparent = true; m.opacity = 0.22; m.depthWrite = false; }
      }
    });
    M[n] = gltf.scene;
  }));
}

export function teil(wurzel, name) {
  let f = null; wurzel.traverse((o) => { if (!f && o.name === name) f = o; }); return f;
}

export function klonen(name) { return M[name].clone(true); }

// Materialien eines Klons eigenständig machen (für Färben/Ausblenden)
export function eigeneMaterialien(o) {
  o.traverse((m) => { if (m.isMesh) m.material = m.material.clone(); });
}
