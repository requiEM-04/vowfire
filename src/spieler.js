// Spieler: Kapsel-Bewegung (eigene Kollision gegen Kartenblöcke), Augenhöhe, Schritte
import * as THREE from 'three';
import { ein, taste, tasteFrisch } from './eingabe.js?v=0.11.1';

export const SP = {
  radius: 0.35, hoehe: 1.8, hoeheGeduckt: 1.3,
  auge: 1.62, augeGeduckt: 1.15,
  laufen: 5.4, leise: 3.0, geduckt: 2.2, zielen: 0.75,
  beschl: 70, brems: 68, luftBeschl: 12,
  sprung: 4.6, schwerkraft: 11.0, stufe: 0.45,
};

export class Spieler {
  constructor(welt) {
    this.welt = welt;
    this.pos = new THREE.Vector3(); this.vorher = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.gier = 0; this.nick = 0;            // Blick (rad)
    this.amBoden = true; this.duck = 0;      // 0..1
    this.augeGlatt = SP.auge; this.stufenVersatz = 0;
    this.leben = this.maxLeben = 100; this.tot = false;
    this.schrittWeg = 0; this.zielt = false;
    this.zugAktiv = null;                    // Ankerbolzen-Zug
    this.ausserBoden = 0;
  }

  setzen(x, z, gier) {
    const y = this.welt.boden(x, z, SP.radius, this.welt.karte.decke - 1);
    this.pos.set(x, y, z); this.vorher.copy(this.pos); this.vel.set(0, 0, 0);
    this.gier = gier; this.nick = 0; this.leben = this.maxLeben; this.tot = false; this.duck = 0; this.zugAktiv = null; this.gesperrt = null;
  }

  get augeHoehe() { return SP.auge + (SP.augeGeduckt - SP.auge) * this.duck; }

  tick(dt, spiel) {
    this.vorher.copy(this.pos);
    if (this.tot) return;
    const st = ein.stick, stick = Math.hypot(st.x, st.y); // Handy: weit drücken läuft, leicht drücken schleicht
    const leise = taste('leise') || (stick > 0 && stick < 0.72), duckt = taste('ducken') || this.gesperrt === 'arbeit';
    // Ducken (aufstehen nur, wenn Platz ist)
    const ziel = duckt ? 1 : 0;
    if (ziel < this.duck) {
      const d = this.welt.decke(this.pos.x, this.pos.z, SP.radius * 0.9, this.pos.y);
      if (d - this.pos.y < SP.hoehe) { /* bleibt geduckt */ } else this.duck = Math.max(0, this.duck - dt * 8);
    } else if (ziel > this.duck) this.duck = Math.min(1, this.duck + dt * 9);

    // Wunschrichtung
    let fx = 0, fz = 0;
    if (taste('vor')) fz -= 1; if (taste('zurueck')) fz += 1;
    if (taste('links')) fx -= 1; if (taste('rechts')) fx += 1;
    fx += st.x; fz += st.y;
    if (this.gesperrt) fx = fz = 0;
    const l = Math.hypot(fx, fz); if (l > 0) { fx /= l; fz /= l; }
    const s = Math.sin(this.gier), c = Math.cos(this.gier);
    const wx = fx * c + fz * s, wz = -fx * s + fz * c;
    let tempo = SP.laufen;
    if (this.duck > 0.5) tempo = SP.geduckt; else if (leise) tempo = SP.leise;
    if (stick > 0 && stick < 0.72) tempo *= 0.45 + 0.55 * stick / 0.72;
    if (this.zielt) tempo *= SP.zielen;
    tempo *= spiel.waffe.w.tempo * (spiel.boni.tempo || 1);
    this.tempoArt = this.duck > 0.5 ? 'geduckt' : leise ? 'leise' : 'laufen';

    // kurz zu früh gedrückt oder schon über die Kante: der Sprung zählt trotzdem
    this.sprungWunsch = tasteFrisch('springen') ? 0.1 : Math.max(0, (this.sprungWunsch || 0) - dt); this.kante = this.amBoden ? 0.08 : Math.max(0, (this.kante || 0) - dt);
    if (this.kante > 0 && this.sprungWunsch > 0 && this.duck < 0.5 && !this.zugAktiv && !this.gesperrt) { this.vel.y = SP.sprung; this.amBoden = false; this.sprungWunsch = this.kante = 0; this.stoss = 0.5; spiel.ton.spielen('schritt', { pos: this.pos, laut: 0.6 }); }
    if (this.zugAktiv) {
      this.zugTick(dt, spiel);
    } else if (this.amBoden) {
      const zx = wx * tempo, zz = wz * tempo;
      const a = l > 0 ? SP.beschl : SP.brems;
      this.vel.x = naeher(this.vel.x, zx, a * dt);
      this.vel.z = naeher(this.vel.z, zz, a * dt);
    } else {
      // Luft: wenig Steuerung, Schwung bleibt
      const hv = Math.hypot(this.vel.x, this.vel.z);
      this.vel.x += wx * SP.luftBeschl * dt; this.vel.z += wz * SP.luftBeschl * dt;
      const nhv = Math.hypot(this.vel.x, this.vel.z), cap = Math.max(hv, tempo);
      if (nhv > cap) { this.vel.x *= cap / nhv; this.vel.z *= cap / nhv; }
    }
    if (!this.zugAktiv) this.vel.y -= SP.schwerkraft * dt;

    // Waagerecht bewegen + schieben
    const altX = this.pos.x, altZ = this.pos.z;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    const hoehe = SP.hoehe + (SP.hoeheGeduckt - SP.hoehe) * this.duck;
    const stufe = this.zugAktiv ? 1.15 : this.amBoden ? SP.stufe : 0.12;
    const p = { x: this.pos.x, z: this.pos.z };
    if (this.welt.schieben(p, SP.radius, this.pos.y, this.pos.y + hoehe, stufe)) {
      // Tempo nur an echten Wänden kürzen
      const kx = (p.x - this.pos.x), kz = (p.z - this.pos.z), kl = Math.hypot(kx, kz);
      if (kl > 1e-6) { const nx = kx / kl, nz = kz / kl; const vn = this.vel.x * nx + this.vel.z * nz; if (vn < 0) { this.vel.x -= vn * nx; this.vel.z -= vn * nz; } }
      this.pos.x = p.x; this.pos.z = p.z;
    }

    // Senkrecht
    const altY = this.pos.y;
    this.pos.y += this.vel.y * dt;
    const decke = this.welt.decke(this.pos.x, this.pos.z, SP.radius * 0.9, altY);
    if (this.pos.y + hoehe > decke && this.vel.y > 0) { this.pos.y = decke - hoehe; this.vel.y = 0; }
    const suche = this.amBoden ? altY + SP.stufe : Math.max(altY, this.pos.y) + 0.05;
    const g = this.welt.boden(this.pos.x, this.pos.z, SP.radius * 0.7, suche);
    const warAmBoden = this.amBoden;
    if (this.pos.y <= g) {
      if (!warAmBoden && this.vel.y < -2.5) { this.stoss = Math.min(2.2, -this.vel.y * 0.24); this.landung = Math.min(1, -this.vel.y / 9); spiel.ton.spielen(this.vel.y < -6 ? 'landen' : 'schritt', { pos: this.pos, laut: this.vel.y < -6 ? 1 : 0.5 }); }
      if (warAmBoden && g - altY > 0.05) this.stufenVersatz -= (g - altY); // weiches Stufensteigen
      this.pos.y = g; this.vel.y = 0; this.amBoden = true;
    } else if (warAmBoden && this.vel.y <= 0 && altY - g < 0.5 && !this.zugAktiv) {
      // an Treppen/Rampen hinab kleben
      this.stufenVersatz += (altY - g); this.pos.y = g; this.vel.y = 0;
    } else this.amBoden = false;
    if (this.pos.y < -20) { this.pos.y = 0; }

    // Schritte (nur Laufen hörbar für Bots)
    const hv = Math.hypot(this.pos.x - altX, this.pos.z - altZ) / dt;
    if (this.amBoden && hv > 0.6) {
      this.schrittWeg += hv * dt;
      const takt = this.tempoArt === 'laufen' ? 2.1 : 1.6;
      if (this.schrittWeg > takt) {
        this.schrittWeg = 0;
        const laut = this.tempoArt === 'laufen';
        spiel.ton.spielen('schritt', { laut: (laut ? 0.55 : 0.18) * (spiel.held.schluckt(this.pos) ? 0.3 : 1) });
        if (laut) spiel.geraeusch(this.pos, 15 * (spiel.boni.schritt || 1), 'schritt');
      }
    }
    this.tempo = hv;
  }

  zugTick(dt, spiel) {
    const z = this.zugAktiv;
    z.t += dt;
    const dir = new THREE.Vector3().subVectors(z.ziel, this.pos);
    const L = dir.length();
    if (L < 0.6 || z.t > z.dauer + 0.25) {
      // Schwung bleibt erhalten (gedeckelt)
      this.zugAktiv = null; this.amBoden = false;
      const v = this.vel.length(); if (v > 13) this.vel.multiplyScalar(13 / v);
      this.vel.y = Math.max(this.vel.y * 0.55, 2.5);
      spiel.held.zugEnde();
      return;
    }
    dir.divideScalar(L);
    const tempo = Math.min(z.tempo, L / dt);
    this.vel.copy(dir).multiplyScalar(tempo);
  }

  treffer(schaden, quelle, spiel) {
    if (this.tot || spiel.test.unverwundbar || spiel.ansturm.an && (spiel.ansturm.schutz > 0 || spiel.ansturm.phase !== 'lauf')) return;
    this.leben = Math.max(0, this.leben - schaden);
    spiel.statistik.erlitten += schaden;
    spiel.hud.richtungTreffer(quelle, this);
    spiel.kameraRuck(0.012 * Math.min(2, schaden / 30));
    spiel.ton.spielen('getroffen');
    if (this.leben <= 0 && !spiel.ansturm.retten()) { this.tot = true; spiel.spielerTot(); }
  }
}

function naeher(v, ziel, max) { const d = ziel - v; return Math.abs(d) <= max ? ziel : v + Math.sign(d) * max; }
