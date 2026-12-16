// Effekte aus festen Pools: Teilchen (Staub, Funken, Dampf), Brocken, Hülsen, Leuchtspuren, Einschusslöcher, Lichter
import * as THREE from 'three';
import { blitzFaktor } from './einstellungen.js?v=0.4.4';

const V = new THREE.Vector3(), Q = new THREE.Quaternion(), M4 = new THREE.Matrix4(), S = new THREE.Vector3(1, 1, 1);

function weicheScheibe() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
function lochTextur() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, 'rgba(10,10,10,1)'); g.addColorStop(0.22, 'rgba(25,25,25,.95)'); g.addColorStop(0.35, 'rgba(70,68,64,.7)'); g.addColorStop(1, 'rgba(90,88,84,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.strokeStyle = 'rgba(30,30,30,.6)'; x.lineWidth = 1.5;
  for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + Math.random(); x.beginPath(); x.moveTo(32 + Math.cos(a) * 7, 32 + Math.sin(a) * 7); x.lineTo(32 + Math.cos(a) * (14 + Math.random() * 12), 32 + Math.sin(a) * (14 + Math.random() * 12)); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Effekte {
  constructor(szene, welt, kamera) {
    this.szene = szene; this.welt = welt; this.kamera = kamera;
    // ---- Teilchen (Points mit eigener Größe/Farbe/Alpha) ----
    const N = this.N = 900;
    this.t = Array.from({ length: N }, () => ({ leben: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), g: 0, groesse: 0.1, wachs: 0, farbe: [1, 1, 1], alpha: 1, zieh: 0 }));
    this.tNext = 0;
    const geo = new THREE.BufferGeometry();
    this.tPos = new Float32Array(N * 3); this.tGr = new Float32Array(N); this.tFa = new Float32Array(N * 4);
    geo.setAttribute('position', new THREE.BufferAttribute(this.tPos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aGroesse', new THREE.BufferAttribute(this.tGr, 1).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aFarbe', new THREE.BufferAttribute(this.tFa, 4).setUsage(THREE.DynamicDrawUsage));
    const mat = (additiv) => new THREE.ShaderMaterial({
      uniforms: { uTex: { value: weicheScheibe() }, uSkala: { value: 600 } },
      vertexShader: `attribute float aGroesse; attribute vec4 aFarbe; varying vec4 vF; uniform float uSkala;
        void main(){ vF=aFarbe; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize = aGroesse*uSkala/max(0.05,-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform sampler2D uTex; varying vec4 vF; void main(){ vec4 t=texture2D(uTex, gl_PointCoord); gl_FragColor=vec4(vF.rgb, vF.a*t.a); if(gl_FragColor.a<0.004) discard; }`,
      transparent: true, depthWrite: false, blending: additiv ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.punkte = new THREE.Points(geo, mat(false)); this.punkte.frustumCulled = false; this.punkte.renderOrder = 5;
    szene.add(this.punkte);
    // getrennte, additive Funken
    this.f = Array.from({ length: 300 }, () => ({ leben: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), alt: new THREE.Vector3() }));
    this.fNext = 0;
    const fgeo = new THREE.BufferGeometry(); this.fPos = new Float32Array(300 * 6); this.fCol = new Float32Array(300 * 6);
    fgeo.setAttribute('position', new THREE.BufferAttribute(this.fPos, 3).setUsage(THREE.DynamicDrawUsage));
    fgeo.setAttribute('color', new THREE.BufferAttribute(this.fCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.funkenLinien = new THREE.LineSegments(fgeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.funkenLinien.frustumCulled = false; szene.add(this.funkenLinien);

    // ---- Brocken (instanziert) ----
    this.BN = 260;
    this.brocken = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), this.BN);
    this.brocken.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.brocken.castShadow = false; this.brocken.frustumCulled = false;
    this.b = Array.from({ length: this.BN }, () => ({ leben: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 0.05, ruhe: false }));
    this.bNext = 0;
    const weiss = new THREE.Color(1, 1, 1); for (let i = 0; i < this.BN; i++) { this.brocken.setColorAt(i, weiss); this.brocken.setMatrixAt(i, M4.makeScale(0, 0, 0)); }
    szene.add(this.brocken);

    // ---- Hülsen ----
    this.HN = 40;
    const hgeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.04, 8); hgeo.rotateZ(Math.PI / 2);
    this.huelsen = new THREE.InstancedMesh(hgeo, new THREE.MeshStandardMaterial({ color: 0xc9a24a, metalness: 0.9, roughness: 0.3 }), this.HN);
    this.huelsen.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.huelsen.frustumCulled = false;
    this.h = Array.from({ length: this.HN }, () => ({ leben: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), sprung: 0 }));
    this.hNext = 0; for (let i = 0; i < this.HN; i++) this.huelsen.setMatrixAt(i, M4.makeScale(0, 0, 0));
    szene.add(this.huelsen);

    // ---- Leuchtspuren ----
    this.spuren = [];
    const sgeo = new THREE.BoxGeometry(1, 1, 1); sgeo.translate(0, 0, -0.5);
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(sgeo, new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.visible = false; m.frustumCulled = false; szene.add(m); this.spuren.push({ m, leben: 0, max: 0.05 });
    }
    this.sNext = 0;

    // ---- Einschusslöcher ----
    this.lochMat = new THREE.MeshBasicMaterial({ map: lochTextur(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    this.loecher = []; const lgeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 64; i++) { const m = new THREE.Mesh(lgeo, this.lochMat); m.visible = false; m.renderOrder = 2; szene.add(m); this.loecher.push({ m, c: null }); }
    this.lNext = 0;

    // ---- Lichter (fest, nie neu anlegen) ----
    this.lichter = [];
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffb070, 0, 9, 2); l.leben = 0; l.max = 0.05; l.start = 0; szene.add(l); this.lichter.push(l); }
    this.lNextLicht = 0;

    // ---- Ring (Klopfprobe) ----
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 96), new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.visible = false; szene.add(this.ring);
    this.ringZeit = 0;
  }

  // ---------- Erzeuger ----------
  teilchen(o) {
    const t = this.t[this.tNext]; this.tNext = (this.tNext + 1) % this.N;
    t.p.copy(o.p); t.v.copy(o.v || V.set(0, 0, 0)); t.max = t.leben = o.leben ?? 0.6; t.g = o.g ?? 0; t.groesse = o.groesse ?? 0.15; t.wachs = o.wachs ?? 0;
    t.farbe = o.farbe || [0.7, 0.7, 0.7]; t.alpha = o.alpha ?? 0.6; t.zieh = o.zieh ?? 2;
  }

  funke(p, v, leben = 0.25) {
    const f = this.f[this.fNext]; this.fNext = (this.fNext + 1) % this.f.length;
    f.p.copy(p); f.alt.copy(p); f.v.copy(v); f.leben = f.max = leben;
  }

  brockenWurf(p, v, groesse, farbe) {
    const b = this.b[this.bNext]; const i = this.bNext; this.bNext = (this.bNext + 1) % this.BN;
    b.p.copy(p); b.v.copy(v); b.leben = 3 + Math.random() * 2; b.s = groesse; b.ruhe = false;
    b.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); b.w.set((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20);
    this.brocken.setColorAt(i, new THREE.Color(farbe)); this.brocken.instanceColor.needsUpdate = true;
  }

  huelse(p, v) {
    const h = this.h[this.hNext]; this.hNext = (this.hNext + 1) % this.HN;
    h.p.copy(p); h.v.copy(v); h.leben = 3; h.sprung = 0; h.r.set(0, Math.random() * 6, 0); h.w.set((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 30);
  }

  spur(von, nach, breite = 0.012, farbe = 0xffd9a0, max = 0.045) {
    const s = this.spuren[this.sNext]; this.sNext = (this.sNext + 1) % this.spuren.length;
    const L = von.distanceTo(nach); if (L < 0.5) return;
    s.m.position.copy(von); s.m.lookAt(nach); s.m.scale.set(breite, breite, L);
    s.m.material.color.setHex(farbe); s.m.material.opacity = 1; s.m.visible = true; s.leben = s.max = max;
  }

  loch(p, n, c, groesse = 0.09) {
    const l = this.loecher[this.lNext]; this.lNext = (this.lNext + 1) % this.loecher.length;
    l.m.position.set(p.x + n[0] * 0.006, p.y + n[1] * 0.006, p.z + n[2] * 0.006);
    V.set(p.x + n[0], p.y + n[1], p.z + n[2]); l.m.lookAt(V);
    l.m.rotateZ(Math.random() * 6.28); const s = groesse * (0.8 + Math.random() * 0.4); l.m.scale.set(s, s, s);
    l.m.visible = true; l.c = c;
  }

  loecherWeg(c) { for (const l of this.loecher) if (l.c === c) { l.m.visible = false; l.c = null; } }

  licht(p, farbe, staerke, weite, dauer) {
    const l = this.lichter[this.lNextLicht]; this.lNextLicht = (this.lNextLicht + 1) % this.lichter.length;
    l.position.copy(p); l.color.setHex(farbe); l.start = staerke * blitzFaktor(); l.intensity = l.start; l.distance = weite; l.leben = l.max = dauer;
  }

  // Einschlag auf Fläche
  einschlag(p, n, stoff, c) {
    const N = V.set(n[0], n[1], n[2]);
    this.loch(p, n, c);
    if (stoff === 'metall') {
      for (let i = 0; i < 9; i++) {
        const v = new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.2, (Math.random() - 0.5) * 2).add(N.clone().multiplyScalar(1.4)).normalize().multiplyScalar(4 + Math.random() * 6);
        this.funke(p, v, 0.15 + Math.random() * 0.25);
      }
      this.licht(p.clone().add(N.clone().multiplyScalar(0.2)), 0xffc080, 0.8, 1.8, 0.04);
      this.teilchen({ p, v: N.clone().multiplyScalar(0.4), leben: 0.35, groesse: 0.12, wachs: 0.4, farbe: [0.5, 0.5, 0.5], alpha: 0.35 });
    } else {
      for (let i = 0; i < 5; i++) {
        const v = new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5) + 0.3, (Math.random() - 0.5)).multiplyScalar(1.2).add(N.clone().multiplyScalar(0.6 + Math.random() * 0.8));
        this.teilchen({ p: p.clone().add(N.clone().multiplyScalar(0.03)), v, leben: 0.6 + Math.random() * 0.7, g: -0.6, groesse: 0.12 + Math.random() * 0.1, wachs: 0.5, farbe: [0.68, 0.67, 0.64], alpha: 0.45, zieh: 3 });
      }
      for (let i = 0; i < 4; i++) {
        const v = new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3).add(N.clone().multiplyScalar(2.5));
        this.brockenWurf(p.clone().add(N.clone().multiplyScalar(0.03)), v, 0.015 + Math.random() * 0.02, 0x8e8c88);
      }
      for (let i = 0; i < 3; i++) this.funke(p, new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3).add(N.clone().multiplyScalar(3)), 0.06);
    }
  }

  // Treffer am Bot: Splitter in Bot-Farbe
  splitter(p, richtung, farbe, viel = false) {
    const n = viel ? 12 : 6;
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3).add(richtung.clone().multiplyScalar(3));
      this.brockenWurf(p, v, 0.02 + Math.random() * 0.03, farbe);
    }
    for (let i = 0; i < 4; i++) this.funke(p, new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4).add(richtung.clone().multiplyScalar(2)), 0.08);
    this.teilchen({ p, v: richtung.clone().multiplyScalar(0.6), leben: 0.3, groesse: 0.2, wachs: 0.6, farbe: [0.6, 0.15, 0.18], alpha: 0.35 });
  }

  ringStart(p, weite) { this.ring.position.set(p.x, p.y + 0.05, p.z); this.ring.visible = true; this.ringZeit = 0; this.ringWeite = weite; }

  // ---------- Takt ----------
  tick(dt) {
    // Teilchen
    for (let i = 0; i < this.N; i++) {
      const t = this.t[i];
      if (t.leben > 0) {
        t.leben -= dt;
        t.v.y -= t.g * dt; t.v.multiplyScalar(Math.max(0, 1 - t.zieh * dt));
        t.p.addScaledVector(t.v, dt);
        const k = 1 - t.leben / t.max;
        this.tPos[i * 3] = t.p.x; this.tPos[i * 3 + 1] = t.p.y; this.tPos[i * 3 + 2] = t.p.z;
        this.tGr[i] = t.groesse * (1 + t.wachs * k * 3);
        this.tFa[i * 4] = t.farbe[0]; this.tFa[i * 4 + 1] = t.farbe[1]; this.tFa[i * 4 + 2] = t.farbe[2];
        this.tFa[i * 4 + 3] = t.alpha * Math.min(1, (1 - k) * 1.6) * Math.min(1, k * 12 + 0.3);
      } else { this.tGr[i] = 0; this.tFa[i * 4 + 3] = 0; }
    }
    const ga = this.punkte.geometry.attributes; ga.position.needsUpdate = ga.aGroesse.needsUpdate = ga.aFarbe.needsUpdate = true;
    this.punkte.material.uniforms.uSkala.value = innerHeight * 0.9;

    // Funken als kurze Striche
    for (let i = 0; i < this.f.length; i++) {
      const f = this.f[i], o = i * 6;
      if (f.leben > 0) {
        f.leben -= dt; f.alt.copy(f.p); f.v.y -= 9.8 * dt; f.p.addScaledVector(f.v, dt);
        const k = Math.max(0, f.leben / f.max);
        this.fPos[o] = f.p.x; this.fPos[o + 1] = f.p.y; this.fPos[o + 2] = f.p.z;
        this.fPos[o + 3] = f.p.x - f.v.x * 0.018; this.fPos[o + 4] = f.p.y - f.v.y * 0.018; this.fPos[o + 5] = f.p.z - f.v.z * 0.018;
        this.fCol[o] = this.fCol[o + 3] = 1.0 * k; this.fCol[o + 1] = this.fCol[o + 4] = 0.75 * k; this.fCol[o + 2] = this.fCol[o + 5] = 0.4 * k;
      } else for (let j = 0; j < 6; j++) { this.fPos[o + j] = 0; this.fCol[o + j] = 0; }
    }
    this.funkenLinien.geometry.attributes.position.needsUpdate = this.funkenLinien.geometry.attributes.color.needsUpdate = true;

    // Brocken
    for (let i = 0; i < this.BN; i++) {
      const b = this.b[i];
      if (b.leben <= 0) continue;
      b.leben -= dt;
      if (!b.ruhe) {
        b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt);
        b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt;
        const g = this.welt.boden(b.p.x, b.p.z, 0, b.p.y + 0.3);
        if (b.p.y - b.s * 0.5 < g) {
          b.p.y = g + b.s * 0.5;
          if (Math.abs(b.v.y) < 1) { b.ruhe = true; }
          b.v.y = -b.v.y * 0.3; b.v.x *= 0.6; b.v.z *= 0.6; b.w.multiplyScalar(0.5);
        }
      }
      const s = b.leben < 0.5 ? b.s * b.leben * 2 : b.s;
      Q.setFromEuler(b.r); S.set(s, s * 0.7, s * 0.85);
      this.brocken.setMatrixAt(i, M4.compose(b.p, Q, S));
      if (b.leben <= 0) this.brocken.setMatrixAt(i, M4.makeScale(0, 0, 0));
    }
    this.brocken.instanceMatrix.needsUpdate = true;

    // Hülsen
    for (let i = 0; i < this.HN; i++) {
      const h = this.h[i];
      if (h.leben <= 0) continue;
      h.leben -= dt;
      h.v.y -= 9.8 * dt; h.p.addScaledVector(h.v, dt);
      h.r.x += h.w.x * dt; h.r.y += h.w.y * dt; h.r.z += h.w.z * dt;
      const g = this.welt.boden(h.p.x, h.p.z, 0, h.p.y + 0.2);
      if (h.p.y < g + 0.006) {
        h.p.y = g + 0.006;
        if (h.v.y < -0.8 && h.sprung < 3) { h.sprung++; this.aufHuelse && this.aufHuelse(h.p, h.sprung); }
        h.v.y = -h.v.y * 0.35; h.v.x *= 0.55; h.v.z *= 0.55; h.w.multiplyScalar(0.5); h.r.x = Math.PI / 2 * Math.round(h.r.x / (Math.PI / 2));
      }
      Q.setFromEuler(h.r); S.set(1, 1, 1);
      this.huelsen.setMatrixAt(i, h.leben > 0 ? M4.compose(h.p, Q, S) : M4.makeScale(0, 0, 0));
    }
    this.huelsen.instanceMatrix.needsUpdate = true;

    // Spuren
    for (const s of this.spuren) {
      if (!s.m.visible) continue;
      s.leben -= dt; if (s.leben <= 0) { s.m.visible = false; continue; }
      s.m.material.opacity = s.leben / s.max;
    }
    // Lichter
    for (const l of this.lichter) {
      if (l.leben <= 0) { l.intensity = 0; continue; }
      l.leben -= dt; l.intensity = l.start * Math.max(0, l.leben / l.max);
    }
    // Ring
    if (this.ring.visible) {
      this.ringZeit += dt; const k = this.ringZeit / 0.9;
      const r = 0.5 + k * this.ringWeite; this.ring.scale.set(r, r, r);
      this.ring.material.opacity = Math.max(0, 1 - k) * 0.9;
      if (k >= 1) this.ring.visible = false;
    }
  }

  leeren() {
    for (const t of this.t) t.leben = 0; for (const f of this.f) f.leben = 0;
    for (let i = 0; i < this.BN; i++) { this.b[i].leben = 0; this.brocken.setMatrixAt(i, M4.makeScale(0, 0, 0)); }
    for (let i = 0; i < this.HN; i++) { this.h[i].leben = 0; this.huelsen.setMatrixAt(i, M4.makeScale(0, 0, 0)); }
    for (const l of this.loecher) { l.m.visible = false; l.c = null; }
    for (const s of this.spuren) s.m.visible = false;
    this.ring.visible = false;
    for (const l of this.lichter) { l.intensity = 0; l.leben = 0; }
    this.brocken.instanceMatrix.needsUpdate = true; this.huelsen.instanceMatrix.needsUpdate = true;
  }
}
