// Rebar, Kampfingenieurin: C Schnellbeton, Q Ankerbolzen, E Klopfprobe, X Abriss (Ulti)
import * as THREE from 'three';
import { tasteFrisch } from './eingabe.js?v=0.4.4';
import { klonen } from './modelle.js?v=0.4.4';
import { boxGeo } from './welt.js?v=0.4.4';

export const REBAR = {
  beton: { ladungen: 2, nachladen: 20, breite: 2.4, hoehe: 1.1, tiefe: 0.5, hp: 600, dauer: 25, wurf: 13 },
  anker: { weite: 18, abkling: 14, zug: 0.35 },
  klopf: { weite: 25, abkling: 30, dauer: 3, ausholen: 0.5 },
  abriss: { punkte: 7, zuender: 1.5, radius: 5, schaden: 80, taub: 3, weite: 3.5 },
};

export class Rebar {
  constructor(spiel) {
    this.spiel = spiel;
    this.betonLadungen = 2; this.betonUhr = 0;
    this.ankerUhr = 0; this.klopfUhr = 0; this.ulti = 0;
    this.wuerfe = []; this.bloecke = []; this.ladung = null; this.klopfen = null;
    this.werkzeug = null; this.werkzeugZeit = 0; this.werkzeugDauer = 0;
    // Werkzeuge in der Waffen-Ebene
    const vm = spiel.waffe.szene;
    this.werkzeuge = {};
    for (const n of ['kartusche', 'bolzengeraet', 'hammer', 'sprengladung']) {
      const g = new THREE.Group(); const m = klonen(n); g.add(m); g.visible = false; vm.add(g); this.werkzeuge[n] = g;
    }
    // Seil + Bolzen in der Welt
    this.seil = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 6).translate(0, 0.5, 0).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.8, roughness: 0.35 }));
    this.seil.visible = false; spiel.szene.add(this.seil);
    this.bolzen = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.012, 0.18, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xff6a1a, metalness: 0.4, roughness: 0.4 }));
    this.bolzen.visible = false; spiel.szene.add(this.bolzen);
    this.betonMat = new THREE.MeshStandardMaterial({ map: spiel.welt.raster, color: 0xd8d2c4, roughness: 0.95 });
  }

  neu() {
    for (const b of this.bloecke) this.blockWeg(b, true);
    for (const w of this.wuerfe) this.spiel.szene.remove(w.m);
    if (this.ladung) { this.spiel.szene.remove(this.ladung.m); this.ladung = null; }
    this.bloecke = []; this.wuerfe = [];
    this.betonLadungen = REBAR.beton.ladungen; this.betonUhr = 0; this.ankerUhr = 0; this.klopfUhr = 0;
    this.klopfen = null; this.werkzeug = null; this.seil.visible = this.bolzen.visible = false;
    for (const g of Object.values(this.werkzeuge)) g.visible = false;
  }

  aktiv() { return !!this.werkzeug && this.werkzeugZeit < this.werkzeugDauer; }

  werkzeugZeigen(n, dauer) {
    for (const [k, g] of Object.entries(this.werkzeuge)) g.visible = k === n;
    this.werkzeug = n; this.werkzeugZeit = 0; this.werkzeugDauer = dauer;
  }

  tick(dt) {
    const sp = this.spiel, test = sp.test;
    // Abklingen
    if (this.betonLadungen < REBAR.beton.ladungen) { this.betonUhr += dt * (test.keinAbkling ? 50 : 1); if (this.betonUhr >= REBAR.beton.nachladen) { this.betonUhr = 0; this.betonLadungen++; } }
    this.ankerUhr = Math.max(0, this.ankerUhr - dt * (test.keinAbkling ? 50 : 1));
    this.klopfUhr = Math.max(0, this.klopfUhr - dt * (test.keinAbkling ? 50 : 1));
    if (test.ultiVoll) this.ulti = REBAR.abriss.punkte;
    const frei = !sp.spieler.tot && !this.aktiv() && !sp.spieler.zugAktiv;

    if (frei && tasteFrisch('beton')) this.betonWerfen();
    if (frei && tasteFrisch('anker')) this.ankerSchiessen();
    if (frei && tasteFrisch('klopf')) this.klopfStart();
    if (frei && tasteFrisch('abriss')) this.abrissSetzen();

    if (this.werkzeug) { this.werkzeugZeit += dt; if (this.werkzeugZeit >= this.werkzeugDauer) { this.werkzeuge[this.werkzeug].visible = false; this.werkzeug = null; sp.waffe.ziehenStart(); sp.waffe.zeit = sp.waffe.w.ziehen * 0.55; } }

    this.wuerfeTick(dt); this.bloeckeTick(dt); this.klopfTick(dt); this.ladungTick(dt);
    if (this.seilZeit > 0) { this.seilZeit -= dt; if (this.seilZeit <= 0) { this.seil.visible = false; this.bolzen.visible = false; } }
  }

  // ---------- C: Schnellbeton ----------
  betonWerfen() {
    if (this.betonLadungen <= 0) { this.spiel.hud.meldung('Schnellbeton lädt nach'); return; }
    this.betonLadungen--;
    const sp = this.spiel, dir = sp.blickRichtung();
    this.werkzeugZeigen('kartusche', 0.45);
    const m = klonen('kartusche'); sp.szene.add(m);
    const p = sp.augePos().clone().addScaledVector(dir, 0.5).add(new THREE.Vector3(0, -0.15, 0));
    const v = dir.clone().multiplyScalar(REBAR.beton.wurf).add(new THREE.Vector3(0, 2.2, 0)).add(sp.spieler.vel.clone().multiplyScalar(0.5));
    this.wuerfe.push({ m, p, v, alt: p.clone(), t: 0, ri: dir.clone() });
    sp.ton.spielen('wurf', { laut: 0.7 });
  }

  wuerfeTick(dt) {
    const sp = this.spiel;
    for (let i = this.wuerfe.length - 1; i >= 0; i--) {
      const w = this.wuerfe[i]; w.t += dt;
      w.alt.copy(w.p); w.v.y -= 12 * dt; w.p.addScaledVector(w.v, dt);
      const d = new THREE.Vector3().subVectors(w.p, w.alt); const L = d.length();
      w.m.position.copy(w.p); w.m.rotation.x += dt * 9; w.m.rotation.z += dt * 4;
      if (L < 1e-6) continue; d.divideScalar(L);
      const h = sp.welt.strahl(w.alt, d, L + 0.05);
      if (h || w.t > 4) {
        if (h && h.normale[1] > 0.6) {
          const punkt = w.alt.clone().addScaledVector(d, h.t);
          this.blockSetzen(punkt, w.ri);
          sp.szene.remove(w.m); this.wuerfe.splice(i, 1);
        } else if (h) {
          // abprallen
          const n = new THREE.Vector3(...h.normale);
          w.p.copy(w.alt).addScaledVector(d, Math.max(0, h.t - 0.05));
          w.v.reflect(n).multiplyScalar(0.4);
          sp.ton.spielen('einschlagMetall', { pos: w.p, laut: 0.3 });
        } else { sp.szene.remove(w.m); this.wuerfe.splice(i, 1); }
      }
    }
  }

  blockSetzen(punkt, ri) {
    const sp = this.spiel, B = REBAR.beton;
    const quer = Math.abs(ri.x) > Math.abs(ri.z);         // Wurf entlang x -> Block lang in z
    const bx = quer ? B.tiefe : B.breite, bz = quer ? B.breite : B.tiefe;
    const c = {
      typ: 'box', min: [punkt.x - bx / 2, punkt.y, punkt.z - bz / 2], max: [punkt.x + bx / 2, punkt.y + 0.02, punkt.z + bz / 2],
      m: 'beton', zer: true, stoff: 'beton', hp: B.hp, beton: true,
    };
    sp.welt.colliderHinzu(c);
    const mesh = new THREE.Mesh(boxGeo([-bx / 2, 0, -bz / 2], [bx / 2, B.hoehe, bz / 2]), this.betonMat.clone());
    mesh.position.set(punkt.x, punkt.y, punkt.z); mesh.scale.set(0.3, 0.02, 0.3); mesh.castShadow = mesh.receiveShadow = true;
    sp.szene.add(mesh); c.mesh = mesh;
    this.bloecke.push({ c, mesh, t: 0, stufe: 0, endY: punkt.y + B.hoehe, bx, bz });
    sp.ton.spielen('schaum', { pos: punkt, laut: 0.9 });
  }

  bloeckeTick(dt) {
    const sp = this.spiel, B = REBAR.beton;
    for (let i = this.bloecke.length - 1; i >= 0; i--) {
      const b = this.bloecke[i]; b.t += dt;
      // Aufschäumen 0.6 s (leichtes Überschwingen), dann aushärten
      const k = Math.min(1, b.t / 0.6);
      const auf = k < 1 ? 1 - Math.pow(1 - k, 3) + Math.sin(k * Math.PI) * 0.08 : 1;
      const breit = k < 1 ? 0.3 + 0.7 * Math.min(1, k * 1.6) + Math.sin(k * Math.PI * 3) * 0.04 * (1 - k) : 1;
      b.mesh.scale.set(breit, Math.max(0.02, auf), breit);
      b.c.max[1] = b.c.min[1] + B.hoehe * Math.min(1, auf);
      if (b.t < 0.7) sp.schattenNeu(1);
      if (b.t < 1.4 && Math.random() < dt * 40) {
        const p = new THREE.Vector3(b.c.min[0] + Math.random() * b.bx, b.c.max[1], b.c.min[2] + Math.random() * b.bz);
        sp.effekte.teilchen({ p, v: new THREE.Vector3((Math.random() - 0.5) * 0.4, 0.9 + Math.random() * 0.6, (Math.random() - 0.5) * 0.4), leben: 1.1, g: -0.3, groesse: 0.25, wachs: 0.7, farbe: [0.92, 0.93, 0.95], alpha: 0.32, zieh: 1.2 });
      }
      // Farbe: frisch dunkler/feucht -> ausgehärtet hell
      const hart = Math.min(1, b.t / 1.5);
      const sch = b.c.hp / B.hp;
      b.mesh.material.color.setRGB(0.55 + 0.3 * hart * (0.6 + 0.4 * sch), 0.53 + 0.29 * hart * (0.6 + 0.4 * sch), 0.5 + 0.26 * hart * (0.6 + 0.4 * sch));
      const stufe = sch < 0.34 ? 2 : sch < 0.67 ? 1 : 0;
      if (stufe > b.stufe) { b.stufe = stufe; this.abbroeckeln(b, 8); }
      if (b.c.hp <= 0 || b.t > B.dauer) { this.blockWeg(b); this.bloecke.splice(i, 1); }
    }
  }

  abbroeckeln(b, n) {
    const sp = this.spiel;
    for (let j = 0; j < n; j++) {
      const p = new THREE.Vector3(b.c.min[0] + Math.random() * b.bx, b.c.min[1] + Math.random() * (b.c.max[1] - b.c.min[1]), b.c.min[2] + Math.random() * b.bz);
      sp.effekte.brockenWurf(p, new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3), 0.05 + Math.random() * 0.07, 0xcfc9bb);
    }
    sp.ton.spielen('bruch', { pos: b.mesh.position, laut: 0.5 });
  }

  blockWeg(b, still) {
    const sp = this.spiel;
    if (!still) {
      this.abbroeckeln(b, 22);
      for (let j = 0; j < 10; j++) sp.effekte.teilchen({ p: new THREE.Vector3(b.c.min[0] + Math.random() * b.bx, b.c.min[1] + Math.random(), b.c.min[2] + Math.random() * b.bz), v: new THREE.Vector3((Math.random() - 0.5), Math.random() * 0.6, (Math.random() - 0.5)), leben: 1.4, groesse: 0.5, wachs: 0.8, farbe: [0.75, 0.73, 0.68], alpha: 0.35, zieh: 1.5 });
    }
    sp.welt.colliderEntfernen(b.c); sp.effekte.loecherWeg(b.c);
    sp.szene.remove(b.mesh);
  }

  // ---------- Q: Ankerbolzen ----------
  ankerSchiessen() {
    const sp = this.spiel, A = REBAR.anker;
    if (this.ankerUhr > 0) { this.spiel.hud.meldung('Ankerbolzen lädt nach'); return; }
    const o = sp.augePos().clone(), d = sp.blickRichtung();
    const h = sp.welt.strahl(o, d, A.weite);
    if (!h) { sp.ton.spielen('leer'); sp.hud.meldung('Zu weit – kein Halt in 18 m'); return; }
    const punkt = o.clone().addScaledVector(d, h.t), n = new THREE.Vector3(...h.normale);
    const ziel = punkt.clone().addScaledVector(n, 0.55);
    if (n.y > 0.6) ziel.y = punkt.y; else if (n.y < -0.6) ziel.y = punkt.y - 1.9; else ziel.y = Math.max(punkt.y - 1.3, sp.welt.boden(ziel.x, ziel.z, 0.2, punkt.y) );
    this.ankerUhr = A.abkling;
    const dist = ziel.distanceTo(sp.spieler.pos);
    sp.spieler.zugAktiv = { ziel, tempo: Math.max(14, dist / A.zug), dauer: A.zug, t: 0 };
    sp.spieler.amBoden = false;
    this.werkzeugZeigen('bolzengeraet', 0.55);
    this.anker = punkt; this.seilZeit = 0.7;
    this.bolzen.position.copy(punkt); this.bolzen.lookAt(punkt.clone().add(n)); this.bolzen.visible = true;
    sp.ton.spielen('bolzen', { laut: 0.85 });
    sp.ton.spielen('einrasten', { pos: punkt, laut: 0.7 });
    sp.effekte.einschlag(punkt, h.normale, h.c.stoff, h.c);
  }

  zugEnde() { this.seilZeit = Math.min(this.seilZeit, 0.12); }

  seilBild() {
    if (!(this.seilZeit > 0) || !this.anker) return;
    const sp = this.spiel; const von = sp.augePos().clone().add(new THREE.Vector3(0, -0.3, 0)).addScaledVector(sp.blickRichtung(), 0.3);
    const L = von.distanceTo(this.anker);
    this.seil.position.copy(von); this.seil.lookAt(this.anker); this.seil.scale.set(1, 1, L); this.seil.visible = true;
  }

  // ---------- E: Klopfprobe ----------
  klopfStart() {
    if (this.klopfUhr > 0) { this.spiel.hud.meldung('Klopfprobe lädt nach'); return; }
    this.klopfUhr = REBAR.klopf.abkling;
    this.werkzeugZeigen('hammer', 0.85);
    this.klopfen = { t: 0, geschlagen: false };
  }

  klopfTick(dt) {
    const k = this.klopfen; if (!k) return;
    k.t += dt;
    if (!k.geschlagen && k.t >= REBAR.klopf.ausholen) {
      k.geschlagen = true;
      const sp = this.spiel, pos = sp.spieler.pos.clone();
      sp.ton.spielen('hammer', { laut: 1 }); sp.ton.spielen('welle', { laut: 0.7 });
      sp.effekte.ringStart(pos, REBAR.klopf.weite);
      sp.kameraRuck(0.02);
      for (let i = 0; i < 14; i++) sp.effekte.teilchen({ p: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.05, (Math.random() - 0.5) * 1.2)), v: new THREE.Vector3((Math.random() - 0.5) * 2, 0.3, (Math.random() - 0.5) * 2), leben: 0.9, groesse: 0.3, wachs: 0.7, farbe: [0.7, 0.69, 0.66], alpha: 0.35, zieh: 2 });
      let n = 0;
      for (const b of sp.bots) {
        if (b.tot || b.puppe) continue;
        if (b.pos.distanceTo(pos) > REBAR.klopf.weite) continue;
        if (Math.abs(b.pos.y - pos.y) > 0.6) continue; // nur dieselbe Ebene
        b.xray = REBAR.klopf.dauer; n++;
        b.hoeren(pos, 999, 'hammer'); // Gegenspiel: sie hören den Schlag
      }
      sp.hud.xrayHinweis(n);
      this.klopfen = null;
    }
  }

  // ---------- X: Abriss ----------
  abrissSetzen() {
    const sp = this.spiel, A = REBAR.abriss;
    if (this.ulti < A.punkte) { sp.hud.meldung(`Abriss braucht ${A.punkte} Punkte (${this.ulti}/${A.punkte})`); return; }
    if (this.ladung) return;
    const o = sp.augePos().clone(), d = sp.blickRichtung();
    const h = sp.welt.strahl(o, d, A.weite);
    if (!h || !(h.c.bruch || h.c.zer)) { sp.hud.meldung('Abriss nur an Bruchwand (Rissmuster) oder Deckung'); return; }
    this.ulti = 0;
    const punkt = o.clone().addScaledVector(d, h.t), n = new THREE.Vector3(...h.normale);
    const m = klonen('sprengladung'); m.position.copy(punkt).addScaledVector(n, 0.035);
    m.lookAt(punkt.clone().sub(n));
    sp.szene.add(m);
    this.ladung = { m, c: h.c, punkt, n, t: 0, piep: 0 };
    this.werkzeugZeigen('sprengladung', 0.5);
    sp.ton.spielen('einrasten', { pos: punkt, laut: 0.8 });
  }

  ladungTick(dt) {
    const l = this.ladung; if (!l) return;
    const sp = this.spiel, A = REBAR.abriss;
    l.t += dt; l.piep -= dt;
    if (l.piep <= 0 && l.t < A.zuender) {
      sp.ton.spielen('piep', { pos: l.punkt, laut: 0.8, streu: 0, tonhoehe: 1 + l.t * 0.25 });
      sp.effekte.licht(l.punkt.clone().addScaledVector(l.n, 0.3), 0xff2a1a, 3, 4, 0.12);
      l.piep = Math.max(0.09, 0.35 * (1 - l.t / A.zuender));
    }
    if (l.t >= A.zuender) { this.explosion(l); this.ladung = null; }
  }

  explosion(l) {
    const sp = this.spiel, A = REBAR.abriss, c = l.c;
    sp.szene.remove(l.m);
    // Wand / Deckung entfernen
    const mn = c.min.slice(), mx = c.max.slice();
    sp.welt.colliderEntfernen(c); sp.effekte.loecherWeg(c);
    const b = this.bloecke.find((x) => x.c === c); if (b) { sp.szene.remove(b.mesh); this.bloecke.splice(this.bloecke.indexOf(b), 1); }
    const farbe = c.bruch ? 0x9a9690 : 0xb4b6b8;
    for (let i = 0; i < 70; i++) {
      const p = new THREE.Vector3(mn[0] + Math.random() * (mx[0] - mn[0]), mn[1] + Math.random() * (mx[1] - mn[1]), mn[2] + Math.random() * (mx[2] - mn[2]));
      const v = new THREE.Vector3().subVectors(p, l.punkt).normalize().multiplyScalar(4 + Math.random() * 6).addScaledVector(l.n, -3 - Math.random() * 4).add(new THREE.Vector3(0, 2 + Math.random() * 3, 0));
      sp.effekte.brockenWurf(p, v, 0.06 + Math.random() * 0.16, farbe);
    }
    for (let i = 0; i < 46; i++) {
      const p = l.punkt.clone().add(new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2.6 - 0.8, (Math.random() - 0.5) * 3));
      sp.effekte.teilchen({ p, v: new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 1.5, (Math.random() - 0.5) * 4), leben: 2.2 + Math.random(), g: -0.15, groesse: 0.8 + Math.random() * 0.6, wachs: 0.9, farbe: [0.62, 0.6, 0.56], alpha: 0.5, zieh: 1.6 });
    }
    for (let i = 0; i < 30; i++) sp.effekte.funke(l.punkt, new THREE.Vector3((Math.random() - 0.5) * 16, Math.random() * 10, (Math.random() - 0.5) * 16), 0.4 + Math.random() * 0.4);
    sp.effekte.licht(l.punkt.clone().addScaledVector(l.n, 0.6), 0xffa040, 40, 18, 0.35);
    sp.ton.spielen('explosion', { pos: l.punkt, laut: 1.0, ref: 6, hall: 0.8 });
    const dSp = sp.spieler.pos.distanceTo(l.punkt);
    sp.kameraRuck(Math.max(0, 0.05 * (1 - dSp / 25)));
    sp.geraeusch(l.punkt, 45, 'explosion');
    // Gegner bis 5 m: Schaden + taub
    for (const bot of sp.bots) {
      if (bot.tot) continue;
      const d = bot.pos.distanceTo(l.punkt);
      if (d <= A.radius) {
        bot.taub = A.taub;
        const tot = bot.treffer(A.schaden, 'rumpf', new THREE.Vector3().subVectors(bot.pos, l.punkt).normalize().negate(), bot.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), true);
        sp.trefferMelden('rumpf', tot, A.schaden, bot.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), bot);
      }
    }
    // neue Wege
    sp.welt.netzVerbinden();
  }

  // Für das HUD
  status() {
    const B = REBAR;
    return {
      beton: { ladungen: this.betonLadungen, max: B.beton.ladungen, rest: this.betonLadungen < B.beton.ladungen ? B.beton.nachladen - this.betonUhr : 0, anteil: this.betonLadungen < B.beton.ladungen ? this.betonUhr / B.beton.nachladen : 1 },
      anker: { rest: this.ankerUhr, anteil: 1 - this.ankerUhr / B.anker.abkling },
      klopf: { rest: this.klopfUhr, anteil: 1 - this.klopfUhr / B.klopf.abkling },
      abriss: { punkte: this.ulti, max: B.abriss.punkte },
    };
  }

  // Werkzeug in der Waffen-Ebene bewegen
  bild(dt) {
    this.seilBild();
    if (!this.werkzeug) return;
    const g = this.werkzeuge[this.werkzeug], k = Math.min(1, this.werkzeugZeit / this.werkzeugDauer);
    const ein = Math.min(1, k * 5), aus = k > 0.8 ? (k - 0.8) / 0.2 : 0;
    g.position.set(-0.12 + 0.02 * ein, -0.32 + 0.16 * ein - aus * 0.2, -0.42);
    g.rotation.set(0, 0, 0);
    if (this.werkzeug === 'kartusche') { g.rotation.set(-0.3 - k * 1.2, 0.2, 0); g.position.y += k * 0.08; g.position.z -= k * 0.15; }
    if (this.werkzeug === 'bolzengeraet') { g.position.x = -0.06; g.rotation.set(0.05 + (k < 0.3 ? Math.sin(k / 0.3 * Math.PI) * 0.3 : 0), 0, 0); }
    if (this.werkzeug === 'hammer') {
      const s = Math.min(1, this.werkzeugZeit / REBAR.klopf.ausholen);
      g.position.set(0.02, -0.2, -0.55); g.rotation.set(-1.2 + (s < 0.6 ? -0.6 * (s / 0.6) : -0.6 + 2.2 * ((s - 0.6) / 0.4)), 0.3, 0.2);
      g.position.y -= aus * 0.3;
    }
    if (this.werkzeug === 'sprengladung') { g.position.set(0.0, -0.22 + (1 - ein) * -0.1, -0.4); g.rotation.set(0.2, 0, 0); }
  }
}
