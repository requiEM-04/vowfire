// Hush, Schall-Spezialistin: C Stillezone, Q Echo-Köder, E Echolot, X Totenstille (Ulti)
import * as THREE from 'three';
import { Held } from './held.js?v=0.10.0';
import { klonen } from './modelle.js?v=0.10.0';
import { wellenMaterial } from './effekte.js?v=0.10.0';
import { blitzFaktor } from './einstellungen.js?v=0.10.0';

export const HUSH = {
  zone: { radius: 5, dauer: 10, wurf: 12, auf: 0.55 },
  koeder: { dauer: 9, wurf: 15, treffer: 9, schuss: 40, schritt: 18 },
  lot: { weite: 30, dauer: 4, puls: 1.25, ausholen: 0.28 },
  stille: { radius: 25, dauer: 8, schlag: 0.38, welle: 0.9 },
};
// Was der Köder abspielt: [Zeit, Art, Anzahl, Abstand in s]
const HOERSPIEL = [[0.7, 'schuss', 3, 0.11], [1.8, 'schritt', 6, 0.33], [4.2, 'schuss', 4, 0.105], [5.3, 'schritt', 5, 0.31], [7.3, 'schuss', 3, 0.12]];
const MINT = 0x3fe0c8, V = new THREE.Vector3();

// Kuppel aus Schall: Rand glüht, feine Linien sinken nach unten, am Boden dichter
function kuppelMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 }, uZeit: { value: 0 }, uAuf: { value: 1 }, uDicht: { value: 1 } },
    vertexShader: 'varying vec3 vP, vN, vV; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float uA, uZeit, uAuf, uDicht; varying vec3 vP, vN, vV;
      void main(){ float r = pow( 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) ), 2.6 ), h = vP.y, w = atan( vP.z, vP.x );
        float welle = h * 26.0 * uDicht + uZeit * 2.2 + sin( w * 7.0 + uZeit * 0.7 ) * 0.35 * sin( w * 3.0 - uZeit * 0.4 );
        float linie = pow( 0.5 + 0.5 * cos( welle * 6.2831 * 0.32 ), 14.0 ) * ( 0.35 + 0.65 * smoothstep( -0.2, 0.9, sin( w * 5.0 + h * 9.0 - uZeit * 1.3 ) ) );
        float fuss = pow( 1.0 - clamp( h * 2.6, 0.0, 1.0 ), 5.0 ), kante = smoothstep( uAuf, uAuf - 0.06, h ), stirn = kante * smoothstep( uAuf - 0.16, uAuf - 0.02, h ) * step( uAuf, 0.98 );
        float a = ( r * 0.40 + linie * ( 0.07 + 0.24 * r ) + fuss * 0.22 + 0.006 + stirn * 0.8 ) * kante;
        gl_FragColor = vec4( ( vec3( 0.10, 0.80, 0.66 ) * a + vec3( 0.55, 0.9, 0.85 ) * a * a * 0.8 ) * uA, 1.0 ); }`,
  });
}

export class Hush extends Held {
  constructor(spiel) {
    super(spiel, 'hush', ['daempfer', 'koeder', 'echolot', 'stimmgabel']);
    for (const g of Object.values(this.werkzeuge)) g.traverse((o) => { if (o.isMesh && o.material.map) o.material.color.setScalar(1.9); });
    this.zonen = []; this.koederListe = []; this.lot = null; this.schlag = null; this.stilleRest = 0;
    // Feste Vorräte: nichts wird mitten im Spiel neu übersetzt
    const kg = new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), netz = (geo, mat, ord) => { const m = new THREE.Mesh(geo, mat); m.visible = false; m.frustumCulled = false; m.renderOrder = ord; spiel.szene.add(m); return m; };
    this.kuppeln = [0, 1].map(() => netz(kg, kuppelMaterial(), 6)); this.schock = netz(new THREE.SphereGeometry(1, 64, 40), kuppelMaterial(), 7);
    const rg = new THREE.RingGeometry(0.5, 1, 72, 1).rotateX(-Math.PI / 2);
    this.ringe = Array.from({ length: 6 }, () => { const m = netz(rg, wellenMaterial('float r = length( vP.xz ); float a = pow( smoothstep( 0.5, 1.0, r ), 4.0 );', MINT), 6); m.t = 9; m.dauer = 1; return m; });
  }

  neu() {
    for (const z of this.zonen) { this.weg(z.m); z.kuppel.visible = false; } for (const k of this.koederListe) { k.weg = true; this.weg(k.m); }
    this.zonen = []; this.koederListe = []; this.lot = this.schlag = null; this.stilleRest = 0; this.schock.visible = false; for (const r of this.ringe) { r.t = 9; r.visible = false; }
    this.spiel.ton.stille(false); document.body.classList.remove('stille'); super.neu();
  }

  benutzen(k) { if (k === 'faehC') this.zoneWerfen(); else if (k === 'faehQ') this.koederWerfen(); else if (k === 'faehE') this.lotStart(); else this.stilleStart(); }

  tick(dt) { super.tick(dt); this.zonenTick(dt); this.koederTick(dt); this.lotTick(dt); this.stilleTick(dt); }

  laufend() {
    const o = {}, z = this.zonen[this.zonen.length - 1], k = this.koederListe[this.koederListe.length - 1];
    if (z) o.faehC = 1 - z.t / HUSH.zone.dauer; if (k) o.faehQ = 1 - k.t / HUSH.koeder.dauer; if (this.lot && this.lot.t > 0) o.faehE = 1 - this.lot.t / HUSH.lot.dauer; if (this.stilleRest > 0) o.faehX = this.stilleRest / HUSH.stille.dauer;
    return o;
  }

  ring(p, weite, dauer = 0.7) { const r = this.ringe.reduce((a, b) => (b.t / b.dauer > a.t / a.dauer ? b : a)); r.t = 0; r.dauer = dauer; r.weite = weite; r.position.set(p.x, p.y + 0.05, p.z); r.scale.setScalar(0.01); r.visible = true; }

  // ---------- C: Stillezone ----------
  zoneWerfen() {
    if (!this.nehmen('faehC')) return;
    this.werkzeugZeigen('daempfer', 0.45);
    this.werfen('daempfer', 'faehC', HUSH.zone.wurf, (p) => this.zoneSetzen(p), [0, 8, 0]);
  }
  zoneSetzen(p) {
    const sp = this.spiel; if (this.zonen.length >= 2) this.zoneWeg(this.zonen.shift());
    const m = klonen('daempfer'); m.position.copy(p); m.rotation.y = Math.random() * 6; m.scale.setScalar(1.5); sp.szene.add(m); this.licht(m.userData.probe, p);
    const kuppel = this.kuppeln.find((k) => !this.zonen.some((z) => z.kuppel === k)); kuppel.position.copy(p); kuppel.scale.set(HUSH.zone.radius, HUSH.zone.radius * 0.72, HUSH.zone.radius); kuppel.visible = true;
    this.zonen.push({ m, p: p.clone(), t: 0, kuppel }); this.ring(p, HUSH.zone.radius, 0.6);
    sp.ton.spielen('zoneAuf', { pos: p, laut: 0.9, ref: 5, hall: 0.1 });
    for (let i = 0; i < 14; i++) { const w = i / 14 * 6.283; sp.effekte.staub(V.set(p.x + Math.cos(w) * 0.3, p.y + 0.08, p.z + Math.sin(w) * 0.3).clone(), new THREE.Vector3(Math.cos(w) * 5, 0.3, Math.sin(w) * 5), [0.6, 0.62, 0.62], { leben: 0.8, groesse: 0.22, wachs: 2, alpha: 0.32, zieh: 4 }); }
  }
  zoneWeg(z) { this.weg(z.m); z.kuppel.visible = false; }
  zonenTick(dt) {
    for (let i = this.zonen.length - 1; i >= 0; i--) { const z = this.zonen[i]; z.t += dt; if (z.t >= HUSH.zone.dauer) { this.spiel.ton.spielen('zoneZu', { pos: z.p, laut: 0.6, ref: 4 }); this.zoneWeg(z); this.zonen.splice(i, 1); } }
  }
  // Geräusch an dieser Stelle verschluckt?
  schluckt(p) { return this.zonen.some((z) => z.t > 0.15 && Math.hypot(p.x - z.p.x, p.z - z.p.z) < HUSH.zone.radius && p.y > z.p.y - 1 && p.y < z.p.y + HUSH.zone.radius * 0.72); }

  // ---------- Q: Echo-Köder ----------
  koederWerfen() {
    if (!this.nehmen('faehQ')) return;
    this.werkzeugZeigen('koeder', 0.5);
    this.werfen('koeder', 'faehQ', HUSH.koeder.wurf, (p, ri) => this.koederSetzen(p, ri), [7, 0, 3]);
  }
  koederSetzen(p, ri) {
    const sp = this.spiel, m = klonen('koeder'); m.position.copy(p); m.rotation.y = Math.atan2(-ri.x, -ri.z); m.scale.setScalar(1.7); sp.szene.add(m); this.licht(m.userData.probe, p); // größer als in der Hand: Teleskopbeine fahren aus
    const k = { m, pos: p.clone(), kopf: p.clone().add(new THREE.Vector3(0, 0.36, 0)), t: 0, nr: 0, folge: null, hp: HUSH.koeder.treffer, weg: false, wackel: 0 };
    k.getroffen = (dir, mund) => { const t = V.subVectors(k.kopf, mund).dot(dir); if (V.copy(mund).addScaledVector(dir, t).distanceTo(k.kopf) < 0.3) { k.wackel = 1; sp.ton.spielen('einschlagMetall', { pos: k.kopf, laut: 0.5 }); if (--k.hp <= 0) k.t = HUSH.koeder.dauer; } };
    this.koederListe.push(k); sp.ton.spielen('einrasten', { pos: p, laut: 0.7 });
  }
  koederTick(dt) {
    const sp = this.spiel, K = HUSH.koeder;
    for (let i = this.koederListe.length - 1; i >= 0; i--) {
      const k = this.koederListe[i]; k.t += dt; k.wackel = Math.max(0, k.wackel - dt * 5);
      if (k.nr < HOERSPIEL.length && k.t >= HOERSPIEL[k.nr][0]) { const [, art, n, ab] = HOERSPIEL[k.nr++]; k.folge = { art, n, ab, uhr: 0 }; }
      const f = k.folge;
      if (f && f.n > 0 && (f.uhr -= dt) <= 0) {
        f.uhr += f.ab; f.n--; k.wackel = Math.max(k.wackel, f.art === 'schuss' ? 0.8 : 0.3);
        if (f.art === 'schuss') { sp.ton.spielen('schuss', { pos: k.kopf, laut: 0.75, ref: 5, hall: 0.5 }); sp.effekte.schein(k.kopf, 0.5, [0.2, 1.1, 0.9], 0.07); this.ring(k.pos, 3.2, 0.45); }
        else { sp.ton.spielen('schritt', { pos: k.pos, laut: 0.7, ref: 3 }); this.ring(k.pos, 1.5, 0.4); }
        sp.geraeusch(k.pos, f.art === 'schuss' ? K.schuss : K.schritt, f.art, k);
      }
      if (k.t >= K.dauer) {
        k.weg = true; for (let j = 0; j < 14; j++) sp.effekte.funke(k.kopf, new THREE.Vector3((Math.random() - 0.5) * 5, Math.random() * 4, (Math.random() - 0.5) * 5), 0.2 + Math.random() * 0.3, 0.01);
        for (let j = 0; j < 6; j++) sp.effekte.staub(k.kopf.clone(), new THREE.Vector3((Math.random() - 0.5), 0.8, (Math.random() - 0.5)), [0.35, 0.36, 0.37], { leben: 1, groesse: 0.2, alpha: 0.5 });
        sp.ton.spielen('koederAus', { pos: k.kopf, laut: 0.7, ref: 4 }); this.weg(k.m); this.koederListe.splice(i, 1);
      }
    }
  }

  // ---------- E: Echolot ----------
  lotStart() {
    if (!this.nehmen('faehE')) return;
    this.werkzeugZeigen('echolot', 1.05); this.lot = { t: -HUSH.lot.ausholen, puls: 0, gefunden: new Set() };
  }
  lotTick(dt) {
    const l = this.lot, L = HUSH.lot, sp = this.spiel; if (!l) return; l.t += dt; if (l.t < 0) return;
    if (l.t >= l.puls * L.puls && l.puls * L.puls < L.dauer - 0.5) { l.puls++; sp.effekte.ringStart(sp.spieler.pos, L.weite, MINT, false); sp.ton.spielen('lot', { laut: 0.55, hall: 0.8, streu: 0 }); }
    for (const b of sp.bots) {
      if (b.tot || b.puppe && !(b.tempo > 0) || !(b.laerm > 0) || b.pos.distanceTo(sp.spieler.pos) > L.weite) continue;
      if (!l.gefunden.has(b)) { l.gefunden.add(b); sp.ton.spielen('lotTreffer', { laut: 0.5, streu: 0, hall: 0.2, tonhoehe: 1 + l.gefunden.size * 0.06 }); }
      b.xrayAn(0.45, MINT);
    }
    if (l.t >= L.dauer) { const n = l.gefunden.size; sp.hud.hinweis(n ? `${n} ${n === 1 ? 'GERÄUSCH' : 'GERÄUSCHE'} GEORTET` : 'ALLES STILL · WER STEHT, IST NICHT ZU HÖREN'); this.lot = null; }
  }

  // ---------- X: Totenstille ----------
  stilleStart() {
    if (this.schlag || !this.nehmen('faehX')) return;
    this.ulti = 0; this.werkzeugZeigen('stimmgabel', 1.15); this.schlag = { t: 0, los: false };
  }
  stilleTick(dt) {
    const s = this.schlag, S = HUSH.stille, sp = this.spiel;
    if (s) {
      s.t += dt;
      if (!s.los && s.t >= S.schlag) {
        s.los = true; s.p = sp.spieler.pos.clone(); this.stilleRest = S.dauer; let n = 0;
        sp.ton.spielen('gabel', { laut: 0.95, streu: 0, hall: 0.5 }); sp.ton.stille(true); document.body.classList.add('stille'); sp.kameraRuck(0.018);
        this.schock.position.copy(s.p).y += 1.2; this.schock.visible = true; this.ring(s.p, S.radius, 0.9);
        for (const b of sp.bots) if (!b.tot && !b.puppe && b.pos.distanceTo(s.p) <= S.radius) { b.stilleAn(S.dauer); n++; }
        sp.hud.hinweis(n ? `${n} GEGNER ${n === 1 ? 'HÖRT' : 'HÖREN'} NICHTS MEHR` : 'KEIN GEGNER IN 25 M');
      }
      if (s.t > S.schlag + S.welle + 0.1) { this.schlag = null; this.schock.visible = false; }
    }
    if (this.stilleRest > 0) { this.stilleRest -= dt; if (this.stilleRest <= 0) { sp.ton.stille(false); document.body.classList.remove('stille'); sp.ton.spielen('zoneZu', { laut: 0.6 }); } }
  }

  // ---------- je Bild ----------
  bild(dt) {
    super.bild(dt); const sp = this.spiel, Z = HUSH.zone;
    for (const z of this.zonen) {
      const u = z.kuppel.material.uniforms, k = Math.min(1, z.t / Z.auf), rest = Z.dauer - z.t; u.uZeit.value = sp.zeit; u.uAuf.value = 1.05 * (1 - (1 - k) ** 2.2);
      u.uA.value = Math.min(1, rest / 0.5) * (rest < 2 ? 0.72 + 0.28 * Math.cos(rest * 9) : 1);
    }
    for (const k of this.koederListe) {
      const auf = Math.min(1, k.t / 0.35), e = 1 - (1 - auf) ** 3; k.m.scale.set(1.7, 1.7 * (0.35 + 0.65 * e + Math.sin(auf * Math.PI) * 0.12), 1.7);
      k.m.rotation.x = Math.sin(sp.zeit * 71) * 0.05 * k.wackel; k.m.rotation.z = Math.cos(sp.zeit * 63) * 0.05 * k.wackel;
    }
    for (const r of this.ringe) { if (!r.visible) continue; r.t += dt; const k = r.t / r.dauer; if (k >= 1) { r.visible = false; continue; } r.scale.setScalar(0.1 + (1 - (1 - k) ** 2.2) * r.weite); r.material.uniforms.uA.value = (1 - k) ** 1.5 * 0.9; }
    if (this.schlag && this.schlag.los) { const k = Math.min(1, (this.schlag.t - HUSH.stille.schlag) / HUSH.stille.welle), u = this.schock.material.uniforms; this.schock.scale.setScalar(0.5 + (1 - (1 - k) ** 1.8) * HUSH.stille.radius); u.uAuf.value = 2; u.uDicht.value = 0.4; u.uZeit.value = sp.zeit * 3; u.uA.value = (1 - k) ** 1.4 * (0.6 + 0.8 * blitzFaktor()); }
  }

  pose(n, g, k, ein, aus) {
    if (n === 'daempfer') { g.rotation.set(0.55 - k * 0.9, k * 0.8, 0.1); g.position.y += k * 0.09; g.position.z -= k * 0.16; }
    if (n === 'koeder') { g.scale.setScalar(0.85); g.position.set(-0.08, -0.40 + 0.18 * ein + k * 0.06 - aus * 0.2, -0.46 - k * 0.12); g.rotation.set(0.25 - k * 1.1, 0.5, 0.05); }
    if (n === 'echolot') { const w = this.werkzeugZeit; g.position.set(-0.015, -0.33 + 0.24 * (1 - (1 - ein) ** 3) - aus * aus * 0.3, -0.44); g.scale.setScalar(0.85); g.rotation.set(0.16 - aus * 0.6, Math.sin(w * 3.2) * 0.12, Math.sin(w * 2.1) * 0.03); }
    if (n === 'stimmgabel') {
      const w = this.werkzeugZeit, S = HUSH.stille.schlag, hol = Math.min(1, w / S), nach = Math.max(0, w - S), b = Math.exp(-nach * 3.5);
      g.scale.setScalar(0.82); g.position.set(-0.02 + (w > S ? Math.sin(nach * 190) * 0.0022 * b : 0), -0.34 + 0.24 * ein - aus * aus * 0.3, -0.42 + (hol < 1 ? 0.05 * Math.sin(hol * Math.PI) : -0.03 * b));
      g.rotation.set(hol < 1 ? 0.5 * Math.sin(hol * Math.PI * 0.8) - 0.3 * hol : -0.25 * b - aus * 0.6, 0.35, hol < 1 ? -0.35 * hol : -0.35 * b);
    }
  }
}
