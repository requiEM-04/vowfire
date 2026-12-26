// Vowfire – Hauptprogramm: Renderer, Schleife (fester Takt 1/120 s), Spielablauf
import * as THREE from 'three';
import { E, laden as einstLaden, speichern, GRAD_PRO_ZAEHLUNG, wackelFaktor } from './einstellungen.js?v=0.11.1';
import { ein, eingabeStarten, fangen, loslassen, bildEnde, frischLeeren } from './eingabe.js?v=0.11.1';
import { Welt } from './welt.js?v=0.11.1';
import { ROHBAU, STAND, KARTEN } from './karte.js?v=0.11.1';
import { Spieler, SP } from './spieler.js?v=0.11.1';
import { Waffe } from './waffe.js?v=0.11.1';
import { Effekte } from './effekte.js?v=0.11.1';
import { Ton } from './ton.js?v=0.11.1';
import { gegnerBauen, GEGNER_TEILE, strahlNetz } from './gegner.js?v=0.11.1';
import { HELDEN } from './held.js?v=0.11.1';
import { Rebar } from './rebar.js?v=0.11.1';
import { Hush } from './hush.js?v=0.11.1';
import { Glare, trugMaterial } from './glare.js?v=0.11.1';
import { Hud } from './hud.js?v=0.11.1';
import { modelleLaden, klonen, botBauen, gewehrBauen, ruesten } from './modelle.js?v=0.11.1';
import { Menue } from './menue.js?v=0.11.1';
import * as konto from './konto.js?v=0.11.1';
import { Auftrag } from './auftrag.js?v=0.11.1';
import { Ansturm } from './ansturm.js?v=0.11.1';
import * as rekorde from './rekorde.js?v=0.11.1';
import { Leistung } from './leistung.js?v=0.11.1';
import { LOOK } from './material.js?v=0.11.1';
import { himmelBauen } from './himmel.js?v=0.11.1';
import { SONNE } from './licht_werte.js?v=0.11.1';
import { textur } from './laden.js?v=0.11.1';
import { Touch } from './touch.js?v=0.11.1';

export const VERSION = 'v0.11.1';
const TAKT = 1 / 120;
const DEG = Math.PI / 180;
const $ = (id) => document.getElementById(id);
const PARAM = new URLSearchParams(location.search);

class Spiel {
  constructor() {
    this.version = VERSION; this.einst = E; this.zeit = 0; this.modus = 'menue'; this.pausiert = false; this.ende = false;
    this.test = { botsAus: false, nurStehen: false, botsSchiessenNicht: false, unendlich: false, unverwundbar: false, zeitlupe: false, keinAbkling: false, ultiVoll: false, zonen: false };
    this.statistik = { schuesse: 0, treffer: 0, kopf: 0, kills: 0, erlitten: 0 };
    this.bots = []; this.boni = {}; this.ruck = 0; this.rundenZeit = 0; this.todUhr = 0;
  }

  async starten() {
    einstLaden();
    const canvas = $('leinwand');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.CustomToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.shadowMap.autoUpdate = false;
    this.renderer.autoClear = false;
    this.szene = new THREE.Scene(); this.szene.background = new THREE.Color(0x2a2c30);
    this.kamera = new THREE.PerspectiveCamera(70, 1, 0.03, 200); this.kamera.rotation.order = 'YXZ';
    this.szene.add(this.kamera);
    // Licht: nur die Sonne ist ein echtes Licht mit Schatten, alles andere ist vorberechnet (werkzeug/licht)
    this.sonne = new THREE.DirectionalLight(0xffffff, 1); this.sonne.castShadow = true;
    this.sonne.shadow.bias = -0.0005; this.sonne.shadow.normalBias = 0.035;
    this.szene.add(this.sonne); this.szene.add(this.sonne.target);
    const balken = (k) => { $('laden-balken').style.transform = `scaleX(${k})`; }; $('laden-text').textContent = 'Modelle laden …'; balken(0.1);
    this.welt = new Welt(this.szene);
    this.fxTex = {};
    const alle = [...Object.values(KARTEN), STAND], himmelNamen = [...new Set(alle.map((k) => k.himmel || 'himmel'))];
    const [himmel, spiegel] = await Promise.all([himmelBauen(himmelNamen), Promise.all(alle.map(async (k) => [k.licht.licht, await textur(`spiegel_${k.licht.licht}.webp`, { mip: false })])), modelleLaden(), textur('teilchen.webp', { kacheln: false }).then((t) => { this.fxTex.teilchen = t; }), textur('spuren.webp', { kacheln: false, srgb: false }).then((t) => { this.fxTex.spuren = t; }), this.welt.laden(alle, this.anisoStufe())]);
    balken(0.55); this.himmel = himmel; this.szene.add(himmel);
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.spiegel = {}; for (const [n, t] of spiegel) { t.mapping = THREE.EquirectangularReflectionMapping; this.spiegel[n] = pm.fromEquirectangular(t).texture; t.dispose(); }
    pm.dispose(); this.szene.environment = this.spiegel.rohbau;
    this.welt.aufAenderung = () => this.schattenNeu();
    this.effekte = new Effekte(this.szene, this.welt, this.kamera, this.fxTex);
    this.ton = new Ton(); this.ton.verdeckt = (p) => { const v = new THREE.Vector3(p.x, p.y + 0.4, p.z); return v.distanceToSquared(this.kamera.position) > 4 && !this.welt.sicht(this.kamera.position, v); };
    this.effekte.aufHuelse = (p, n) => this.ton.spielen('huelse', { pos: p, laut: 0.5 / n, hall: 0.1, ref: 1.5 });
    this.spieler = new Spieler(this.welt);
    this.waffe = new Waffe(this);
    this.waffe.szene.environment = this.spiegel.rohbau;
    this.helden = { rebar: new Rebar(this), hush: new Hush(this), glare: new Glare(this) }; this.held = this.helden.rebar;
    this.hud = new Hud(this); this.heldSetzen(E.held);
    this.auftrag = new Auftrag(this); this.auftrag.aus(); this.ansturm = new Ansturm(this);
    this.ein = ein; this.menue = new Menue(this);
    this.leistung = new Leistung(this);
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.leistung.aktiv) this.leistung.abbrechen(); });
    eingabeStarten(canvas);
    ein.aufFang = (an) => this.fangGeaendert(an);
    this.touch = new Touch(this);
    // iOS meldet nach dem Drehen erst alte Maße: kurz danach noch einmal messen
    const neu = () => { this.groesse(); clearTimeout(this.messUhr); this.messUhr = setTimeout(() => this.groesse(), 350); };
    addEventListener('resize', neu); if (window.visualViewport) visualViewport.addEventListener('resize', neu); this.groesse();
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.pausiert = true; $('grafik-weg').classList.remove('aus'); });
    $('grafik-weg').addEventListener('click', () => location.reload());
    this.grafikAnwenden();
    this.zonenHelfer = [];
    // Shader vorwärmen (einmal alles zeichnen)
    this.welt.bauen(ROHBAU); this.lichtFuer(ROHBAU);
    $('laden-text').textContent = 'Töne vorbereiten …'; await this.ton.vorbereiten((k) => balken(0.6 + k * 0.2));
    $('laden-text').textContent = 'Grafik vorbereiten …'; balken(0.85);
    await new Promise((r) => setTimeout(r, 30));
    this.vorwaermen(); balken(1);
    $('version').textContent = 'VOWFIRE ' + VERSION;
    $('laden').classList.add('aus');
    window.__vw = this; this.ein = ein; this.festDt = 0; this.schritte = 0;
    if (PARAM.has('leistungstest')) { $('menue').classList.add('aus'); this.leistung.start(); }
    else if (PARAM.has('ohnefang')) { ein.gefangen = true; this.modusStart(['stand', 'kern', 'ansturm'].includes(PARAM.get('modus')) ? PARAM.get('modus') : 'raeumen', true); }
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
    const bot = botBauen(), gewehr = gewehrBauen(); bot.wurzel.position.copy(p).add(new THREE.Vector3(0, -1.6, 0)); extra.add(bot.wurzel, gewehr.netz); gewehr.netz.position.copy(p);
    for (const [n, w] of GEGNER_TEILE) { const b = botBauen(), t = ruesten(b, n), g = gewehrBauen(undefined, w); b.wurzel.position.copy(bot.wurzel.position); g.netz.position.copy(p); extra.add(b.wurzel, g.netz); if (t.schild) { t.schild.position.copy(p); extra.add(t.schild); } }
    extra.add(strahlNetz(p)); const trug = botBauen(), trugWaffe = gewehrBauen(); trug.netz.material = trugMaterial(); trug.wurzel.position.copy(bot.wurzel.position); trugWaffe.netz.position.copy(p); trugWaffe.netz.traverse((o) => { if (o.isMesh) o.material = trugMaterial(); }); extra.add(trug.wurzel, trugWaffe.netz);
    for (const n of ['sprengladung', 'kartusche', 'daempfer', 'koeder', 'blende', 'schranke', 'kern']) { const m = klonen(n); m.position.copy(p); extra.add(m); }
    const block = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.helden.rebar.betonMat); block.position.copy(p); block.castShadow = block.receiveShadow = true; extra.add(block);
    const fleck = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.waffe.punkt.material); fleck.position.copy(p); extra.add(fleck); // derselbe Shader wie Bot-Schatten und Schilder
    sz.add(extra);
    // Effekte auslösen
    const n = [-vor.x, -vor.y, -vor.z];
    e.einschlag(p.clone(), n, 'beton', null); e.einschlag(p.clone(), n, 'metall', null);
    e.spur(k.position.clone(), p.clone()); e.huelse(p.clone(), new THREE.Vector3(0, 1, 0)); e.explosion(p.clone(), new THREE.Vector3(...n)); e.ringStart(p.clone().add(new THREE.Vector3(0, -1.5, 0)), 3); this.waffe.muendungsfeuer(); this.waffe.schwarm.tick(0.001);
    e.tick(0.001);
    // Versteckte Dinge kurz sichtbar und ohne Sichtfeld-Prüfung
    const vorher = [];
    for (const welt of [sz, this.waffe.szene]) welt.traverse((o) => { vorher.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
    r.compile(sz, k); r.compile(this.waffe.szene, this.waffe.kamera);
    for (let i = 0; i < 2; i++) {
      r.shadowMap.needsUpdate = true; r.clear(); r.render(sz, k); r.clearDepth(); r.render(this.waffe.szene, this.waffe.kamera);
    }
    r.getContext().finish();
    for (const [o, v, f] of vorher) { o.visible = v; o.frustumCulled = f; }
    sz.remove(extra); this.waechter = extra; // Materialien behalten: gibt man das letzte frei, wirft three.js den Shader weg und übersetzt ihn mitten im Spiel neu
    e.leeren(); this.schattenNeu();
  }

  groesse() {
    const c = this.renderer.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight; if (w === this.breite && h === this.hoehe && this.dichte === this.renderer.getPixelRatio()) return;
    this.breite = w; this.hoehe = h; this.dichte = this.renderer.getPixelRatio();
    this.renderer.setSize(w, h, false); this.staubMass();
    this.kamera.aspect = w / h; this.waffe.kamera.aspect = w / h; this.waffe.kamera.updateProjectionMatrix();
  }

  staubMass() { for (const F of Object.values(this.welt.fertig)) for (const o of F.schoen || []) if (o.material.uniforms.uH) o.material.uniforms.uH.value = this.renderer.domElement.height; }

  grafikAnwenden() {
    const g = E.grafik, dpr = devicePixelRatio || 1;
    // Handys haben kleine, sehr dichte Bildschirme: dort zählt Schärfe mehr. this.sparen: 1, bei Rucklern weniger (nicht gespeichert)
    const stufen = ein.touch ? { leicht: 1.15, mittel: 1.6, hoch: 2.2 } : { leicht: 0.75, mittel: 1, hoch: 2 };
    this.renderer.setPixelRatio(Math.min(dpr, stufen[g] || 1) * (this.sparen || 1));
    this.sonne.shadow.radius = g === 'hoch' ? 3 : 2;
    const groesse = g === 'hoch' ? 4096 : 2048;
    this.welt.aniso(this.anisoStufe()); this.welt.schoenStufe(g);
    if (this.sonne.shadow.mapSize.x !== groesse) { this.sonne.shadow.mapSize.set(groesse, groesse); if (this.sonne.shadow.map) { this.sonne.shadow.map.dispose(); this.sonne.shadow.map = null; } }
    this.groesse();
  }

  anisoStufe() { return { leicht: 2, mittel: 4, hoch: 8 }[E.grafik] || 4; }

  lichtFuer(karte) {
    const L = karte.licht, W = SONNE[L.licht], r = new THREE.Vector3(...L.richtung).normalize(), zm = karte.mitteZ || 0;
    this.sonne.color.setRGB(...W.farbe); this.sonne.intensity = W.staerke;
    this.sonne.target.position.set(0, 3, zm); this.sonne.position.copy(this.sonne.target.position).addScaledVector(r, -45); this.sonne.updateMatrixWorld(); this.sonne.target.updateMatrixWorld();
    // Schatten-Kamera genau um den Innenraum legen
    const c = this.sonne.shadow.camera, blick = new THREE.Matrix4().lookAt(this.sonne.position, this.sonne.target.position, new THREE.Vector3(0, 1, 0)).setPosition(this.sonne.position).invert(), p = new THREE.Vector3(), kasten = new THREE.Box3();
    for (let i = 0; i < 8; i++) kasten.expandByPoint(p.set((i & 1 ? 1 : -1) * (karte.groesse[0] / 2 + 0.6), i & 2 ? karte.decke + 0.4 : -1, zm + (i & 4 ? 1 : -1) * (karte.groesse[1] / 2 + 0.6)).applyMatrix4(blick));
    c.left = kasten.min.x; c.right = kasten.max.x; c.bottom = kasten.min.y; c.top = kasten.max.y; c.near = Math.max(0.5, -kasten.max.z - 2); c.far = -kasten.min.z + 1; c.updateProjectionMatrix();
    this.szene.environment = this.waffe.szene.environment = this.spiegel[L.licht]; this.himmel.visible = W.staerke > 0; this.himmel.waehlen(karte.himmel || 'himmel');
    this.staubMass(); this.schattenNeu();
  }

  schattenNeu(bilder = 2) { this.schattenBilder = Math.max(this.schattenBilder || 0, bilder); }

  // ---------- Abläufe ----------
  modusStart(modus, ohneFang = false) {
    this.ton.starten();
    this.modus = modus; this.rundenNr = (this.rundenNr || 0) + 1; this.ende = false; this.pausiert = false;
    const karte = modus === 'stand' ? STAND : modus === 'leistung' ? ROHBAU : KARTEN[E.karte] || ROHBAU;
    const liste = modus === 'stand' ? karte.puppen.map((p) => ({ pos: p.pos, puppe: true, bahn: p.bahn, tempo: p.tempo })) : modus === 'kern' || modus === 'ansturm' ? [] : aufstellen(karte.bots);
    this.auftrag.aus(); this.ansturm.aus(); this.feldNeu(karte, liste, ...karte.spieler.pos, karte.spieler.blick);
    if (modus === 'raeumen') this.held.punkt();
    this.statistik = { schuesse: 0, treffer: 0, kopf: 0, kills: 0, erlitten: 0 };
    this.rundenZeit = 0; this.todUhr = 0; this.testBenutzt = false; this.gemeldet = false;
    $('tod').classList.add('aus'); $('ende').classList.add('aus');
    this.menue.alleZu(); $('hud').classList.remove('aus'); this.ton.raum(true);
    ein.aktiv = true; document.body.classList.add('im-spiel');
    if (modus === 'kern') this.auftrag.start(karte); else if (modus === 'ansturm') this.ansturm.start(karte); else this.zonenAufbauen();
    if (!ohneFang) { this.vollbild(); fangen(); this.touch.drehen(); }
  }

  // Karte, Bots und Spieler für eine frische Runde
  feldNeu(karte, bots, x, z, blick) {
    this.rundenNr++; this.welt.bauen(karte); this.lichtFuer(karte); this.effekte.leeren(); this.hud.leeren();
    for (const b of this.bots) b.entfernen(); this.bots = bots.map((b) => gegnerBauen(this, b));
    this.spieler.setzen(x, z, blick); for (const h of Object.values(this.helden)) h.neu(); this.heldSetzen(this.modus === 'leistung' ? 'rebar' : E.held); this.waffe.neu();
  }

  endeZeigen() { loslassen(); this.menue.zeigen('ende'); }

  heldSetzen(id) {
    if (!HELDEN[id]) id = 'rebar'; this.held = this.helden[id]; const a = HELDEN[id].waffenAkzent; this.waffe.akzent.value.set(...(a || [0, 0, 0]), a ? 1 : 0); this.hud.heldZeigen(id);
  }

  // Android kann aus dem Tab heraus Vollbild und Querformat, das iPhone nur als App vom Home-Bildschirm
  vollbild() {
    const d = document.documentElement; if (!ein.touch || document.fullscreenElement || !d.requestFullscreen) return;
    try { const p = d.requestFullscreen({ navigationUI: 'hide' }); p && p.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {}); } catch (_) { /* geht nicht */ }
  }

  zumMenue() {
    document.body.classList.remove('im-spiel', 'stille'); this.ton.stille(false);
    if (this.leistung.aktiv) this.leistung.aufraeumen();
    this.auftrag.aus(); this.ansturm.aus(); this.modus = 'menue'; ein.aktiv = false; loslassen(); this.ton.raum(false);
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
    if (this.modus === 'ansturm') { this.ton.spielen('bruch', { laut: 0.6 }); $('tod-text').textContent = 'Auswertung in'; this.ansturm.spielerTot(); return; }
    if (this.modus === 'kern') { this.ton.spielen('bruch', { laut: 0.6 }); $('tod-text').textContent = 'Nächste Runde in'; this.auftrag.spielerTot(); return; }
    $('tod-text').textContent = 'Neustart in';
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
    if (!this.testBenutzt && rekorde.melden('raeumen', E, { zeit: t }, (a, b) => a.zeit < b.zeit)) $('ende-werte').innerHTML += '<span>Neue Bestzeit</span><span>auf diesem Gerät</span>';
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
  faehigkeitAktiv() { return this.held ? this.held.aktiv() || this.spieler.gesperrt === 'arbeit' : false; }
  kameraRuck(s) { this.ruck = Math.min(0.08, this.ruck + s * wackelFaktor()); }
  geraeusch(pos, radius, art, koeder) { if (!koeder && this.held.schluckt(pos)) return; for (const b of this.bots) b.hoeren(pos, radius, art, koeder); }

  schussAuswerten(o, dir, w, von, ohne = null, anteil = 1) {
    const welt = this.welt.strahl(o, dir, 200);
    const durch = this.held.durchWand(); let maxT = welt && !durch ? welt.t : 200, ziel = null;
    for (const b of this.bots) { if (b === ohne) continue; const h = b.strahl(o, dir, maxT); if (h && h.t < maxT) { maxT = h.t; ziel = h; } }
    if (!ziel && welt) maxT = welt.t; const wand = ziel && welt && welt.t < maxT; // Brennglas: Treffer hinter einer Wand
    const punkt = o.clone().addScaledVector(dir, maxT);
    const mund = this.waffe.muendungWelt();
    if (!ohne) { if (durch) this.effekte.spur(mund, punkt, 0.045, [1.8, 1.2, 4.5]); else this.effekte.spur(mund, punkt); if (wand) this.effekte.einschlag(o.clone().addScaledVector(dir, welt.t), welt.normale, welt.c.stoff, welt.c); }
    if (ziel) {
      const b = ziel.ziel, dist = maxT;
      let schaden = w.schaden[ziel.zone] || w.schaden.rumpf; if (dist > w.abfallAb) schaden *= 1 - w.abfall;
      schaden *= (wand ? durch : 1) * anteil * (this.boni.letzte && this.waffe.mag === 0 ? this.boni.letzte : 1);
      if (ziel.zone === 'schild') { b.schildTreffer(schaden * (this.boni.durch ? 2 : 1), dir, punkt); this.hud.treffer('platte'); return; }
      const mal = b.faktor(ziel.zone, dir); schaden *= mal;
      if (!ohne) { this.statistik.treffer++; if (ziel.zone === 'kopf') this.statistik.kopf++; }
      const tot = b.treffer(schaden, ziel.zone, dir, punkt, true);
      this.trefferMelden(mal < 1 ? 'platte' : ziel.zone, tot, schaden, punkt, b);
      if (this.boni.durch && !ohne) this.schussAuswerten(punkt.clone().addScaledVector(dir, 0.05), dir, w, von, b, anteil * 0.7);
    } else if (welt) {
      this.effekte.einschlag(punkt, welt.normale, welt.c.stoff, welt.c);
      this.ton.spielen(welt.c.stoff === 'metall' ? 'einschlagMetall' : welt.c.stoff === 'holz' ? 'einschlagHolz' : 'einschlagBeton', { pos: punkt, laut: 0.6, ref: 2, hall: 0.2 });
      if (welt.c.hp !== undefined) welt.c.hp -= w.schaden.rumpf;
    }
  }

  trefferMelden(zone, tot, schaden, pos, bot) {
    this.hud.treffer(tot ? 'kill' : zone);
    this.hud.zahl(schaden, zone === 'kopf' || zone === 'akku', pos, bot);
    if (zone === 'kopf' || zone === 'akku') this.ton.spielen('kopf', { laut: 0.8, streu: 0.02, tonhoehe: zone === 'akku' ? 0.8 : 1 }); else if (zone === 'platte') this.ton.spielen('schildTreffer', { laut: 0.5 }); else this.ton.spielen('trefferBot', { laut: 0.7 });
    if (tot) {
      setTimeout(() => this.ton.spielen('kill', { laut: 0.75, streu: 0 }), 40);
      if (bot.puppe) { setTimeout(() => { if (this.bots.includes(bot)) bot.zuruecksetzen(); }, 2600); return; }
      this.statistik.kills++; this.held.punkt();
      if (this.ansturm.an) { this.ansturm.kill(bot, zone); return; }
      this.hud.meldung((zone === 'kopf' ? 'Kopfschuss · ' : '') + bot.T.name + ' ausgeschaltet');
      if (this.modus === 'raeumen' && this.bots.every((b) => b.tot)) { const nr = this.rundenNr; setTimeout(() => { if (this.rundenNr === nr && this.modus === 'raeumen' && !this.spieler.tot && !this.ende) this.rundeEnde(); }, 1400); }
    }
  }

  // o: ton, laut, abfall(m) -> Anteil, stumm = weitere Kugel desselben Schusses, spur = [Breite, Farbe], kopfMal
  botSchuss(bot, mund, dir, schaden, o = {}) {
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
    if (o.abfall) schaden *= o.abfall(maxT);
    this.effekte.spur(mund, punkt, ...(o.spur || [0.03, [4, 1.7, 0.6]])); if (!o.stumm) this.effekte.muendungsfeuer(mund, dir);
    if (!o.stumm && mund.distanceTo(this.spieler.pos) < 25) this.effekte.licht(mund, 0xffb066, 1.5, 3.5, 0.05);
    const dist = mund.distanceTo(this.spieler.pos);
    if (!o.stumm) this.ton.spielen(o.ton || 'schussBot', { pos: mund, laut: o.laut || 0.85, ref: 4, tief: dist > 8 ? Math.max(900, 9000 * 8 / dist) : undefined, hall: 0.7 });
    // knapp vorbei: Knall und Zischen am Ohr, damit man merkt, dass man beschossen wird
    if (!zone && !s.tot && !o.stumm) {
      const a = this.augePos(), t = (a.x - mund.x) * dir.x + (a.y - mund.y) * dir.y + (a.z - mund.z) * dir.z;
      if (t > 1 && t < maxT) {
        const n = mund.clone().addScaledVector(dir, t), d = n.distanceTo(a);
        if (d < 1.8) { this.ton.spielen('vorbei', { pos: n, laut: 0.8 * (1 - d / 2.2), ref: 1, hall: 0.05 }); this.kameraRuck(0.004); }
      }
    }
    if (zone) s.treffer(zone === 'kopf' ? schaden * (o.kopfMal || 1.8) : schaden, bot.pos, this);
    else if (welt) {
      if (dist < 45) this.effekte.einschlag(punkt, welt.normale, welt.c.stoff, welt.c);
      if (!o.stumm && punkt.distanceTo(this.spieler.pos) < 12) this.ton.spielen(welt.c.stoff === 'metall' ? 'einschlagMetall' : welt.c.stoff === 'holz' ? 'einschlagHolz' : 'einschlagBeton', { pos: punkt, laut: 0.5, hall: 0.15 });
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
    let dt = Math.min(0.1, Math.max(0, jetzt - this.letzte) / 1000); this.letzte = jetzt; // nie rückwärts: der Bild-Zeitstempel kann nach langem Laden älter sein als this.letzte
    if (this.festDt) dt = this.festDt;
    this.fpsZaehlen(jetzt);
    const spielt = this.modus !== 'menue' && !this.pausiert && !this.ende;
    let ticks = 0;
    if (spielt) {
      // Maus dreht sofort, ohne Glättung
      const sp = this.spieler;
      const k = GRAD_PRO_ZAEHLUNG * E.empfindlichkeit * DEG * (this.waffe.zielen > 0.5 ? E.zielEmpfindlichkeit * this.waffe.w.zielenFov : 1);
      if (!sp.tot) { sp.gier -= ein.dx * k; sp.nick = THREE.MathUtils.clamp(sp.nick - ein.dy * k, -89 * DEG, 89 * DEG); }
      if (ein.touch) this.touch.bild(dt);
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
          const sparmodus = ein.touch && schnitt > 27 && schnitt < 31.5; // iPhone im Stromsparmodus zeigt fest 30 Bilder, weniger Grafik hilft da nicht
          if (sparmodus) this.hud.meldung('30 B/s: Stromsparmodus am Handy aus?');
          else if (ein.touch && schnitt < 52 && (this.sparen || 1) > 0.75) { this.sparen = (this.sparen || 1) - 0.18; this.fpsProben = null; this.autoGrafikFertig = false; this.grafikAnwenden(); }
          else if (schnitt < 55 && E.grafik !== 'leicht') { E.grafik = E.grafik === 'hoch' ? 'mittel' : 'leicht'; speichern(); this.grafikAnwenden(); this.hud.meldung(`Grafik automatisch auf ${E.grafik === 'leicht' ? 'Leicht' : 'Mittel'} gestellt (${Math.round(schnitt)} B/s)`); }
        }
      }
      const el = $('fps'); el.classList.toggle('aus', !E.fpsZeigen || this.modus === 'menue');
      if (E.fpsZeigen) el.textContent = Math.round(fps) + ' B/s';
    }
  }

  tick(dt) {
    this.zeit += dt;
    const s = this.spieler;
    if (s.tot && this.modus === 'kern') { $('tod-zeit').textContent = Math.max(0, Math.ceil(this.auftrag.t)); this.auftrag.tick(dt); for (const b of this.bots) b.tick(dt); return; }
    if (this.modus === 'ansturm') { if (!this.testBenutzt) this.testBenutzt = Object.values(this.test).some(Boolean); if (s.tot) { $('tod-zeit').textContent = Math.max(0, Math.ceil(this.ansturm.t)); this.ansturm.tick(dt); for (const b of this.bots) b.tick(dt); return; } }
    if (s.tot) {
      this.todUhr -= dt; $('tod-zeit').textContent = Math.max(0, Math.ceil(this.todUhr));
      if (this.todUhr <= 0) this.modusStart(this.modus, true);
      return;
    }
    if (this.modus === 'raeumen') { this.rundenZeit += dt; if (!this.testBenutzt) this.testBenutzt = Object.values(this.test).some(Boolean); }
    if (this.modus === 'leistung' && this.leistung.aktiv) this.leistung.tick(dt); else s.tick(dt, this);
    if (!this.leistung.aktiv && this.modus === 'leistung') return;
    this.waffe.tick(dt, s);
    this.held.tick(dt);
    if (this.auftrag.an && this.auftrag.phase === 'vor') { this.auftrag.tick(dt); return; }
    for (const b of this.bots) b.tick(dt);
    if (this.auftrag.an) this.auftrag.tick(dt); if (this.ansturm.an) this.ansturm.tick(dt);
  }

  bild(dt, ticks) {
    const s = this.spieler, k = this.kamera;
    const alpha = this.rest / TAKT;
    if (this.modus !== 'menue') {
      const p = (this._p ||= new THREE.Vector3()).lerpVectors(s.vorher, s.pos, Math.min(1, alpha));
      s.stufenVersatz *= Math.exp(-dt * 14);
      k.position.set(p.x, p.y + s.augeHoehe + s.stufenVersatz, p.z);
      this.ruck *= Math.exp(-dt * 9);
      const r = this.ruck, wf = wackelFaktor();
      if (s.landung) { this.nickV = (this.nickV || 0) - s.landung * 1.5 * wf; s.landung = 0; }
      { const h = Math.min(dt, 1 / 30); this.nickV = (this.nickV || 0) + (-190 * (this.nickX || 0) - 22 * (this.nickV || 0)) * h; this.nickX = (this.nickX || 0) + this.nickV * h; }
      const neig = -this.waffe.seitNeig * 0.008 * wf;
      k.position.y += this.nickX * 0.9;
      k.rotation.set(s.nick + this.waffe.kick.nick + this.nickX * 0.25 + (Math.random() - 0.5) * r, s.gier + this.waffe.kick.gier + (Math.random() - 0.5) * r, neig + (Math.random() - 0.5) * r * 0.5);
      // Sichtfeld (horizontal -> vertikal), beim Zielen enger
      const h = E.sichtfeld * DEG * (1 - (1 - this.waffe.w.zielenFov) * this.waffe.zielen);
      k.fov = 2 * Math.atan(Math.tan(h / 2) / k.aspect) / DEG; k.updateProjectionMatrix();
      if (!this.pausiert && !this.ende) {
        this.effekte.tick(dt * (this.test.zeitlupe ? 0.25 : 1));
        this.waffe.bild(dt, s, ein.dx + ein.tx / GRAD_PRO_ZAEHLUNG, ein.dy + ein.ty / GRAD_PRO_ZAEHLUNG);
        for (const b of this.bots) b.bild(dt);
        this.welt.zeit.value += dt;
        this.held.bild(dt);
        this.hud.bild(dt);
        if (this.auftrag.an) this.auftrag.bild(dt); if (this.ansturm.an) this.ansturm.bild(dt);
        this.zonenBild();
      }
      const vor = (this._vor ||= new THREE.Vector3()).set(0, 0, -1).applyQuaternion(k.quaternion);
      this.ton.hoerer(k.position, vor);
      k.updateMatrixWorld(); this.waffe.licht(dt, k);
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

// Räumen: je nach Schwierigkeit stehen besondere Gegner zwischen den Soldaten, jedes Mal woanders
function aufstellen(bots) {
  const m = (l) => l.map((t) => [Math.random(), t]).sort((a, b) => a[0] - b[0]).map((q) => q[1]), T = m(['ramme', 'schott', 'nadel']).slice(0, { leicht: 1, mittel: 1, schwer: 2 }[E.schwierigkeit] || 0), wo = m(bots.map((_, i) => i));
  return bots.map((b, i) => ({ ...b, typ: T[wo.indexOf(i)] || 'soldat' }));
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
