// Vowfire – Hauptprogramm: Renderer, Schleife (fester Takt 1/120 s), Spielablauf
import * as THREE from 'three';
import { E, laden as einstLaden, speichern, GRAD_PRO_ZAEHLUNG, wackelFaktor } from './einstellungen.js?v=0.4.2';
import { ein, eingabeStarten, fangen, loslassen, bildEnde, frischLeeren } from './eingabe.js?v=0.4.2';
import { Welt } from './welt.js?v=0.4.2';
import { ROHBAU, STAND } from './karte.js?v=0.4.2';
import { Spieler, SP } from './spieler.js?v=0.4.2';
import { Waffe } from './waffe.js?v=0.4.2';
import { Effekte } from './effekte.js?v=0.4.2';
import { Ton } from './ton.js?v=0.4.2';
import { Bot } from './bots.js?v=0.4.2';
import { Rebar } from './rebar.js?v=0.4.2';
import { Hud } from './hud.js?v=0.4.2';
import { modelleLaden, klonen } from './modelle.js?v=0.4.2';
import { Menue } from './menue.js?v=0.4.2';
import * as konto from './konto.js?v=0.4.2';
import { Leistung } from './leistung.js?v=0.4.2';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const VERSION = 'v0.4.2';
const TAKT = 1 / 120;
const DEG = Math.PI / 180;
const $ = (id) => document.getElementById(id);
const PARAM = new URLSearchParams(location.search);

class Spiel {
  constructor() {
    this.version = VERSION; this.einst = E; this.zeit = 0; this.modus = 'menue'; this.pausiert = false; this.ende = false;
    this.test = { botsAus: false, nurStehen: false, botsSchiessenNicht: false, unendlich: false, unverwundbar: false, zeitlupe: false, keinAbkling: false, ultiVoll: false, zonen: false };
    this.statistik = { schuesse: 0, treffer: 0, kopf: 0, kills: 0, erlitten: 0 };
    this.bots = []; this.ruck = 0; this.rundenZeit = 0; this.todUhr = 0;
  }

  async starten() {
    einstLaden();
    const canvas = $('leinwand');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.renderer.autoClear = false;
    this.szene = new THREE.Scene(); this.szene.background = new THREE.Color(0x2a2c30);
    this.kamera = new THREE.PerspectiveCamera(70, 1, 0.03, 200); this.kamera.rotation.order = 'YXZ';
    this.szene.add(this.kamera);
    // Licht: gleichmäßig hell von oben, ein Schattenlicht
    this.szene.add(new THREE.HemisphereLight(0xeef2f7, 0x8a8680, 1.1));
    this.szene.add(new THREE.AmbientLight(0xffffff, 0.25));
    const fuell = new THREE.DirectionalLight(0xdfe6ee, 0.35); fuell.position.set(0.3, -1, -0.5); this.szene.add(fuell);
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.umgebung = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.szene.environment = this.umgebung; this.szene.environmentIntensity = 0.45;
    this.sonne = new THREE.DirectionalLight(0xfff6ea, 1.7); this.sonne.castShadow = true;
    this.sonne.shadow.bias = -0.0004; this.sonne.shadow.normalBias = 0.03;
    this.szene.add(this.sonne); this.szene.add(this.sonne.target);
    $('laden-text').textContent = 'Modelle laden …';
    await modelleLaden();
    this.welt = new Welt(this.szene);
    this.welt.aufAenderung = () => this.schattenNeu();
    this.effekte = new Effekte(this.szene, this.welt, this.kamera);
    this.ton = new Ton();
    this.effekte.aufHuelse = (p, n) => this.ton.spielen('huelse', { pos: p, laut: 0.5 / n, hall: 0.1, ref: 1.5 });
    this.spieler = new Spieler(this.welt);
    this.waffe = new Waffe(this);
    this.waffe.szene.environment = this.umgebung; this.waffe.szene.environmentIntensity = 0.9;
    this.rebar = new Rebar(this);
    this.hud = new Hud(this);
    this.menue = new Menue(this);
    this.leistung = new Leistung(this);
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.leistung.aktiv) this.leistung.abbrechen(); });
    eingabeStarten(canvas);
    ein.aufFang = (an) => this.fangGeaendert(an);
    addEventListener('resize', () => this.groesse()); this.groesse();
    this.grafikAnwenden();
    this.zonenHelfer = [];
    // Shader vorwärmen (einmal alles zeichnen)
    this.welt.bauen(ROHBAU); this.lichtFuer(ROHBAU);
    $('laden-text').textContent = 'Grafik vorbereiten …';
    await new Promise((r) => requestAnimationFrame(r));
    this.vorwaermen();
    $('version').textContent = 'VOWFIRE ' + VERSION + ' · GRAUBOX';
    $('laden').classList.add('aus');
    window.__vw = this; this.ein = ein; this.festDt = 0; this.schritte = 0;
    if (PARAM.has('leistungstest')) { $('menue').classList.add('aus'); this.leistung.start(); }
    else if (PARAM.has('ohnefang')) { ein.gefangen = true; this.modusStart(PARAM.get('modus') === 'stand' ? 'stand' : 'raeumen', true); }
    this.letzte = performance.now(); this.rest = 0;
    requestAnimationFrame((t) => this.schleife(t));
  }

  // Alles, was im Spiel erst später auftaucht (Effekte, Werkzeuge, Bots, Beton, Ladung), einmal wirklich zeichnen,
  // solange der Ladebildschirm davor liegt. Manche Grafiktreiber (Windows/D3D11) übersetzen Shader erst beim ersten
  // Zeichnen; ohne Vorwärmen hängt dann der erste Schuss, die erste Sprengung usw. bis zu über einer Sekunde.
  vorwaermen() {
    const sz = this.szene, k = this.kamera, r = this.renderer, e = this.effekte;
    const sp = ROHBAU.spieler.pos, y = this.welt.boden(sp[0], sp[1], 0.3, ROHBAU.decke - 1) + 1.6;
    k.position.set(sp[0], y, sp[1]); k.rotation.set(0, ROHBAU.spieler.blick, 0); k.updateMatrixWorld();
    const vor = new THREE.Vector3(0, 0, -1).applyQuaternion(k.quaternion), p = k.position.clone().addScaledVector(vor, 3);
    // zusätzliche Dinge vor die Kamera
    const extra = new THREE.Group();
    const bot = klonen('bot'); bot.position.copy(p).add(new THREE.Vector3(0, -1.6, 0)); extra.add(bot);
    for (const n of ['sprengladung', 'kartusche', 'hauer']) { const m = klonen(n); m.position.copy(p); extra.add(m); }
    const block = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.rebar.betonMat); block.position.copy(p); block.castShadow = block.receiveShadow = true; extra.add(block);
    sz.add(extra);
    // Effekte auslösen
    const n = [-vor.x, -vor.y, -vor.z];
    e.einschlag(p.clone(), n, 'beton', null); e.einschlag(p.clone(), n, 'metall', null);
    e.spur(k.position.clone(), p.clone()); e.funke(p, new THREE.Vector3(1, 1, 0), 0.3); e.huelse(p.clone(), new THREE.Vector3(0, 1, 0));
    e.brockenWurf(p.clone(), new THREE.Vector3(0, 1, 0), 0.1, 0x999999);
    e.teilchen({ p: p.clone(), v: new THREE.Vector3(), leben: 1, g: 0, groesse: 0.5, wachs: 0, farbe: [1, 1, 1], alpha: 0.5, zieh: 0 });
    e.licht(p.clone(), 0xffa040, 2, 6, 0.2); e.ringStart(p.clone().add(new THREE.Vector3(0, -1.5, 0)), 3);
    e.tick(0.001);
    // Versteckte Dinge kurz sichtbar und ohne Sichtfeld-Prüfung
    const vorher = [];
    for (const welt of [sz, this.waffe.szene]) welt.traverse((o) => { vorher.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    for (const b of this.rebar.bloecke || []) b.mesh.visible = true;
    r.compile(sz, k); r.compile(this.waffe.szene, this.waffe.kamera);
    for (let i = 0; i < 2; i++) {
      r.shadowMap.needsUpdate = true; r.clear(); r.render(sz, k); r.clearDepth(); r.render(this.waffe.szene, this.waffe.kamera);
    }
    r.getContext().finish();
    for (const [o, v, f] of vorher) { o.visible = v; o.frustumCulled = f; }
    sz.remove(extra); block.geometry.dispose();
    e.leeren(); this.schattenNeu();
  }

  groesse() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.kamera.aspect = w / h; this.waffe.kamera.aspect = w / h; this.waffe.kamera.updateProjectionMatrix();
  }

  grafikAnwenden() {
    const g = E.grafik, dpr = devicePixelRatio || 1;
    this.renderer.setPixelRatio(g === 'leicht' ? Math.min(dpr, 0.75) : g === 'mittel' ? Math.min(dpr, 1) : Math.min(dpr, 2));
    this.sonne.shadow.radius = g === 'hoch' ? 3 : 2;
    this.sonne.castShadow = g !== 'leicht';
    const groesse = g === 'hoch' ? 4096 : 2048;
    if (this.sonne.shadow.mapSize.x !== groesse) { this.sonne.shadow.mapSize.set(groesse, groesse); if (this.sonne.shadow.map) { this.sonne.shadow.map.dispose(); this.sonne.shadow.map = null; } }
    this.groesse();
  }

  lichtFuer(karte) {
    const L = karte.licht, r = new THREE.Vector3(...L.richtung).normalize();
    this.sonne.position.copy(r.clone().multiplyScalar(-30)); this.sonne.target.position.set(0, 0, karte === STAND ? -21 : 0);
    this.sonne.position.add(this.sonne.target.position);
    const c = this.sonne.shadow.camera; c.left = -L.schattenBreite / 2; c.right = L.schattenBreite / 2; c.top = L.schattenTiefe / 2; c.bottom = -L.schattenTiefe / 2; c.near = 1; c.far = 80; c.updateProjectionMatrix();
    this.schattenNeu();
  }

  schattenNeu(bilder = 2) { this.schattenBilder = Math.max(this.schattenBilder || 0, bilder); }

  // ---------- Abläufe ----------
  modusStart(modus, ohneFang = false) {
    this.ton.starten();
    this.modus = modus; this.ende = false; this.pausiert = false;
    const karte = modus === 'stand' ? STAND : ROHBAU;
    this.welt.bauen(karte); this.lichtFuer(karte);
    this.effekte.leeren(); this.hud.leeren();
    for (const b of this.bots) b.entfernen();
    this.bots = [];
    if (modus === 'stand') for (const p of karte.puppen) this.bots.push(new Bot(this, { pos: p.pos, puppe: true, bahn: p.bahn, tempo: p.tempo }));
    else for (const b of karte.bots) this.bots.push(new Bot(this, b));
    this.spieler.setzen(karte.spieler.pos[0], karte.spieler.pos[1], karte.spieler.blick);
    this.waffe.neu(); this.rebar.neu();
    if (modus === 'raeumen') this.rebar.ulti = Math.min(7, this.rebar.ulti + 1);
    this.statistik = { schuesse: 0, treffer: 0, kopf: 0, kills: 0, erlitten: 0 };
    this.rundenZeit = 0; this.todUhr = 0; this.testBenutzt = false; this.gemeldet = false;
    $('tod').classList.add('aus'); $('ende').classList.add('aus');
    this.menue.alleZu(); $('hud').classList.remove('aus');
    ein.aktiv = true;
    this.zonenAufbauen();
    if (!ohneFang) fangen();
  }

  zumMenue() {
    if (this.leistung.aktiv) this.leistung.aufraeumen();
    this.modus = 'menue'; ein.aktiv = false; loslassen();
    $('hud').classList.add('aus'); $('tod').classList.add('aus');
    this.menue.zeigen('menue');
  }

  fangGeaendert(an) {
    if (this.modus === 'menue' || this.modus === 'leistung' || this.ende) return;
    if (!an) {
      if (!this.menue.offen('einstellungen')) { this.pausiert = true; this.menue.zeigen('pause'); }
    } else { this.pausiert = false; this.menue.alleZu(); $('fang-hinweis').classList.add('aus'); }
  }

  weiter() {
    this.menue.alleZu();
    fangen().then(() => { if (!ein.gefangen) $('fang-hinweis').classList.remove('aus'); });
    setTimeout(() => { if (!ein.gefangen && this.modus !== 'menue') $('fang-hinweis').classList.remove('aus'); }, 400);
  }

  spielerTot() {
    this.rundeMelden(false);
    this.todUhr = 3; $('tod').classList.remove('aus');
    this.ton.spielen('bruch', { laut: 0.6 });
  }

  rundeEnde() {
    this.ende = true; ein.aktiv = false;
    const s = this.statistik, t = this.rundenZeit;
    $('ende-titel').textContent = 'GERÄUMT'; $('ende-neu').textContent = 'Neue Runde';
    const quote = s.schuesse ? Math.round(s.treffer / s.schuesse * 100) : 0;
    const kq = s.treffer ? Math.round(s.kopf / s.treffer * 100) : 0;
    $('ende-werte').innerHTML = `<span>Zeit</span><span>${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}</span>
      <span>Trefferquote</span><span>${quote} %</span><span>Kopfschuss-Anteil</span><span>${kq} %</span>
      <span>Erlittener Schaden</span><span>${Math.round(s.erlitten)}</span><span>Schwierigkeit</span><span>${{ leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' }[E.schwierigkeit]}</span>`;
    loslassen(); this.menue.zeigen('ende');
    const k = $('ende-konto');
    k.textContent = konto.angemeldet() ? (this.testBenutzt ? 'Mit Testtafel gespielt · nicht gespeichert' : 'Wird gespeichert …') : 'Als Gast gespielt · Konto im Hauptmenü';
    this.rundeMelden(true).then((r) => {
      if (!konto.angemeldet() || this.testBenutzt) return;
      k.textContent = r ? (r.bestzeit ? 'Gespeichert · neue Bestzeit!' : 'Gespeichert') : 'Noch nicht gespeichert · wird später nachgeholt';
    });
  }

  // Runde ans Konto melden (nur Räumen, nur angemeldet, nicht mit Testtafel)
  async rundeMelden(sieg) {
    if (this.modus !== 'raeumen' || this.gemeldet || this.testBenutzt || !konto.angemeldet()) return null;
    this.gemeldet = true;
    const s = this.statistik;
    try {
      return await konto.rundeMelden({ sieg, schwierigkeit: E.schwierigkeit, dauer: Math.round(this.rundenZeit * 100) / 100, kills: s.kills,
        kopf: s.kopf, schuesse: s.schuesse, treffer: s.treffer, erlitten: Math.round(s.erlitten) });
    } catch (e) { console.warn(e); return null; }
  }

  // ---------- Hilfen für Module ----------
  augePos() {
    const s = this.spieler; return this._auge || (this._auge = new THREE.Vector3()), this._auge.set(s.pos.x, s.pos.y + s.augeHoehe, s.pos.z);
  }
  blickRichtung() {
    const g = this.spieler.gier + this.waffe.kick.gier, n = this.spieler.nick + this.waffe.kick.nick;
    return new THREE.Vector3(-Math.sin(g) * Math.cos(n), Math.sin(n), -Math.cos(g) * Math.cos(n));
  }
  faehigkeitAktiv() { return this.rebar ? this.rebar.aktiv() : false; }
  kameraRuck(s) { this.ruck = Math.min(0.08, this.ruck + s * wackelFaktor()); }
  geraeusch(pos, radius, art) { for (const b of this.bots) b.hoeren(pos, radius, art); }

  schussAuswerten(o, dir, w) {
    const welt = this.welt.strahl(o, dir, 200);
    let maxT = welt ? welt.t : 200, ziel = null;
    for (const b of this.bots) { const h = b.strahl(o, dir, maxT); if (h && h.t < maxT) { maxT = h.t; ziel = h; } }
    const punkt = o.clone().addScaledVector(dir, maxT);
    const mund = this.waffe.muendungWelt();
    this.effekte.spur(mund, punkt);
    if (ziel) {
      const b = ziel.ziel, dist = maxT;
      let schaden = w.schaden[ziel.zone]; if (dist > w.abfallAb) schaden *= 1 - w.abfall;
      this.statistik.treffer++; if (ziel.zone === 'kopf') this.statistik.kopf++;
      const tot = b.treffer(schaden, ziel.zone, dir, punkt, true);
      this.trefferMelden(ziel.zone, tot, schaden, punkt, b);
    } else if (welt) {
      this.effekte.einschlag(punkt, welt.normale, welt.c.stoff, welt.c);
      this.ton.spielen(welt.c.stoff === 'metall' ? 'einschlagMetall' : 'einschlagBeton', { pos: punkt, laut: 0.6, ref: 2, hall: 0.2 });
      if (welt.c.hp !== undefined) welt.c.hp -= w.schaden.rumpf;
    }
  }

  trefferMelden(zone, tot, schaden, pos, bot) {
    this.hud.treffer(tot ? 'kill' : zone);
    this.hud.zahl(schaden, zone === 'kopf', pos, bot);
    if (zone === 'kopf') this.ton.spielen('kopf', { laut: 0.8, streu: 0.02 }); else this.ton.spielen('trefferBot', { laut: 0.7 });
    if (tot) {
      setTimeout(() => this.ton.spielen('kill', { laut: 0.75, streu: 0 }), 40);
      if (bot.puppe) { setTimeout(() => bot.zuruecksetzen(), 2600); return; }
      this.statistik.kills++; this.rebar.ulti = Math.min(7, this.rebar.ulti + 1);
      this.hud.meldung(zone === 'kopf' ? 'Kopfschuss · Bot ausgeschaltet' : 'Bot ausgeschaltet');
      if (this.modus === 'raeumen' && this.bots.every((b) => b.tot)) setTimeout(() => { if (this.modus === 'raeumen' && !this.spieler.tot) this.rundeEnde(); }, 1400);
    }
  }

  botSchuss(bot, mund, dir, schaden) {
    const welt = this.welt.strahl(mund, dir, 120);
    let maxT = welt ? welt.t : 120, zone = null;
    const s = this.spieler;
    if (!s.tot) {
      const tk = kugel(mund, dir, this.augePos(), 0.2);
      if (tk >= 0 && tk < maxT) { maxT = tk; zone = 'kopf'; }
      const hoehe = SP.hoehe + (SP.hoeheGeduckt - SP.hoehe) * s.duck;
      const tr = kapsel(mund, dir, new THREE.Vector3(s.pos.x, s.pos.y + 0.35, s.pos.z), new THREE.Vector3(s.pos.x, s.pos.y + hoehe - 0.5, s.pos.z), 0.33);
      if (tr >= 0 && tr < maxT) { maxT = tr; zone = 'rumpf'; }
    }
    const punkt = mund.clone().addScaledVector(dir, maxT);
    this.effekte.spur(mund, punkt, 0.016, 0xffb070, 0.06);
    if (mund.distanceTo(this.spieler.pos) < 25) this.effekte.licht(mund, 0xffb066, 0.9, 2.5, 0.04);
    const dist = mund.distanceTo(this.spieler.pos);
    this.ton.spielen('schuss', { pos: mund, laut: 0.85, ref: 4, tief: dist > 8 ? Math.max(900, 9000 * 8 / dist) : undefined, hall: 0.7 });
    // knapp vorbei: Knall und Zischen am Ohr, damit man merkt, dass man beschossen wird
    if (!zone && !s.tot) {
      const a = this.augePos(), t = (a.x - mund.x) * dir.x + (a.y - mund.y) * dir.y + (a.z - mund.z) * dir.z;
      if (t > 1 && t < maxT) {
        const n = mund.clone().addScaledVector(dir, t), d = n.distanceTo(a);
        if (d < 1.8) { this.ton.spielen('vorbei', { pos: n, laut: 0.8 * (1 - d / 2.2), ref: 1, hall: 0.05 }); this.kameraRuck(0.004); }
      }
    }
    if (zone) s.treffer(zone === 'kopf' ? schaden * 1.8 : schaden, bot.pos, this);
    else if (welt) {
      if (dist < 45) this.effekte.einschlag(punkt, welt.normale, welt.c.stoff, welt.c);
      if (punkt.distanceTo(this.spieler.pos) < 12) this.ton.spielen(welt.c.stoff === 'metall' ? 'einschlagMetall' : 'einschlagBeton', { pos: punkt, laut: 0.5, hall: 0.15 });
      if (welt.c.hp !== undefined) welt.c.hp -= 30;
    }
  }

  // ---------- Testtafel: Trefferzonen sichtbar ----------
  zonenAufbauen() {
    for (const h of this.zonenHelfer) this.szene.remove(h);
    this.zonenHelfer = [];
    const mat = new THREE.MeshBasicMaterial({ color: 0x33ff88, wireframe: true, depthTest: false, transparent: true, opacity: 0.6 });
    for (const b of this.bots) {
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), mat);
      const r = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.43, 4, 8), mat);
      const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.38, 4, 6), mat);
      const rr = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.38, 4, 6), mat);
      const ul = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.4, 4, 6), mat), ur = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.4, 4, 6), mat);
      const g = [k, r, l, rr, ul, ur]; g.forEach((m) => { m.visible = false; m.renderOrder = 30; this.szene.add(m); this.zonenHelfer.push(m); });
      b.helfer = g;
    }
  }
  zonenBild() {
    for (const b of this.bots) {
      if (!b.helfer) continue; const an = this.test.zonen && !b.tot;
      b.helfer.forEach((m) => { m.visible = an; });
      if (!an) continue;
      const z = b.zonen();
      b.helfer[0].position.copy(z.kopf);
      for (const [m, a, c] of [[b.helfer[1], z.r0, z.r1], [b.helfer[2], z.bl0, z.bl1], [b.helfer[3], z.br0, z.br1], [b.helfer[4], z.kl0, z.kl1], [b.helfer[5], z.kr0, z.kr1]]) {
        m.position.copy(a).add(c).multiplyScalar(0.5); m.lookAt(c); m.rotateX(Math.PI / 2);
      }
    }
  }

  // ---------- Schleife ----------
  schleife(jetzt) {
    requestAnimationFrame((t) => this.schleife(t));
    const echtMs = jetzt - this.letzte, jsStart = performance.now();
    let dt = Math.min(0.1, (jetzt - this.letzte) / 1000); this.letzte = jetzt;
    if (this.festDt) dt = this.festDt;
    this.menue.bild(dt);
    this.fpsZaehlen(jetzt);
    const spielt = this.modus !== 'menue' && !this.pausiert && !this.ende;
    let ticks = 0;
    if (spielt) {
      // Maus dreht sofort, ohne Glättung
      const sp = this.spieler;
      const k = GRAD_PRO_ZAEHLUNG * E.empfindlichkeit * DEG * (this.waffe.zielen > 0.5 ? E.zielEmpfindlichkeit * 0.87 : 1);
      if (!sp.tot) { sp.gier -= ein.dx * k; sp.nick = THREE.MathUtils.clamp(sp.nick - ein.dy * k, -89 * DEG, 89 * DEG); }
      const tdt = this.test.zeitlupe ? TAKT * 0.25 : TAKT;
      if (this.festDt && this.schritte > 0) { this.schritte--; this.rest += dt; }
      else if (!this.festDt) this.rest += dt;
      while (this.rest >= TAKT && ticks < 24) { this.rest -= TAKT; this.tick(tdt); ticks++; if (ticks === 1) frischLeeren(); }
    }
    this.bild(dt, ticks);
    bildEnde(ticks > 0 || !spielt);
    if (this.leistung.aktiv) this.leistung.messen(echtMs, performance.now() - jsStart);
  }

  fpsZaehlen(jetzt) {
    this.fpsBilder = (this.fpsBilder || 0) + 1;
    if (!this.fpsStart) this.fpsStart = jetzt;
    if (jetzt - this.fpsStart >= 500) {
      const fps = this.fpsBilder * 1000 / (jetzt - this.fpsStart); this.fpsBilder = 0; this.fpsStart = jetzt;
      // Automatik: in den ersten Sekunden einer Runde zu wenig Bilder -> eine Grafikstufe runter (einmal je Sitzung)
      if (this.modus !== 'menue' && !this.pausiert && !this.ende && !this.autoGrafikFertig && this.rundenZeit > 1.5) {
        (this.fpsProben ||= []).push(fps);
        if (this.fpsProben.length >= 6) {
          const schnitt = this.fpsProben.reduce((a, b) => a + b, 0) / this.fpsProben.length; this.autoGrafikFertig = true;
          if (schnitt < 55 && E.grafik !== 'leicht') { E.grafik = E.grafik === 'hoch' ? 'mittel' : 'leicht'; speichern(); this.grafikAnwenden(); this.hud.meldung(`Grafik automatisch auf ${E.grafik === 'leicht' ? 'Leicht' : 'Mittel'} gestellt (${Math.round(schnitt)} B/s)`); }
        }
      }
      const el = $('fps'); el.classList.toggle('aus', !E.fpsZeigen || this.modus === 'menue');
      if (E.fpsZeigen) el.textContent = Math.round(fps) + ' B/s';
    }
  }

  tick(dt) {
    this.zeit += dt;
    const s = this.spieler;
    if (s.tot) {
      this.todUhr -= dt; $('tod-zeit').textContent = Math.max(0, Math.ceil(this.todUhr));
      if (this.todUhr <= 0) this.modusStart(this.modus, true);
      return;
    }
    if (this.modus === 'raeumen') { this.rundenZeit += dt; if (!this.testBenutzt) this.testBenutzt = Object.values(this.test).some(Boolean); }
    if (this.modus === 'leistung' && this.leistung.aktiv) this.leistung.tick(dt); else s.tick(dt, this);
    if (!this.leistung.aktiv && this.modus === 'leistung') return;
    this.waffe.tick(dt, s);
    this.rebar.tick(dt);
    for (const b of this.bots) b.tick(dt);
  }

  bild(dt, ticks) {
    const s = this.spieler, k = this.kamera;
    const alpha = this.rest / TAKT;
    if (this.modus !== 'menue') {
      const p = (this._p ||= new THREE.Vector3()).lerpVectors(s.vorher, s.pos, Math.min(1, alpha));
      s.stufenVersatz *= Math.exp(-dt * 14);
      k.position.set(p.x, p.y + s.augeHoehe + s.stufenVersatz, p.z);
      this.ruck *= Math.exp(-dt * 9);
      const r = this.ruck;
      k.rotation.set(s.nick + this.waffe.kick.nick + (Math.random() - 0.5) * r, s.gier + this.waffe.kick.gier + (Math.random() - 0.5) * r, (Math.random() - 0.5) * r * 0.5);
      // Sichtfeld (horizontal -> vertikal), beim Zielen enger
      const h = E.sichtfeld * DEG * (1 - (1 - this.waffe.w.zielenFov) * this.waffe.zielen);
      k.fov = 2 * Math.atan(Math.tan(h / 2) / k.aspect) / DEG; k.updateProjectionMatrix();
      if (!this.pausiert && !this.ende) {
        this.effekte.tick(dt * (this.test.zeitlupe ? 0.25 : 1));
        this.waffe.bild(dt, s, ein.dx, ein.dy);
        this.rebar.bild(dt);
        this.hud.bild(dt);
        this.zonenBild();
      }
      const vor = (this._vor ||= new THREE.Vector3()).set(0, 0, -1).applyQuaternion(k.quaternion);
      this.ton.hoerer(k.position, vor);
      // Tote Bots nach 5 s weg
      for (const b of this.bots) if (b.weg && !b.puppe) b.wurzel.visible = false;
    }
    k.updateMatrixWorld();
    const r = this.renderer;
    if (this.schattenBilder > 0) { r.shadowMap.needsUpdate = true; this.schattenBilder--; }
    if (this.leistung.aktiv) r.info.reset();
    r.clear();
    if (this.modus !== 'menue') {
      r.render(this.szene, k);
      r.clearDepth();
      if (!s.tot) r.render(this.waffe.szene, this.waffe.kamera);
    }
  }
}

function kugel(o, d, c, rad) {
  const ox = o.x - c.x, oy = o.y - c.y, oz = o.z - c.z, b = ox * d.x + oy * d.y + oz * d.z, cc = ox * ox + oy * oy + oz * oz - rad * rad, h = b * b - cc;
  if (h < 0) return -1; const t = -b - Math.sqrt(h); return t >= 0 ? t : -1;
}
function kapsel(o, d, a, b, r) {
  // senkrechte Kapsel: Abstand Strahl-Strecke
  const ba = new THREE.Vector3().subVectors(b, a), oa = new THREE.Vector3().subVectors(o, a);
  const baba = ba.dot(ba), bard = ba.dot(d), baoa = ba.dot(oa), rdoa = d.dot(oa), oaoa = oa.dot(oa);
  const A = baba - bard * bard, B = baba * rdoa - baoa * bard, C = baba * oaoa - baoa * baoa - r * r * baba, h = B * B - A * C;
  if (h >= 0 && A > 1e-9) { const t = (-B - Math.sqrt(h)) / A, y = baoa + t * bard; if (y > 0 && y < baba && t >= 0) return t; }
  const t1 = kugel(o, d, a, r), t2 = kugel(o, d, b, r); if (t1 < 0) return t2; if (t2 < 0) return t1; return Math.min(t1, t2);
}

const spiel = new Spiel();
spiel.starten().catch((e) => { console.error(e); $('laden-text').textContent = 'Fehler beim Laden: ' + e.message; });
