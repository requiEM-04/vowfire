// Menüs: Hauptmenü, Pause, Einstellungen, Steuerung, Rundenende, Testtafel, Helden-Vorschau
import * as THREE from 'three';
import { E, speichern, cmPro360, TASTEN_NAMEN, zuruecksetzen } from './einstellungen.js?v=0.4.3';
import { ein, fangen } from './eingabe.js?v=0.4.3';
import { klonen } from './modelle.js?v=0.4.3';
import { HAUER } from './waffen_daten.js?v=0.4.3';
import * as konto from './konto.js?v=0.4.3';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = (id) => document.getElementById(id);
const SCHIRME = ['menue', 'pause', 'einstellungen', 'steuerung', 'ende', 'konto'];

function codeName(c) {
  return ({ Space: 'Leertaste', ControlLeft: 'Strg links', ControlRight: 'Strg rechts', ShiftLeft: 'Umschalt links', ShiftRight: 'Umschalt rechts', AltLeft: 'Alt' })[c] || c.replace(/^Key/, '').replace(/^Digit/, '');
}

export class Menue {
  constructor(spiel) {
    this.spiel = spiel; this.zurueckZu = 'menue'; this.reiter = 'maus';
    document.querySelectorAll('[data-akt]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); this.aktion(b.dataset.akt, b); }));
    $('schwierigkeit').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { E.schwierigkeit = b.dataset.w; speichern(); this.schwierigkeitZeigen(); }));
    this.schwierigkeitZeigen();
    document.querySelectorAll('.reiter button').forEach((b) => b.addEventListener('click', () => { this.reiter = b.dataset.reiter; this.einstBauen(); }));
    $('fang-hinweis').addEventListener('click', () => { $('fang-hinweis').classList.add('aus'); fangen(); });
    $('leinwand').addEventListener('click', () => { if (this.spiel.modus !== 'menue' && this.spiel.modus !== 'leistung' && !ein.gefangen && !this.spiel.ende && !SCHIRME.some((s) => this.offen(s))) fangen(); });
    addEventListener('keydown', (e) => { if (e.code === 'F2') { e.preventDefault(); this.testtafel(); } });
    this.vorschauBauen();
    this.kontoStarten();
  }

  offen(id) { return !$(id).classList.contains('aus'); }
  zeigen(id) { for (const s of SCHIRME) $(s).classList.toggle('aus', s !== id && !(id === 'einstellungen' && s === this.zurueckZu && false)); if (id === 'menue') $('hud').classList.add('aus'); }
  alleZu() { for (const s of SCHIRME) $(s).classList.add('aus'); }

  schwierigkeitZeigen() { $('schwierigkeit').querySelectorAll('button').forEach((b) => b.classList.toggle('an', b.dataset.w === E.schwierigkeit)); }

  aktion(a) {
    const sp = this.spiel; sp.ton.starten();
    if (a === 'spielen') sp.modusStart('raeumen');
    else if (a === 'stand') sp.modusStart('stand');
    else if (a === 'leistung') sp.leistung.start();
    else if (a === 'konto') { this.zurueckZu = 'menue'; this.zeigen('konto'); this.kontoZeigen(); }
    else if (a === 'einstellungen') { this.zurueckZu = this.offen('pause') ? 'pause' : 'menue'; this.zeigen('einstellungen'); this.einstBauen(); }
    else if (a === 'steuerung') { this.zurueckZu = 'menue'; this.zeigen('steuerung'); }
    else if (a === 'zurueck') { speichern(); this.zeigen(this.zurueckZu); }
    else if (a === 'weiter') sp.weiter();
    else if (a === 'neustart' && sp.modus === 'leistung') sp.leistung.start();
    else if (a === 'neustart') sp.modusStart(sp.modus === 'menue' ? 'raeumen' : sp.modus);
    else if (a === 'menue') sp.zumMenue();
  }

  // ---------- Konto ----------
  kontoStarten() {
    const los = async (neu) => {
      const fehler = $('konto-fehler'); fehler.textContent = '';
      $('konto-anmelden').disabled = $('konto-neu').disabled = true;
      try { await konto.anmelden($('konto-name').value, $('konto-pw').value, neu); $('konto-pw').value = ''; this.kontoZeigen(); }
      catch (e) { fehler.textContent = e.message; }
      finally { $('konto-anmelden').disabled = $('konto-neu').disabled = false; }
    };
    $('konto-anmelden').addEventListener('click', () => los(false));
    $('konto-neu').addEventListener('click', () => los(true));
    $('konto-pw').addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') los(false); });
    $('konto-name').addEventListener('keydown', (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter') $('konto-pw').focus(); });
    $('konto-abmelden').addEventListener('click', async () => { await konto.abmelden(); this.kontoZeigen(); });
    this.kontoZeile();
    if (konto.gemerkt()) konto.sitzung().then(() => this.kontoZeile());
  }

  kontoZeile() {
    const ich = konto.angemeldet(), z = $('konto-zeile');
    z.innerHTML = ich ? `Angemeldet als <b></b>` : 'Gast · Werte werden nicht gespeichert';
    if (ich) z.querySelector('b').textContent = ich.name;
  }

  async kontoZeigen() {
    this.kontoZeile();
    const ich = konto.angemeldet();
    $('konto-aus').classList.toggle('aus', !!ich); $('konto-an').classList.toggle('aus', !ich);
    if (!ich) { setTimeout(() => $('konto-name').focus(), 0); return; }
    $('konto-wer').textContent = ich.name;
    const raster = $('konto-werte'), liste = $('konto-runden');
    raster.innerHTML = '<div><small>Lädt …</small></div>'; liste.innerHTML = '';
    let d;
    try { d = await konto.werteLaden(); } catch (e) { raster.innerHTML = ''; const f = document.createElement('div'); f.textContent = e.message; raster.append(f); return; }
    const w = d?.werte || {}, n = (x) => Number(x || 0);
    const zeit = (s) => (s == null ? '–' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);
    const quote = n(w.schuesse) ? Math.round(n(w.treffer) / n(w.schuesse) * 100) + ' %' : '–';
    const kq = n(w.treffer) ? Math.round(n(w.kopf) / n(w.treffer) * 100) + ' %' : '–';
    const b = w.bestzeit || {};
    const felder = [['Runden', n(w.runden)], ['Geräumt', n(w.siege)], ['Ausgeschaltet', n(w.tode)], ['Gegner besiegt', n(w.kills)],
      ['Trefferquote', quote], ['Kopfschüsse', kq], ['Spielzeit', n(w.spielzeit) >= 3600 ? `${Math.floor(n(w.spielzeit) / 3600)} h ${Math.round(n(w.spielzeit) % 3600 / 60)} min` : `${Math.ceil(n(w.spielzeit) / 60)} min`], ['Schaden erlitten', Math.round(n(w.erlitten))],
      ['Bestzeit Leicht', zeit(b.leicht)], ['Bestzeit Mittel', zeit(b.mittel)], ['Bestzeit Schwer', zeit(b.schwer)], ['Schüsse', n(w.schuesse)]];
    raster.innerHTML = '';
    for (const [k, v] of felder) { const el = document.createElement('div'); el.innerHTML = '<small></small><b></b>'; el.querySelector('small').textContent = k; el.querySelector('b').textContent = v; raster.append(el); }
    const runden = d?.runden || [];
    if (!runden.length) liste.innerHTML = '<div class="leise">Noch keine Runde gespeichert. Spiel eine Runde Räumen.</div>';
    for (const r of runden) {
      const x = r.werte || {}, el = document.createElement('div');
      const wann = new Date(r.zeit).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      el.innerHTML = `<span></span><span class="${x.sieg ? 'sieg' : 'tod'}">${x.sieg ? 'Geräumt' : 'Ausgeschaltet'}</span><span>${zeit(x.dauer)}</span><span></span>`;
      el.children[0].textContent = wann;
      el.children[3].textContent = `${n(x.kills)}/5 Gegner · ${x.schwierigkeit === 'leicht' ? 'Leicht' : x.schwierigkeit === 'schwer' ? 'Schwer' : 'Mittel'}`;
      liste.append(el);
    }
  }

  // ---------- Einstellungen ----------
  einstBauen() {
    document.querySelectorAll('.reiter button').forEach((b) => b.classList.toggle('an', b.dataset.reiter === this.reiter));
    const box = $('einst-inhalt'); box.innerHTML = '';
    const zeile = (titel, el, wert) => { const z = document.createElement('div'); z.className = 'einst-zeile'; const t = document.createElement('span'); t.textContent = titel; z.append(t, el); const w = document.createElement('span'); w.className = 'wert'; if (wert) w.textContent = wert(); z.append(w); box.append(z); return w; };
    const regler = (titel, min, max, schritt, get, set, fmt) => {
      const r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.step = schritt; r.value = get();
      const w = zeile(titel, r, () => fmt(get()));
      r.addEventListener('input', () => { set(parseFloat(r.value)); w.textContent = fmt(get()); speichern(); this.nachAenderung(); });
    };
    const wahl = (titel, opts, get, set) => {
      const u = document.createElement('div'); u.className = 'umschalter';
      for (const [w, n] of opts) { const b = document.createElement('button'); b.textContent = n; b.classList.toggle('an', get() === w); b.addEventListener('click', () => { set(w); speichern(); this.nachAenderung(); this.einstBauen(); }); u.append(b); }
      zeile(titel, u);
    };
    if (this.reiter === 'maus') {
      regler('Maus-Empfindlichkeit', 0.05, 5, 0.01, () => E.empfindlichkeit, (v) => { E.empfindlichkeit = v; }, (v) => `${v.toFixed(3)} · ${cmPro360(v).toFixed(1)} cm/360°`);
      const feld = document.createElement('input'); feld.type = 'number'; feld.min = 0.01; feld.max = 10; feld.step = 0.001; feld.value = E.empfindlichkeit;
      feld.style.cssText = 'width:110px;background:#222428;color:#eee;border:1px solid rgba(255,255,255,.15);padding:4px;border-radius:0';
      feld.addEventListener('change', () => { const v = parseFloat(feld.value); if (v > 0) { E.empfindlichkeit = v; speichern(); this.einstBauen(); } });
      zeile('Genauen Wert eingeben', feld);
      regler('Zielen-Empfindlichkeit', 0.3, 1.5, 0.01, () => E.zielEmpfindlichkeit, (v) => { E.zielEmpfindlichkeit = v; }, (v) => `× ${v.toFixed(2)}`);
      regler('Sichtfeld (horizontal)', 80, 110, 1, () => E.sichtfeld, (v) => { E.sichtfeld = v; }, (v) => `${v}°`);
      wahl('Schadenszahlen', [[true, 'An'], [false, 'Aus']], () => E.zahlen, (v) => { E.zahlen = v; });
      const leise = document.createElement('p'); leise.className = 'leise'; leise.textContent = 'cm/360° gilt für eine Maus mit 800 DPI. Das Spiel liest die Maus roh, ohne Beschleunigung.'; box.append(leise);
    } else if (this.reiter === 'kreuz') {
      const k = E.kreuz;
      const vor = document.createElement('canvas'); vor.id = 'kreuz-vorschau'; vor.width = vor.height = 120; box.append(vor);
      const zeichnen = () => this.spiel.hud.kreuzZeichnen(0, vor.getContext('2d'), 120);
      this.nachAenderung = () => { zeichnen(); this.spiel.hud.letzteAusbreitung = -1; };
      const farbe = document.createElement('input'); farbe.type = 'color'; farbe.value = k.farbe; farbe.addEventListener('input', () => { k.farbe = farbe.value; speichern(); this.nachAenderung(); }); zeile('Farbe', farbe);
      regler('Länge', 0, 16, 1, () => k.laenge, (v) => { k.laenge = v; }, (v) => v);
      regler('Abstand', 0, 16, 1, () => k.abstand, (v) => { k.abstand = v; }, (v) => v);
      regler('Dicke', 1, 6, 1, () => k.dicke, (v) => { k.dicke = v; }, (v) => v);
      wahl('Mittelpunkt', [[true, 'An'], [false, 'Aus']], () => k.punkt, (v) => { k.punkt = v; });
      wahl('Umriss', [[true, 'An'], [false, 'Aus']], () => k.umriss, (v) => { k.umriss = v; });
      wahl('Bewegt sich mit Streuung', [[true, 'An'], [false, 'Aus']], () => k.dynamisch, (v) => { k.dynamisch = v; });
      zeichnen(); return;
    } else if (this.reiter === 'ton') {
      wahl('Ton', [[true, 'An'], [false, 'Aus']], () => E.ton, (v) => { E.ton = v; });
      regler('Lautstärke', 0, 1, 0.01, () => E.lautstaerke, (v) => { E.lautstaerke = v; }, (v) => `${Math.round(v * 100)} %`);
    } else if (this.reiter === 'bild') {
      wahl('Grafikstufe', [['leicht', 'Leicht'], ['mittel', 'Mittel'], ['hoch', 'Hoch']], () => E.grafik, (v) => { E.grafik = v; });
      wahl('Blitze', [['voll', 'Voll'], ['gedaempft', 'Gedämpft']], () => E.blitze, (v) => { E.blitze = v; });
      wahl('Wackeln', [['voll', 'Voll'], ['halb', 'Halb'], ['aus', 'Aus']], () => E.wackeln, (v) => { E.wackeln = v; });
      wahl('Bilder/s anzeigen', [[true, 'An'], [false, 'Aus']], () => E.fpsZeigen, (v) => { E.fpsZeigen = v; });
      const leise = document.createElement('p'); leise.className = 'leise'; leise.textContent = 'Wackeln betrifft Kamera-Ruck, Rückstoß-Wackeln und Treffer-Ruck. Blitze gedämpft halbiert Mündungsfeuer und Lichtblitze.'; box.append(leise);
    } else if (this.reiter === 'tasten') {
      for (const [akt, name] of Object.entries(TASTEN_NAMEN)) {
        const b = document.createElement('button'); b.className = 'taste-knopf'; b.textContent = codeName(E.tasten[akt]);
        b.addEventListener('click', () => { b.classList.add('warte'); b.textContent = 'Taste drücken …'; ein.tasteWarten = (code) => { if (code !== 'Escape') E.tasten[akt] = code; speichern(); this.einstBauen(); }; });
        zeile(name, b);
      }
      const r = document.createElement('button'); r.className = 'taste-knopf'; r.textContent = 'Alles zurücksetzen';
      r.addEventListener('click', () => { zuruecksetzen(); this.einstBauen(); this.nachAenderung(); }); box.append(r);
    }
    this.nachAenderung = () => { this.spiel.ton.lautstaerke(); this.spiel.grafikAnwenden(); this.spiel.hud.letzteAusbreitung = -1; };
  }
  nachAenderung() { }

  // ---------- Testtafel (F2) ----------
  testtafel() {
    const t = $('testtafel');
    if (!t.classList.contains('aus')) { t.classList.add('aus'); return; }
    t.classList.remove('aus'); t.innerHTML = '<div class="titel">TESTTAFEL (F2)</div>';
    const T = this.spiel.test;
    const schalter = (k, n) => { const l = document.createElement('label'); l.innerHTML = `<span>${n}</span>`; const c = document.createElement('input'); c.type = 'checkbox'; c.checked = T[k]; c.addEventListener('change', () => { T[k] = c.checked; }); l.append(c); t.append(l); };
    schalter('botsAus', 'Bots aus'); schalter('nurStehen', 'Bots nur stehen'); schalter('botsSchiessenNicht', 'Bots schießen nicht');
    schalter('unendlich', 'Unendlich Munition'); schalter('unverwundbar', 'Unverwundbar'); schalter('zeitlupe', 'Zeitlupe');
    schalter('zonen', 'Trefferzonen zeigen'); schalter('keinAbkling', 'Abklingzeiten aus'); schalter('ultiVoll', 'Ulti voll');
    const regel = (n, min, max, schritt, get, set) => { const l = document.createElement('label'); const s = document.createElement('span'); const r = document.createElement('input'); r.type = 'range'; r.min = min; r.max = max; r.step = schritt; r.value = get(); const upd = () => { s.textContent = `${n}: ${get()}`; }; upd(); r.addEventListener('input', () => { set(parseFloat(r.value)); upd(); }); l.append(s, r); t.append(l); };
    regel('Kadenz', 300, 900, 10, () => HAUER.kadenz, (v) => { HAUER.kadenz = v; });
    regel('Rumpf', 10, 80, 1, () => HAUER.schaden.rumpf, (v) => { HAUER.schaden.rumpf = v; });
    regel('Kopf', 50, 200, 1, () => HAUER.schaden.kopf, (v) => { HAUER.schaden.kopf = v; });
    regel('Beine', 10, 60, 1, () => HAUER.schaden.beine, (v) => { HAUER.schaden.beine = v; });
    regel('Kamera-Anteil', 0, 1, 0.05, () => HAUER.kameraAnteil, (v) => { HAUER.kameraAnteil = v; });
    regel('Streuung Laufen', 0, 8, 0.1, () => HAUER.streuLaufen, (v) => { HAUER.streuLaufen = v; });
    const knopf = (n, f) => { const b = document.createElement('button'); b.textContent = n; b.addEventListener('click', f); t.append(b); };
    knopf('Bots neu setzen', () => { for (const b of this.spiel.bots) b.zuruecksetzen(); });
    knopf('Runde neu', () => this.spiel.modusStart(this.spiel.modus === 'menue' ? 'raeumen' : this.spiel.modus));
  }

  // ---------- Helden-Vorschau im Menü (Werkzeuge + Gewehr auf Drehteller) ----------
  vorschauBauen() {
    const c = $('held-vorschau');
    try { this.vr = new THREE.WebGLRenderer({ canvas: c, antialias: true, alpha: true }); } catch (_) { return; }
    this.vr.outputColorSpace = THREE.SRGBColorSpace; this.vr.toneMapping = THREE.ACESFilmicToneMapping; this.vr.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.vs = new THREE.Scene(); this.vs.environment = new THREE.PMREMGenerator(this.vr).fromScene(new RoomEnvironment(), 0.04).texture; this.vk = new THREE.PerspectiveCamera(30, c.width / c.height, 0.1, 20);
    this.vk.position.set(0, 0.35, 2.3); this.vk.lookAt(0, 0.05, 0);
    this.vs.add(new THREE.HemisphereLight(0xffffff, 0x404048, 1.6));
    const d = new THREE.DirectionalLight(0xffe0c0, 2.4); d.position.set(2, 2, 2); this.vs.add(d);
    const r = new THREE.DirectionalLight(0xff8a3d, 1.6); r.position.set(-2, 0.5, -2); this.vs.add(r);
    this.teller = new THREE.Group(); this.vs.add(this.teller);
    const g = klonen('hauer'); g.scale.setScalar(1.6); g.rotation.y = Math.PI / 2; g.position.y = 0.12; this.teller.add(g);
    const teile = [['kartusche', [0.55, -0.12, 0.25], 1.6], ['bolzengeraet', [-0.55, -0.1, 0.2], 1.4], ['hammer', [0, -0.05, -0.5], 0.9], ['sprengladung', [0.1, -0.2, 0.55], 1.6]];
    for (const [n, p, s] of teile) { const m = klonen(n); m.position.set(...p); m.scale.setScalar(s); m.rotation.y = Math.random() * 6; this.teller.add(m); }
    this.vorschauZeit = 0;
  }

  bild(dt) {
    if (!this.vr || !this.offen('menue')) return;
    this.vorschauZeit += dt; this.teller.rotation.y = this.vorschauZeit * 0.35;
    this.vr.render(this.vs, this.vk);
  }
}
