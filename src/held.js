// Gemeinsames aller Helden: Werkzeuge in der Hand, Abklingzeiten, Ladungen, Ulti-Punkte, Würfe.
// Jeder Held hat vier Plätze (C, Q, E, X). Was darin steckt, steht in HELDEN; das Verhalten in rebar.js, hush.js und glare.js.
import * as THREE from 'three';
import { tasteFrisch } from './eingabe.js?v=0.11.0';
import { klonen, freigeben } from './modelle.js?v=0.11.0';

export const PLAETZE = ['faehC', 'faehQ', 'faehE', 'faehX'];
export const ULTI_PUNKTE = 7;

export const HELDEN = {
  rebar: {
    name: 'REBAR', rolle: 'Kampfingenieurin · formt das Gefecht um', akzent: 0xff6a1a, waffenAkzent: null,
    plaetze: {
      faehC: { bild: 'beton', kurz: 'Beton', name: 'Schnellbeton', text: 'Kartusche schäumt zu hüfthoher Deckung auf. 2 Ladungen.', ladungen: 2, zeit: 20 },
      faehQ: { bild: 'anker', kurz: 'Anker', name: 'Ankerbolzen', text: 'Stahlseil an Wand oder Decke zieht dich hin.', zeit: 14 },
      faehE: { bild: 'klopf', kurz: 'Klopfen', name: 'Klopfprobe', text: 'Zeigt Gegner auf deiner Ebene durch Wände. Sie hören dich.', zeit: 30 },
      faehX: { bild: 'abriss', kurz: 'Abriss', name: 'Abriss', text: 'Ulti. Sprengt Bruchwände und Deckung auf.' },
    },
  },
  hush: {
    name: 'HUSH', rolle: 'Schall-Spezialistin · entscheidet, was gehört wird', akzent: 0x3fe0c8, waffenAkzent: [0.028, 0.42, 0.34],
    plaetze: {
      faehC: { bild: 'zone', kurz: 'Zone', name: 'Stillezone', text: 'Kuppel, die Schritte und Schüsse verschluckt. 2 Ladungen.', ladungen: 2, zeit: 22 },
      faehQ: { bild: 'koeder', kurz: 'Köder', name: 'Echo-Köder', text: 'Spielt falsche Schritte und Schüsse ab und lockt Gegner an.', zeit: 24 },
      faehE: { bild: 'lot', kurz: 'Echolot', name: 'Echolot', text: 'Zeigt 4 s lang alle Gegner, die Geräusche machen.', zeit: 26 },
      faehX: { bild: 'stille', kurz: 'Stille', name: 'Totenstille', text: 'Ulti. Gegner bis 25 m hören 8 s nichts und reagieren langsamer.' },
    },
  },
  glare: {
    name: 'GLARE', rolle: 'Licht-Technikerin · entscheidet, was gesehen wird', akzent: 0xa98bff, waffenAkzent: [0.17, 0.09, 0.62],
    plaetze: {
      faehC: { bild: 'blende', kurz: 'Blende', name: 'Blendlaterne', text: 'Wer hinsieht, ist kurz blind. Dich blendet sie nie. 2 Ladungen.', ladungen: 2, zeit: 20 },
      faehQ: { bild: 'trug', kurz: 'Trugbild', name: 'Trugbild', text: 'Eine Figur aus Licht rennt los und zieht das Feuer auf sich.', zeit: 24 },
      faehE: { bild: 'schranke', kurz: 'Schranke', name: 'Lichtschranke', text: 'An die Wand setzen. Wer durchläuft, wird gezeigt und langsam. 2 Ladungen.', ladungen: 2, zeit: 22 },
      faehX: { bild: 'linse', kurz: 'Linse', name: 'Brennglas', text: 'Ulti. 8 s lang gehen Schüsse durch Wände, Gegner vor dir leuchten.' },
    },
  },
};

export class Held {
  constructor(spiel, id, werkzeuge) {
    this.spiel = spiel; this.id = id; this.def = HELDEN[id]; this.ulti = 0; this.wuerfe = [];
    this.werkzeug = null; this.werkzeugZeit = 0; this.werkzeugDauer = 0;
    // Werkzeuge in der Waffen-Ebene
    this.werkzeuge = {};
    for (const n of werkzeuge) { const g = new THREE.Group(); g.add(klonen(n, spiel.waffe.probe)); g.visible = false; spiel.waffe.szene.add(g); this.werkzeuge[n] = g; }
    this.uhrenNeu();
  }

  uhrenNeu() { this.uhr = {}; this.ladungen = {}; for (const [k, p] of Object.entries(this.def.plaetze)) { this.uhr[k] = 0; if (p.ladungen) this.ladungen[k] = p.ladungen; } }

  neu() {
    for (const w of this.wuerfe) this.weg(w.m); this.wuerfe = [];
    this.werkzeug = null; for (const g of Object.values(this.werkzeuge)) g.visible = false; this.uhrenNeu();
  }

  weg(m) { this.spiel.szene.remove(m); freigeben(m); }
  licht(probe, p, weich = 1) { const w = this.spiel.welt.proben; if (w) w.setzen(probe, p.x, p.y + 0.2, p.z, weich); }
  aktiv() { return !!this.werkzeug && this.werkzeugZeit < this.werkzeugDauer; }
  punkt() { this.ulti = Math.min(ULTI_PUNKTE, this.ulti + 1); }
  zugEnde() { }
  schluckt() { return false; }
  trugbild() { return null; }   // Figur, die Gegner statt des Spielers sehen können
  durchWand() { return 0; }     // Schadensanteil durch Wände, 0 = Wände halten Schüsse auf

  werkzeugZeigen(n, dauer) {
    for (const [k, g] of Object.entries(this.werkzeuge)) g.visible = k === n;
    this.werkzeug = n; this.werkzeugZeit = 0; this.werkzeugDauer = dauer;
  }

  // Ist der Platz bereit? Wenn ja, wird er verbraucht, sonst sagt eine Meldung warum nicht
  nehmen(k) {
    const p = this.def.plaetze[k], sp = this.spiel;
    if (k === 'faehX') { if (this.ulti >= ULTI_PUNKTE) return true; sp.hud.meldung(`${p.name} braucht ${ULTI_PUNKTE} Punkte (${this.ulti}/${ULTI_PUNKTE})`); return false; }
    if (p.ladungen ? this.ladungen[k] <= 0 : this.uhr[k] > 0) { sp.hud.meldung(`${p.name} lädt nach`); return false; }
    if (p.ladungen) this.ladungen[k]--; else this.uhr[k] = p.zeit;
    return true;
  }
  zurueck(k) { const p = this.def.plaetze[k]; if (p.ladungen) this.ladungen[k] = Math.min(p.ladungen, this.ladungen[k] + 1); else this.uhr[k] = 0; }

  tick(dt) {
    const sp = this.spiel, t = dt * (sp.test.keinAbkling ? 50 : 1) * (sp.boni.abkling || 1);
    for (const [k, p] of Object.entries(this.def.plaetze)) {
      if (p.ladungen) { if (this.ladungen[k] < p.ladungen) { this.uhr[k] += t; if (this.uhr[k] >= p.zeit) { this.uhr[k] = 0; this.ladungen[k]++; } } }
      else this.uhr[k] = Math.max(0, this.uhr[k] - t);
    }
    if (sp.test.ultiVoll) this.ulti = ULTI_PUNKTE;
    const s = sp.spieler;
    for (const k of PLAETZE) if (!s.tot && !s.gesperrt && !this.aktiv() && !s.zugAktiv && tasteFrisch(k)) this.benutzen(k);
    if (this.werkzeug) { this.werkzeugZeit += dt; if (this.werkzeugZeit >= this.werkzeugDauer) { this.werkzeuge[this.werkzeug].visible = false; this.werkzeug = null; sp.waffe.ziehenStart(); sp.waffe.zeit = sp.waffe.w.ziehen * 0.55; } }
    this.wuerfeTick(dt);
  }

  // Gerät werfen: prallt an Wänden ab, landen(punkt, richtung) wenn es auf einem Boden liegt
  werfen(modell, k, tempo, landen, dreh = [9, 0, 4]) {
    const sp = this.spiel, dir = sp.blickRichtung(), m = klonen(modell); sp.szene.add(m);
    const p = sp.augePos().clone().addScaledVector(dir, 0.5).add(new THREE.Vector3(0, -0.15, 0));
    const v = dir.clone().multiplyScalar(tempo).add(new THREE.Vector3(0, 2.2, 0)).add(sp.spieler.vel.clone().multiplyScalar(0.5));
    // Steht man dicht vor einer Wand, läge der Startpunkt schon dahinter
    const h = sp.welt.strahl(sp.augePos(), dir, 0.6); if (h) p.copy(sp.augePos()).addScaledVector(dir, Math.max(0, h.t - 0.1));
    this.wuerfe.push({ m, p, v, alt: p.clone(), t: 0, ri: dir.clone(), landen, k, dreh });
    sp.ton.spielen('wurf', { laut: 0.7 });
  }

  wuerfeTick(dt) {
    const sp = this.spiel;
    for (let i = this.wuerfe.length - 1; i >= 0; i--) {
      const w = this.wuerfe[i]; w.t += dt;
      w.alt.copy(w.p); w.v.y -= 12 * dt; w.p.addScaledVector(w.v, dt);
      const d = new THREE.Vector3().subVectors(w.p, w.alt), L = d.length();
      w.m.position.copy(w.p); this.licht(w.m.userData.probe, w.p); w.m.rotation.x += dt * w.dreh[0]; w.m.rotation.y += dt * w.dreh[1]; w.m.rotation.z += dt * w.dreh[2];
      if (L < 1e-6) continue; d.divideScalar(L);
      const h = sp.welt.strahl(w.alt, d, L + 0.05);
      if (!h && w.t <= 4) continue;
      if (h && h.normale[1] > 0.6) { const punkt = w.alt.clone().addScaledVector(d, h.t); this.weg(w.m); this.wuerfe.splice(i, 1); w.landen(punkt, w.ri); }
      else if (h) { // abprallen
        w.p.copy(w.alt).addScaledVector(d, Math.max(0, h.t - 0.05)); w.v.reflect(new THREE.Vector3(...h.normale)).multiplyScalar(0.4);
        sp.ton.spielen('einschlagMetall', { pos: w.p, laut: 0.3 });
      } else { this.weg(w.m); this.wuerfe.splice(i, 1); this.zurueck(w.k); sp.hud.meldung('Wurf verloren · Ladung zurück'); }
    }
  }

  // Für das HUD: je Platz bereit, Abklingen 0..1, Restzeit, Ladungen; laeuft = Anteil einer laufenden Wirkung
  status() {
    const out = {};
    for (const [k, p] of Object.entries(this.def.plaetze)) {
      if (k === 'faehX') { out[k] = { bereit: this.ulti >= ULTI_PUNKTE, punkte: this.ulti, abkling: 0, rest: 0 }; continue; }
      const voll = p.ladungen ? this.ladungen[k] > 0 : this.uhr[k] <= 0, rest = p.ladungen ? p.zeit - this.uhr[k] : this.uhr[k];
      out[k] = { bereit: voll, abkling: voll ? 0 : rest / p.zeit, rest: voll ? 0 : rest, ladungen: this.ladungen[k] };
    }
    for (const [k, a] of Object.entries(this.laufend())) out[k].laeuft = a;
    return out;
  }
  laufend() { return {}; }

  // Werkzeug in der Waffen-Ebene bewegen; Feinheiten in pose()
  bild() {
    if (!this.werkzeug) return;
    const g = this.werkzeuge[this.werkzeug], k = Math.min(1, this.werkzeugZeit / this.werkzeugDauer), ein = Math.min(1, k * 5), aus = k > 0.8 ? (k - 0.8) / 0.2 : 0;
    g.position.set(-0.12 + 0.02 * ein, -0.32 + 0.16 * ein - aus * 0.2, -0.42); g.rotation.set(0, 0, 0);
    this.pose(this.werkzeug, g, k, ein, aus);
  }
  pose() { }
}
