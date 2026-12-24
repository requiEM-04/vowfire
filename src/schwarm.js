// Teilchen aus einem Guss: Rauch, Feuer, Funken, Leuchtspuren in einem einzigen Zeichenaufruf.
// Mischung ist vor-multipliziert: Rauch deckt, Feuer addiert, beides im selben Durchgang.
import * as THREE from 'three';

export const BILD = { rauch: 0, blitz: 4, flamme: 8, schein: 10, funke: 11, feuer: 12, kruemel: 14, kranz: 15 };
const V = new THREE.Vector3();

export class Schwarm {
  constructor(szene, textur, anzahl, nah = new THREE.Vector2(0.15, 1.1), reihe = 8) {
    this.N = anzahl; this.nr = 0; this.lebend = 0;
    this.t = Array.from({ length: anzahl }, () => ({ leben: 0, max: 1, neu: false, p: new THREE.Vector3(), v: new THREE.Vector3(), r: 1, gr: 1, b: 1, r2: 1, g2: 1, b2: 1, alpha: 1, groesse: 1, wachs: 0, g: 0, zieh: 0, bild: 0, dreh: 0, drehV: 0, add: 0, zug: 0, laenge: null, ein: 0 }));
    const g = this.geo = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = {}; for (const [n, k] of [['aP', 4], ['aF', 4], ['aZ', 4], ['aR', 2]]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(anzahl * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); this.a[n] = a; }
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: { value: textur }, uNah: { value: nah } },
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aP, aF, aZ; attribute vec2 aR; varying vec2 vU; varying vec4 vF; varying float vAdd; uniform vec2 uNah;
        void main(){ vec2 e = position.xy; vU = ( vec2( mod( aZ.w, 4.0 ), 3.0 - floor( aZ.w * 0.25 ) ) + 0.5 + e * 0.98 ) * 0.25; vF = aF; vAdd = aR.y;
          vec4 mv = viewMatrix * vec4( aP.xyz, 1.0 );
          if( dot( aZ.xyz, aZ.xyz ) > 1e-8 ){ vec3 a = mat3( viewMatrix ) * aZ.xyz; vec3 s = cross( a, mv.xyz ); mv.xyz += a * e.x + s / max( 1e-5, length( s ) ) * aP.w * e.y; }
          else { float c = cos( aR.x ), s = sin( aR.x ); mv.xy += vec2( e.x * c - e.y * s, e.x * s + e.y * c ) * aP.w; }
          vF.a *= mix( smoothstep( uNah.x, uNah.y, -mv.z ), 1.0, step( 0.5, aR.y ) ); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D uT; varying vec2 vU; varying vec4 vF; varying float vAdd;
        void main(){ vec4 t = texture2D( uT, vU ); float a = t.a * vF.a; if( a < 0.003 ) discard; vec3 c = t.rgb * vF.rgb;
          if( vAdd > 0.5 ) { float d = min( 1.0, a ) * ( 2.0 - 2.0 * vAdd ); gl_FragColor = vec4( ( 1.0 - exp( -c * a ) ), d ); return; } // vAdd 1 = reines Licht, 0.5 = Licht, das den Grund ganz verdeckt
          gl_FragColor = vec4( c, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4( gl_FragColor.rgb * a, a ); }`,
    });
    this.netz = new THREE.Mesh(g, this.mat); this.netz.frustumCulled = false; this.netz.renderOrder = reihe; this.netz.name = 'schwarm'; szene.add(this.netz);
  }

  // o: p, v, leben, farbe, farbe2 (Endfarbe), alpha, groesse, wachs, g (Schwere), zieh (Luftbremse), bild, dreh, drehV, add (Licht statt Rauch), deck (0..1: wie stark Feuer den Grund verdeckt), zug (Streckung entlang v in s), strecke (feste Länge), ein (Einblendzeit 0..1)
  neu(o) {
    const t = this.t[this.nr]; this.nr = (this.nr + 1) % this.N; const f = o.farbe || [1, 1, 1], f2 = o.farbe2 || f;
    t.p.copy(o.p); if (o.v) t.v.copy(o.v); else t.v.set(0, 0, 0);
    t.leben = t.max = o.leben ?? 0.6; t.neu = true; t.r = f[0]; t.gr = f[1]; t.b = f[2]; t.r2 = f2[0]; t.g2 = f2[1]; t.b2 = f2[2];
    t.alpha = o.alpha ?? 0.6; t.groesse = o.groesse ?? 0.15; t.wachs = o.wachs ?? 0; t.g = o.g ?? 0; t.zieh = o.zieh ?? 0; t.bild = o.bild ?? 0;
    t.dreh = o.dreh ?? Math.random() * 6.283; t.drehV = o.drehV ?? 0; t.add = o.add ? 1 - 0.49 * (o.deck ?? 0) : 0; t.zug = o.zug ?? 0; t.laenge = o.strecke || null; t.ein = o.ein ?? 0;
    return t;
  }

  tick(dt) {
    const P = this.a.aP.array, F = this.a.aF.array, Z = this.a.aZ.array, R = this.a.aR.array; let n = 0;
    for (let i = 0; i < this.N; i++) {
      const t = this.t[i]; if (t.leben <= 0) continue;
      if (t.neu) t.neu = false; // mindestens ein Bild zeigen, auch bei wenig Bildern pro Sekunde
      else {
        t.leben -= dt; if (t.leben <= 0) continue;
        t.v.y -= t.g * dt; if (t.zieh) t.v.multiplyScalar(Math.exp(-t.zieh * dt));
        t.p.addScaledVector(t.v, dt); t.dreh += t.drehV * dt;
      }
      const k = 1 - t.leben / t.max, j = n * 4, m = 1 - k;
      P[j] = t.p.x; P[j + 1] = t.p.y; P[j + 2] = t.p.z; P[j + 3] = t.groesse * (1 + t.wachs * (1 - m * m));
      F[j] = t.r + (t.r2 - t.r) * k; F[j + 1] = t.gr + (t.g2 - t.gr) * k; F[j + 2] = t.b + (t.b2 - t.b) * k;
      F[j + 3] = t.alpha * (t.add ? m : Math.min(1, m * 1.5) * m ** 0.5) * (t.ein > 0 ? Math.min(1, k / t.ein) : 1);
      if (t.laenge) { Z[j] = t.laenge.x; Z[j + 1] = t.laenge.y; Z[j + 2] = t.laenge.z; } else if (t.zug) { V.copy(t.v).multiplyScalar(t.zug); Z[j] = V.x; Z[j + 1] = V.y; Z[j + 2] = V.z; } else Z[j] = Z[j + 1] = Z[j + 2] = 0;
      Z[j + 3] = t.bild; R[n * 2] = t.dreh; R[n * 2 + 1] = t.add; n++;
    }
    this.lebend = n; this.geo.instanceCount = n; this.netz.visible = n > 0;
    if (n) for (const a of Object.values(this.a)) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }

  leeren() { for (const t of this.t) t.leben = 0; this.geo.instanceCount = 0; this.netz.visible = false; }
}
