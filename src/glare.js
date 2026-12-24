// Glare, Licht-Technikerin: C Blendlaterne, Q Trugbild, E Lichtschranke, X Brennglas (Ulti)
import * as THREE from 'three';
import { Held } from './held.js?v=0.11.0';
import { klonen } from './modelle.js?v=0.11.0';
import { Bot } from './bots.js?v=0.11.0';

export const GLARE = {
  blende: { wurf: 14, zuender: 0.28, weite: 16, dauer: 2.6, winkel: -0.2 },
  trug: { dauer: 8, tempo: 4.2, laufen: 2.2, treffer: 10, schuss: 34, ausholen: 0.22 },
  schranke: { reichweite: 4.5, laenge: 9, ausloesungen: 3, zeigen: 3.5, bremse: 3 },
  linse: { dauer: 8, weite: 45, kegel: Math.cos(24 * Math.PI / 180), wand: 0.7 },
};
const VIOLETT = 0xa98bff, HELL = [1.5, 1.1, 3.2], V = new THREE.Vector3(), V2 = new THREE.Vector3();

// Körper aus Licht: Zeilen laufen hoch, Kanten glühen, beim Auflösen zerreißt das Bild
export function trugMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, uniforms: { uA: { value: 0 }, uZeit: { value: 0 }, uRiss: { value: 0 } },
    vertexShader: `#include <common>
#include <skinning_pars_vertex>
uniform float uZeit, uRiss; varying vec3 vN, vV; varying float vY;
void main(){
#include <skinbase_vertex>
#include <beginnormal_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
        vec4 w = modelMatrix * vec4( transformed, 1.0 ); vY = w.y; float z = floor( w.y * 16.0 ), r = fract( sin( z * 12.9898 + floor( uZeit * 14.0 ) * 78.233 ) * 43758.5453 );
        w.x += ( r - 0.5 ) * 0.5 * uRiss * step( 0.55, r ); vec4 mv = viewMatrix * w; vN = normalMatrix * objectNormal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uA, uZeit, uRiss; varying vec3 vN, vV; varying float vY;
      void main(){ float k = pow( 1.0 - abs( dot( normalize( vN ), normalize( vV ) ) ), 1.8 ), l = 0.5 + 0.5 * sin( vY * 150.0 - uZeit * 7.0 ), band = smoothstep( 0.9, 1.0, sin( vY * 3.0 - uZeit * 2.6 ) );
        float a = ( 0.30 + 0.26 * l + 0.5 * k + 0.35 * band ) * uA; if ( a < 0.02 ) discard;
        gl_FragColor = vec4( mix( vec3( 0.22, 0.13, 0.62 ), vec3( 0.85, 0.62, 1.7 ), clamp( k + band * 0.6 + l * 0.18, 0.0, 1.0 ) ) + uRiss * 0.25, min( 0.92, a ) ); }`,
  });
}
export function lichtstrahl() {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0x8f6bff, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  m.frustumCulled = false; m.renderOrder = 8; m.visible = false; return m;
}
function glasMaterial() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uZeit: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy / 0.086; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: 'uniform float uZeit; varying vec2 vP; void main(){ float r = length( vP ), s = smoothstep( 0.10, 0.0, abs( vP.x + vP.y * 0.5 - sin( uZeit * 2.4 ) * 1.2 ) ); float a = pow( r, 5.0 ) * 0.5 + 0.05 + s * 0.22; gl_FragColor = vec4( vec3( 0.42, 0.30, 1.0 ) * a, 1.0 ); }' });
}

export class Glare extends Held {
  constructor(spiel) {
    super(spiel, 'glare', ['blende', 'projektor', 'schranke', 'brennglas']);
    for (const g of Object.values(this.werkzeuge)) g.traverse((o) => { if (o.isMesh && o.material.map) o.material.color.setScalar(1.9); });
    this.glas = new THREE.Mesh(new THREE.CircleGeometry(0.086, 48), glasMaterial()); this.werkzeuge.brennglas.add(this.glas);
    this.laternen = []; this.schranken = []; this.trug = null; this.trugBot = null; this.trugUhr = 0; this.linse = 0; this.linseUhr = 0;
    this.strahlen = [0, 1].map(() => { const s = lichtstrahl(); spiel.szene.add(s); return s; });
  }

  neu() {
    for (const l of this.laternen) this.weg(l.m); for (const s of this.schranken) this.schrankeAbbauen(s);
    this.laternen = []; this.schranken = []; this.trugUhr = 0; this.linseAus(); if (this.trug) this.trug.weg = true; this.trug = null; super.neu();
    // Figur für das Trugbild: ein Körper samt Gewehr aus Licht, einmal gebaut und danach nur noch umgesetzt
    if (!this.trugBot && this.spiel.welt.karte) {
      const b = this.trugBot = new Bot(this.spiel, { pos: this.spiel.welt.karte.spieler.pos, route: [] }); this.trugStoff = [trugMaterial(), trugMaterial()]; b.k.netz.material = this.trugStoff[0]; b.k.netz.receiveShadow = false; b.schatten.visible = false;
      b.gewehr.netz.traverse((o) => { if (o.isMesh) o.material = this.trugStoff[1]; });
    }
    if (this.trugBot) this.trugBot.wurzel.visible = false;
  }

  benutzen(k) { if (k === 'faehC') this.blendeWerfen(); else if (k === 'faehQ') this.trugStart(); else if (k === 'faehE') this.schrankeSetzen(); else this.linseStart(); }
  tick(dt) { super.tick(dt); this.blendeTick(dt); this.trugTick(dt); this.schrankenTick(dt); this.linseTick(dt); }
  laufend() { const o = {}; if (this.trug) o.faehQ = 1 - this.trug.t / GLARE.trug.dauer; if (this.linse > 0) o.faehX = this.linse / GLARE.linse.dauer; return o; }
  durchWand() { return this.linse > 0 ? GLARE.linse.wand : 0; }

  // ---------- C: Blendlaterne ----------
  blendeWerfen() {
    if (!this.nehmen('faehC')) return; this.werkzeugZeigen('blende', 0.42);
    this.werfen('blende', 'faehC', GLARE.blende.wurf, (p) => {
      const m = klonen('blende'); m.position.copy(p).y += 0.055; m.scale.setScalar(1.3); this.spiel.szene.add(m); this.licht(m.userData.probe, p); this.laternen.push({ m, p: m.position.clone(), t: 0, los: false }); this.spiel.ton.spielen('blendeLaden', { pos: p, laut: 0.8, ref: 5, streu: 0 });
    }, [6, 3, 8]);
  }
  blendeTick(dt) {
    for (let i = this.laternen.length - 1; i >= 0; i--) { const l = this.laternen[i]; l.t += dt; if (!l.los && l.t >= GLARE.blende.zuender) this.blenden(l); if (l.t > 1.6) { this.weg(l.m); this.laternen.splice(i, 1); } }
  }
  blenden(l) {
    l.los = true; const sp = this.spiel, B = GLARE.blende, auge = l.p.clone(); auge.y += 0.35; const oben = l.p.clone(); oben.y += 1.1; let n = 0; // der Schein reicht auch über niedrige Hindernisse
    // Für den Spieler nur ein Schein an der Laterne, nie ein weißer Bildschirm
    sp.effekte.licht(auge, VIOLETT, 30, 14, 0.4); sp.effekte.schein(auge, 2.6, HELL, 0.2); sp.effekte.ringStart(l.p, 6, VIOLETT, false); sp.ton.spielen('blende', { pos: l.p, laut: 1, ref: 7, streu: 0, hall: 0.4 });
    for (let i = 0; i < 18; i++) sp.effekte.funke(auge.clone(), new THREE.Vector3((Math.random() - 0.5) * 9, Math.random() * 5, (Math.random() - 0.5) * 9), 0.3 + Math.random() * 0.4, 0.012, [2.6, 1.9, 5]);
    for (const b of sp.bots) {
      if (b.tot || b.puppe) continue; const zu = V.subVectors(auge, b.auge), d = zu.length(); if (d > B.weite) continue; zu.divideScalar(d || 1); const v = b.vorne();
      if (d > 3 && v.x * zu.x + v.z * zu.z < B.winkel) continue; const a = b.auge.clone(); if (!sp.welt.sicht(a, auge) && !sp.welt.sicht(a, oben)) continue; b.blindAn(B.dauer * (b.typ === 'koloss' ? 0.5 : 1)); n++;
    }
    sp.hud.hinweis(n ? `${n} GEGNER GEBLENDET` : 'NIEMAND HAT HINGESEHEN');
  }

  // ---------- Q: Trugbild ----------
  trugStart() {
    if (!this.nehmen('faehQ')) return; if (this.trug) this.trugAus(); this.werkzeugZeigen('projektor', 0.75); this.trugUhr = GLARE.trug.ausholen;
  }
  trugLos() {
    const sp = this.spiel, s = sp.spieler, b = this.trugBot, g = s.gier; b.start = [s.pos.x, s.pos.z]; b.startHoehe = s.pos.y; b.zuruecksetzen(); b.pos.copy(s.pos); b.gier = b.zielGier = g; b.zuVor.copy(b.pos); b.zustand = 'gefecht'; b.wurzel.visible = true; b.schatten.visible = false;
    const t = this.trug = { bot: b, pos: b.pos, duck: 0, kopf: b.pos.clone(), t: 0, hp: GLARE.trug.treffer, weg: false, riss: 1, rennt: true, naechster: 1.2, salve: 0 };
    t.ri = new THREE.Vector3(-Math.sin(g), 0, -Math.cos(g));
    t.getroffen = (dir, mund) => { const m = V.copy(t.pos).setY(t.pos.y + 1.2), k = V2.subVectors(m, mund).dot(dir); if (k > 0 && V2.copy(mund).addScaledVector(dir, k).distanceTo(m) < 0.75) { t.riss = Math.max(t.riss, 0.6); if (--t.hp <= 0) this.trugAus(); } };
    sp.ton.spielen('trugAn', { pos: b.pos, laut: 0.8, ref: 5 });
  }
  trugAus() {
    const t = this.trug, sp = this.spiel; if (!t) return; t.weg = true; this.trug = null; this.trugBot.wurzel.visible = false; const p = t.pos.clone(); p.y += 1;
    for (let i = 0; i < 26; i++) sp.effekte.funke(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 0.5)), new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 1.5, (Math.random() - 0.5) * 2), 0.3 + Math.random() * 0.4, 0.012, [1.6, 1.1, 3.4]);
    sp.ton.spielen('trugAus', { pos: p, laut: 0.7, ref: 5 });
  }
  trugTick(dt) {
    const sp = this.spiel, T = GLARE.trug; if (this.trugUhr > 0) { this.trugUhr -= dt; if (this.trugUhr <= 0 && !sp.spieler.tot) this.trugLos(); }
    const t = this.trug; if (!t) return; const b = t.bot, W = sp.welt; t.t += dt; t.riss = Math.max(0, t.riss - dt * 3); if (t.t >= T.dauer) { this.trugAus(); return; }
    if (t.rennt) {
      const vorn = W.strahl(V.copy(b.pos).setY(b.pos.y + 0.8), t.ri, 0.75), x = b.pos.x + t.ri.x * T.tempo * dt, z = b.pos.z + t.ri.z * T.tempo * dt, y = W.boden(x, z, 0.15, b.pos.y + 0.55);
      if (vorn || t.t > T.laufen || y < b.pos.y - 0.6) { t.rennt = false; b.tempo = 0; } else { b.pos.set(x, Math.max(y, b.pos.y - dt * 6), z); W.schieben(b.pos, 0.3, b.pos.y, b.pos.y + 1.7, 0.5); b.tempo = T.tempo; b.schrittWeg += T.tempo * dt; if (b.schrittWeg > 1.9) { b.schrittWeg = 0; sp.ton.spielen('schritt', { pos: b.pos, laut: 0.45, ref: 3 }); } }
    } else {
      // Steht und tut, als würde es schießen: zum nächsten Gegner hin
      let n = null, nd = 40; for (const g of sp.bots) if (!g.tot && !g.puppe) { const d = g.pos.distanceTo(b.pos); if (d < nd) { nd = d; n = g; } } if (n) b.blickAuf(n.pos);
      const dg = Math.atan2(Math.sin(b.zielGier - b.gier), Math.cos(b.zielGier - b.gier)); b.gier += Math.max(-7 * dt, Math.min(7 * dt, dg));
      t.naechster -= dt; if (t.naechster <= 0) {
        if (t.salve <= 0) { t.salve = 3; sp.geraeusch(b.pos, T.schuss, 'schuss', t); } t.salve--; t.naechster = t.salve > 0 ? 0.11 : 1.1 + Math.random() * 0.6; b.rueckstoss = 1; const m = b.muendungWelt(); sp.ton.spielen('schuss', { pos: m, laut: 0.55, ref: 5, tonhoehe: 1.12, hall: 0.4 }); sp.effekte.schein(m, 0.4, HELL, 0.06);
      }
    }
    b.aktualisieren(dt); t.kopf.set(b.pos.x, b.pos.y + 1.55, b.pos.z);
  }
  trugbild() { return this.trug; }

  // ---------- E: Lichtschranke ----------
  schrankeSetzen() {
    const sp = this.spiel, W = sp.welt, S = GLARE.schranke, a = sp.augePos().clone(), h = W.strahl(a, sp.blickRichtung(), S.reichweite); if (!this.ladungen.faehE) { this.nehmen('faehE'); return; }
    if (!h || Math.abs(h.normale[1]) > 0.3) { sp.hud.meldung('Lichtschranke braucht eine Wand in deiner Nähe'); return; }
    const n = new THREE.Vector3(h.normale[0], 0, h.normale[2]).normalize(), p = a.addScaledVector(sp.blickRichtung(), h.t); let c = h.c;
    // Auf Hüfthöhe rücken, wenn die Wand dort auch steht
    const vor = p.clone().addScaledVector(n, 0.4), b = W.boden(vor.x, vor.z, 0.1, p.y + 0.3), y = Math.min(Math.max(p.y, b + 0.45), b + 1.05); if (Number.isFinite(y)) { const w = W.strahl(vor.clone().setY(y), n.clone().negate(), 0.6); if (w && Math.abs(w.t - 0.4) < 0.05) { p.y = y; c = w.c; } }
    const start = p.clone().addScaledVector(n, 0.10), e = W.strahl(start, n, S.laenge), L = e ? e.t : S.laenge; if (L < 0.6) { sp.hud.meldung('Hier ist es zu eng'); return; }
    if (!this.nehmen('faehE')) return; this.werkzeugZeigen('schranke', 0.5);
    if (this.schranken.length >= 2) this.schrankeAbbauen(this.schranken.shift());
    const stueck = (pos, ri) => { const m = klonen('schranke'); m.position.copy(pos); m.rotation.y = Math.atan2(-ri.x, -ri.z); m.scale.setScalar(1.25); sp.szene.add(m); this.licht(m.userData.probe, V.copy(pos).addScaledVector(ri, 0.3)); return m; };
    const s = { p: start, ri: n, L, t: 0, rest: S.ausloesungen, blitz: 0, war: new Map(), waende: [c], teile: [stueck(p, n)], strahl: this.strahlen.find((q) => !this.schranken.some((x) => x.strahl === q)) };
    if (e && Math.abs(e.normale[1]) < 0.3) { s.waende.push(e.c); s.teile.push(stueck(start.clone().addScaledVector(n, L), new THREE.Vector3(e.normale[0], 0, e.normale[2]).normalize())); }
    s.strahl.position.copy(start); s.strahl.lookAt(V.copy(start).add(n)); s.strahl.visible = true; this.schranken.push(s); sp.ton.spielen('schrankeAn', { pos: p, laut: 0.8, ref: 4 });
  }
  schrankeAbbauen(s) { for (const m of s.teile) this.weg(m); s.strahl.visible = false; }
  schrankenTick(dt) {
    const sp = this.spiel, S = GLARE.schranke;
    for (let i = this.schranken.length - 1; i >= 0; i--) {
      const s = this.schranken[i]; s.t += dt; s.blitz = Math.max(0, s.blitz - dt * 2);
      if (s.t > 0.35 && s.rest > 0) for (const b of sp.bots) {
        if (b.tot || b.puppe && !b.bahn) continue; const y = s.p.y - b.pos.y; if (y < 0 || y > 1.75 * b.gr) continue;
        const dx = b.pos.x - s.p.x, dz = b.pos.z - s.p.z, k = Math.max(0, Math.min(s.L, dx * s.ri.x + dz * s.ri.z)); if (Math.hypot(dx - s.ri.x * k, dz - s.ri.z * k) > 0.34) continue;
        if (sp.zeit - (s.war.get(b) ?? -99) < 4) { s.war.set(b, sp.zeit); continue; }
        s.war.set(b, sp.zeit); s.rest--; s.blitz = 1; b.xrayAn(S.zeigen, VIOLETT); b.bremse = S.bremse; sp.ton.spielen('schrankeAlarm', { laut: 0.7, streu: 0 }); sp.hud.hinweis(`LICHTSCHRANKE · ${b.T.name.toUpperCase()}`); if (!s.rest) break;
      }
      if (s.rest <= 0 && s.blitz <= 0 || s.waende.some((c) => !c.aktiv)) { sp.ton.spielen('trugAus', { pos: s.p, laut: 0.4, ref: 3, tonhoehe: 1.4 }); this.schrankeAbbauen(s); this.schranken.splice(i, 1); }
    }
  }

  // ---------- X: Brennglas ----------
  linseStart() {
    if (this.linse > 0 || !this.nehmen('faehX')) return; this.ulti = 0; this.linse = GLARE.linse.dauer; this.linseUhr = 0; this.werkzeugZeigen('brennglas', 0.95); this.spiel.ton.spielen('linse', { laut: 0.85, streu: 0, hall: 0.4 }); this.spiel.hud.hinweis('SCHÜSSE GEHEN DURCH WÄNDE'); document.body.classList.add('brennglas');
  }
  linseAus() { this.linse = 0; document.body.classList.remove('brennglas'); }
  linseTick(dt) {
    if (this.linse <= 0) return; const sp = this.spiel, L = GLARE.linse; this.linse -= dt; if (this.linse <= 0 || sp.spieler.tot) { this.linseAus(); sp.ton.spielen('trugAus', { laut: 0.5, tonhoehe: 0.7 }); return; }
    const a = sp.augePos(), d = sp.blickRichtung(); for (const b of sp.bots) { if (b.tot) continue; V.copy(b.pos).setY(b.pos.y + 1.1 * b.gr).sub(a); const w = V.length(); if (w < L.weite && V.dot(d) > L.kegel * w) b.xrayAn(0.45, VIOLETT); }
  }

  // ---------- je Bild ----------
  bild(dt) {
    super.bild(dt); const sp = this.spiel; this.glas.material.uniforms.uZeit.value = sp.zeit;
    for (const l of this.laternen) l.m.scale.setScalar(1.3 * (l.los ? Math.max(0.01, 1 - Math.max(0, l.t - 1.2) / 0.4) : 1 + 0.12 * Math.sin(l.t * 60) * l.t / GLARE.blende.zuender));
    const t = this.trug; if (t) for (const m of this.trugStoff) { const u = m.uniforms; u.uZeit.value = sp.zeit; u.uRiss.value = Math.max(t.riss, Math.max(0, 1 - (GLARE.trug.dauer - t.t) / 0.4)); u.uA.value = Math.min(1, t.t * 4, (GLARE.trug.dauer - t.t) * 4); }
    for (const s of this.schranken) { const k = Math.min(1, s.t / 0.3), b = 0.012 + 0.03 * s.blitz; s.strahl.scale.set(b, b, Math.max(0.01, s.L * k)); s.strahl.material.opacity = 0.42 + 0.06 * Math.sin(sp.zeit * 5) + 0.5 * s.blitz; }
  }

  pose(n, g, k, ein, aus) {
    if (n === 'blende') { g.rotation.set(0.5 - k * 1.0, k * 1.2, 0.2); g.position.y += k * 0.10; g.position.z -= k * 0.17; }
    if (n === 'projektor') { const w = this.werkzeugZeit, st = Math.exp(-((w - GLARE.trug.ausholen) ** 2) * 220); g.scale.setScalar(0.85); g.position.set(-0.07, -0.34 + 0.21 * ein - aus * aus * 0.3, -0.42 + st * 0.03); g.rotation.set(0.10 + st * 0.10 - aus * 0.5, 0.12, 0.05); }
    if (n === 'schranke') { g.position.set(-0.05, -0.32 + 0.20 * ein - aus * 0.2, -0.40 - Math.sin(Math.min(1, k * 1.6) * Math.PI) * 0.14); g.rotation.set(0.1, 2.75, 0.05); }
    if (n === 'brennglas') { const e = 1 - (1 - ein) ** 3; g.scale.setScalar(0.95); g.position.set(-0.10 + 0.09 * Math.min(1, k * 2.2), -0.36 + 0.33 * e, -0.40 - 0.05 * k); g.rotation.set(0.25 * (1 - e), 0.5 * (1 - Math.min(1, k * 2.2)), 0.1); if (aus > 0) { g.position.z += aus * 0.34; g.position.y -= aus * aus * 0.05; } }
  }
}
