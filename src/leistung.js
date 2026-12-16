// Leistungstest: feste Kamerafahrt durch den Rohbau mit Schüssen, Schnellbeton und Sprengung.
// Misst Bilder pro Sekunde, 1-%-Tief, schlechtestes Bild, JS-Zeit, Draw Calls und Dreiecke.
import * as THREE from 'three';
import { E } from './einstellungen.js?v=0.4.4';
import { ein } from './eingabe.js?v=0.4.4';

const DAUER = 24;        // Sekunden gemessen
const VORLAUF = 2;       // Sekunden Aufwärmen (nicht gemessen)
const TEMPO = 4.2;       // m/s entlang der Strecke
// Zielpunkte der Fahrt (Wegpunkte des Rohbaus), dazwischen sucht A* den Weg
const STATIONEN = [[-16, 11], [-18, -3], [-9, -14], [9, -14], [21, -11.5], [21, -1], [22, 14], [6, 13], [-4, 15], [-10, 12]];
// Ereignisse: [Zeit in s, Art]
const ABLAUF = [[3, 'feuer', 1.2], [6.5, 'beton'], [8, 'feuer', 2.2], [11, 'spreng'], [13, 'klopf'], [15, 'feuer', 1.6], [18.5, 'beton'], [20, 'feuer', 2.5], [23, 'spreng']];

export class Leistung {
  constructor(spiel) { this.spiel = spiel; this.aktiv = false; this.ergebnis = null; }

  strecke() {
    const w = this.spiel.welt, W = w.wegpunkte;
    const naechster = (x, z) => W.reduce((b, p) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(b.x - x, b.z - z) ? p : b), W[0]);
    const punkte = [];
    for (let i = 0; i < STATIONEN.length - 1; i++) {
      const weg = w.weg(naechster(...STATIONEN[i]), naechster(...STATIONEN[i + 1])) || [];
      for (const p of weg) { const l = punkte[punkte.length - 1]; if (!l || Math.hypot(l.x - p.x, l.z - p.z) > 0.05) punkte.push(new THREE.Vector3(p.x, p.y, p.z)); }
    }
    // Länge je Abschnitt
    this.punkte = punkte; this.laengen = [0];
    for (let i = 1; i < punkte.length; i++) this.laengen.push(this.laengen[i - 1] + Math.hypot(punkte[i].x - punkte[i - 1].x, punkte[i].z - punkte[i - 1].z));
  }

  // Punkt auf der Strecke nach s Metern (läuft im Kreis, falls die Strecke kürzer ist)
  punktBei(s, ziel) {
    const L = this.laengen, ges = L[L.length - 1] || 1; s = ((s % ges) + ges) % ges;
    let i = 1; while (i < L.length - 1 && L[i] < s) i++;
    const a = this.punkte[i - 1], b = this.punkte[i], t = (s - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]);
    return ziel.set(a.x + (b.x - a.x) * t, 0, a.z + (b.z - a.z) * t);
  }

  start() {
    const sp = this.spiel;
    this.testVorher = { ...sp.test };
    Object.assign(sp.test, { botsAus: false, nurStehen: false, botsSchiessenNicht: true, unendlich: true, unverwundbar: true, zeitlupe: false, keinAbkling: true, ultiVoll: false, zonen: false });
    sp.modusStart('leistung', true);
    this.strecke();
    this.aktiv = true; this.t = 0; this.weg = 0; this.ablauf = 0; this.feuerBis = 0;
    this.bilder = []; this.jsZeiten = []; this.haenger = []; this.ereignis = 'Fahrt'; this.calls = 0; this.dreiecke = 0; this.proben = 0;
    this._p = new THREE.Vector3(); this._q = new THREE.Vector3(); this._r = new THREE.Vector3();
    const p = this.punktBei(0, this._p); sp.spieler.setzen(p.x, p.z, 0);
    sp.hud.meldung('Leistungstest läuft · Esc bricht ab');
    sp.renderer.info.autoReset = false;
  }

  abbrechen() { if (!this.aktiv) return; this.aufraeumen(); this.spiel.zumMenue(); }

  aufraeumen() {
    const sp = this.spiel; this.aktiv = false;
    ein.maus[0] = false; Object.assign(sp.test, this.testVorher); sp.renderer.info.autoReset = true;
  }

  // fester Takt: Spieler entlang der Strecke führen, Ereignisse auslösen
  tick(dt) {
    const sp = this.spiel, s = sp.spieler, w = sp.welt;
    this.t += dt; this.weg += TEMPO * dt;
    s.vorher.copy(s.pos);
    const p = this.punktBei(this.weg, this._p), vor = this.punktBei(this.weg + 3.5, this._q);
    s.pos.set(p.x, w.boden(p.x, p.z, 0.3, w.karte.decke - 1), p.z);
    // Blick: weich zur Fahrtrichtung, leichtes Schwenken
    const zielGier = Math.atan2(-(vor.x - p.x), -(vor.z - p.z)) + Math.sin(this.t * 0.9) * 0.35;
    let d = zielGier - s.gier; d = Math.atan2(Math.sin(d), Math.cos(d));
    s.gier += d * Math.min(1, dt * 4); s.nick = Math.sin(this.t * 0.6) * 0.08 - 0.03;
    // Ereignisse
    while (this.ablauf < ABLAUF.length && this.t >= ABLAUF[this.ablauf][0]) {
      const [, art, dauer] = ABLAUF[this.ablauf++];
      this.ereignis = { feuer: 'Schüsse', beton: 'Beton', klopf: 'Klopfprobe', spreng: 'Sprengung' }[art];
      if (art === 'feuer') this.feuerBis = this.t + dauer;
      else if (art === 'beton') ein.frisch.add(E.tasten.beton);
      else if (art === 'klopf') ein.frisch.add(E.tasten.klopf);
      else if (art === 'spreng') this.sprengung();
    }
    ein.maus[0] = this.t < this.feuerBis;
    if (this.t >= DAUER + VORLAUF) this.fertig();
  }

  // Sprengung als reiner Effekt (nichts wird zerstört, damit jeder Lauf gleich bleibt)
  sprengung() {
    const sp = this.spiel, o = sp.augePos(), d = sp.blickRichtung();
    const h = sp.welt.strahl(o, d, 18); const punkt = o.clone().addScaledVector(d, h ? h.t - 0.3 : 8);
    const n = d.clone().negate();
    for (let i = 0; i < 70; i++) {
      const v = new THREE.Vector3((Math.random() - 0.5) * 8, 2 + Math.random() * 4, (Math.random() - 0.5) * 8).addScaledVector(n, 3);
      sp.effekte.brockenWurf(punkt.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, Math.random() * 2 - 0.5, (Math.random() - 0.5) * 2)), v, 0.06 + Math.random() * 0.16, 0x9a9690);
    }
    for (let i = 0; i < 46; i++) sp.effekte.teilchen({ p: punkt.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2.6 - 0.8, (Math.random() - 0.5) * 3)), v: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 1.5, (Math.random() - 0.5) * 4), leben: 2.2 + Math.random(), g: -0.15, groesse: 0.8 + Math.random() * 0.6, wachs: 0.9, farbe: [0.62, 0.6, 0.56], alpha: 0.5, zieh: 1.6 });
    for (let i = 0; i < 30; i++) sp.effekte.funke(punkt, new THREE.Vector3((Math.random() - 0.5) * 16, Math.random() * 10, (Math.random() - 0.5) * 16), 0.4 + Math.random() * 0.4);
    sp.effekte.licht(punkt.clone().addScaledVector(n, 0.6), 0xffa040, 40, 18, 0.35);
    sp.ton.spielen('explosion', { pos: punkt, laut: 1.0, ref: 6, hall: 0.8 });
    sp.geraeusch(punkt, 45, 'explosion');
  }

  // je Bild aus der Schleife: echte Bildzeit, JS-Zeit, Draw Calls
  messen(bildMs, jsMs) {
    if (!this.aktiv || this.t < VORLAUF) return;
    const info = this.spiel.renderer.info.render;
    this.bilder.push(bildMs); this.jsZeiten.push(jsMs);
    if (bildMs > 50) this.haenger.push({ t: Math.round((this.t - VORLAUF) * 10) / 10, ms: Math.round(bildMs), was: this.ereignis });
    this.calls += info.calls; this.dreiecke += info.triangles; this.proben++;
  }

  fertig() {
    const sp = this.spiel, r = sp.renderer;
    const b = this.bilder.slice().sort((x, y) => y - x), n = b.length || 1;
    const summe = this.bilder.reduce((a, x) => a + x, 0);
    const schnittFps = n / (summe / 1000);
    const schlimm = b.slice(0, Math.max(1, Math.floor(n / 100)));
    const tief1 = 1000 / (schlimm.reduce((a, x) => a + x, 0) / schlimm.length);
    const mitte = b[Math.floor(n / 2)] || 16.7, hz = [30, 60, 75, 90, 120, 144, 165, 240].reduce((a, x) => (Math.abs(1000 / x - mitte) < Math.abs(1000 / a - mitte) ? x : a), 60);
    const js = this.jsZeiten.reduce((a, x) => a + x, 0) / n;
    let gpu = 'unbekannt';
    try { const gl = r.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) { /* egal */ }
    const groesse = r.getDrawingBufferSize(new THREE.Vector2());
    this.ergebnis = {
      fps: Math.round(schnittFps), tief1: Math.round(tief1), schlechtestesMs: Math.round(b[0] * 10) / 10,
      jsMs: Math.round(js * 100) / 100, calls: Math.round(this.calls / this.proben), dreiecke: Math.round(this.dreiecke / this.proben),
      hz, amLimit: schnittFps >= hz * 0.93, haenger: this.haenger.length, haengerListe: this.haenger.slice().sort((a, b) => b.ms - a.ms).slice(0, 4),
      grafik: E.grafik, aufloesung: `${groesse.x}×${groesse.y}`, gpu, bilder: n, version: sp.version,
    };
    try { localStorage.setItem('vowfire.leistung', JSON.stringify({ ...this.ergebnis, zeit: Date.now() })); } catch (e) { /* egal */ }
    this.aufraeumen();
    this.zeigen();
  }

  urteil(e) {
    if (e.haenger > 3) return 'Ruckler – bitte Screenshot schicken.';
    if (e.amLimit && e.tief1 >= e.hz * 0.5) return `Sehr gut – läuft am Limit deines Bildschirms (${e.hz} Hz).`;
    if (e.amLimit) return `Gut – am Bildschirm-Limit (${e.hz} Hz), einzelne kleine Ruckler.`;
    if (e.fps >= 60 && e.tief1 >= 40) return 'Gut – spielbar ohne Ruckler.';
    if (e.fps >= 45) return 'Knapp – Grafik eine Stufe runter empfohlen.';
    return 'Zu langsam – Grafik auf Leicht stellen.';
  }

  zeigen() {
    const sp = this.spiel, e = this.ergebnis, $ = (id) => document.getElementById(id);
    sp.ende = true; ein.aktiv = false;
    const stufe = { leicht: 'Leicht', mittel: 'Mittel', hoch: 'Hoch' }[e.grafik] || e.grafik;
    $('ende-titel').textContent = 'LEISTUNGSTEST';
    $('ende-werte').innerHTML = `<span>Bilder/s (Schnitt)</span><span>${e.fps}${e.amLimit ? ` (Bildschirm ${e.hz} Hz)` : ''}</span>
      <span>1 % Tief</span><span>${e.tief1}</span><span>Schlechtestes Bild</span><span>${e.schlechtestesMs} ms</span>
      <span>Hänger über 50 ms</span><span class="klein">${e.haenger}${e.haengerListe.length ? ' · ' + e.haengerListe.map((h) => `${h.ms} ms bei ${h.t} s (${h.was})`).join(', ') : ''}</span>
      <span>Spiel-Rechenzeit je Bild</span><span>${e.jsMs} ms</span><span>Draw Calls</span><span>${e.calls}</span>
      <span>Dreiecke</span><span>${e.dreiecke.toLocaleString('de-DE')}</span><span>Grafik · Auflösung</span><span>${stufe} · ${e.aufloesung}</span>
      <span>Grafikchip</span><span class="klein">${String(e.gpu).replace(/[<>&]/g, '')}</span>
      <span>Urteil</span><span>${this.urteil(e)}</span>`;
    $('ende-neu').textContent = 'Nochmal testen';
    sp.menue.zeigen('ende');
  }
}
