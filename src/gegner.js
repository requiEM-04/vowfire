// Besondere Gegner. Jeder hat eine Stärke, die man sieht, und eine Schwäche, die man mit einem guten Schuss trifft:
//   Ramme  stürmt mit der Doppelflinte      -> fällt schnell, trifft nur aus der Nähe
//   Schott trägt einen Schild               -> Beine frei, dreht langsam, nimmt den Schild zum Schießen weg
//   Nadel  schießt weit und hart            -> ein roter Strahl kündigt jeden Schuss an und bleibt kurz davor stehen
//   Koloss Panzer mit schwerem MG           -> Akku am Rücken, muss vor jeder Salve anlaufen und danach kühlen
// Wahrnehmung, Wege, Treffer und Pose kommen aus bots.js. Auch hier gilt: nur Gesehenes und Gehörtes.
import * as THREE from 'three';
import { Bot, TYPEN, zufall, strahlKugel } from './bots.js?v=0.10.0';

const V = new THREE.Vector3(), O = new THREE.Vector3(), D = new THREE.Vector3(), M4 = new THREE.Matrix4();
const je = (sp, leicht, mittel, schwer) => ({ leicht, mittel, schwer })[sp.einst.schwierigkeit] ?? mittel;
export const GEGNER_TEILE = [['ramme', 'ramme'], ['schott', 'dorn'], ['nadel', 'senkblei'], ['koloss', 'koloss']]; // zum Vorwärmen: Ausrüstung, Waffe

// Zielstrahl der Nadel
export function strahlNetz(p) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  m.frustumCulled = false; m.renderOrder = 8; if (p) m.position.copy(p); m.scale.set(0.01, 0.01, 1); return m;
}

// Gemeinsam: ohne Deckungssuche auf den Spieler zugehen
class Vorstoss extends Bot {
  zuruecksetzen() { super.zuruecksetzen(); this.art = 'vor'; this.uhr = 0; this.wegUhr = 0; this.takt = 0; }
  deckungWaehlen() { this.art = 'vor'; this.uhr = 0; this.wegUhr = 0; this.pfad = null; }
  // true, wenn die Spur kalt ist
  verloren() {
    const sp = this.spiel; if (sp.zeit - this.wissen.gesehen < 6 || sp.zeit - this.wissen.zeit < 4) return false;
    this.zustand = 'suchen'; this.phaseZeit = 0; this.art = 'vor'; if (this.wissen.letzte) this.pfadZu(this.wissen.letzte); return true;
  }
  weit() { const g = this.wissen.letzte; return g ? Math.hypot(g.x - this.pos.x, g.z - this.pos.z) : 99; }
  hinlaufen(dt, tempo, halt) {
    const g = this.wissen.letzte; if (!g || this.spiel.test.nurStehen || this.weit() < halt) { this.tempo = 0; return; }
    this.wegUhr -= dt;
    if (this.wegUhr <= 0 || !this.pfad) {
      this.wegUhr = zufall(0.4, 0.6);
      if (this.weit() < 10 && this.welt.begehbar(this.pos, g)) { this.pfad = [g.clone()]; this.pfadI = 0; }
      else { this.pfadZu(g); if (this.pfad.length > 1 && this.welt.begehbar(this.pos, this.pfad[1])) this.pfadI = 1; } // nicht erst zum Wegpunkt zurück
    }
    this.laufen(dt, tempo);
  }
  zielPunkt(hoch = 1.1) { const s = this.spiel.spieler; return new THREE.Vector3(s.pos.x, s.pos.y + hoch - s.duck * 0.35, s.pos.z); }
}

export class Ramme extends Vorstoss {
  gefecht(dt) {
    if (this.verloren()) return; const sp = this.spiel, tempo = this.d.tempo * 1.28, seh = this.sieht && this.erkannt; this.uhr += dt; this.duckZiel = 0; this.cooldown = Math.max(0, this.cooldown);
    if (this.art === 'vor') {
      this.hinlaufen(dt, tempo, 2.4);
      if (seh && this.weit() < 7 && this.cooldown <= 0 && !sp.test.botsSchiessenNicht) { this.art = 'anlegen'; this.uhr = 0; sp.ton.spielen('flinteAn', { pos: this.pos, laut: 0.8, ref: 4 }); }
    } else if (this.art === 'anlegen') {
      this.hinlaufen(dt, tempo * 0.45, 2.4);
      if (this.uhr >= je(sp, 0.55, 0.42, 0.32)) {
        if (seh) { const z = this.zielPunkt(), n = 7; for (let i = 0; i < n; i++) this.abfeuern(z, i ? 5.2 : 1.5, je(sp, 5, 7, 9), { ton: 'schussFlinte', laut: 1, stumm: i > 0, kopfMal: 1.2, abfall: (m) => Math.max(0.08, Math.min(1, 1 - (m - 5) / 8)), spur: [0.018, [3, 1.4, 0.5]] }); }
        this.art = 'pause'; this.uhr = 0; this.cooldown = zufall(1.0, 1.35);
      }
    } else { // nach dem Schuss seitlich weg, das ist dein Fenster
      const g = this.wissen.letzte, r = this.seite ||= Math.random() < 0.5 ? 1 : -1; if (g && !sp.test.nurStehen) { const L = this.weit() || 1, x = this.pos.x + (g.z - this.pos.z) / L * r * 1.5, z = this.pos.z - (g.x - this.pos.x) / L * r * 1.5; if (this.welt.begehbar(this.pos, { x, y: this.pos.y, z })) { this.pfad = [new THREE.Vector3(x, this.pos.y, z)]; this.pfadI = 0; this.laufen(dt, tempo * 0.7); } else this.tempo = 0; }
      if (this.uhr > 0.75) { this.art = 'vor'; this.uhr = 0; this.seite = 0; this.wegUhr = 0; }
    }
  }
}

const SCHILD = { hp: 480, zu: [-0.10, 0.30, -0.50, 0], offen: [-0.50, 0.24, -0.40, 0.75] }; // Lage am Rumpf: x, y, z, Drehung
export class Schott extends Vorstoss {
  zuruecksetzen() {
    this.T = TYPEN.schott; super.zuruecksetzen(); this.schild = this.teile.schild; this.p.rumpf.add(this.schild); this.schildHp = SCHILD.hp * (this.lebenMax / this.T.leben); this.auf = 0; this.schuesse = 0; this.schildFrei = null; this.schildStoss = 0; this.schild.visible = true; this.schildLage();
  }
  schildLage() { const k = this.auf * this.auf * (3 - 2 * this.auf), a = SCHILD.zu, b = SCHILD.offen, m = (i) => a[i] + (b[i] - a[i]) * k; this.schild.position.set(m(0), m(1), m(2) + this.schildStoss * 0.05); this.schild.rotation.set(-this.p.rumpf.rotation.x * 0.8, m(3), 0); this.schild.scale.setScalar(1); }
  hatSchild() { return this.schildHp > 0; }

  gefecht(dt) {
    if (this.verloren()) return; const sp = this.spiel, seh = this.sieht && this.erkannt, ohne = !this.hatSchild(), tempo = ohne ? this.d.tempo * 0.8 : this.d.tempo * 0.52; this.uhr += dt; this.duckZiel = 0;
    if (this.art === 'vor') {
      this.hinlaufen(dt, tempo, 4.5); if (this.wissen.letzte && !seh) this.blickAuf(this.wissen.letzte);
      if (seh && this.weit() < 22 && this.uhr > (ohne ? 0.5 : (this.warteZu ||= zufall(1.1, 1.9))) && !sp.test.botsSchiessenNicht) { this.art = 'offen'; this.uhr = 0; this.schuesse = 3; this.cooldown = 0.5; if (!ohne) sp.ton.spielen('schildAuf', { pos: this.pos, laut: 0.7, ref: 4 }); }
    } else {
      this.tempo = 0;
      if (this.schuesse > 0 && this.cooldown <= 0) { this.schuesse--; this.cooldown = 0.30; if (seh) this.abfeuern(this.zielPunkt(), this.d.streu * 0.75, this.d.schaden * 1.25, { laut: 0.7, ton: 'schussDorn' }); }
      if (this.schuesse <= 0 && this.uhr > 1.6 || !seh && this.uhr > 1.0) { this.art = 'vor'; this.uhr = 0; this.warteZu = 0; }
    }
  }
  tick(dt) {
    super.tick(dt); this.schildStoss = Math.max(0, this.schildStoss - dt * 7); const soll = this.art === 'offen' && this.zustand === 'gefecht' ? 1 : 0; this.auf += Math.max(-dt * 4, Math.min(dt * 3, soll - this.auf));
    const f = this.schildFrei; if (!f) { this.schildLage(); return; }
    const s = this.schild; f.t += dt; f.v.y -= 9.8 * dt; s.position.addScaledVector(f.v, dt); const b = this.welt.boden(s.position.x, s.position.z, 0, s.position.y + 0.4) + 0.06; if (s.position.y < b) { if (f.v.y < -1) this.spiel.ton.spielen('schildBruch', { pos: s.position, laut: 0.5, tonhoehe: 0.8 }); s.position.y = b; f.v.set(0, 0, 0); s.rotation.x = -Math.PI / 2; } else s.rotation.x += (-Math.PI / 2 - s.rotation.x) * Math.min(1, dt * 5);
    if (f.t > 4) { s.scale.multiplyScalar(Math.max(0, 1 - dt * 6)); if (f.t > 4.8) s.visible = false; }
  }
  strahl(o, d, maxT) {
    const t = super.strahl(o, d, maxT); if (this.tot || !this.hatSchild()) return t;
    this.modell.updateMatrixWorld(true); M4.copy(this.schild.matrixWorld).invert(); O.copy(o).applyMatrix4(M4); D.copy(d).transformDirection(M4); if (Math.abs(D.z) < 1e-6) return t;
    // Schild hat die Größe des Körpers, Länge des Strahls bleibt in Metern
    const s = -O.z / D.z; if (s <= 0) return t; const m = s * this.gr; if (Math.abs(O.x + D.x * s) > 0.37 || Math.abs(O.y + D.y * s) > 0.62 || m >= (t ? t.t : maxT)) return t;
    return { t: m, zone: 'schild', ziel: this };
  }
  schildTreffer(schaden, richtung, punkt) {
    const sp = this.spiel; this.schildHp -= schaden; this.schildStoss = 1; for (let i = 0; i < 9; i++) sp.effekte.funke(punkt, V.copy(richtung).negate().multiplyScalar(3).add(new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 3, (Math.random() - 0.5) * 6)).clone(), 0.12 + Math.random() * 0.2, 0.009);
    sp.effekte.schein(punkt, 0.35, [1.2, 0.8, 0.4], 0.06); sp.ton.spielen('schildTreffer', { laut: 0.75 }); if (this.zustand !== 'gefecht') { this.wissen.letzte = sp.spieler.pos.clone(); this.wissen.zeit = sp.zeit; this.gefechtStart(); }
    if (this.schildHp <= 0) { this.schildLos(richtung); this.zuck = 1; this.art = 'vor'; this.uhr = -0.8; sp.hud.hinweis('SCHILD ZERSTÖRT'); }
  }
  schildLos(ri) {
    if (this.schildFrei) return; this.schildHp = 0; this.T = { ...this.T, dreh: 0.85 }; this.spiel.szene.attach(this.schild); this.schild.rotation.order = 'YXZ'; this.schildFrei = { t: 0, v: new THREE.Vector3(ri.x * 1.8, 1.4, ri.z * 1.8) }; this.spiel.ton.spielen('schildBruch', { pos: this.pos, laut: 0.9, ref: 4 });
    for (let i = 0; i < 8; i++) this.spiel.effekte.brockenWurf(this.schild.position, new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4), 0.03 + Math.random() * 0.03, 0x7a1820, [1.5, 0.3, 1]);
  }
  sterben(ri) { this.schildLos(ri); super.sterben(ri); }
  entfernen() { this.schild.removeFromParent(); super.entfernen(); }
}

const NADEL_MIN = 9;
export class Nadel extends Vorstoss {
  zuruecksetzen() { if (!this.strahl3) { this.strahl3 = strahlNetz(); this.strahl3.visible = false; this.spiel.szene.add(this.strahl3); this.richtung = new THREE.Vector3(0, 0, -1); } this.nest = null; this.gezielt = 0; this.schuesse = 0; super.zuruecksetzen(); }
  deckungWaehlen() { this.nestSuchen(); }
  // Platz mit freier Sicht auf die Stelle, weit weg und möglichst erhöht
  nestSuchen() {
    const g = this.wissen.letzte; this.gezielt = 0; this.schuesse = 0; this.art = 'hin'; this.uhr = 0; if (!g) return; if (this.nest) this.nest.besetzt = null; const kopf = new THREE.Vector3(g.x, g.y + 1.5, g.z); let best = null, bs = -1e9;
    for (const w of this.welt.wegpunkte) {
      if (w.besetzt && w.besetzt !== this || w === this.nest) continue; const dg = Math.hypot(w.x - g.x, w.z - g.z), db = Math.hypot(w.x - this.pos.x, w.z - this.pos.z); if (dg < NADEL_MIN || dg > 45 || db > 26) continue;
      const s = Math.min(dg, 28) * 0.4 + (w.y - g.y) * 1.6 - db * 0.55 + (w.deckung ? 2 : 0) + Math.random() * 3; if (s <= bs || !this.welt.sicht(V.set(w.x, w.y + 1.6, w.z), kopf)) continue; bs = s; best = w;
    }
    this.nest = best; if (best) { best.besetzt = this; this.pfadZu(new THREE.Vector3(best.x, best.y, best.z)); } else { this.pfadZu(g); this.art = 'suche'; }
  }
  gefecht(dt) {
    if (this.verloren()) { this.gezielt = 0; return; } const sp = this.spiel, seh = this.sieht && this.erkannt, still = sp.test.nurStehen; this.uhr += dt; this.duckZiel = 0;
    if (this.art === 'hin' || this.art === 'suche') {
      const da = still || this.laufen(dt, this.d.tempo); if (seh && (this.uhr > 1.2 || da) && this.weit() > NADEL_MIN * 0.7) { this.art = 'zielen'; this.uhr = 0; } else if (da) { this.art = 'zielen'; this.uhr = 0; } return;
    }
    this.tempo = 0; if (this.wissen.letzte && !seh) this.blickAuf(this.wissen.letzte);
    const dauer = je(sp, 1.75, 1.35, 1.05), fest = 0.24, mund = this.muendungWelt();
    if (this.art === 'zielen') {
      if (!seh || sp.test.botsSchiessenNicht) { this.gezielt = Math.max(0, this.gezielt - dt * 2.5); if (this.uhr > 4.5) this.nestSuchen(); return; }
      if (this.gezielt === 0) { this.richtung.subVectors(this.zielPunkt(), mund).normalize(); this.richtung.x += zufall(-0.06, 0.06); this.richtung.y += zufall(-0.03, 0.05); sp.ton.spielen('nadelZiel', { pos: this.pos, laut: 0.9, ref: 9, streu: 0, tonhoehe: 1.35 / dauer }); }
      this.gezielt += dt; this.uhr = 0;
      if (this.gezielt < dauer - fest) this.richtung.lerp(D.subVectors(this.zielPunkt(1.2), mund).normalize(), 1 - Math.exp(-dt * 6.5)).normalize(); // folgt dir, bleibt aber kurz vor dem Schuss stehen
      if (this.gezielt >= dauer) {
        this.abfeuern(V.copy(mund).addScaledVector(this.richtung, 20).clone(), 0.05, je(sp, 38, 52, 70), { ton: 'schussSenk', laut: 1.1, kopfMal: 1.35, spur: [0.05, [5, 1.0, 0.6]] });
        this.gezielt = 0; this.schuesse++; this.art = 'laden'; this.uhr = 0;
      }
    } else if (this.uhr > 1.1) { if (this.schuesse >= 2 || this.weit() < NADEL_MIN * 0.7) this.nestSuchen(); else { this.art = 'zielen'; this.uhr = 0; } }
  }
  treffer(...a) { this.gezielt = Math.min(this.gezielt, 0.25); return super.treffer(...a); } // ein Treffer verreißt den Strahl
  bild(dt) {
    super.bild(dt); const l = this.strahl3, an = this.gezielt > 0 && !this.tot && this.zustand === 'gefecht'; l.visible = an; if (!an) return;
    const m = this.muendungWelt(), dauer = je(this.spiel, 1.75, 1.35, 1.05), k = this.gezielt / dauer, h = this.welt.strahl(m, this.richtung, 70), L = h ? h.t : 70, fest = this.gezielt > dauer - 0.24;
    l.position.copy(m); l.lookAt(V.copy(m).add(this.richtung)); const b = fest ? 0.022 : 0.007 + 0.006 * k; l.scale.set(b, b, L); l.material.opacity = fest ? 1 : 0.22 + 0.45 * k;
  }
  sterben(ri) { if (this.nest) this.nest.besetzt = null; super.sterben(ri); }
  entfernen() { this.strahl3.removeFromParent(); this.strahl3.geometry.dispose(); this.strahl3.material.dispose(); if (this.nest) this.nest.besetzt = null; super.entfernen(); }
}

export class Koloss extends Vorstoss {
  faktor(zone, ri) { if (zone === 'akku') return 2.4; if (zone === 'kopf') return 0.8; const v = this.vorne(); return v.x * ri.x + v.z * ri.z < 0.25 ? (zone === 'beine' ? 0.7 : 0.45) : 1; }
  strahl(o, d, maxT) {
    const t = super.strahl(o, d, maxT); if (this.tot) return t; let best = t ? t.t : maxT, tr = t;
    for (const s of [-0.095, 0.095]) for (const h of [0.22, 0.38]) { const k = strahlKugel(o, d, this.p.rumpf.localToWorld(V.set(s, h, 0.36)).clone(), 0.11 * this.gr); if (k >= 0 && k < best) { best = k; tr = { t: k, zone: 'akku', ziel: this }; } }
    return tr;
  }
  gefecht(dt) {
    if (this.verloren()) return; const sp = this.spiel, seh = this.sieht && this.erkannt; this.uhr += dt; this.duckZiel = 0;
    if (this.wissen.letzte && !seh) this.blickAuf(this.wissen.letzte);
    if (this.art === 'vor') {
      this.hinlaufen(dt, this.d.tempo * 0.46, 5); if (seh && this.uhr > 0.8 && !sp.test.botsSchiessenNicht) { this.art = 'anlauf'; this.uhr = 0; sp.ton.spielen('mgAnlauf', { pos: this.pos, laut: 1, ref: 8, streu: 0 }); }
    } else if (this.art === 'anlauf') { this.tempo = 0; if (this.uhr > je(sp, 1.25, 1.0, 0.85)) { this.art = 'feuer'; this.uhr = 0; this.takt = 0; this.streuung = 6.5; } } else if (this.art === 'feuer') {
      if (this.wissen.letzte) this.hinlaufen(dt, this.d.tempo * 0.2, 6); this.takt -= dt; this.streuung = Math.max(je(sp, 4.2, 3.4, 2.7), this.streuung - dt * 1.8);
      if (this.takt <= 0) { this.takt += 0.085; const g = this.wissen.letzte, v = this.vorne(), z = seh ? this.zielPunkt() : g ? new THREE.Vector3(g.x, g.y + 1.1, g.z) : null; if (z) { const zu = Math.atan2(-(z.x - this.pos.x), -(z.z - this.pos.z)) - this.gier; if (Math.abs(Math.atan2(Math.sin(zu), Math.cos(zu))) > 0.35) z.set(this.pos.x + v.x * 10, z.y, this.pos.z + v.z * 10); this.abfeuern(z, this.streuung, je(sp, 5, 7, 9), { laut: 0.95 }); } } // schießt nur dorthin, wohin er schon gedreht ist
      if (this.uhr > 2.6) { this.art = 'kuehlen'; this.uhr = 0; sp.ton.spielen('mgAus', { pos: this.pos, laut: 0.9, ref: 7 }); }
    } else { this.tempo = 0; if (Math.random() < dt * 14) sp.effekte.staub(this.muendungWelt(), new THREE.Vector3(0, 1.1, 0), [0.6, 0.6, 0.6], { leben: 0.9, groesse: 0.12, alpha: 0.3, g: -0.4 }); if (this.uhr > 1.9) { this.art = 'vor'; this.uhr = 0; } }
  }
  tick(dt) { super.tick(dt); if (!this.tot && this.tempo > 0.5) { this.stampf = (this.stampf || 0) + this.tempo * dt; if (this.stampf > 1.15) { this.stampf = 0; this.spiel.ton.spielen('stampfen', { pos: this.pos, laut: 0.9, ref: 6 }); const d = this.pos.distanceTo(this.spiel.spieler.pos); if (d < 12) this.spiel.kameraRuck(0.004 * (1 - d / 12)); } } }
  sterben(ri) { super.sterben(ri); const p = this.pos.clone().setY(this.pos.y + 1.4); this.spiel.effekte.licht(p, 0xff7030, 30, 12, 0.5); this.spiel.effekte.schein(p, 3, [2, 1, 0.5], 0.12); for (let i = 0; i < 26; i++) this.spiel.effekte.funke(p, new THREE.Vector3((Math.random() - 0.5) * 12, Math.random() * 8, (Math.random() - 0.5) * 12), 0.3 + Math.random() * 0.6, 0.016); for (let i = 0; i < 8; i++) this.spiel.effekte.staub(p.clone(), new THREE.Vector3((Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2), [0.2, 0.18, 0.17], { leben: 2.2, groesse: 0.5, wachs: 2, alpha: 0.6, g: -0.3 }); this.spiel.ton.spielen('explosion', { pos: p, laut: 0.6, ref: 7, tonhoehe: 1.5 }); }
}

const ART = { soldat: Bot, ramme: Ramme, schott: Schott, nadel: Nadel, koloss: Koloss };
export function gegnerBauen(spiel, opt) { return new (ART[opt.typ] || Bot)(spiel, opt); }
export { TYPEN };
