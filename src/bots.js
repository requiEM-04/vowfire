// Bots: Wache, Bemerken (Sicht/Gehör), Gefecht aus Deckung, Suchen. Kein Schummeln: nur Gesehenes/Gehörtes.
import * as THREE from 'three';
import { botBauen, gewehrBauen, ruesten } from './modelle.js?v=0.11.1';

const DEG = Math.PI / 180;
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3();

export const SCHWIERIGKEIT = {
  leicht: { reak: [0.5, 0.7], streu: 4.0, schaden: 8, wechsel: 4, bewegtSchiessen: true, salve: [3, 4], pause: [1.5, 2.6], tempo: 3.6, kegel: 50 },
  mittel: { reak: [0.35, 0.48], streu: 3.4, schaden: 10, wechsel: 3, bewegtSchiessen: true, salve: [3, 6], pause: [1.0, 2.0], tempo: 4.2, kegel: 55 },
  schwer: { reak: [0.25, 0.32], streu: 2.2, schaden: 13, wechsel: 2, bewegtSchiessen: true, salve: [4, 7], pause: [0.7, 1.4], tempo: 4.6, kegel: 60 },
};

// Gegnertypen. Verhalten der besonderen steht in gegner.js. teile / waffe = Modelle, gr = Größe, dreh = Drehtempo, punkte = Wert im Ansturm
export const TYPEN = {
  soldat: { name: 'Bot', leben: 100, gr: 1, dreh: 1, waffe: 'hauer', punkte: 100 },
  ramme: { name: 'Ramme', leben: 85, gr: 0.97, dreh: 1.1, teile: 'ramme', waffe: 'ramme', punkte: 130, rat: 'Rennt dich um. Auf Abstand bleiben.' },
  schott: { name: 'Schott', leben: 110, gr: 1.04, dreh: 0.27, teile: 'schott', waffe: 'dorn', punkte: 180, rat: 'Schild vorn. Auf die Beine, von der Seite, oder wenn er schießt.' },
  nadel: { name: 'Nadel', leben: 75, gr: 1, dreh: 0.8, teile: 'nadel', waffe: 'senkblei', punkte: 160, rat: 'Roter Strahl heißt: gleich kommt der Schuss. Deckung!' },
  koloss: { name: 'Koloss', leben: 620, gr: 1.24, dreh: 0.2, teile: 'koloss', waffe: 'koloss', punkte: 800, rat: 'Vorn gepanzert. Akku am Rücken und Kopf treffen.' },
};

export function zufall(a, b) { return a + Math.random() * (b - a); }

// Strahl gegen Kugel / Kapsel
export function strahlKugel(o, d, c, r) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z;
  const b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - r * r;
  const h = b * b - cc; if (h < 0) return -1;
  const t = -b - Math.sqrt(h); return t >= 0 ? t : -1;
}
export function strahlKapsel(o, d, a, b, r) {
  const ba = V.subVectors(b, a), oa = V2.subVectors(o, a);
  const baba = ba.dot(ba), bard = ba.dot(d), baoa = ba.dot(oa), rdoa = d.dot(oa), oaoa = oa.dot(oa);
  const A = baba - bard * bard, B = baba * rdoa - baoa * bard, C = baba * oaoa - baoa * baoa - r * r * baba;
  const h = B * B - A * C;
  if (h >= 0 && A > 1e-9) {
    const t = (-B - Math.sqrt(h)) / A, y = baoa + t * bard;
    if (y > 0 && y < baba && t >= 0) return t;
  }
  const t1 = strahlKugel(o, d, a, r), t2 = strahlKugel(o, d, b, r);
  if (t1 < 0) return t2; if (t2 < 0) return t1; return Math.min(t1, t2);
}

const BOT_FARBE = 0xb0122b;
const BODEN_GEO = new THREE.CircleGeometry(0.55, 24);
const BODEN_MAT = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
})();

export class Bot {
  constructor(spiel, opt) {
    this.spiel = spiel; this.welt = spiel.welt;
    this.puppe = !!opt.puppe; this.bahn = opt.bahn; this.bahnTempo = opt.tempo || 0; this.bahnRi = 1;
    this.route = (opt.route || []).map(([x, z]) => this.welt.naechsterWegpunkt(x, this.welt.boden(x, z, 0.1, this.welt.karte.decke - 1), z)).filter(Boolean);
    this.routeI = 0;
    this.start = opt.pos; this.typ = opt.typ || 'soldat'; const T = this.T = TYPEN[this.typ]; this.gr = T.gr; this.lebenMax = T.leben * (opt.mehrLeben || 1); this.startHoehe = opt.y;
    this.wurzel = new THREE.Group(); spiel.szene.add(this.wurzel);
    this.k = botBauen(); this.modell = this.k.wurzel; this.p = this.k.p; this.modell.scale.setScalar(T.gr); this.teile = T.teile ? ruesten(this.k, T.teile) : null; this.wurzel.add(this.modell);
    this.schatten = new THREE.Mesh(BODEN_GEO, BODEN_MAT); this.schatten.rotation.x = -Math.PI / 2; this.schatten.position.y = 0.02; this.schatten.renderOrder = 1; this.wurzel.add(this.schatten);
    this.ruheRumpf = this.p.rumpf.position.clone(); this.ruheBecken = this.p.becken.position.clone(); this.ruheBein = this.p.bein_L.position.y;
    // Waffe in der Hand
    if (!this.puppe) { this.gewehr = gewehrBauen(this.k.mat.userData.probe, T.waffe); this.muendung = this.gewehr.muendung; this.gewehrV = new THREE.Vector3(); }
    this.zuruecksetzen();
  }

  zuruecksetzen() {
    const [x, z] = this.start;
    this.pos = new THREE.Vector3(x, this.welt.boden(x, z, 0.2, this.startHoehe !== undefined ? this.startHoehe + 0.5 : this.welt.karte.decke - 1), z);
    this.gier = Math.random() * Math.PI * 2; this.zielGier = this.gier; this.nick = 0;
    this.leben = this.lebenMax; this.tot = false; this.todZeit = 0; this.weg = false;
    this.zustand = this.puppe ? 'puppe' : 'wache';
    this.wissen = { letzte: null, zeit: -99, gesehen: -99 };
    this.sichtZeit = 0; this.erkannt = false; this.sieht = false;
    this.pfad = null; this.pfadI = 0; this.ziel = null;
    this.deckung = null; this.phase = 'hin'; this.phaseZeit = 0; this.zyklen = 0;
    this.mag = 25; this.cooldown = 0; this.salveRest = 0; this.zielZeit = 0;
    this.duck = 0; this.duckZiel = 0; this.taub = 0; this.blind = 0; this.bremse = 0; this.trug = null; this.xray = 0; this.xrayAlter = 0; this.stille = 0; this.laerm = 0; this.koeder = null; this.auftrag = null; this.arbeitet = null; this.verzug = 0; this.stur = false;
    this.lauf = 0; this.zuck = 0; this.zuckRi = 1; this.schrittWeg = 0;
    this.wahrTakt = Math.random() * 0.1; this.festsitz = 0; this.altPos = this.pos.clone();
    this.wartet = zufall(0.5, 2);
    this.wurzel.visible = true; this.wurzel.rotation.set(0, 0, 0); this.wurzel.scale.set(1, 1, 1); if (this.schatten) this.schatten.visible = true;
    this.tempo = 0; this.huefte = 0; this.neigung = 0; this.blitz = 0; this.nachladen = 0; this.zuVor = this.pos.clone();
    for (const n of Object.values(this.p)) n.rotation.set(0, 0, 0);
    if (this.gewehr) { this.p.waffe_halter.add(this.gewehr.netz); this.gewehr.netz.position.set(0, 0, 0); this.gewehr.netz.rotation.set(0, 0, 0); this.gewehrLos = false; }
    this.k.mat.userData.treffer.uTreffer.value = 0; this.k.mat.userData.treffer.uLeucht.value = 1;
    this.aktualisieren(0); this.bild(0);
  }

  get d() { return SCHWIERIGKEIT[this.spiel.einst.schwierigkeit] || SCHWIERIGKEIT.mittel; }
  get auge() { return V3.set(this.pos.x, this.pos.y + (1.68 - this.duck * 0.5) * this.gr, this.pos.z); }
  // Wie stark ein Treffer in dieser Zone zählt (gepanzerte Gegner überschreiben das)
  faktor() { return 1; }
  vorne() { return new THREE.Vector3(-Math.sin(this.gier), 0, -Math.cos(this.gier)); }

  // ---------- Treffer-Geometrie ----------
  zonen() {
    const m = this.modell; m.updateMatrixWorld(true);
    const kopf = this.p.kopf.localToWorld(new THREE.Vector3(0, 0.12, 0.0));
    const r0 = this.p.rumpf.localToWorld(new THREE.Vector3(0, 0.05, 0)), r1 = this.p.rumpf.localToWorld(new THREE.Vector3(0, 0.48, 0));
    const bl0 = this.p.bein_L.localToWorld(new THREE.Vector3(0, -0.04, 0)), bl1 = this.p.bein_L.localToWorld(new THREE.Vector3(0, -0.42, 0));
    const br0 = this.p.bein_R.localToWorld(new THREE.Vector3(0, -0.04, 0)), br1 = this.p.bein_R.localToWorld(new THREE.Vector3(0, -0.42, 0));
    const kl0 = this.p.knie_L.localToWorld(new THREE.Vector3(0, -0.02, 0)), kl1 = this.p.knie_L.localToWorld(new THREE.Vector3(0, -0.42, 0));
    const kr0 = this.p.knie_R.localToWorld(new THREE.Vector3(0, -0.02, 0)), kr1 = this.p.knie_R.localToWorld(new THREE.Vector3(0, -0.42, 0));
    return { kopf, r0, r1, bl0, bl1, br0, br1, kl0, kl1, kr0, kr1 };
  }

  strahl(o, d, maxT) {
    if (this.tot) return null;
    // grober Vortest
    const G = this.gr, c = V3.set(this.pos.x, this.pos.y + 0.9 * G, this.pos.z);
    if (strahlKugel(o, d, c, 1.3 * G) < 0 && o.distanceTo(c) > 1.3 * G) return null;
    const z = this.zonen(); let best = maxT, zone = null;
    const tk = strahlKugel(o, d, z.kopf, 0.17 * G); if (tk >= 0 && tk < best) { best = tk; zone = 'kopf'; }
    const tr = strahlKapsel(o, d, z.r0, z.r1, 0.27 * G); if (tr >= 0 && tr < best) { best = tr; zone = 'rumpf'; }
    for (const [a, b, r] of [[z.bl0, z.bl1, 0.12], [z.br0, z.br1, 0.12], [z.kl0, z.kl1, 0.1], [z.kr0, z.kr1, 0.1]]) { const t = strahlKapsel(o, d, a, b, r * G); if (t >= 0 && t < best) { best = t; zone = 'beine'; } }
    return zone ? { t: best, zone, ziel: this } : null;
  }

  treffer(schaden, zone, richtung, punkt, vonSpieler) {
    if (this.tot) return false;
    this.leben -= schaden; this.zuck = 1; this.blitz = 1; this.zuckRi = Math.random() < 0.5 ? -1 : 1;
    this.spiel.effekte.splitter(punkt, richtung.clone().negate(), zone === 'kopf' ? 0xff3344 : BOT_FARBE, zone === 'kopf');
    if (vonSpieler && !this.puppe) {
      // weiß jetzt grob, woher es kam
      const sp = this.spiel.spieler.pos;
      this.wissen.letzte = sp.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, 0, (Math.random() - 0.5) * 3)); this.wissen.zeit = this.spiel.zeit;
      if (this.zustand !== 'gefecht') this.gefechtStart();
      else if (this.phase === 'spaehen' && Math.random() < 0.5) { this.phase = 'verstecken'; this.phaseZeit = 0; }
    }
    if (this.leben <= 0) { this.sterben(richtung); return true; }
    return false;
  }

  sterben(richtung) {
    this.tot = true; this.todZeit = 0; this.zustand = 'tot';
    this.todRi = Math.atan2(richtung.x, richtung.z) - this.gier;
    if (this.deckung) { this.deckung.besetzt = null; this.deckung = null; }
    this.spiel.ton.spielen('bruch', { pos: this.pos, laut: 0.5 });
    // Gewehr fällt aus der Hand
    if (this.gewehr) { const n = this.gewehr.netz; this.spiel.szene.attach(n); this.gewehrLos = true; this.gewehrV.set(richtung.x * 1.5 + (Math.random() - 0.5), 1.6, richtung.z * 1.5 + (Math.random() - 0.5)); }
  }

  // Umriss durch Wände: Dauer in s, Farbe des Helden
  xrayAn(dauer, farbe) { if (this.xray <= 0) this.xrayAlter = 0; this.xray = Math.max(this.xray, dauer); this.k.umriss.material.uniforms.uF.value.setHex(farbe); }

  // Totenstille: hört nichts, verliert die Fährte und reagiert langsamer
  stilleAn(dauer) {
    if (this.tot || this.puppe) return; this.stille = dauer; this.sichtZeit = 0; this.reakBedarf = null; this.rufZeit = 0; this.koeder = null;
    if (!this.sieht && this.zustand !== 'wache') { this.zustand = 'suchen'; this.phaseZeit = 0; this.pfad = null; this.wissen.letzte = null; if (this.deckung) { this.deckung.besetzt = null; this.deckung = null; } }
  }

  // Geblendet: steht taumelnd da, sieht nichts und schießt nicht
  blindAn(dauer) { if (this.tot || this.puppe) return; this.blind = Math.max(this.blind, dauer); this.sieht = this.erkannt = false; this.sichtZeit = 0; this.reakBedarf = null; this.trug = null; this.gezielt = 0; }
  // Wen der Bot gerade für den Spieler hält: ihn selbst oder das Trugbild
  get opfer() { return this.trug || this.spiel.spieler; }

  // Auftrag im Modus "Kern": { art, ziel, blick, tempo }. Gefecht und Neugier gehen vor, danach macht der Bot hier weiter
  auftragSetzen(a) { this.auftrag = a; if (this.zustand === 'wache') this.pfad = null; }
  auftragTick(dt) {
    const a = this.auftrag; if (this.verzug > 0) { this.verzug -= dt; return; }
    const da = Math.hypot(a.ziel.x - this.pos.x, a.ziel.z - this.pos.z) < 0.5 && Math.abs(a.ziel.y - this.pos.y) < 0.8;
    if (!da) { if (!this.pfad || this.pfadI >= this.pfad.length) this.pfadZu(a.ziel); this.laufen(dt, a.tempo); return; }
    this.pfad = null; if (a.art === 'legen' || a.art === 'entschaerfen') { this.arbeitet = a.art; this.duckZiel = 1; this.blickAuf(a.blick); return; }
    const g = Math.atan2(-(a.blick.x - this.pos.x), -(a.blick.z - this.pos.z)); this.zielGier = g + Math.sin(this.spiel.zeit * 0.55 + this.start[0]) * 0.45; // Winkel absuchen
  }

  // Wahrnehmung -------------
  hoeren(pos, radius, art, koeder = null) {
    if (this.tot || this.puppe || this.taub > 0 || this.stille > 0) return;
    const d = pos.distanceTo(this.pos); if (d > radius) return;
    const fehler = 0.5 + d / radius * 3;
    if (this.zustand === 'alarm' && this.wissen.letzte && this.wissen.letzte.distanceTo(pos) > 3) this.pfad = null;
    this.wissen.letzte = pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * fehler, 0, (Math.random() - 0.5) * fehler));
    this.wissen.zeit = this.spiel.zeit; this.koeder = koeder;
    if (this.stur) return;
    if (this.zustand === 'wache' || this.zustand === 'suchen') {
      if (art === 'schuss' || art === 'hammer' || art === 'explosion') this.gefechtStart();
      else { this.zustand = 'alarm'; this.pfad = null; this.phaseZeit = 0; this.spiel.ton.spielen('einrasten', { pos: this.pos, laut: 0.25, tonhoehe: 0.8, hall: 0.1 }); }
    }
  }

  sehen(dt) {
    let sp = this.spiel.spieler; if (sp.tot) { this.sieht = false; return; }
    const auge = this.auge.clone(), bild = this.spiel.held.trugbild(); let kopf = this.spiel.augePos(), sichtbar = this.imBlick(auge, kopf, sp);
    // Trugbild: wer den Spieler nicht sieht oder ihn noch nicht erkannt hat und näher am Bild steht, fällt darauf herein
    const wahl = bild && !bild.weg && (!sichtbar || (this.trug === bild || !this.erkannt) && bild.pos.distanceTo(this.pos) < sp.pos.distanceTo(this.pos) * 1.4) && this.imBlick(auge, bild.kopf, bild) ? bild : null;
    if (wahl !== this.trug) { this.trug = wahl; this.sichtZeit = 0; this.reakBedarf = null; this.erkannt = false; this.zielZeit = 0; }
    if (wahl) { sp = wahl; kopf = wahl.kopf; sichtbar = true; }
    const dist = auge.distanceTo(kopf);

    this.sieht = sichtbar;
    if (sichtbar) {
      // Reaktionszeit: erst nach einer Weile "erkannt"
      const bedarf = this.reakBedarf ?? (this.reakBedarf = zufall(...this.d.reak) * (dist > 30 ? 1.6 : 1) * (sp.duck > 0.5 ? 1.25 : 1) * (this.stille > 0 ? 2.4 : 1));
      this.sichtZeit += dt;
      if (this.sichtZeit >= bedarf || this.zustand === 'gefecht' && this.sichtZeit > bedarf * 0.5) {
        this.erkannt = true;
        this.wissen.letzte = sp.pos.clone(); this.wissen.zeit = this.wissen.gesehen = this.spiel.zeit;
        if (this.zustand !== 'gefecht') this.gefechtStart();
      }
    } else {
      this.sichtZeit = Math.max(0, this.sichtZeit - dt * 2); this.reakBedarf = null; this.zielZeit = 0;
      if (this.sichtZeit === 0) this.erkannt = false;
    }
  }

  imBlick(auge, kopf, wer) {
    const zu = new THREE.Vector3().subVectors(kopf, auge), dist = zu.length(); if (dist >= 65) return false; zu.normalize();
    const v = this.vorne(), kegel = (this.zustand === 'gefecht' ? 85 : this.d.kegel) * DEG;
    if (v.x * zu.x + v.z * zu.z < Math.cos(kegel) * Math.hypot(zu.x, zu.z) && dist >= 2.2) return false;
    return this.welt.sicht(auge, kopf) || this.welt.sicht(auge, new THREE.Vector3(wer.pos.x, wer.pos.y + 1.0 - wer.duck * 0.3, wer.pos.z));
  }

  gefechtStart() {
    if (this.stur) return; // die Zeit drängt: Auftrag geht vor
    // Nachbarn rufen: sie wissen nur ungefähr, wo etwas ist
    if (this.zustand !== 'gefecht' && this.wissen.letzte && !(this.stille > 0)) for (const b of this.spiel.bots) if (b !== this && !b.tot && !b.puppe && !(b.stille > 0) && b.zustand !== 'gefecht' && b.pos.distanceTo(this.pos) < 13) b.rufZeit = zufall(0.5, 1.1), b.rufZiel = this.wissen.letzte.clone();
    this.zustand = 'gefecht'; this.phase = 'hin'; this.zyklen = 0; this.deckungWaehlen();
  }

  // Deckung wählen: von der Bedrohung aus verdeckt (geduckt), wenn möglich mit Spähmöglichkeit
  deckungWaehlen() {
    const g = this.wissen.letzte; if (!g) return;
    const bedrohung = V.set(g.x, g.y + 1.6, g.z).clone();
    let best = null, bs = -Infinity;
    for (const w of this.welt.wegpunkte) {
      if (!w.deckung || (w.besetzt && w.besetzt !== this)) continue;
      const dBot = Math.hypot(w.x - this.pos.x, w.z - this.pos.z); if (dBot > 20) continue;
      const dDroh = Math.hypot(w.x - g.x, w.z - g.z); if (dDroh < 4) continue;
      if (this.welt.sicht(bedrohung, V2.set(w.x, w.y + 1.0, w.z))) continue; // geduckt sichtbar -> keine Deckung
      const stehend = this.welt.sicht(bedrohung, V2.set(w.x, w.y + 1.6, w.z));
      let score = -dBot * 0.9 - Math.abs(dDroh - 14) * 0.35 + (stehend ? 6 : 0) + Math.random() * 1.5;
      if (w === this.deckung) score -= 3; // nicht immer dieselbe
      if (score > bs) { bs = score; best = { w, art: stehend ? 'halb' : 'voll' }; }
    }
    if (this.deckung) this.deckung.besetzt = null;
    if (!best) { this.deckung = null; this.deckungArt = null; this.pfadZu(g); this.phase = 'vorruecken'; return; }
    this.deckung = best.w; this.deckungArt = best.art; best.w.besetzt = this;
    // Spähpunkt bei voller Deckung: Nachbar, von dem aus man die Bedrohung sieht
    this.spaehPunkt = null;
    if (best.art === 'voll') {
      let sb = Infinity;
      for (const ni of best.w.n) {
        const n = this.welt.wegpunkte[ni]; const dd = Math.hypot(n.x - best.w.x, n.z - best.w.z);
        if (dd > 4.5) continue;
        if (this.welt.sicht(bedrohung, V2.set(n.x, n.y + 1.5, n.z)) && dd < sb) { sb = dd; this.spaehPunkt = n; }
      }
      if (!this.spaehPunkt) {
        // seitlich herauslehnen: Punkt 1 m zur Seite testen
        const zu = new THREE.Vector3(g.x - best.w.x, 0, g.z - best.w.z).normalize();
        for (const s of [1, -1]) {
          const px = best.w.x + zu.z * s * 1.1, pz = best.w.z - zu.x * s * 1.1;
          const py = this.welt.boden(px, pz, 0.2, best.w.y + 0.5);
          if (Math.abs(py - best.w.y) < 0.3 && this.welt.sicht(bedrohung, V2.set(px, py + 1.5, pz))) { this.spaehPunkt = { x: px, z: pz, y: py, frei: true }; break; }
        }
      }
    }
    this.pfadZu(new THREE.Vector3(best.w.x, best.w.y, best.w.z));
    this.phase = 'hin'; this.phaseZeit = 0;
  }

  pfadZu(ziel) {
    const von = this.welt.naechsterWegpunkt(this.pos.x, this.pos.y, this.pos.z);
    const nach = this.welt.naechsterWegpunkt(ziel.x, ziel.y, ziel.z);
    const p = this.welt.weg(von, nach);
    this.pfad = p ? p.map((w) => new THREE.Vector3(w.x, w.y, w.z)) : [];
    if (ziel) this.pfad.push(new THREE.Vector3(ziel.x, ziel.y, ziel.z));
    this.pfadI = 0;
  }

  // Bewegung entlang Pfad. Rückgabe true, wenn angekommen
  laufen(dt, tempo) {
    if (!this.pfad || this.pfadI >= this.pfad.length) { this.tempo = 0; return true; }
    const z = this.pfad[this.pfadI];
    const dx = z.x - this.pos.x, dz = z.z - this.pos.z, L = Math.hypot(dx, dz);
    if (L < 0.35) { this.pfadI++; return this.pfadI >= this.pfad.length; }
    if (this.bremse > 0) tempo *= 0.45; const s = Math.min(L, tempo * dt);
    this.pos.x += dx / L * s; this.pos.z += dz / L * s;
    this.tempo = tempo;
    this.blickGier = Math.atan2(-dx, -dz);
    return false;
  }

  // ---------- Takt ----------
  tick(dt) {
    const spiel = this.spiel;
    this.zuck = Math.max(0, this.zuck - dt * 6);
    if (this.xray > 0) { this.xray -= dt; this.xrayAlter += dt; }
    if (this.taub > 0) this.taub -= dt;
    if (this.stille > 0) this.stille -= dt;
    if (this.bremse > 0) this.bremse -= dt;
    this.laerm = Math.max(0, this.laerm - dt); if (this.tempo > 1 || this.nachladen > 0) this.laerm = Math.max(this.laerm, 0.35);
    if (this.tot) { this.todZeit += dt; this.aktualisieren(dt); return; }
    if (this.puppe) { this.puppeTick(dt); this.aktualisieren(dt); return; }
    if (spiel.test.botsAus) { this.tempo = 0; this.aktualisieren(dt); return; }

    if (this.blind > 0) {
      this.blind -= dt; this.sieht = this.erkannt = false; this.arbeitet = null; this.tempo = 0; this.duck += (0.3 - this.duck) * Math.min(1, dt * 5); this.gier += Math.sin(spiel.zeit * 2.3 + this.start[0]) * 0.9 * dt; this.zielGier = this.gier; this.aktualisieren(dt); return;
    }
    if (this.rufZeit > 0) { this.rufZeit -= dt; if (this.rufZeit <= 0) this.hoeren(this.rufZiel, 99, 'ruf'); }
    this.wahrTakt -= dt;
    if (this.wahrTakt <= 0) { this.sehen(0.1); this.wahrTakt = 0.1; }
    this.cooldown -= dt; this.phaseZeit += dt;
    this.blickGier = null;
    const nurStehen = spiel.test.nurStehen;
    const sp = spiel.spieler;

    this.arbeitet = null;
    if (this.zustand === 'wache') {
      this.duckZiel = 0;
      if (this.auftrag && !nurStehen) { this.auftragTick(dt); if (this.stur && this.sieht && this.erkannt && !this.arbeitet) { if (this.mag <= 0) this.mag = 12; this.feuern(dt, this.tempo > 0); } }
      else if (!nurStehen && this.route.length) {
        if (!this.pfad || this.pfadI >= this.pfad.length) {
          this.wartet -= dt;
          if (this.wartet <= 0) { this.routeI = (this.routeI + 1) % this.route.length; const w = this.route[this.routeI]; this.pfadZu(new THREE.Vector3(w.x, w.y, w.z)); this.wartet = zufall(1, 3); }
          else if (Math.random() < dt * 0.5) this.zielGier = this.gier + zufall(-1.2, 1.2);
        } else this.laufen(dt, 1.9);
      }
    } else if (this.zustand === 'alarm') {
      // hingehen und nachsehen
      this.duckZiel = 0;
      if (!this.pfad) this.pfadZu(this.wissen.letzte);
      if (!nurStehen && this.laufen(dt, 2.8)) { this.zustand = 'suchen'; this.phaseZeit = 0; }
      if (this.wissen.letzte && this.phaseZeit < 0.8) this.blickAuf(this.wissen.letzte);
    } else if (this.zustand === 'suchen') {
      this.duckZiel = 0;
      if (!this.pfad || this.pfadI >= this.pfad.length) {
        if (this.phaseZeit > 3.5) { this.zustand = 'wache'; this.pfad = null; }
        else this.zielGier = this.gier + Math.sin(this.phaseZeit * 1.7) * 0.05 + dt * 1.2;
      } else if (!nurStehen) this.laufen(dt, 2.6);
    } else if (this.zustand === 'gefecht') {
      this.gefecht(dt, nurStehen);
    }

    // Drehen
    if ((this.zustand === 'gefecht' || this.stur && !this.arbeitet) && this.sieht && this.erkannt) this.blickAuf(this.opfer.pos);
    else if (this.blickGier != null) this.zielGier = this.blickGier;
    let dg = ((this.zielGier - this.gier + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    const dreh = (this.zustand === 'gefecht' ? 7 : 3.5) * this.T.dreh * dt;
    this.gier += Math.max(-dreh, Math.min(dreh, dg));
    this.duck += (this.duckZiel - this.duck) * Math.min(1, dt * 7);

    // Boden + nicht ineinander/durch Beton laufen
    const p = { x: this.pos.x, z: this.pos.z };
    this.welt.schieben(p, 0.3, this.pos.y, this.pos.y + 1.7, 0.5);
    for (const b of spiel.bots) {
      if (b === this || b.tot || b.puppe) continue;
      const dx = p.x - b.pos.x, dz = p.z - b.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.7 && d > 1e-4) { p.x += dx / d * (0.7 - d) * 0.5; p.z += dz / d * (0.7 - d) * 0.5; }
    }
    this.pos.x = p.x; this.pos.z = p.z;
    const g = this.welt.boden(this.pos.x, this.pos.z, 0.15, this.pos.y + 0.55);
    if (g > -Infinity) { if (g > this.pos.y) this.pos.y = g; else this.pos.y = Math.max(g, this.pos.y - dt * 6); }
    // festgefahren?
    if (this.tempo > 0) {
      this.festsitz += dt;
      if (this.festsitz > 1.2) { if (this.pos.distanceTo(this.altPos) < 0.3) { this.pfadI++; } this.festsitz = 0; this.altPos.copy(this.pos); }
    }
    // Schritte hörbar (für den Spieler)
    if (this.tempo > 2.5) { this.schrittWeg += this.tempo * dt; if (this.schrittWeg > 1.9) { this.schrittWeg = 0; spiel.ton.spielen('schritt', { pos: this.pos, laut: 0.5, ref: 3, hall: 0.15 }); } }
    this.aktualisieren(dt);
  }

  blickAuf(p) { this.zielGier = Math.atan2(-(p.x - this.pos.x), -(p.z - this.pos.z)); }

  gefecht(dt, nurStehen) {
    const spiel = this.spiel, d = this.d, sp = spiel.spieler;
    const siehtSpieler = this.sieht && this.erkannt;
    // Spieler lange nicht gesehen -> suchen
    if (spiel.zeit - this.wissen.gesehen > 8 && spiel.zeit - this.wissen.zeit > 5) {
      this.zustand = 'suchen'; this.phaseZeit = 0; if (this.deckung) { this.deckung.besetzt = null; this.deckung = null; }
      if (this.wissen.letzte) this.pfadZu(this.wissen.letzte); return;
    }
    if (this.phase === 'hin' || this.phase === 'vorruecken') {
      this.duckZiel = 0;
      const an = nurStehen ? true : this.laufen(dt, d.tempo);
      if (siehtSpieler && d.bewegtSchiessen) this.feuern(dt, true);
      if (an) {
        if (this.phase === 'vorruecken') { this.phaseZeit = 0; this.deckungWaehlen(); if (this.phase === 'vorruecken') this.phase = 'spaehen'; }
        else { this.phase = 'verstecken'; this.phaseZeit = 0; this.versteckDauer = zufall(...d.pause); }
      }
    } else if (this.phase === 'verstecken') {
      this.duckZiel = this.deckungArt === 'halb' ? 1 : 0;
      if (this.deckungArt === 'voll' && this.deckung) { this.pfad = [new THREE.Vector3(this.deckung.x, this.deckung.y, this.deckung.z)]; this.pfadI = 0; this.laufen(dt, 3); }
      if (this.mag < 12) { this.nachladen = (this.nachladen || 0) + dt; if (this.nachladen > 2.0) { this.mag = 25; this.nachladen = 0; spiel.ton.spielen('magRein', { pos: this.pos, laut: 0.4, hall: 0.1 }); } }
      if (this.wissen.letzte) this.blickAuf(this.wissen.letzte);
      // Deckung verraten? (Spieler sieht mich geduckt)
      if (siehtSpieler && this.phaseZeit > 0.4) { this.feuern(dt, false); if (this.phaseZeit > 1.2) { this.zyklen = 99; } }
      if (this.phaseZeit > this.versteckDauer && this.mag >= 12) {
        this.zyklen++;
        if (this.zyklen > d.wechsel + Math.floor(Math.random() * 2)) { this.zyklen = 0; this.deckungWaehlen(); return; }
        this.phase = 'spaehen'; this.phaseZeit = 0; this.spaehDauer = zufall(1.4, 2.6); this.salveRest = Math.floor(zufall(d.salve[0], d.salve[1] + 1)); this.zielZeit = 0;
      }
    } else if (this.phase === 'spaehen') {
      this.duckZiel = 0;
      if (this.deckungArt === 'voll' && this.spaehPunkt && !nurStehen) { this.pfad = [new THREE.Vector3(this.spaehPunkt.x, this.spaehPunkt.y, this.spaehPunkt.z)]; this.pfadI = 0; this.laufen(dt, 3.2); }
      if (this.wissen.letzte && !siehtSpieler) this.blickAuf(this.wissen.letzte);
      if (siehtSpieler) this.feuern(dt, false); else this.koederBeschiessen(dt);
      if (this.phaseZeit > this.spaehDauer || this.salveRest <= 0 || this.mag <= 0) { this.phase = 'verstecken'; this.phaseZeit = 0; this.versteckDauer = zufall(...d.pause); }
    }
  }

  // Auf den Echo-Köder hereinfallen: wer ihn sieht und niemanden sonst, schießt auf ihn
  koederBeschiessen(dt) {
    const k = this.koeder; if (!k) return; if (k.weg) { this.koeder = null; return; }
    if (!this.welt.sicht(this.auge.clone(), k.kopf)) return;
    this.blickAuf(k.pos); this.feuern(dt, false, k);
  }

  feuern(dt, bewegt, koeder = null) {
    const spiel = this.spiel, d = this.d;
    if (spiel.test.botsSchiessenNicht || this.mag <= 0) return;
    this.zielZeit += dt;
    if (this.zielZeit < d.reak[0] * 0.6) return; // kurz anvisieren
    if (this.cooldown > 0) return;
    koeder ||= this.trug; this.cooldown = 60 / 520;
    this.mag--; this.salveRest--;
    if (this.salveRest <= 0) { this.cooldown = zufall(0.35, 0.7); this.salveRest = Math.floor(zufall(d.salve[0], d.salve[1] + 1)); }
    // Ziel: Brust, manchmal Kopf
    const sp = spiel.spieler;
    const ziel = koeder ? koeder.kopf.clone() : Math.random() < 0.18 ? spiel.augePos().clone() : new THREE.Vector3(sp.pos.x, sp.pos.y + 1.15 - sp.duck * 0.35, sp.pos.z);
    // erste Schüsse nach dem Entdecken sind ungenau, danach schießt der Bot sich ein
    let s = d.streu * (1 + 1.5 * Math.max(0, 1 - this.zielZeit / 0.9)) + (bewegt ? 2.5 : 0) + (sp.tempo > 3 ? 0.8 : 0);
    const { dir, mund } = this.abfeuern(ziel, s * (this.fehl || 1), d.schaden); if (koeder && koeder !== this.trug) koeder.getroffen(dir, mund);
  }

  // Ein Schuss auf einen Punkt mit Streuung in Grad. o geht an main.botSchuss (Ton, Schadensabfall, weitere Kugeln desselben Schusses)
  abfeuern(ziel, streu, schaden, o) {
    const mund = this.muendungWelt(), dir = new THREE.Vector3().subVectors(ziel, mund).normalize(), s = streu * DEG;
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * s;
    const rechts = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    const hoch = new THREE.Vector3().crossVectors(rechts, dir);
    dir.addScaledVector(rechts, Math.cos(a) * r).addScaledVector(hoch, Math.sin(a) * r).normalize();
    this.spiel.botSchuss(this, mund, dir, schaden, o);
    this.rueckstoss = 1; this.laerm = 0.6; if (this.trug) this.trug.getroffen(dir, mund); return { dir, mund };
  }

  muendungWelt() {
    this.modell.updateMatrixWorld(true);
    return this.muendung ? this.muendung.getWorldPosition(new THREE.Vector3()) : this.auge.clone();
  }

  puppeTick(dt) {
    if (this.bahn) {
      this.pos.x += this.bahnRi * this.bahnTempo * dt;
      if (this.pos.x > this.bahn[1]) { this.pos.x = this.bahn[1]; this.bahnRi = -1; }
      if (this.pos.x < this.bahn[0]) { this.pos.x = this.bahn[0]; this.bahnRi = 1; }
      this.tempo = this.bahnTempo;
    }
    this.gier = 0; this.zielGier = 0;
  }

  // Pose aus Zustand (fester Takt, weil die Trefferzonen an den Knochen hängen)
  aktualisieren(dt) {
    const w = this.wurzel, p = this.p;
    w.position.copy(this.pos); w.rotation.y = this.gier;
    if (this.tot) { this.sturz(dt); return; }
    // Hüfte und Beine zeigen in Laufrichtung, der Oberkörper bleibt am Ziel
    const vx = this.pos.x - this.zuVor.x, vz = this.pos.z - this.zuVor.z, weit = Math.hypot(vx, vz); this.zuVor.copy(this.pos);
    let ri = 0, rueck = 1;
    if (weit > 1e-4 && dt > 0 && this.tempo > 0.3) { ri = Math.atan2(-vx, -vz) - this.gier; ri = Math.atan2(Math.sin(ri), Math.cos(ri)); if (Math.abs(ri) > 1.75) { ri = Math.atan2(Math.sin(ri + Math.PI), Math.cos(ri + Math.PI)); rueck = -1; } }
    const g = Math.min(1, dt * 9), v = this.vGlatt = (this.vGlatt || 0) + (Math.min(1, this.tempo / 4.5) - (this.vGlatt || 0)) * Math.min(1, dt * 8);
    this.huefte += (THREE.MathUtils.clamp(ri, -1.1, 1.1) - this.huefte) * g; this.neigung += (v * rueck - this.neigung) * g;
    this.lauf += dt * (1.2 + this.tempo * 2.15) * rueck;
    const du = this.duck, st = 1 - du, l = this.lauf, sn = Math.sin(l), cs = Math.cos(l);
    // Schrittzyklus: Schwungbein beugt das Knie, Standbein bleibt fast gerade
    const knie = (ph) => (Math.max(0, Math.sin(ph)) ** 1.4 * 1.15 + 0.10) * v, atem = Math.sin(this.spiel.zeit * 1.7 + this.start[0]) * (1 - v);
    p.bein_L.rotation.set((sn * 0.62 * v + 0.05 * v) * st + du * 1.2, this.huefte, 0.03 * st); p.knie_L.rotation.x = -knie(l + 1.9) * st - du * 2.02;
    p.bein_R.rotation.set((-sn * 0.62 * v + 0.05 * v) * st - du * 0.1, this.huefte, -0.03 * st); p.knie_R.rotation.x = -knie(l + 1.9 + Math.PI) * st - du * 1.47;
    const hub = Math.abs(cs) * 0.045 * v * st, wieg = sn * 0.05 * v;
    p.becken.position.y = this.ruheBecken.y - du * 0.42 + hub - 0.02 * v; p.becken.rotation.set(-0.05 * this.neigung, this.huefte * 0.8 + sn * 0.10 * v, cs * 0.035 * v);
    p.bein_L.position.y = p.bein_R.position.y = this.ruheBein + hub * 0.5 - 0.02 * v;
    p.rumpf.position.y = this.ruheRumpf.y - du * 0.42 + hub - 0.02 * v + atem * 0.004;
    p.rumpf.position.x = wieg * 0.35;
    // Oberkörper zielt
    let nick = 0;
    if (this.zustand === 'gefecht' && this.sieht) {
      const a = this.trug ? this.trug.kopf : this.spiel.augePos(); const dy = a.y - (this.pos.y + 1.3 - du * 0.42); const dh = Math.hypot(a.x - this.pos.x, a.z - this.pos.z);
      nick = Math.atan2(dy, dh);
    }
    this.nick += (nick - this.nick) * Math.min(1, dt * 8); this.rueckstoss = Math.max(0, (this.rueckstoss || 0) - dt * 11);
    const wirr = Math.max(this.taub, this.blind), taumel = wirr > 0 ? Math.sin(this.spiel.zeit * 7) * 0.16 * Math.min(1, wirr) : 0, ruhig = this.zustand === 'wache' || this.zustand === 'puppe' ? 1 : 0;
    this.locker = (this.locker || 0) + (ruhig - (this.locker || 0)) * Math.min(1, dt * 4);
    p.rumpf.rotation.set(this.nick * 0.9 + du * 0.15 - this.zuck * 0.28 - 0.13 * this.neigung + this.rueckstoss * 0.035 - Math.abs(taumel) * 1.6, -sn * 0.07 * v, this.zuck * 0.2 * this.zuckRi + taumel);
    p.kopf.rotation.set(-this.nick * 0.25 + 0.10 * this.neigung + this.zuck * 0.35, ruhig ? Math.sin(this.spiel.zeit * 0.6 + this.start[1]) * 0.45 : 0, -taumel * 0.8);
    // Arme: Gewehr locker gesenkt auf Wache, im Anschlag beim Kampf; beide Arme drehen gemeinsam, damit die Hände am Gewehr bleiben
    const senk = this.puppe ? 0 : this.locker * -0.34, nl = this.nachladen > 0 ? Math.sin(Math.min(1, this.nachladen / 2) * Math.PI) : 0;
    p.arm_R.rotation.x = p.arm_L.rotation.x = p.waffe_halter.rotation.x = 0; p.arm_L.rotation.x = -nl * 0.7; this.senk = senk;
    p.arm_L.rotation.x += senk + this.rueckstoss * 0.04; p.arm_R.rotation.x = senk + this.rueckstoss * 0.05;
    const h = p.waffe_halter, H = this.ruheHalter ||= h.position.clone(), S0 = p.arm_R.position, c = Math.cos(senk), sS = Math.sin(senk), hy = H.y - S0.y, hz = H.z - S0.z;
    h.position.set(H.x, S0.y + hy * c - hz * sS, S0.z + hy * sS + hz * c + this.rueckstoss * 0.05); h.rotation.x = senk + nl * 0.5;
  }

  // Zusammenbrechen: Knie geben nach, dann kippt der Körper in Schussrichtung und federt einmal nach
  sturz(dt) {
    const w = this.wurzel, p = this.p, t = this.todZeit, z = (a, b) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
    const ein = z(0, 0.28), fall = Math.min(1, Math.max(0, (t - 0.10) / 0.52)) ** 2.1, nach = t > 0.62 ? Math.exp(-(t - 0.62) * 9) * Math.sin((t - 0.62) * 24) * 0.07 : 0, e = fall - Math.max(0, nach);
    this.schatten.visible = false; const ri = this.todRi || 0;
    w.rotation.x = -e * Math.PI / 2 * Math.cos(ri) * 0.97; w.rotation.z = e * Math.PI / 2 * Math.sin(ri) * 0.97; w.position.y += e * 0.13;
    const beuge = ein * (1 - fall * 0.55);
    p.bein_L.rotation.set(beuge * 0.75, 0.15 * e, 0.16 * e); p.knie_L.rotation.x = -beuge * 1.45; p.bein_R.rotation.set(beuge * 0.45, -0.25 * e, -0.24 * e); p.knie_R.rotation.x = -beuge * 1.15 - 0.2 * e;
    for (const [n, r] of [['becken', this.ruheBecken.y], ['rumpf', this.ruheRumpf.y]]) p[n].position.y = r - beuge * 0.20; p.bein_L.position.y = p.bein_R.position.y = this.ruheBein - beuge * 0.20;
    p.rumpf.rotation.set(ein * 0.30 * (1 - e) - 0.10 * e, 0.22 * e, 0.10 * e); p.kopf.rotation.set(-0.35 * ein + 0.25 * e, 0.5 * e, 0.2 * e);
    p.arm_L.rotation.set(-1.25 * e, 0.2 * e, -0.55 * e); p.arm_R.rotation.set(-1.4 * e, 0, 0.45 * e);
    if (this.gewehrLos) { const n = this.gewehr.netz, b = this.welt.boden(n.position.x, n.position.z, 0, n.position.y + 0.4) + 0.05; if (n.position.y > b || this.gewehrV.y > 0) { this.gewehrV.y -= 9.8 * dt; n.position.addScaledVector(this.gewehrV, dt); n.rotation.z += dt * 3.2 * Math.min(1, Math.max(0, n.position.y - b) * 4); if (n.position.y <= b) { n.position.y = b; this.gewehrV.set(0, 0, 0); n.rotation.set(0, n.rotation.y, Math.PI / 2 * 0.96); this.spiel.ton.spielen('einschlagMetall', { pos: n.position, laut: 0.35, tonhoehe: 0.6 }); } } }
    if (t > 4.3) { const s = Math.max(0, 1 - (t - 4.3) / 0.7); w.position.y -= (1 - s) * 0.45; if (this.gewehrLos) this.gewehr.netz.position.y -= dt * 0.25; if (s <= 0) { w.visible = false; this.weg = true; if (this.gewehrLos) this.gewehr.netz.removeFromParent(); } }
  }

  // je Bild: Licht, Trefferglühen, Umriss
  bild(dt) {
    const T = this.k.mat.userData.treffer; if (this.welt.proben) this.welt.proben.setzen(this.k.mat.userData.probe, this.pos.x, this.pos.y + 1.1, this.pos.z, dt > 0 ? Math.min(1, dt * 7) : 1);
    this.blitz = Math.max(0, this.blitz - dt * 9); T.uTreffer.value = this.blitz * this.blitz * 0.9;
    T.uLeucht.value = this.tot ? Math.max(0, (this.todZeit < 0.5 && Math.sin(this.todZeit * 70) > 0 ? 0.8 : 0)) : this.stille > 0 || this.blind > 0 ? 0.12 + 0.10 * Math.max(0, Math.sin(this.spiel.zeit * 3)) : 1;
    const u = this.k.umriss; u.visible = this.xray > 0; if (u.visible) { u.material.uniforms.uA.value = Math.min(1, this.xray * 2.5) * Math.min(1, this.xrayAlter * 5 + 0.2); u.material.uniforms.uZeit.value = this.spiel.zeit; }
  }

  entfernen() { this.wurzel.removeFromParent(); if (this.gewehr) { this.gewehr.netz.removeFromParent(); this.gewehr.weg(); } if (this.teile) this.teile.weg(); this.k.weg(); if (this.deckung) this.deckung.besetzt = null; }
}
