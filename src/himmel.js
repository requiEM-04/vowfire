// Himmel mit Stadt, Lichtkeile durch Fenster und Dachloch, Staub im Sonnenlicht
import * as THREE from 'three';
import { textur } from './laden.js?v=0.10.0';

export async function himmelBauen(namen) {
  const T = Object.fromEntries(await Promise.all(namen.map(async (n) => { const t = await textur(n + '.webp', { mip: false, kacheln: true }); t.wrapT = THREE.ClampToEdgeWrapping; return [n, t]; }))), t = T[namen[0]];
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uT: { value: t }, uHell: { value: 1.15 } },
    vertexShader: 'varying vec3 vR; void main(){ vR = position; vec4 p = projectionMatrix * vec4( mat3( viewMatrix ) * position, 1.0 ); gl_Position = p.xyww; }',
    fragmentShader: `uniform sampler2D uT; uniform float uHell; varying vec3 vR;
      void main(){ vec3 d = normalize( vR ); float h = degrees( asin( clamp( d.y, -1.0, 1.0 ) ) ); vec2 uv = vec2( atan( d.x, d.z ) / 6.2831853 + 0.5, ( h + 12.0 ) / 60.0 );
      gl_FragColor = vec4( textureGrad( uT, vec2( uv.x, clamp( uv.y, 0.002, 0.998 ) ), vec2( 0.0 ), vec2( 0.0 ) ).rgb * 4.0 * uHell, 1.0 );
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const k = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), m); k.frustumCulled = false; k.renderOrder = 4; k.name = 'himmel'; k.waehlen = (n) => { m.uniforms.uT.value = T[n] || t; }; return k;
}

// Öffnungen der Karte: unsichtbare Sperren in Wand und Dach
function oeffnungen(collider) { return collider.filter((c) => c.nurSpieler && c.m === 'unsichtbar').map((c) => { const g = [0, 1, 2].map((i) => c.max[i] - c.min[i]); return { c, achse: g.indexOf(Math.min(...g)) }; }); }

export function strahlenBauen(collider, richtung, farbe) {
  const d = new THREE.Vector3(...richtung).normalize(), pos = [], uv = [], idx = [];
  const flaeche = (a, b, L) => { // Kante a-b, entlang der Sonne gezogen
    const i = pos.length / 3; for (const [p, u, v] of [[a, 0, 0], [b, 1, 0], [b, 1, 1], [a, 0, 1]]) { pos.push(p.x + d.x * L * v, p.y + d.y * L * v, p.z + d.z * L * v); uv.push(u, v); } idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  for (const { c, achse } of oeffnungen(collider)) {
    const [x0, y0, z0] = c.min, [x1, y1, z1] = c.max, m = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], L = (achse === 1 ? 9 : 7) / -d.y, P = (x, y, z) => new THREE.Vector3(x, y, z);
    if (achse === 1) { for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4, X = x0 + (x1 - x0) * t, Z = z0 + (z1 - z0) * t; flaeche(P(X, m[1], z0), P(X, m[1], z1), L); if (i % 2) flaeche(P(x0, m[1], Z), P(x1, m[1], Z), L); } continue; }
    // nur Öffnungen, durch die die Sonne hereinscheint
    const innen = achse === 0 ? -Math.sign(m[0]) : -Math.sign(m[2]), dn = achse === 0 ? d.x : d.z; if (dn * innen < 0.1) continue;
    for (const t of [0.3, 0.75]) { const Y = y0 + (y1 - y0) * t; if (achse === 0) flaeche(P(m[0], Y, z0), P(m[0], Y, z1), L); else flaeche(P(x0, Y, m[2]), P(x1, Y, m[2]), L); }
    for (const t of [0.25, 0.7]) { if (achse === 0) { const Z = z0 + (z1 - z0) * t; flaeche(P(m[0], y0, Z), P(m[0], y1, Z), L); } else { const X = x0 + (x1 - x0) * t; flaeche(P(X, y0, m[2]), P(X, y1, m[2]), L); } }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uZeit: { value: 0 }, uFarbe: { value: new THREE.Color(...farbe) }, uStark: { value: 0.16 } },
    vertexShader: 'varying vec2 vU; varying vec3 vW; varying vec3 vN; void main(){ vU = uv; vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform float uZeit, uStark; uniform vec3 uFarbe; varying vec2 vU; varying vec3 vW; varying vec3 vN;
      void main(){ vec3 b = cameraPosition - vW; float ab = length( b ); float steil = abs( dot( normalize( vN ), b / ab ) );
        float r = smoothstep( 0.0, 0.28, vU.x ) * smoothstep( 1.0, 0.72, vU.x ); float l = smoothstep( 0.0, 0.06, vU.y ) * pow( 1.0 - vU.y, 1.3 );
        float s = 0.72 + 0.28 * sin( vU.x * 23.0 + sin( vU.x * 9.0 ) * 2.0 + uZeit * 0.05 );
        gl_FragColor = vec4( uFarbe * uStark * r * l * s * smoothstep( 0.08, 0.6, steil ) * smoothstep( 0.6, 4.0, ab ), 1.0 ); }`,
  });
  const m = new THREE.Mesh(g, mat); m.renderOrder = 6; m.frustumCulled = false; m.name = 'strahlen'; return m;
}

// Staub: Punkte um die Kamera, sichtbar nur dort, wo Sonne durch eine Öffnung fällt
export function staubBauen(collider, richtung, farbe, anzahl = 700) {
  const off = oeffnungen(collider), zu = new THREE.Vector3(...richtung).normalize().negate(), N = Math.max(1, off.length);
  const mn = off.map(({ c }) => new THREE.Vector3(...c.min)), mx = off.map(({ c }) => new THREE.Vector3(...c.max)); if (!off.length) return null;
  const pos = new Float32Array(anzahl * 3), s = new Float32Array(anzahl); for (let i = 0; i < anzahl; i++) { pos[i * 3] = Math.random(); pos[i * 3 + 1] = Math.random(); pos[i * 3 + 2] = Math.random(); s[i] = Math.random(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uZeit: { value: 0 }, uMn: { value: mn }, uMx: { value: mx }, uZu: { value: zu }, uFarbe: { value: new THREE.Color(...farbe) }, uH: { value: 800 } },
    vertexShader: `uniform float uZeit, uH; uniform vec3 uMn[${N}], uMx[${N}], uZu; attribute float aS; varying float vA;
      void main(){ vec3 B = vec3( 16.0, 8.0, 16.0 ); vec3 p = position * B + vec3( sin( uZeit * 0.11 + aS * 40.0 ), uZeit * ( 0.015 + aS * 0.03 ) + sin( uZeit * 0.2 + aS * 90.0 ) * 0.2, cos( uZeit * 0.09 + aS * 70.0 ) );
        p = mod( p - cameraPosition + B * 0.5, B ) + cameraPosition - B * 0.5; float an = 0.0;
        for( int i = 0; i < ${N}; i++ ){ vec3 a = ( uMn[i] - p ) / uZu, b = ( uMx[i] - p ) / uZu; vec3 lo = min( a, b ), hi = max( a, b ); float e = max( lo.x, max( lo.y, lo.z ) ), f = min( hi.x, min( hi.y, hi.z ) ); if( f > e && f > 0.0 ) an = 1.0; }
        vec4 mv = viewMatrix * vec4( p, 1.0 ); float d = -mv.z; vA = an * smoothstep( 0.4, 1.4, d ) * smoothstep( 8.0, 4.0, d ) * ( 0.35 + 0.65 * abs( sin( uZeit * 0.7 + aS * 200.0 ) ) );
        gl_Position = vA > 0.0 ? projectionMatrix * mv : vec4( 2.0, 2.0, 2.0, 1.0 ); gl_PointSize = clamp( ( 0.004 + aS * aS * 0.007 ) * uH / max( 0.3, d ), 1.0, 9.0 ); }`,
    fragmentShader: 'uniform vec3 uFarbe; varying float vA; void main(){ float r = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( uFarbe * vA * smoothstep( 1.0, 0.1, r ) * 0.55, 1.0 ); }',
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 7; p.name = 'staub'; return p;
}
