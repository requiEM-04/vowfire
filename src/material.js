// Oberflächen und Bildlook. Das Umgebungslicht kommt aus der Vorberechnung (werkzeug/licht), nicht aus Szenen-Lichtern:
//   'karte'  = Licht-Textur (Wände, Böden)     'punkt' = Licht je Eckpunkt (Requisiten)     'probe' = Raster aus Licht-Proben (Bewegtes)
//   'instanz' = Licht je Instanz (Brocken, Hülsen)
import * as THREE from 'three';

export const LICHT_SKALA = 8;
export const LOOK = {
  umgebung: { value: 1.75 },   // Verstärkung des vorberechneten Lichts
  spiegel: { value: 3.4 },    // Stärke der Umgebungs-Spiegelung
};

// ---------- Tonwerte: weiche Schulter, kühle Schatten, warme Lichter (läuft im Material, kostet keinen Extra-Durchgang) ----------
const LOOK_GLSL = `vec3 CustomToneMapping( vec3 color ) {
  color *= toneMappingExposure;
  color = max( vec3( 0.0 ), color );
  // Grundkurve je Kanal, dazu etwas Helligkeits-Anteil gegen Farbstiche in hellen Flächen
  float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  vec3 k = ( color * ( 2.51 * color + 0.05 ) ) / ( color * ( 2.43 * color + 0.62 ) + 0.12 );
  float kl = ( l * ( 2.51 * l + 0.05 ) ) / ( l * ( 2.43 * l + 0.62 ) + 0.12 );
  vec3 t = color / max( l, 1e-4 ) * kl;
  k = mix( k, t, 0.35 * ( 1.0 - smoothstep( 0.5, 1.0, kl ) ) );
  float g = dot( k, vec3( 0.2126, 0.7152, 0.0722 ) );
  k += ( 1.0 - smoothstep( 0.0, 0.32, g ) ) * vec3( -0.004, 0.0015, 0.011 );
  k *= mix( vec3( 1.0 ), vec3( 1.025, 1.0, 0.965 ), smoothstep( 0.3, 0.9, g ) );
  k = mix( vec3( g ), k, 1.1 );
  return saturate( k );
}`;
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/, LOOK_GLSL);
// Ausgeschaltete Punktlichter überspringen statt mit null zu rechnen
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(/RE_Direct\( directLight,/g, 'if ( directLight.visible ) RE_Direct( directLight,');

export const neueProbe = () => ({ uP0: { value: new THREE.Vector3(0.4, 0.4, 0.4) }, uPx: { value: new THREE.Vector3() }, uPy: { value: new THREE.Vector3() }, uPz: { value: new THREE.Vector3() } });

export function lichtMaterial(mat, modus, o = {}) {
  const treffer = o.treffer === true ? { uTreffer: { value: 0 }, uLeucht: { value: 1 } } : o.treffer || null; mat.userData.treffer = treffer; // ein Objekt übergeben = Trefferglühen teilen
  const probe = modus === 'probe' ? o.probe || neueProbe() : null;
  mat.userData.probe = probe;
  if (o.gepackt) mat.normalScale.y = Math.abs(mat.normalScale.y);
  mat.onBeforeCompile = (s) => {
    s.uniforms.uUmgebung = LOOK.umgebung; s.uniforms.uSpiegel = LOOK.spiegel;
    if (probe) Object.assign(s.uniforms, probe); if (treffer) Object.assign(s.uniforms, treffer);
    let v = s.vertexShader, f = s.fragmentShader, kopf = 'uniform float uUmgebung, uSpiegel;\n';
    if (modus === 'punkt') {
      v = 'attribute vec4 aLicht; attribute vec3 aStoff; varying vec3 vLicht; varying vec3 vStoff;\n' + v.replace('#include <begin_vertex>', `#include <begin_vertex>\n vLicht = aLicht.rgb * aLicht.a * aLicht.a * ${LICHT_SKALA.toFixed(1)}; vStoff = aStoff;`);
      kopf += 'varying vec3 vLicht; varying vec3 vStoff;\n';
      f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = vStoff.x;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = vStoff.y;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vStoff.z * 25.0;');
    }
    if (modus === 'instanz') { v = 'attribute vec3 aUmg; varying vec3 vUmg;\n' + v.replace('#include <begin_vertex>', '#include <begin_vertex>\n vUmg = aUmg;'); kopf += 'varying vec3 vUmg;\n'; }
    // Leuchten steckt im roten Kanal der Rauheits-Textur (siehe werkzeug/modelle.py)
    if (o.leuchten) f = f.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * texture2D( roughnessMap, vRoughnessMapUv ).r * ${o.leuchten.toFixed(1)}${treffer ? ' * uLeucht' : ''};`);
    if (treffer) { kopf += 'uniform float uTreffer, uLeucht;\n'; f = f.replace('#include <opaque_fragment>', 'outgoingLight += vec3( 1.6, 0.75, 0.45 ) * uTreffer * ( 0.25 + 0.75 * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 1.5 ) );\n#include <opaque_fragment>'); }
    if (o.akzent) { // orange Lackteile in der Heldenfarbe, alles andere bleibt
      s.uniforms.uAkzent = o.akzent; kopf += 'uniform vec4 uAkzent;\n';
      f = f.replace('#include <map_fragment>', '#include <map_fragment>\n float akz = uAkzent.w * smoothstep( 0.62, 0.8, ( diffuseColor.r - diffuseColor.g ) / ( diffuseColor.r + 1e-3 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, uAkzent.rgb * dot( diffuseColor.rgb, vec3( 0.9 ) ), akz );');
    }
    if (probe) kopf += 'uniform vec3 uP0, uPx, uPy, uPz;\n';
    if (modus === 'karte') f = f.replace('#include <map_fragment>', '#include <map_fragment>\n vec4 lichtT = texture2D( lightMap, vLightMapUv ); diffuseColor.rgb *= lichtT.a;');
    if (o.gepackt) {
      f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n vec3 nrT = texture2D( normalMap, vNormalMapUv ).xyz; roughnessFactor *= nrT.z;')
        .replace('#include <normal_fragment_maps>', 'vec3 mapN; mapN.xy = ( nrT.xy * 2.0 - 1.0 ); mapN.z = sqrt( saturate( 1.0 - dot( mapN.xy, mapN.xy ) ) ); mapN.xy *= normalScale; normal = normalize( tbn * mapN );');
    }
    const umg = modus === 'karte' ? `lichtT.rgb * ${LICHT_SKALA.toFixed(1)}` : modus === 'punkt' ? 'vLicht' : modus === 'instanz' ? 'vUmg' : 'max( vec3( 0.0 ), uP0 + uPx * wN.x + uPy * wN.y + uPz * wN.z )';
    f = f.replace('#include <lights_fragment_maps>', `
      ${probe ? 'vec3 wN = inverseTransformDirection( geometryNormal, viewMatrix );' : ''}
      vec3 umg = ${umg} * uUmgebung + vec3( 0.055, 0.065, 0.085 );
      irradiance += umg;
      #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
        radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * uSpiegel * min( 1.6, dot( umg, vec3( 0.45 ) ) );
      #endif`);
    if (o.rand) f = f.replace('#include <opaque_fragment>', `outgoingLight += vec3( ${o.rand.join(',')} ) * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 3.0 );\n#include <opaque_fragment>`);
    s.vertexShader = v; s.fragmentShader = kopf + f;
  };
  mat.customProgramCacheKey = () => `vw-${modus}-${o.gepackt ? 1 : 0}-${o.rand ? o.rand.join('_') : ''}-${o.leuchten || 0}-${treffer ? 1 : 0}-${o.akzent ? 1 : 0}`;
  return mat;
}

// Material mit gleichen Bildern, aber eigenem Licht (material.clone() verliert onBeforeCompile)
export function probenMaterial(m, o = {}) {
  return lichtMaterial(new THREE.MeshStandardMaterial({ name: m.name, map: m.map, normalMap: m.normalMap, roughnessMap: m.roughnessMap, metalnessMap: m.metalnessMap, color: m.color, roughness: m.roughness, metalness: m.metalness }), 'probe', o);
}

// ---------- Licht-Proben ----------
export class Proben {
  constructor(werte, raster) { this.w = werte; this.r = raster; this.aus = new Float32Array(12); }
  // Mischung der 8 Nachbarn: 4 x RGB (Mittel, x, y, z)
  bei(x, y, z) {
    const { min, schritt, n } = this.r, a = this.aus, w = this.w; a.fill(0);
    const fx = Math.min(n[0] - 1.001, Math.max(0, (x - min[0]) / schritt[0])), fy = Math.min(n[1] - 1.001, Math.max(0, (y - min[1]) / schritt[1])), fz = Math.min(n[2] - 1.001, Math.max(0, (z - min[2]) / schritt[2]));
    const ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz), tx = fx - ix, ty = fy - iy, tz = fz - iz;
    for (let k = 0; k < 8; k++) {
      const X = k & 1, Y = (k >> 1) & 1, Z = k >> 2, g = (X ? tx : 1 - tx) * (Y ? ty : 1 - ty) * (Z ? tz : 1 - tz); if (g === 0) continue;
      const o = (((iz + Z) * n[1] + iy + Y) * n[0] + ix + X) * 12; for (let q = 0; q < 12; q++) a[q] += w[o + q] * g;
    }
    return a;
  }
  // Mittelwert ohne Richtung (Teilchen, Brocken)
  mittel(p, ziel) { const a = this.bei(p.x, p.y, p.z); ziel[0] = Math.max(0, a[0]); ziel[1] = Math.max(0, a[1]); ziel[2] = Math.max(0, a[2]); return ziel; }
  // in die Uniforms eines Materials schreiben; q = Drehung (für die Waffen-Ebene), weich = Anteil neu
  setzen(probe, x, y, z, weich = 1, q = null) {
    const a = this.bei(x, y, z), P = [probe.uP0.value, probe.uPx.value, probe.uPy.value, probe.uPz.value];
    if (q) { // Richtungs-Anteil ins Kamera-System drehen (je Farbkanal ein Vektor)
      for (let c = 0; c < 3; c++) { const v = Proben.V.set(a[3 + c], a[6 + c], a[9 + c]).applyQuaternion(q); a[3 + c] = v.x; a[6 + c] = v.y; a[9 + c] = v.z; }
    }
    for (let k = 0; k < 4; k++) { const p = P[k]; p.x += (a[k * 3] - p.x) * weich; p.y += (a[k * 3 + 1] - p.y) * weich; p.z += (a[k * 3 + 2] - p.z) * weich; }
  }
}
Proben.V = new THREE.Vector3();

// float16 -> float32
export function halb(u16) {
  const o = new Float32Array(u16.length);
  for (let i = 0; i < u16.length; i++) { const h = u16[i], e = (h >> 10) & 31, m = h & 1023, s = h & 32768 ? -1 : 1; o[i] = s * (e === 0 ? m / 1024 * 2 ** -14 : 2 ** (e - 15) * (1 + m / 1024)); }
  return o;
}
