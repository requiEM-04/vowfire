// Modelle aus Blender (GLB). In der Einzeldatei liegen sie als Base64 in window.__VW_ASSETS (siehe laden.js).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rohdaten } from './laden.js?v=0.11.0';
import { probenMaterial, neueProbe } from './material.js?v=0.11.0';

const NAMEN = ['hauer', 'dorn', 'senkblei', 'bot', 'kartusche', 'bolzengeraet', 'hammer', 'sprengladung', 'daempfer', 'koeder', 'echolot', 'stimmgabel', 'blende', 'projektor', 'schranke', 'brennglas', 'kern', 'ramme', 'schott', 'nadel', 'koloss'];
const LEUCHTEN = 7; // Stärke der leuchtenden Stellen (Visier, Anzeigen)
export const M = {};
let BOT = null; const GEWEHR = {}, RUEST = {};

export async function modelleLaden() {
  const lader = new GLTFLoader();
  await Promise.all(NAMEN.map(async (n) => {
    const buf = await rohdaten(n + '.glb');
    const gltf = await new Promise((ok, fehl) => lader.parse(buf, '', ok, fehl));
    gltf.scene.updateMatrixWorld(true); gltf.scene.traverse((o) => { if (o.isMesh && o.material.map) o.material.map.anisotropy = 4; });
    M[n] = gltf.scene;
  }));
  BOT = botVorlage(); for (const n of ['hauer', 'dorn', 'senkblei']) GEWEHR[n] = gewehrVorlage(M[n]);
  for (const n of ['ramme', 'schott', 'nadel', 'koloss']) ruestVorlage(n);
}

export function teil(wurzel, name) {
  let f = null; wurzel.traverse((o) => { if (!f && o.name === name) f = o; }); return f;
}

// Klon mit eigenem Licht. probe = gemeinsame Licht-Uniforms (z. B. alles in der Hand), sonst eigene
export function klonen(name, probe = neueProbe(), akzent = null) {
  const g = M[name].clone(true), mats = new Map(); g.userData.probe = probe;
  g.traverse((o) => {
    if (!o.isMesh) return; const alt = o.material; o.castShadow = false; o.receiveShadow = true;
    if (alt.name === 'Visier_Glas') { o.material = new THREE.MeshStandardMaterial({ name: 'Visier_Glas', color: 0x0a1210, roughness: 0.04, metalness: 0.2, transparent: true, opacity: 0.16, depthWrite: false }); o.renderOrder = 5; o.receiveShadow = false; return; }
    if (!mats.has(alt)) mats.set(alt, probenMaterial(alt, { probe, leuchten: LEUCHTEN, akzent })); o.material = mats.get(alt);
  });
  return g;
}
export function freigeben(g) { g.traverse((o) => { if (o.isMesh) o.material.dispose(); }); }

// ---------- Gegner: neun starre Teile in ein Netz mit Knochen verschmelzen (1 Zeichenaufruf statt 9) ----------
function botVorlage() {
  const teile = [], geos = []; let mat = null;
  M.bot.traverse((o) => {
    if (o === M.bot || !o.name) return;
    const i = teile.length; teile.push({ name: o.name, vater: teile.findIndex((t) => t.name === (o.parent && o.parent.name)), pos: o.position.clone(), rot: o.quaternion.clone(), welt: o.matrixWorld.clone() });
    if (!o.isMesh) return; mat = o.material;
    const g = o.geometry.clone(); for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n); g.applyMatrix4(o.matrixWorld);
    const n = g.attributes.position.count, idx = new Uint8Array(n * 4), gew = new Uint8Array(n * 4); for (let k = 0; k < n; k++) { idx[k * 4] = i; gew[k * 4] = 255; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(gew, 4, true)); geos.push(g);
  });
  const geo = mergeGeometries(geos); geos.forEach((g) => g.dispose());
  return { teile, geo, mat, invers: teile.map((t) => t.welt.clone().invert()) };
}
// Umriss für die Klopfprobe: Kanten glühen, Flächen fast durchsichtig, durch Wände sichtbar
export function umrissMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uA: { value: 0 }, uZeit: { value: 0 }, uF: { value: new THREE.Color(0xff6a1a) } },
    vertexShader: `#include <common>\n#include <skinning_pars_vertex>\nvarying vec3 vN, vV; varying float vY;
      void main(){ #include <skinbase_vertex>\n#include <beginnormal_vertex>\n#include <skinnormal_vertex>\n#include <begin_vertex>\n#include <skinning_vertex>
        vec4 mv = modelViewMatrix * vec4( transformed, 1.0 ); vN = normalMatrix * objectNormal; vV = -mv.xyz; vY = transformed.y; gl_Position = projectionMatrix * mv; }`.replace('{ #include', '{\n#include'),
    fragmentShader: `uniform float uA, uZeit; uniform vec3 uF; varying vec3 vN, vV; varying float vY;
      void main(){ float k = pow( 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) ), 2.2 ); float l = 0.7 + 0.3 * sin( vY * 60.0 - uZeit * 9.0 ); gl_FragColor = vec4( ( uF * ( 0.14 * l + k * 0.95 ) + ( uF * 0.35 + 0.18 ) * k * k ) * uA, min( 0.8, 0.12 + k * 1.1 ) * uA ); }`,
  });
}
export function botBauen(farbe = null) {
  const V = BOT, wurzel = new THREE.Group(), p = {}, knochen = V.teile.map((t) => { const b = new THREE.Bone(); b.name = t.name; b.position.copy(t.pos); b.quaternion.copy(t.rot); p[t.name] = b; return b; });
  V.teile.forEach((t, i) => (t.vater >= 0 ? knochen[t.vater] : wurzel).add(knochen[i]));
  const mat = probenMaterial(V.mat, { leuchten: LEUCHTEN, treffer: true }); if (farbe) mat.color.setHex(farbe);
  const skelett = new THREE.Skeleton(knochen, V.invers), netz = (m) => { const n = new THREE.SkinnedMesh(V.geo, m); n.bind(skelett, new THREE.Matrix4()); n.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5); wurzel.add(n); return n; };
  const n = netz(mat); n.receiveShadow = true; const umriss = netz(umrissMaterial()); umriss.renderOrder = 20; umriss.visible = false;
  return { wurzel, p, netz: n, mat, umriss, skelett, bindeAn: netz, weg() { mat.dispose(); umriss.material.dispose(); skelett.dispose(); } };
}

// ---------- Gewehr in der Hand der Gegner: alles in einem Netz ----------
const schlank = (g) => { for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n)) g.deleteAttribute(n); return g; };
function gewehrVorlage(quelle) {
  const geos = []; let mat = null, muendung = new THREE.Vector3(); quelle.traverse((o) => { if (o.name === 'muendung') o.getWorldPosition(muendung); if (!o.isMesh || o.name === 'visier_glas') return; mat = o.material; geos.push(schlank(o.geometry.clone()).applyMatrix4(o.matrixWorld)); });
  return { geo: mergeGeometries(geos), mat, muendung };
}
export function gewehrBauen(probe, name = 'hauer') {
  const G = GEWEHR[name], m = new THREE.Mesh(G.geo, probenMaterial(G.mat, { probe })); m.receiveShadow = true; const e = new THREE.Object3D(); e.name = 'muendung'; e.position.copy(G.muendung); m.add(e); return { netz: m, muendung: e, weg() { m.material.dispose(); } };
}

// ---------- Ausrüstung der besonderen Gegner: ein Netz am selben Skelett, dazu Waffe und Schild einzeln ----------
function ruestVorlage(name) {
  const geos = [], R = RUEST[name] = { schild: null, mat: null };
  M[name].traverse((o) => {
    if (o.name === 'waffe') GEWEHR[name] = gewehrVorlage(o);
    if (!o.isMesh || o.name === 'waffe') return; R.mat = o.material; const g = schlank(o.geometry.clone()).applyMatrix4(o.matrixWorld); if (o.name === 'schild') { R.schild = g; return; }
    const i = BOT.teile.findIndex((t) => t.name === o.name), n = g.attributes.position.count, idx = new Uint8Array(n * 4), gew = new Uint8Array(n * 4); for (let k = 0; k < n; k++) { idx[k * 4] = i; gew[k * 4] = 255; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(gew, 4, true)); geos.push(g);
  });
  R.geo = mergeGeometries(geos); geos.forEach((g) => g.dispose());
}
// k = Ergebnis von botBauen. Licht und Trefferglühen kommen vom Grundkörper
export function ruesten(k, name) {
  const R = RUEST[name], mat = probenMaterial(R.mat, { probe: k.mat.userData.probe, leuchten: LEUCHTEN, treffer: k.mat.userData.treffer }), n = k.bindeAn(mat); n.geometry = R.geo; n.receiveShadow = true;
  let schild = null; if (R.schild) { schild = new THREE.Mesh(R.schild, mat); schild.receiveShadow = true; }
  return { netz: n, schild, weg() { mat.dispose(); } };
}
