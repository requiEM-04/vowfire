// Effekte aus festen Pools: Rauch/Funken/Spuren (schwarm.js), Brocken, Hülsen, Einschüsse, Lichter, Bodenwelle
import * as THREE from 'three';
import { blitzFaktor } from './einstellungen.js?v=0.11.0';
import { Schwarm, BILD } from './schwarm.js?v=0.11.0';
import { lichtMaterial } from './material.js?v=0.11.0';

const V = new THREE.Vector3(), Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), S = new THREE.Vector3(1, 1, 1), C = new THREE.Color(), NULL4 = new THREE.Matrix4().makeScale(0, 0, 0), VORN = new THREE.Vector3(0, 0, 1);
const zf = (a) => (Math.random() - 0.5) * a, vec = (x, y, z) => new THREE.Vector3(x, y, z), eins = (n) => Math.floor(Math.random() * n);
// Bildfelder in spuren.webp: x, y, Breite (0..1, von unten)
const SPUR = { beton: [0, 0.5], metall: [0.25, 0.5], holz: [0.5, 0.5], ziegel: [0.75, 0.5] };
const STAUB = { beton: [0.62, 0.6, 0.56], ziegel: [0.80, 0.77, 0.70], holz: [0.52, 0.40, 0.27], metall: [0.35, 0.35, 0.36], estrich: [0.55, 0.54, 0.51] };
const KRUME = { beton: 0x8f8c86, ziegel: 0xd2cabb, holz: 0xa07a4a, estrich: 0x86847f };

function brockenForm() { // unregelmäßiger Stein
  const g = new THREE.IcosahedronGeometry(0.62, 0), p = g.attributes.position, m = new Map();
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => x.toFixed(3)).join(); if (!m.has(k)) m.set(k, 0.72 + ((m.size * 7919) % 100) / 190); const f = m.get(k); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); }
  g.computeVertexNormals(); return g;
}

// Lichtwelle am Boden; stueck berechnet a (Stärke) aus vU und vP
export function wellenMaterial(stueck, farbe = 0xff6a1a) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 }, uF: { value: new THREE.Color(farbe) } },
    vertexShader: 'varying vec2 vU; varying vec3 vP; void main(){ vU = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: `uniform float uA; uniform vec3 uF; varying vec2 vU; varying vec3 vP; void main(){ ${stueck} gl_FragColor = vec4( uF * a * uA + ( uF * 0.4 + 0.6 ) * a * a * uA * 0.6, 1.0 ); }` });
}

export class Effekte {
  constructor(szene, welt, kamera, tex) {
    this.szene = szene; this.welt = welt; this.kamera = kamera; this.umg = [0, 0, 0];
    this.schwarm = new Schwarm(szene, tex.teilchen, 1100);

    // ---- Brocken und Hülsen (instanziert, Licht je Stück) ----
    const instanz = (geo, mat, n) => {
      const m = new THREE.InstancedMesh(geo, lichtMaterial(mat, 'instanz'), n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.visible = false;
      geo.setAttribute('aUmg', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)); for (let i = 0; i < n; i++) { m.setMatrixAt(i, NULL4); m.setColorAt(i, C.setHex(0xffffff)); } szene.add(m); return m;
    };
    this.BN = 240; this.brocken = instanz(brockenForm(), new THREE.MeshStandardMaterial({ roughness: 0.92 }), this.BN);
    this.b = Array.from({ length: this.BN }, () => ({ leben: 0, p: vec(0, 0, 0), v: vec(0, 0, 0), r: new THREE.Euler(), w: vec(0, 0, 0), f: vec(1, 1, 1), s: 0.05, ruhe: false })); this.bNext = 0; this.bLebt = 0;
    this.HN = 32; this.huelsen = instanz(new THREE.LatheGeometry([[0, 0], [0.0052, 0], [0.0052, 0.0025], [0.0043, 0.0035], [0.0050, 0.005], [0.0048, 0.029], [0.0033, 0.034], [0.0033, 0.040], [0.0028, 0.040]].map(([x, y]) => new THREE.Vector2(x, y - 0.02)), 10), new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 1, roughness: 0.28, side: THREE.DoubleSide }), this.HN);
    this.h = Array.from({ length: this.HN }, () => ({ leben: 0, p: vec(0, 0, 0), v: vec(0, 0, 0), r: new THREE.Euler(), w: vec(0, 0, 0), sprung: 0 })); this.hNext = 0; this.hLebt = 0;

    // ---- Einschüsse und Brandflecken: verdoppelte Multiplikation, das Licht der Wand bleibt erhalten ----
    this.LN = 120; const lg = new THREE.PlaneGeometry(1, 1); this.lFeld = new THREE.InstancedBufferAttribute(new Float32Array(this.LN * 3), 3); lg.setAttribute('aFeld', this.lFeld);
    this.spurenNetz = new THREE.InstancedMesh(lg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, uniforms: { uT: { value: tex.spuren } },
      blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor,
      vertexShader: 'attribute vec3 aFeld; varying vec2 vU; void main(){ vU = aFeld.xy + ( uv * 0.98 + 0.01 ) * aFeld.z; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4( position, 1.0 ); }',
      fragmentShader: 'uniform sampler2D uT; varying vec2 vU; void main(){ gl_FragColor = vec4( texture2D( uT, vU ).rgb, 1.0 ); }',
    }), this.LN);
    this.spurenNetz.frustumCulled = false; this.spurenNetz.renderOrder = 2; this.spurenNetz.count = 0; this.spurenNetz.visible = false; szene.add(this.spurenNetz);
    this.loecher = Array.from({ length: this.LN }, () => ({ c: null })); this.lNext = 0; this.lMax = 0;

    // ---- Lichter (fest, nie neu anlegen) ----
    this.lichter = [];
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffb070, 0, 9, 2); l.leben = 0; l.max = 0.05; l.start = 0; szene.add(l); this.lichter.push(l); }
    this.lNextLicht = 0;

    // ---- Bodenwelle (Klopfprobe): Ring am Boden und niedriger Vorhang aus Licht ----
    const wm = (stueck) => wellenMaterial(stueck);
    this.welle = new THREE.Group(); this.welle.visible = false; szene.add(this.welle);
    const boden = new THREE.Mesh(new THREE.RingGeometry(0.55, 1, 96, 1), wm('float r = length( vP.xy ); float a = pow( smoothstep( 0.55, 1.0, r ), 5.0 ) * ( 0.75 + 0.25 * sin( atan( vP.y, vP.x ) * 60.0 ) );')); boden.rotation.x = -Math.PI / 2;
    const vorhang = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true).translate(0, 0.5, 0), wm('float a = pow( 1.0 - vU.y, 3.0 ) * 0.55;')); this.vorhang = vorhang; this.welle.add(boden, vorhang); this.welle.traverse((o) => { o.frustumCulled = false; o.renderOrder = 7; }); this.wellenZeit = 0;
  }

  // Farbe eines Teilchens unter dem Licht an dieser Stelle
  beleuchtet(farbe, p, mehr = 1) {
    const u = this.welt.proben ? this.welt.proben.mittel(p, this.umg) : [0.4, 0.4, 0.4], k = 0.75 * mehr;
    return [farbe[0] * (u[0] * k + 0.03), farbe[1] * (u[1] * k + 0.03), farbe[2] * (u[2] * k + 0.035)];
  }

  // ---------- Erzeuger ----------
  staub(p, v, farbe, o = {}) {
    this.schwarm.neu({ p, v, leben: 1, groesse: 0.3, wachs: 1.5, alpha: 0.5, zieh: 2.5, bild: BILD.rauch + eins(4), drehV: zf(0.8), ...o, farbe: this.beleuchtet(farbe, p, o.hell || 1) });
  }
  funke(p, v, leben = 0.25, breite = 0.012, farbe = [5, 2.6, 0.9], farbe2 = farbe[2] > 1 ? farbe : [3, 0.7, 0.1]) { this.schwarm.neu({ p, v, leben, groesse: breite, alpha: 1, add: 1, g: 9.8, zieh: 1.2, bild: BILD.funke, zug: 0.022, farbe, farbe2 }); }
  schein(p, groesse, farbe, leben) { this.schwarm.neu({ p, leben, groesse, alpha: blitzFaktor(), add: 1, bild: BILD.schein, farbe }); }

  lichtBei(netz, i, p) { const u = this.welt.proben ? this.welt.proben.mittel(p, this.umg) : [0.4, 0.4, 0.4], a = netz.geometry.attributes.aUmg; a.setXYZ(i, u[0], u[1], u[2]); a.needsUpdate = true; }

  brockenWurf(p, v, groesse, farbe, form = null) {
    const i = this.bNext, b = this.b[i]; this.bNext = (i + 1) % this.BN; this.bLebt = Math.max(this.bLebt, i + 1);
    b.p.copy(p); b.v.copy(v); b.leben = 5 + Math.random() * 3; b.s = groesse; b.ruhe = false; if (form) b.f.set(...form); else b.f.set(1, 0.6 + Math.random() * 0.3, 0.7 + Math.random() * 0.4);
    b.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); b.w.set(zf(20), zf(20), zf(20));
    this.brocken.setColorAt(i, C.setHex(farbe).multiplyScalar(0.8 + Math.random() * 0.3)); this.brocken.instanceColor.needsUpdate = true; this.lichtBei(this.brocken, i, p);
  }

  huelse(p, v) {
    const i = this.hNext, h = this.h[i]; this.hNext = (i + 1) % this.HN; this.hLebt = Math.max(this.hLebt, i + 1);
    h.p.copy(p); h.v.copy(v); h.leben = 6; h.sprung = 0; h.r.set(0, Math.random() * 6, 1.3); h.w.set(zf(30), zf(30), zf(30)); this.lichtBei(this.huelsen, i, p);
  }

  // Leuchtspur: kurzer heller Strich, der dem Schuss nachläuft, dazu ein kaum sichtbarer Faden
  spur(von, nach, breite = 0.022, farbe = [4, 2.6, 1.2]) {
    const d = V.subVectors(nach, von), L = d.length(); if (L < 1.5) return; d.divideScalar(L);
    const l = Math.min(9, L * 0.45), tempo = 260, leben = Math.max(0.018, (L - l) / tempo);
    this.schwarm.neu({ p: von.clone().addScaledVector(d, l * 0.5 + 0.4), v: d.clone().multiplyScalar((L - l) / leben), leben: leben * 1.25, groesse: breite, alpha: 1, add: 1, bild: BILD.funke, strecke: d.clone().multiplyScalar(l), farbe });
    this.schwarm.neu({ p: von.clone().addScaledVector(d, L * 0.5), leben: 0.22, groesse: breite * 1.4, alpha: 0.10, add: 1, bild: BILD.funke, strecke: d.clone().multiplyScalar(L), farbe: [1, 0.9, 0.8] });
  }

  // Mündungsfeuer in der Welt (Bots)
  muendungsfeuer(p, d) {
    const b = blitzFaktor(), vorn = p.clone().addScaledVector(d, 0.10);
    this.schwarm.neu({ p: vorn, leben: 0.04, groesse: 0.42 + Math.random() * 0.2, alpha: 1.6 * b, add: 1, bild: BILD.blitz + eins(4), farbe: [2.4, 2.2, 2] });
    this.schwarm.neu({ p: vorn.clone().addScaledVector(d, 0.14), leben: 0.04, groesse: 0.24, alpha: 1.6 * b, add: 1, bild: BILD.flamme + eins(2), strecke: d.clone().multiplyScalar(0.5), farbe: [2.4, 2.2, 2] });
    this.schein(vorn, 1.1, [0.55, 0.30, 0.10], 0.05); this.staub(vorn, d.clone().multiplyScalar(0.8), [0.6, 0.6, 0.6], { leben: 0.7, groesse: 0.12, alpha: 0.16, wachs: 2.5 });
  }

  // Abdruck auf einer Fläche. feld = [x, y, Breite] im Bild
  abdruck(p, n, c, groesse, feld, drehung = Math.random() * 6.283) {
    const i = this.lNext; this.lNext = (i + 1) % this.LN; this.lMax = Math.max(this.lMax, i + 1); V.set(n[0], n[1], n[2]);
    Q.setFromUnitVectors(VORN, V); if (n[2] < -0.99) Q.set(0, 1, 0, 0); const q = new THREE.Quaternion().setFromAxisAngle(VORN, drehung); Q.multiply(q);
    M4.compose(V.multiplyScalar(0.004).add(p), Q, S.set(groesse, groesse, 1)); this.spurenNetz.setMatrixAt(i, M4); this.spurenNetz.instanceMatrix.needsUpdate = true;
    this.lFeld.setXYZ(i, ...feld); this.lFeld.needsUpdate = true; this.loecher[i].c = c; this.spurenNetz.count = this.lMax; this.spurenNetz.visible = true;
  }
  loecherWeg(c) { this.loecher.forEach((l, i) => { if (l.c === c) { this.spurenNetz.setMatrixAt(i, NULL4); l.c = null; } }); this.spurenNetz.instanceMatrix.needsUpdate = true; }

  licht(p, farbe, staerke, weite, dauer) {
    // hellstes Licht nie durch ein kleines verdrängen
    let i = this.lNextLicht; for (let k = 0; k < 3; k++) { const j = (this.lNextLicht + k) % 3; if (this.lichter[j].leben <= 0 || this.lichter[j].intensity < staerke) { i = j; break; } } this.lNextLicht = (i + 1) % 3;
    const l = this.lichter[i]; l.position.copy(p); l.color.setHex(farbe); l.start = staerke * blitzFaktor(); l.intensity = l.start; l.distance = weite; l.leben = l.max = dauer;
  }

  // Einschlag auf Fläche
  einschlag(p, n, stoff, c) {
    const N = vec(n[0], n[1], n[2]), art = SPUR[stoff] ? stoff : 'beton', S0 = SPUR[art], staub = STAUB[art], auf = p.clone().addScaledVector(N, 0.03);
    const kegel = (weit, tempo) => vec(zf(weit), zf(weit), zf(weit)).add(N).normalize().multiplyScalar(tempo);
    this.abdruck(p, n, c, art === 'metall' ? 0.09 : art === 'holz' ? 0.13 : 0.15 + Math.random() * 0.07, [S0[0], S0[1] + (Math.random() < 0.5 ? 0.25 : 0), 0.25], art === 'holz' ? 0 : undefined);
    if (art === 'metall') {
      for (let i = 0; i < 11; i++) this.funke(auf, kegel(1.7, 3 + Math.random() * 7), 0.15 + Math.random() * 0.3, 0.008 + Math.random() * 0.008);
      this.schein(auf, 0.45, [1.2, 0.7, 0.3], 0.06); this.licht(p.clone().addScaledVector(N, 0.2), 0xffc080, 1.6, 2.2, 0.05);
      this.staub(auf, N.clone().multiplyScalar(0.5), staub, { leben: 0.6, groesse: 0.10, alpha: 0.35 }); return;
    }
    // Stoß: schneller Kegel, dann Wolke, die stehen bleibt und langsam sinkt
    const flach = Math.abs(n[1]) > 0.7 ? 1 : 0;
    for (let i = 0; i < 4; i++) this.staub(auf, kegel(0.5, 2.2 + Math.random() * 2.6), staub, { leben: 0.45 + Math.random() * 0.3, groesse: 0.09, wachs: 3.2, alpha: 0.75, zieh: 7 });
    for (let i = 0; i < 3; i++) this.staub(auf.clone().addScaledVector(N, 0.12 + i * 0.09), kegel(1.2, 0.35), staub, { leben: 1.3 + Math.random() * 0.8, groesse: 0.2, wachs: 1.6, alpha: 0.30, zieh: 1.5, g: flach ? -0.05 : 0.18, ein: 0.06 });
    this.schwarm.neu({ p: auf.clone().addScaledVector(N, 0.1), v: N.clone().multiplyScalar(1.4), leben: 0.22, groesse: 0.16, wachs: 1.6, zieh: 4, alpha: 0.9, bild: BILD.kruemel, farbe: this.beleuchtet(staub, p, 1.2) });
    const krume = KRUME[art];
    for (let i = 0; i < 4; i++) this.brockenWurf(auf, kegel(1.3, 1.5 + Math.random() * 2.5).add(vec(0, 1, 0)), 0.012 + Math.random() * 0.02, krume, art === 'holz' ? [2.6, 0.3, 0.4] : null);
    if (art !== 'holz') for (let i = 0; i < 2; i++) this.funke(auf, kegel(1.2, 5), 0.07, 0.006);
  }

  // Treffer am Bot: Lacksplitter und Funken, keine Flüssigkeit
  splitter(p, richtung, farbe, viel = false) {
    for (let i = 0; i < (viel ? 12 : 6); i++) this.brockenWurf(p, vec(zf(3), Math.random() * 2.5, zf(3)).addScaledVector(richtung, 3), 0.014 + Math.random() * 0.022, i % 3 ? farbe : 0x2a2d31, [1.4, 0.35, 0.9]);
    for (let i = 0; i < (viel ? 14 : 7); i++) this.funke(p, vec(zf(5), Math.random() * 3.5, zf(5)).addScaledVector(richtung, 3), 0.12 + Math.random() * 0.2, 0.009);
    this.schein(p, viel ? 0.6 : 0.4, viel ? [1.6, 1.0, 0.6] : [1.0, 0.5, 0.25], 0.07);
    this.staub(p, richtung.clone().multiplyScalar(0.9), [0.35, 0.33, 0.33], { leben: 0.5, groesse: 0.12, alpha: 0.4 });
  }

  // Sprengung: weißer Kern, Feuerball, Steine, Staubwand, die einige Sekunden steht
  explosion(punkt, n, { von = null, bis = null, farbe = 0xc9c0b0, staub = STAUB.ziegel } = {}) {
    const N = n.clone(), b = blitzFaktor(), mn = von || [punkt.x - 1, punkt.y - 1, punkt.z - 1], mx = bis || [punkt.x + 1, punkt.y + 1, punkt.z + 1];
    const inWand = () => vec(mn[0] + Math.random() * (mx[0] - mn[0]), mn[1] + Math.random() * (mx[1] - mn[1]), mn[2] + Math.random() * (mx[2] - mn[2]));
    this.schein(punkt, 9, [2.2, 1.7, 1.1], 0.12); this.schein(punkt, 4, [4, 3, 2], 0.08);
    for (let i = 0; i < 12; i++) this.schwarm.neu({ p: punkt.clone().add(vec(zf(1.2), zf(1.2), zf(1.2))), v: vec(zf(7), zf(5) + 1.5, zf(7)), leben: 0.28 + Math.random() * 0.25, groesse: 0.9 + Math.random() * 0.8, wachs: 1.2, zieh: 5, alpha: 1.5 * (0.4 + 0.6 * b), add: 1, deck: 0.7, bild: BILD.feuer + eins(2), drehV: zf(3), farbe: [4.5, 2, 1.1], farbe2: [2.4, 0.55, 0.12] });
    for (let i = 0; i < 12; i++) this.staub(punkt.clone().add(vec(zf(1.5), zf(1.5), zf(1.5))), vec(zf(5), Math.random() * 3, zf(5)), [0.17, 0.14, 0.12], { leben: 1.6 + Math.random(), groesse: 0.9, wachs: 1.6, alpha: 0.7, zieh: 2.6, g: -0.35, ein: 0.3 });
    for (let i = 0; i < 26; i++) { const p = inWand(); this.staub(p, V.subVectors(p, punkt).normalize().multiplyScalar(2.5).addScaledVector(N, (i % 2 ? 1 : -1) * (1.5 + Math.random() * 4)).clone(), staub, { leben: 2.6 + Math.random() * 1.6, groesse: 1.1, wachs: 1.7, alpha: 0.5, zieh: 2.2, g: 0.03, ein: 0.04 }); }
    const bodenY = this.welt.boden(punkt.x, punkt.z, 0.2, punkt.y + 0.3);
    if (bodenY > -Infinity) for (let i = 0; i < 16; i++) { const w = i / 16 * 6.283; this.staub(vec(punkt.x + Math.cos(w) * 0.5, bodenY + 0.25, punkt.z + Math.sin(w) * 0.5), vec(Math.cos(w) * 9, 0.4, Math.sin(w) * 9), staub, { leben: 1.3 + Math.random() * 0.6, groesse: 0.55, wachs: 2, alpha: 0.42, zieh: 3.4 }); }
    for (let i = 0; i < 80; i++) { const p = inWand(), g = Math.random() ** 2; this.brockenWurf(p, V.subVectors(p, punkt).normalize().multiplyScalar(2 + Math.random() * 5).addScaledVector(N, -2 - Math.random() * 5).add(vec(0, 1 + Math.random() * 3, 0)).clone(), 0.05 + g * 0.24, farbe); }
    for (let i = 0; i < 46; i++) this.funke(punkt, vec(zf(18), Math.random() * 11, zf(18)), 0.3 + Math.random() * 0.7, 0.02);
    if (bodenY > -Infinity) { const u = vec(punkt.x, bodenY, punkt.z); this.abdruck(u, [0, 1, 0], null, 3.6, [0, 0, 0.5]); this.abdruck(vec((mn[0] + mx[0]) / 2, bodenY + 0.001, (mn[2] + mx[2]) / 2), [0, 1, 0], null, 3.4, [0.5, 0, 0.5]); }
    this.licht(punkt.clone().addScaledVector(N, 0.6), 0xffa050, 90, 22, 0.45);
  }

  ringStart(p, weite, farbe = 0xff6a1a, staub = true) {
    for (const m of this.welle.children) m.material.uniforms.uF.value.setHex(farbe); this.wellenStaubAn = staub;
    this.welle.position.set(p.x, p.y + 0.04, p.z); this.welle.visible = true; this.wellenZeit = 0; this.wellenWeite = weite; this.wellenStaub = 0;
  }

  // ---------- Takt ----------
  tick(dt) {
    // Bodenwelle
    if (this.welle.visible) {
      this.wellenZeit += dt; const k = this.wellenZeit / 0.95, r = 0.4 + (1 - (1 - k) ** 1.6) * this.wellenWeite, a = Math.max(0, 1 - k) ** 1.4 * (0.5 + 0.5 * blitzFaktor());
      this.welle.scale.set(r, 1, r); this.vorhang.scale.y = 1.5 * (1 - k) + 0.1; for (const m of this.welle.children) m.material.uniforms.uA.value = a * 1.3;
      if (this.wellenStaubAn) for (this.wellenStaub += dt * 90; this.wellenStaub > 1; this.wellenStaub--) { const w = Math.random() * 6.283, p = V.set(this.welle.position.x + Math.cos(w) * r, this.welle.position.y + 0.1, this.welle.position.z + Math.sin(w) * r).clone(); if (r < 14) this.staub(p, vec(Math.cos(w) * 1.5, 0.9, Math.sin(w) * 1.5), STAUB.estrich, { leben: 0.6, groesse: 0.12, alpha: 0.35, zieh: 3 }); }
      if (k >= 1) this.welle.visible = false;
    }
    this.schwarm.tick(dt);

    // Brocken
    let letzter = 0;
    for (let i = 0; i < this.bLebt; i++) {
      const b = this.b[i]; if (b.leben <= 0) continue;
      b.leben -= dt; letzter = i + 1; const s = b.leben < 0.5 ? Math.max(0, b.s * b.leben * 2) : b.s;
      if (b.ruhe && b.leben >= 0.5) continue; // liegt still: nichts zu rechnen
      if (!b.ruhe) {
        b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt;
        const g = this.welt.boden(b.p.x, b.p.z, 0, b.p.y + 0.3);
        if (b.p.y - b.s * 0.4 < g) { b.p.y = g + b.s * 0.4; if (Math.abs(b.v.y) < 1) { b.ruhe = true; b.r.x = b.r.z = 0; } b.v.y = -b.v.y * 0.3; b.v.x *= 0.6; b.v.z *= 0.6; b.w.multiplyScalar(0.5); }
      }
      this.brocken.setMatrixAt(i, b.leben > 0 ? M4.compose(b.p, Q.setFromEuler(b.r), S.copy(b.f).multiplyScalar(s)) : NULL4); this.brocken.instanceMatrix.needsUpdate = true;
    }
    this.bLebt = letzter; this.brocken.count = letzter; this.brocken.visible = letzter > 0;

    // Hülsen
    letzter = 0;
    for (let i = 0; i < this.hLebt; i++) {
      const h = this.h[i]; if (h.leben <= 0) continue;
      h.leben -= dt; letzter = i + 1; h.v.y -= 9.8 * dt; h.p.addScaledVector(h.v, dt); h.r.x += h.w.x * dt; h.r.y += h.w.y * dt; h.r.z += h.w.z * dt;
      const g = this.welt.boden(h.p.x, h.p.z, 0, h.p.y + 0.2);
      if (h.p.y < g + 0.006) {
        h.p.y = g + 0.006; if (h.v.y < -0.8 && h.sprung < 3) { h.sprung++; this.aufHuelse && this.aufHuelse(h.p, h.sprung); }
        h.v.y = -h.v.y * 0.35; h.v.x *= 0.55; h.v.z *= 0.55; h.w.multiplyScalar(0.5); h.r.x = Math.PI / 2; h.r.y = 0;
      }
      this.huelsen.setMatrixAt(i, h.leben > 0 ? M4.compose(h.p, Q.setFromEuler(h.r), S.set(1, 1, 1)) : NULL4);
    }
    this.hLebt = letzter; this.huelsen.count = letzter; this.huelsen.visible = letzter > 0; if (letzter) this.huelsen.instanceMatrix.needsUpdate = true;

    for (const l of this.lichter) { if (l.leben <= 0) { l.intensity = 0; continue; } l.leben -= dt; l.intensity = l.start * Math.max(0, l.leben / l.max) ** 1.3; }
  }

  leeren() {
    this.schwarm.leeren(); for (const b of this.b) b.leben = 0; for (const h of this.h) h.leben = 0; this.bLebt = this.hLebt = this.lMax = this.lNext = this.bNext = this.hNext = 0;
    for (const m of [this.brocken, this.huelsen]) { for (let i = 0; i < m.instanceMatrix.count; i++) m.setMatrixAt(i, NULL4); m.instanceMatrix.needsUpdate = true; } // sonst hängen alte Steine in der Luft, sobald ein neuer fliegt
    this.brocken.count = this.huelsen.count = this.spurenNetz.count = 0; this.brocken.visible = this.huelsen.visible = this.spurenNetz.visible = false; for (const l of this.loecher) l.c = null;
    this.welle.visible = false; for (const l of this.lichter) { l.intensity = 0; l.leben = 0; }
  }
}
