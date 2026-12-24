// Modus "Kern": Runden mit Ziel. Angriff legt den Zündkern an Platz A oder B, Abwehr verhindert das oder entschärft.
// Seitenwechsel nach jeder Runde, wer zuerst vier Runden hat, gewinnt.
import * as THREE from 'three';
import { E } from './einstellungen.js?v=0.11.0';
import { kernErgebnis } from './rekorde.js?v=0.11.0';
import { taste } from './eingabe.js?v=0.11.0';
import { klonen, freigeben } from './modelle.js?v=0.11.0';
import { lichtMaterial } from './material.js?v=0.11.0';
import { gegnerBauen } from './gegner.js?v=0.11.0';

export const KERN = { siege: 4, vor: 4, runde: 100, zuender: 40, legen: 3.2, entschaerfen: 6, platz: 2.6, griff: 1.7, danach: 4.5, gegner: { leicht: 3, mittel: 4, schwer: 5 } };
const $ = (id) => document.getElementById(id), V = new THREE.Vector3(), zf = (a, b) => a + Math.random() * (b - a);
const uhr = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// Bodenmarkierung: gesprühter Buchstabe im Eckrahmen
function platzBild(b) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.strokeStyle = x.fillStyle = '#f0e6d2'; x.lineWidth = 20;
  for (const [a, d] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { x.save(); x.translate(256, 256); x.scale(a, d); x.beginPath(); x.moveTo(-232, -120); x.lineTo(-232, -232); x.lineTo(-120, -232); x.stroke(); x.beginPath(); x.moveTo(-200, -84); x.lineTo(-84, -200); x.lineWidth = 10; x.stroke(); x.restore(); }
  x.font = '800 300px Bahnschrift, "DIN Alternate", "Arial Narrow", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(b, 256, 272);
  x.globalCompositeOperation = 'destination-out'; // abgelaufene Farbe
  for (let i = 0; i < 900; i++) { x.globalAlpha = 0.15 + ((i * 37) % 60) / 90; const r = 1 + ((i * 7919) % 100) / 100 * 5; x.fillRect((i * 7919) % 512, (i * 104729) % 512, r * 2, r); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export class Auftrag {
  constructor(spiel) {
    this.spiel = spiel; this.an = false; this.stand = [0, 0]; this.marken = {};
    // Bodenmarken und Kern einmal anlegen, danach nur zeigen und verstecken
    this.felder = ['A', 'B'].map((b) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), lichtMaterial(new THREE.MeshStandardMaterial({ map: platzBild(b), transparent: true, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 'probe')); m.rotation.x = -Math.PI / 2; m.receiveShadow = true; m.renderOrder = 2; m.visible = false; spiel.szene.add(m); return m; });
    this.kern = klonen('kern'); this.kern.visible = false; spiel.szene.add(this.kern);
    this.hand = new THREE.Group(); const h = klonen('kern', spiel.waffe.probe); h.traverse((o) => { if (o.isMesh) o.material.color.setScalar(1.3); }); h.scale.setScalar(0.5); this.hand.add(h); this.hand.visible = false; spiel.waffe.szene.add(this.hand);
    $('marken').innerHTML = ['A', 'B', 'K'].map((k) => `<div class="marke" data-m="${k}"><b>${k === 'K' ? '<svg viewBox="0 0 16 16"><path d="M8 1l6 3.5v7L8 15l-6-3.5v-7z" fill="currentColor"/><path d="M8 5v6M5.4 6.5l5.2 3M10.6 6.5l-5.2 3" stroke="#101214" stroke-width="1.6"/></svg>' : k}</b><i></i></div>`).join('');
    for (const el of $('marken').children) this.marken[el.dataset.m] = el;
  }

  // ---------- Ablauf ----------
  start(karte) { this.an = true; this.karte = karte; this.stand = [0, 0]; this.nr = 0; this.verlauf = []; this.angriff = true; this.rundeNeu(); }

  aus() {
    this.an = false; this.kern.visible = this.hand.visible = false; for (const f of this.felder) f.visible = false; this.spiel.spieler.gesperrt = null;
    for (const id of ['kern-stand', 'marken', 'arbeit', 'aufgabe', 'ansage']) $(id).classList.add('aus'); document.body.classList.remove('kann-nutzen'); $('runde-info').classList.remove('eilig');
  }

  rundeNeu() {
    const sp = this.spiel, K = this.karte.kern; this.nr++; if (this.nr > 1) this.angriff = !this.angriff;
    const seite = this.angriff ? K.angriff : K.abwehr, gegen = this.angriff ? K.abwehr : K.angriff, n = KERN.gegner[E.schwierigkeit] || 4;
    const los = seite.start[Math.floor(Math.random() * seite.start.length)];
    sp.feldNeu(this.karte, [], los[0], los[1], los[2]);
    const W = sp.welt; this.plaetze = {}; ['A', 'B'].forEach((b, i) => { const [x, z] = K[b], y = W.boden(x, z, 0.1, (K[b][2] ?? 0) + 1); const p = this.plaetze[b] = new THREE.Vector3(x, y, z), f = this.felder[i]; f.position.copy(p).y += 0.012; f.visible = true; W.proben.setzen(f.material.userData.probe, x, y + 0.4, z); });
    const sonder = ['ramme', 'schott', 'nadel'].sort(() => Math.random() - 0.5).slice(0, { leicht: 0, mittel: 1, schwer: 2 }[E.schwierigkeit] ?? 1);
    const orte = [...gegen.bots].sort(() => Math.random() - 0.5).slice(0, n); for (const pos of orte) sp.bots.push(gegnerBauen(sp, { pos, route: [], typ: sp.bots.length < 2 ? 'soldat' : sonder.pop() || 'soldat' }));
    sp.zonenAufbauen(); for (const b of sp.bots) { b.zielGier = b.gier = Math.atan2(-(this.plaetze.A.x - b.pos.x), -(this.plaetze.A.z - b.pos.z)); }
    this.phase = 'vor'; this.t = KERN.vor; this.fortschritt = 0; this.halb = false; this.legtGerade = null; this.traeger = null; this.liegt = null; this.gelegt = null; this.entschaerfer = null; this.planUhr = 0; this.piepUhr = 0; this.letzteSek = 0;
    this.kern.visible = this.hand.visible = false; sp.held.punkt(); $('tod').classList.add('aus');
    for (const id of ['kern-stand', 'marken', 'aufgabe']) $(id).classList.remove('aus'); $('arbeit').classList.add('aus');
    $('stand-du').textContent = this.stand[0]; $('stand-sie').textContent = this.stand[1];
    this.ansage(`RUNDE ${this.nr} · ${this.angriff ? 'ANGRIFF' : 'ABWEHR'}`, this.angriff ? 'Leg den Kern an Platz A oder B' : 'Halte A und B, entschärfe den Kern', KERN.vor + 0.6, '');
    if (this.angriff) this.abwehrEinteilen(); else this.angriffPlanen();
    sp.spieler.gesperrt = 'warten';
  }

  ansage(titel, text, dauer, art) { const a = $('ansage'); a.className = art; a.innerHTML = '<div></div><small></small>'; a.firstChild.textContent = titel; a.lastChild.textContent = text; clearTimeout(this.ansageUhr); this.ansageUhr = setTimeout(() => a.classList.add('aus'), dauer * 1000); }

  rundeAus(sieg, grund) {
    if (this.phase === 'aus') return; const sp = this.spiel; this.phase = 'aus'; this.t = KERN.danach; this.stand[sieg ? 0 : 1]++; this.verlauf.push(sieg); this.fortschritt = 0; $('arbeit').classList.add('aus'); this.hand.visible = this.kann = false; document.body.classList.remove('kann-nutzen'); sp.spieler.gesperrt = null;
    $('stand-du').textContent = this.stand[0]; $('stand-sie').textContent = this.stand[1]; if (sieg) sp.held.punkt();
    this.ansage(sieg ? 'RUNDE GEWONNEN' : 'RUNDE VERLOREN', grund, KERN.danach, sieg ? 'sieg' : 'niederlage'); sp.ton.spielen(sieg ? 'sieg' : 'niederlage', { laut: 0.7, streu: 0 });
  }

  spielerTot() { $('tod').classList.remove('aus'); this.rundeAus(false, 'Du wurdest ausgeschaltet'); }

  // ---------- Bots einteilen ----------
  // Deckungsplätze um einen Punkt, mit Blick auf den Weg, auf dem die anderen kommen
  posten(p, n, von) {
    const W = this.spiel.welt, frei = W.wegpunkte.filter((w) => Math.abs(w.y - p.y) < 3.2 && Math.hypot(w.x - p.x, w.z - p.z) < 10 && Math.hypot(w.x - p.x, w.z - p.z) > 1.2 && !(this.vergeben || []).includes(w)).map((w) => ({ w, k: (w.deckung ? 0 : 5) + Math.random() * 6 })).sort((a, b) => a.k - b.k).slice(0, n);
    const weg = W.weg(W.naechsterWegpunkt(von.x, W.boden(von.x, von.z, 0.1, this.karte.decke - 1), von.z), W.naechsterWegpunkt(p.x, p.y, p.z)) || [];
    return frei.map(({ w }) => {
      (this.vergeben ||= []).push(w); const auge = new THREE.Vector3(w.x, w.y + 1.6, w.z); let blick = p;
      for (const q of weg) { const z = new THREE.Vector3(q.x, q.y + 1.4, q.z); if (z.distanceTo(auge) < 22 && z.distanceTo(auge) > 3 && W.sicht(auge, z)) { blick = z; break; } }
      return { art: 'halten', ziel: new THREE.Vector3(w.x, w.y, w.z), blick, tempo: 3.2 };
    });
  }
  abwehrEinteilen() {
    const B = this.spiel.bots, [x, z] = this.karte.kern.angriff.start[0]; this.vergeben = []; const a = Math.random() < 0.5 ? 'A' : 'B', b = a === 'A' ? 'B' : 'A', na = Math.ceil(B.length / 2);
    const P = [...this.posten(this.plaetze[a], na, { x, z }), ...this.posten(this.plaetze[b], B.length - na, { x, z })]; B.forEach((bot, i) => { bot.auftragSetzen(P[i] || P[0]); bot.wechselUhr = zf(12, 24); });
  }
  angriffPlanen() {
    const B = this.spiel.bots, zf1 = Math.random(); this.zielPlatz = zf1 < 0.5 ? 'A' : 'B'; const p = this.plaetze[this.zielPlatz], neben = this.plaetze[this.zielPlatz === 'A' ? 'B' : 'A']; this.vergeben = [];
    const [sx, sz] = this.karte.kern.abwehr.start[0], P = this.posten(p, B.length, { x: sx, z: sz }), taeusch = B.length > 3 && Math.random() < 0.45;
    B.forEach((bot, i) => {
      bot.verzug = KERN.vor + 0.4 + i * 0.7 + (i === 0 ? 2.2 : 0);
      if (i === 0) { this.traegerSetzen(bot); return; }
      bot.auftragSetzen(taeusch && i === B.length - 1 ? { art: 'halten', ziel: neben.clone(), blick: p, tempo: 4 } : { ...(P[i] || P[0]), tempo: 3.8 });
    });
  }
  traegerSetzen(bot) {
    this.traeger = bot; this.liegt = null; const p = this.plaetze[this.zielPlatz]; bot.auftragSetzen({ art: 'legen', ziel: p.clone().add(new THREE.Vector3(zf(-0.8, 0.8), 0, zf(-0.8, 0.8))), blick: p, tempo: 3.7 });
    bot.p.rumpf.add(this.kern); this.kern.position.set(0, 0.16, 0.34); this.kern.rotation.set(0, 0, 0); this.kern.scale.setScalar(0.95); this.kern.visible = true;
  }
  kernAuf(p) { this.spiel.szene.add(this.kern); this.kern.position.copy(p); this.kern.rotation.set(0, Math.random() * 6, 0); this.kern.scale.setScalar(1); this.kern.visible = true; const W = this.spiel.welt; W.proben.setzen(this.kern.userData.probe, p.x, p.y + 0.3, p.z); }

  // Etwa jede Sekunde nachdenken: wer holt, wer legt, wer entschärft, wer wechselt die Stellung
  planen() {
    const sp = this.spiel, B = sp.bots.filter((b) => !b.tot); if (!B.length) return; const nah = (p) => B.reduce((a, b) => (b.pos.distanceTo(p) < a.pos.distanceTo(p) ? b : a));
    const frei = (b) => { if (b.zustand !== 'wache' && !(b.sieht && b.erkannt)) { b.zustand = 'wache'; b.pfad = null; if (b.deckung) { b.deckung.besetzt = null; b.deckung = null; } } };
    const stur = (b) => { frei(b); if (b.zustand !== 'wache') { b.zustand = 'wache'; b.pfad = null; if (b.deckung) { b.deckung.besetzt = null; b.deckung = null; } } b.stur = true; };
    for (const b of B) b.stur = false;
    if (!this.angriff) {
      if (this.phase === 'lauf') {
        if (this.traeger && (this.t < 50 || this.traeger.pos.distanceTo(this.plaetze[this.zielPlatz]) < 7 && !this.traeger.sieht)) stur(this.traeger);
        if (!this.traeger && this.liegt) { const b = nah(this.liegt); if (!b.auftrag || b.auftrag.art !== 'holen') b.auftragSetzen({ art: 'holen', ziel: this.liegt.clone(), blick: this.liegt, tempo: 4 }); if (this.t < 50) stur(b); else frei(b); }
        else if (this.traeger && Math.random() < 0.5) frei(this.traeger);
        for (const b of B) if (b !== this.traeger && !b.sieht && Math.random() < 0.25) frei(b); // nicht ewig in Deckung bleiben
      } else if (this.phase === 'gelegt' && !this.bewacht) { this.bewacht = true; this.vergeben = []; const P = this.posten(this.gelegt, B.length, sp.spieler.pos); B.forEach((b, i) => b.auftragSetzen(P[i] || { art: 'halten', ziel: this.gelegt.clone(), blick: sp.spieler.pos.clone(), tempo: 3.6 })); }
    } else if (this.phase === 'lauf') {
      for (const b of B) { b.wechselUhr -= 1; if (b.wechselUhr <= 0 && b.zustand === 'wache' && b.auftrag) { b.wechselUhr = zf(14, 26); const p = this.plaetze[this.plaetze.A.distanceTo(b.pos) < this.plaetze.B.distanceTo(b.pos) ? 'A' : 'B'], s = this.karte.kern.angriff.start[0]; this.vergeben = B.map((q) => q.auftrag && sp.welt.naechsterWegpunkt(q.auftrag.ziel.x, q.auftrag.ziel.y, q.auftrag.ziel.z)); const [n] = this.posten(p, 1, { x: s[0], z: s[1] }); if (n) b.auftragSetzen(n); } }
    } else if (this.phase === 'gelegt') {
      if (!this.entschaerfer || this.entschaerfer.tot) { this.entschaerfer = nah(this.gelegt); this.entschaerfer.auftragSetzen({ art: 'entschaerfen', ziel: this.gelegt.clone().add(V.set(zf(-1, 1), 0, zf(-1, 1)).normalize().multiplyScalar(0.8)), blick: this.gelegt.clone(), tempo: 4.4 }); }
      for (const b of B) if (b !== this.entschaerfer && (!b.auftrag || !b.auftrag.zumKern)) { const [n] = this.posten(this.gelegt, 1, { x: sp.spieler.pos.x, z: sp.spieler.pos.z }); if (n) b.auftragSetzen({ ...n, tempo: 4.2, zumKern: true }); }
      if (this.t < 27) stur(this.entschaerfer); else if (Math.random() < 0.4) frei(this.entschaerfer);
    }
  }

  // ---------- fester Takt ----------
  tick(dt) {
    const sp = this.spiel, s = sp.spieler, B = sp.bots; this.t -= dt;
    if (this.phase === 'aus') { if (this.t <= 0) { if (Math.max(...this.stand) >= KERN.siege) this.fertig(); else this.rundeNeu(); } return; }
    if (this.phase === 'vor') {
      const n = Math.ceil(this.t); if (n !== this.letzteSek && n <= 3 && n > 0) sp.ton.spielen('uhr', { laut: 0.35, streu: 0 }); this.letzteSek = n;
      if (this.t <= 0) { this.phase = 'lauf'; this.t = KERN.runde; s.gesperrt = null; sp.ton.spielen('uhr', { laut: 0.5, streu: 0, tonhoehe: 1.5 }); }
      return;
    }
    this.planUhr -= dt; if (this.planUhr <= 0) { this.planUhr = 1; this.planen(); }
    // Kern unterwegs oder gefallen
    if (this.traeger && this.traeger.tot) { const p = this.traeger.pos.clone(); p.y = sp.welt.boden(p.x, p.z, 0.1, p.y + 0.5); this.traeger = null; this.liegt = p; this.kernAuf(p); sp.ton.spielen('einschlagMetall', { pos: p, laut: 0.7, tonhoehe: 0.6 }); sp.hud.meldung('Kern ist gefallen'); }
    if (this.liegt) { const b = B.find((q) => !q.tot && q.auftrag && q.auftrag.art === 'holen' && q.pos.distanceTo(this.liegt) < 1); if (b) { this.traegerSetzen(b); sp.hud.meldung('Gegner haben den Kern wieder'); } }

    // Wer arbeitet am Kern?
    const legt = this.phase === 'lauf' && this.angriff, platz = legt && s.amBoden && ['A', 'B'].find((k) => Math.hypot(s.pos.x - this.plaetze[k].x, s.pos.z - this.plaetze[k].z) < KERN.platz && Math.abs(s.pos.y - this.plaetze[k].y) < 0.6);
    const kann = !s.tot && !s.zugAktiv && !sp.held.aktiv() && (platz || this.phase === 'gelegt' && !this.angriff && s.amBoden && s.pos.distanceTo(this.gelegt) < KERN.griff);
    if (this.kann !== !!kann) { this.kann = !!kann; document.body.classList.toggle('kann-nutzen', this.kann); }
    const ich = kann && taste('nutzen'); s.gesperrt = ich ? 'arbeit' : null; this.hand.visible = !!(ich && legt);
    const bot = B.find((b) => !b.tot && b.arbeitet), werk = ich ? (legt ? 'legen' : 'entschaerfen') : bot ? bot.arbeitet : null;
    if (werk) {
      const dauer = werk === 'legen' ? KERN.legen : KERN.entschaerfen; if (this.fortschritt === 0) { sp.ton.spielen('einrasten', { pos: ich ? undefined : bot.pos, laut: 0.7, tonhoehe: 0.8 }); if (ich) sp.geraeusch(s.pos, 18, 'schritt'); }
      this.fortschritt += dt / dauer; this.tickUhr = (this.tickUhr || 0) - dt; if (this.tickUhr <= 0) { this.tickUhr = 0.38; sp.ton.spielen('leer', { pos: ich ? undefined : bot.pos, laut: 0.5, tonhoehe: 0.9 + this.fortschritt * 0.5, ref: 5 }); }
      if (werk === 'entschaerfen' && this.fortschritt >= 0.5) this.halb = true;
      if (this.fortschritt >= 1) { if (werk === 'legen') this.legen(ich ? s.pos : bot.pos, ich ? s.gier : bot.gier, platz || this.zielPlatz); else { this.kernStill = true; sp.ton.spielen('kernAus', { pos: this.gelegt, laut: 0.9, ref: 6 }); this.rundeAus(!!ich, ich ? 'Kern entschärft' : 'Die Gegner haben entschärft'); if (ich) sp.held.punkt(); } return; }
    } else this.fortschritt = werk === null && this.phase === 'gelegt' && this.halb ? 0.5 : 0;

    // Gelegter Kern: piept schneller, blinkt, geht hoch
    if (this.phase === 'gelegt') {
      const k = 1 - this.t / KERN.zuender; this.piepUhr -= dt;
      if (this.piepUhr <= 0) { this.piepUhr = Math.max(0.12, 1.0 * (1 - k) ** 1.15); const p = V.copy(this.gelegt).setY(this.gelegt.y + 0.5).clone(); sp.ton.spielen('kernPiep', { pos: p, laut: 0.9, ref: 7, streu: 0, tonhoehe: 1 + k * 0.35, hall: 0.4 }); sp.effekte.schein(p, 0.9, [1.5, 0.75, 0.15], 0.14); sp.effekte.licht(p, 0xffa030, 3.5, 5, 0.14); }
      if (this.t <= 0) return this.hochgehen();
    }
    const leben = B.filter((b) => !b.tot).length;
    if (leben === 0 && (this.angriff || this.phase === 'lauf')) return this.rundeAus(true, 'Alle Gegner ausgeschaltet');
    if (this.phase === 'lauf' && this.t <= 0) this.rundeAus(!this.angriff, 'Zeit abgelaufen');
  }

  legen(pos, gier, platz) {
    const sp = this.spiel, p = new THREE.Vector3(pos.x - Math.sin(gier) * 0.55, 0, pos.z - Math.cos(gier) * 0.55); p.y = sp.welt.boden(p.x, p.z, 0.05, pos.y + 0.4); if (!(Math.abs(p.y - pos.y) < 0.4)) p.copy(pos);
    this.gelegt = p; this.traeger = null; this.liegt = null; this.phase = 'gelegt'; this.t = KERN.zuender; this.fortschritt = 0; this.halb = false; this.bewacht = false; this.entschaerfer = null; this.kernAuf(p); this.planUhr = 0; this.spiel.spieler.gesperrt = null; this.hand.visible = false;
    for (const b of sp.bots) if (b.arbeitet) b.arbeitet = null;
    sp.ton.spielen('kernAn', { pos: p, laut: 1, ref: 10 }); for (let i = 0; i < 12; i++) { const w = i / 12 * 6.283; sp.effekte.staub(V.set(p.x + Math.cos(w) * 0.25, p.y + 0.06, p.z + Math.sin(w) * 0.25).clone(), new THREE.Vector3(Math.cos(w) * 2.2, 0.4, Math.sin(w) * 2.2), [0.6, 0.59, 0.56], { leben: 0.9, groesse: 0.2, alpha: 0.4, zieh: 3 }); }
    if (this.angriff) sp.held.punkt();
    this.ansage(`KERN LIEGT AN ${platz}`, this.angriff ? 'Beschütze ihn, bis er zündet' : 'Entschärfe ihn', 2.6, this.angriff ? 'sieg' : 'niederlage');
    if (this.angriff) sp.geraeusch(p, 999, 'kern', { weg: true }); // alle hören, wo er liegt
  }

  hochgehen() {
    const sp = this.spiel, p = this.gelegt.clone().setY(this.gelegt.y + 0.5); this.kern.visible = false;
    sp.effekte.explosion(p, new THREE.Vector3(0, 1, 0), { von: [p.x - 1.6, p.y - 0.4, p.z - 1.6], bis: [p.x + 1.6, p.y + 1.6, p.z + 1.6], farbe: 0x8f8c86 }); sp.effekte.ringStart(this.gelegt, 16); sp.effekte.licht(p, 0xffa050, 130, 34, 0.7);
    sp.ton.spielen('explosion', { pos: p, laut: 1.15, ref: 12, hall: 1 }); const d = sp.spieler.pos.distanceTo(p); sp.kameraRuck(Math.max(0.01, 0.08 * (1 - d / 40)));
    for (const b of sp.bots) if (!b.tot && b.pos.distanceTo(p) < 9) b.treffer(500, 'rumpf', V.subVectors(b.pos, p).normalize().clone(), b.pos.clone().setY(b.pos.y + 1.2), false);
    this.gelegt = null; this.rundeAus(this.angriff, this.angriff ? 'Der Kern hat gezündet' : 'Der Kern ist hochgegangen');
  }

  fertig() {
    const sp = this.spiel, sieg = this.stand[0] > this.stand[1], s = sp.statistik; sp.ende = true; sp.ein.aktiv = false; $('ansage').classList.add('aus'); $('tod').classList.add('aus');
    $('ende-titel').textContent = sieg ? 'SIEG' : 'NIEDERLAGE'; $('ende-neu').textContent = 'Nochmal'; const q = s.schuesse ? Math.round(s.treffer / s.schuesse * 100) : 0;
    $('ende-werte').innerHTML = `<span>Runden</span><span>${this.stand[0]} : ${this.stand[1]}</span><span>Gegner ausgeschaltet</span><span>${s.kills}</span><span>Trefferquote</span><span>${q} %</span><span>Erlittener Schaden</span><span>${Math.round(s.erlitten)}</span><span>Schwierigkeit</span><span>${{ leicht: 'Leicht', mittel: 'Mittel', schwer: 'Schwer' }[E.schwierigkeit]}</span>`;
    $('ende-konto').textContent = ''; if (!Object.values(sp.test).some(Boolean)) kernErgebnis(E, sieg); sp.endeZeigen();
  }

  // ---------- je Bild ----------
  bild(dt) {
    const sp = this.spiel, s = sp.spieler;
    if (this.traeger) { sp.welt.proben.setzen(this.kern.userData.probe, this.traeger.pos.x, this.traeger.pos.y + 1.2, this.traeger.pos.z, 0.2); }
    // Uhr und Stand
    const el = $('runde-zeit'), eilig = this.phase === 'gelegt' || this.phase === 'lauf' && this.t < 15; const t = this.phase === 'gelegt' && !this.angriff ? 'KERN' : this.phase === 'gelegt' ? 'KERN ' + Math.ceil(Math.max(0, this.t)) : this.phase === 'aus' ? '–' : uhr(Math.max(0, Math.ceil(this.t))); if (el.textContent !== t) el.textContent = t; $('runde-info').classList.toggle('eilig', eilig);
    // Marken in der Welt
    const zeig = (k, p, an) => {
      const m = this.marken[k]; m.classList.toggle('aus', !an); if (!an) return; V.set(p.x, p.y + 1.15, p.z).project(sp.kamera); const hinten = V.z > 1; let x = V.x, y = V.y; if (hinten) { x = -x; y = -1; }
      const am = hinten || Math.abs(x) > 0.92 || Math.abs(y) > 0.80; if (am) { const f = Math.max(Math.abs(x) / 0.92, Math.abs(y) / 0.72, 1e-3); x /= f; y /= f; } m.style.transform = `translate(${((x + 1) / 2 * sp.breite).toFixed(1)}px, ${((1 - y) / 2 * sp.hoehe).toFixed(1)}px) translate(-50%, -50%)`; m.classList.toggle('rand', am);
      const d = Math.round(s.pos.distanceTo(p)) + ' m'; if (m._d !== d) { m._d = d; m.lastChild.textContent = d; } m.classList.toggle('nah', s.pos.distanceTo(p) < 3 || sp.waffe.zielen > 0.5);
    };
    const offen = this.phase === 'vor' || this.phase === 'lauf'; zeig('A', this.plaetze.A, offen); zeig('B', this.plaetze.B, offen); const k = this.gelegt || this.liegt; zeig('K', k || s.pos, !!k && this.phase !== 'aus');
    // Fortschritt und Aufforderung
    const werk = this.fortschritt > 0 && (s.gesperrt === 'arbeit' || this.angriff && this.phase === 'gelegt'); $('arbeit').classList.toggle('aus', !werk);
    if (werk) { $('arbeit-text').textContent = s.gesperrt !== 'arbeit' ? 'GEGNER ENTSCHÄRFT' : this.angriff ? 'KERN WIRD GELEGT' : 'KERN WIRD ENTSCHÄRFT'; $('arbeit-balken').style.transform = `scaleX(${Math.min(1, this.fortschritt).toFixed(3)})`; $('arbeit').classList.toggle('gefahr', s.gesperrt !== 'arbeit'); }
    const a = $('aufgabe'), txt = this.kann && !werk ? `${!sp.ein.touch ? 'F halten · ' : 'Hand halten · '}${this.angriff ? 'Kern legen' : 'Entschärfen'}` : ''; if (a._t !== txt) { a._t = txt; a.textContent = txt.replace('F halten', sp.hud.taste('nutzen') + ' halten'); }
    if (this.hand.visible) { const f = this.fortschritt; this.hand.position.set(Math.sin(f * 40) * 0.003, -0.30 + 0.05 * Math.min(1, f * 8), -0.52); this.hand.rotation.set(0.45, 0.5 + f * 0.5, 0); }
  }
}
