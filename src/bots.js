// Bots: Wache, Bemerken (Sicht/Gehör), Gefecht aus Deckung, Suchen. Kein Schummeln: nur Gesehenes/Gehörtes.
import * as THREE from 'three';
import { klonen, teil, eigeneMaterialien } from './modelle.js?v=0.4.4';

const DEG = Math.PI / 180;
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3();

export const SCHWIERIGKEIT = {
  leicht: { reak: [0.5, 0.7], streu: 4.0, schaden: 8, wechsel: 4, bewegtSchiessen: true, salve: [3, 4], pause: [1.5, 2.6], tempo: 3.6, kegel: 50 },
  mittel: { reak: [0.35, 0.48], streu: 3.4, schaden: 10, wechsel: 3, bewegtSchiessen: true, salve: [3, 6], pause: [1.0, 2.0], tempo: 4.2, kegel: 55 },
  schwer: { reak: [0.25, 0.32], streu: 2.2, schaden: 13, wechsel: 2, bewegtSchiessen: true, salve: [4, 7], pause: [0.7, 1.4], tempo: 4.6, kegel: 60 },
};

function zufall(a, b) { return a + Math.random() * (b - a); }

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
    this.start = opt.pos;
    this.wurzel = new THREE.Group(); spiel.szene.add(this.wurzel);
    this.modell = klonen('bot'); eigeneMaterialien(this.modell); this.wurzel.add(this.modell);
    this.modell.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    this.schatten = new THREE.Mesh(BODEN_GEO, BODEN_MAT); this.schatten.rotation.x = -Math.PI / 2; this.schatten.position.y = 0.02; this.schatten.renderOrder = 1; this.wurzel.add(this.schatten);
    this.p = {}; for (const n of ['becken', 'rumpf', 'kopf', 'bein_L', 'bein_R', 'knie_L', 'knie_R', 'arm_L', 'arm_R']) this.p[n] = teil(this.modell, n);
    this.ruheRumpf = this.p.rumpf.position.clone(); this.ruheBecken = this.p.becken.position.clone();
    if (this.puppe) this.modell.traverse((o) => { if (o.isMesh && o.material.name === 'Bot_Rot') o.material.color.setHex(0x9a5a3a); });
    // Waffe in der Hand
    this.waffe = klonen('hauer'); const halter = teil(this.modell, 'waffe_halter');
    if (!this.puppe) { halter.add(this.waffe); this.muendung = teil(this.waffe, 'muendung'); }
    // Umriss für Klopfprobe (durch Wände sichtbar)
    this.xrayMat = new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
    this.xrayTeile = [];
    const meshes = []; this.modell.traverse((o) => { if (o.isMesh) meshes.push(o); });
    meshes.forEach((o) => { { const x = new THREE.Mesh(o.geometry, this.xrayMat); x.renderOrder = 20; x.visible = false; x.frustumCulled = false; o.add(x); this.xrayTeile.push(x); } });
    this.trefferZeigen = [];
    this.zuruecksetzen();
  }

  zuruecksetzen() {
    const [x, z] = this.start;
    this.pos = new THREE.Vector3(x, this.welt.boden(x, z, 0.2, this.welt.karte.decke - 1), z);
    this.gier = Math.random() * Math.PI * 2; this.zielGier = this.gier; this.nick = 0;
    this.leben = 100; this.tot = false; this.todZeit = 0; this.weg = false;
    this.zustand = this.puppe ? 'puppe' : 'wache';
    this.wissen = { letzte: null, zeit: -99, gesehen: -99 };
    this.sichtZeit = 0; this.erkannt = false; this.sieht = false;
    this.pfad = null; this.pfadI = 0; this.ziel = null;
    this.deckung = null; this.phase = 'hin'; this.phaseZeit = 0; this.zyklen = 0;
    this.mag = 25; this.cooldown = 0; this.salveRest = 0; this.zielZeit = 0;
    this.duck = 0; this.duckZiel = 0; this.taub = 0; this.xray = 0;
    this.lauf = 0; this.zuck = 0; this.zuckRi = 1; this.schrittWeg = 0;
    this.wahrTakt = Math.random() * 0.1; this.festsitz = 0; this.altPos = this.pos.clone();
    this.wartet = zufall(0.5, 2);
    this.wurzel.visible = true; this.wurzel.rotation.set(0, 0, 0); this.wurzel.scale.set(1, 1, 1); if (this.schatten) this.schatten.visible = true;
    this.tempo = 0;
    this.aktualisieren(0);
  }

  get d() { return SCHWIERIGKEIT[this.spiel.einst.schwierigkeit] || SCHWIERIGKEIT.mittel; }
  get auge() { return V3.set(this.pos.x, this.pos.y + 1.68 - this.duck * 0.5, this.pos.z); }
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
    const c = V3.set(this.pos.x, this.pos.y + 0.9, this.pos.z);
    if (strahlKugel(o, d, c, 1.3) < 0 && o.distanceTo(c) > 1.3) return null;
    const z = this.zonen(); let best = maxT, zone = null;
    const tk = strahlKugel(o, d, z.kopf, 0.17); if (tk >= 0 && tk < best) { best = tk; zone = 'kopf'; }
    const tr = strahlKapsel(o, d, z.r0, z.r1, 0.27); if (tr >= 0 && tr < best) { best = tr; zone = 'rumpf'; }
    for (const [a, b, r] of [[z.bl0, z.bl1, 0.12], [z.br0, z.br1, 0.12], [z.kl0, z.kl1, 0.1], [z.kr0, z.kr1, 0.1]]) { const t = strahlKapsel(o, d, a, b, r); if (t >= 0 && t < best) { best = t; zone = 'beine'; } }
    return zone ? { t: best, zone, ziel: this } : null;
  }

  treffer(schaden, zone, richtung, punkt, vonSpieler) {
    if (this.tot) return false;
    this.leben -= schaden; this.zuck = 1; this.zuckRi = Math.random() < 0.5 ? -1 : 1;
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
  }

  // Wahrnehmung -------------
  hoeren(pos, radius, art) {
    if (this.tot || this.puppe || this.taub > 0) return;
    const d = pos.distanceTo(this.pos); if (d > radius) return;
    const fehler = 0.5 + d / radius * 3;
    if (this.zustand === 'alarm' && this.wissen.letzte && this.wissen.letzte.distanceTo(pos) > 3) this.pfad = null;
    this.wissen.letzte = pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * fehler, 0, (Math.random() - 0.5) * fehler));
    this.wissen.zeit = this.spiel.zeit;
    if (this.zustand === 'wache' || this.zustand === 'suchen') {
      if (art === 'schuss' || art === 'hammer' || art === 'explosion') this.gefechtStart();
      else { this.zustand = 'alarm'; this.pfad = null; this.phaseZeit = 0; this.spiel.ton.spielen('einrasten', { pos: this.pos, laut: 0.25, tonhoehe: 0.8, hall: 0.1 }); }
    }
  }

  sehen(dt) {
    const sp = this.spiel.spieler; if (sp.tot) { this.sieht = false; return; }
    const auge = this.auge.clone();
    const kopf = this.spiel.augePos();
    const brust = V2.set(sp.pos.x, sp.pos.y + 1.0 - sp.duck * 0.3, sp.pos.z).clone();
    const zu = new THREE.Vector3().subVectors(kopf, auge); const dist = zu.length();
    let sichtbar = false;
    if (dist < 65) {
      zu.normalize();
      const v = this.vorne(); const cos = v.x * zu.x + v.z * zu.z;
      const kegel = (this.zustand === 'gefecht' ? 85 : this.d.kegel) * DEG;
      const flachCos = Math.cos(kegel) * Math.hypot(zu.x, zu.z);
      if (cos >= flachCos || dist < 2.2) {
        sichtbar = this.welt.sicht(auge, kopf) || this.welt.sicht(auge, brust);
      }
    }
    this.sieht = sichtbar;
    if (sichtbar) {
      // Reaktionszeit: erst nach einer Weile "erkannt"
      const bedarf = this.reakBedarf ?? (this.reakBedarf = zufall(...this.d.reak) * (dist > 30 ? 1.6 : 1) * (sp.duck > 0.5 ? 1.25 : 1));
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

  gefechtStart() {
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
    const s = Math.min(L, tempo * dt);
    this.pos.x += dx / L * s; this.pos.z += dz / L * s;
    this.tempo = tempo;
    this.blickGier = Math.atan2(-dx, -dz);
    return false;
  }

  // ---------- Takt ----------
  tick(dt) {
    const spiel = this.spiel;
    this.zuck = Math.max(0, this.zuck - dt * 6);
    if (this.xray > 0) this.xray -= dt;
    if (this.taub > 0) this.taub -= dt;
    if (this.tot) { this.todZeit += dt; this.aktualisieren(dt); return; }
    if (this.puppe) { this.puppeTick(dt); this.aktualisieren(dt); return; }
    if (spiel.test.botsAus) { this.tempo = 0; this.aktualisieren(dt); return; }

    this.wahrTakt -= dt;
    if (this.wahrTakt <= 0) { this.sehen(0.1); this.wahrTakt = 0.1; }
    this.cooldown -= dt; this.phaseZeit += dt;
    this.blickGier = null;
    const nurStehen = spiel.test.nurStehen;
    const sp = spiel.spieler;

    if (this.zustand === 'wache') {
      this.duckZiel = 0;
      if (!nurStehen && this.route.length) {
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
    if (this.zustand === 'gefecht' && (this.sieht && this.erkannt)) this.blickAuf(sp.pos);
    else if (this.blickGier != null) this.zielGier = this.blickGier;
    let dg = ((this.zielGier - this.gier + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    const dreh = (this.zustand === 'gefecht' ? 7 : 3.5) * dt;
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
      if (siehtSpieler) this.feuern(dt, false);
      if (this.phaseZeit > this.spaehDauer || this.salveRest <= 0 || this.mag <= 0) { this.phase = 'verstecken'; this.phaseZeit = 0; this.versteckDauer = zufall(...d.pause); }
    }
  }

  feuern(dt, bewegt) {
    const spiel = this.spiel, d = this.d;
    if (spiel.test.botsSchiessenNicht || this.mag <= 0) return;
    this.zielZeit += dt;
    if (this.zielZeit < d.reak[0] * 0.6) return; // kurz anvisieren
    if (this.cooldown > 0) return;
    this.cooldown = 60 / 520;
    this.mag--; this.salveRest--;
    if (this.salveRest <= 0) { this.cooldown = zufall(0.35, 0.7); this.salveRest = Math.floor(zufall(d.salve[0], d.salve[1] + 1)); }
    // Ziel: Brust, manchmal Kopf
    const sp = spiel.spieler;
    const ziel = Math.random() < 0.18 ? spiel.augePos().clone() : new THREE.Vector3(sp.pos.x, sp.pos.y + 1.15 - sp.duck * 0.35, sp.pos.z);
    const mund = this.muendungWelt();
    const dir = new THREE.Vector3().subVectors(ziel, mund).normalize();
    let s = d.streu + (bewegt ? 2.5 : 0) + (sp.tempo > 3 ? 0.8 : 0); s *= DEG;
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * s;
    const rechts = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    const hoch = new THREE.Vector3().crossVectors(rechts, dir);
    dir.addScaledVector(rechts, Math.cos(a) * r).addScaledVector(hoch, Math.sin(a) * r).normalize();
    spiel.botSchuss(this, mund, dir, d.schaden);
    this.zuck = Math.max(this.zuck, 0.25);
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

  // Bild/Pose aus Zustand
  aktualisieren(dt) {
    const w = this.wurzel;
    w.position.copy(this.pos); w.rotation.y = this.gier;
    if (this.tot) {
      const k = Math.min(1, this.todZeit / 0.55);
      const e = k * k * (3 - 2 * k);
      this.schatten.visible = false;
      w.rotation.x = -e * Math.PI / 2 * Math.cos(this.todRi || 0) * 0.95;
      w.rotation.z = e * Math.PI / 2 * Math.sin(this.todRi || 0) * 0.95;
      if (this.todZeit > 4.3) { const s = Math.max(0, 1 - (this.todZeit - 4.3) / 0.7); w.position.y -= (1 - s) * 0.4; if (s <= 0) { w.visible = false; this.weg = true; } }
      return;
    }
    // Laufen: Beine pendeln
    const v = Math.min(1, this.tempo / 4.5);
    this.lauf += dt * (4 + this.tempo * 2.2);
    const sw = Math.sin(this.lauf) * 0.6 * v;
    const du = this.duck;
    const kL = Math.max(0, -Math.sin(this.lauf)) * 0.9 * v, kR = Math.max(0, Math.sin(this.lauf)) * 0.9 * v;
    this.p.bein_L.rotation.x = sw * (1 - du) + du * 1.2; this.p.knie_L.rotation.x = -kL * (1 - du) - du * 2.02;
    this.p.bein_R.rotation.x = -sw * (1 - du) - du * 0.1; this.p.knie_R.rotation.x = -kR * (1 - du) - du * 1.47;
    this.p.arm_L.rotation.x = Math.sin(this.lauf) * 0.05 * v; this.p.arm_R.rotation.x = -Math.sin(this.lauf) * 0.05 * v;
    this.p.becken.position.y = this.ruheBecken.y - du * 0.42;
    this.p.rumpf.position.y = this.ruheRumpf.y - du * 0.42 + Math.abs(Math.cos(this.lauf)) * 0.03 * v;
    // Oberkörper zielt
    let nick = 0;
    if (this.zustand === 'gefecht' && this.sieht) {
      const a = this.spiel.augePos(); const dy = a.y - (this.pos.y + 1.3 - du * 0.42); const dh = Math.hypot(a.x - this.pos.x, a.z - this.pos.z);
      nick = Math.atan2(dy, dh);
    }
    this.nick += (nick - this.nick) * Math.min(1, dt * 8);
    this.p.rumpf.rotation.x = this.nick * 0.9 + du * 0.15 - this.zuck * 0.25;
    this.p.rumpf.rotation.z = this.zuck * 0.18 * this.zuckRi;
    // Umriss
    const xr = this.xray > 0;
    for (const x of this.xrayTeile) x.visible = xr;
    if (xr) this.xrayMat.opacity = 0.35 + 0.25 * Math.sin(performance.now() / 90);
  }

  entfernen() { this.wurzel.parent && this.wurzel.parent.remove(this.wurzel); if (this.deckung) this.deckung.besetzt = null; }
}
