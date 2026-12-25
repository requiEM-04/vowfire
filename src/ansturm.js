// Modus "Ansturm": Wellen ohne Ende, jede bringt mehr und andere Gegner. Nach jeder Welle eine von drei Verstärkungen wählen.
// Jede fünfte Welle kommt ein Koloss. Verstärkungen ändern nur Werte in "boni" (und die Waffen über waffe.anpassen), nie die Grunddaten.
import * as THREE from 'three';
import { E } from './einstellungen.js?v=0.11.1';
import { ein } from './eingabe.js?v=0.11.1';
import { gegnerBauen, TYPEN } from './gegner.js?v=0.11.1';
import { melden, holen, medaille, punkteText } from './rekorde.js?v=0.11.1';

const $ = (id) => document.getElementById(id), V = new THREE.Vector3(), zf = (a, b) => a + Math.random() * (b - a);
export const ANSTURM = { vor: 3, heilung: 60, serie: 4.5, nachruecken: [0.9, 2.2], mal: { leicht: 1, mittel: 1.5, schwer: 2 }, zugleich: { leicht: 1.7, mittel: 2, schwer: 2.6 }, erholung: [5, 7, 0.5], beute: 0.6 };

const S = (d) => `<svg viewBox="0 0 48 48" aria-hidden="true">${d}</svg>`, ST = 'fill="none" stroke="currentColor" stroke-width="3"', AK = 'fill="none" stroke="var(--akzent)" stroke-width="3"';
// max = wie oft man sie nehmen kann; nimm(b, n) trägt die Wirkung für n Stufen ein
export const STAERKEN = [
  { id: 'magazin', name: 'Trommelmagazin', text: '+30 % Schuss je Magazin', max: 3, nimm: (b, n) => { b.magazin = 1 + 0.3 * n; }, bild: S(`<path d="M14 6h20v14H14z" fill="currentColor"/><circle cx="24" cy="31" r="12" ${AK}/><circle cx="24" cy="31" r="4" fill="var(--akzent)"/>`) },
  { id: 'laden', name: 'Schnelle Hände', text: 'Nachladen 25 % kürzer', max: 2, nimm: (b, n) => { b.nachladen = 0.75 ** n; }, bild: S(`<path d="M35 14A16 16 0 1 0 40 26" ${ST}/><path d="M42 6v14H28z" fill="var(--akzent)"/><path d="M20 18h8v14h-8z" fill="currentColor"/>`) },
  { id: 'ruhe', name: 'Ruhige Hand', text: 'Streuung und Rückstoß −25 %', max: 3, nimm: (b, n) => { b.ruhe = 0.75 ** n; }, bild: S(`<path d="M24 4v12M24 32v12M4 24h12M32 24h12" ${ST}/><path d="M18 18h12v12H18z" ${AK}/>`) },
  { id: 'schaden', name: 'Schwere Ladung', text: '+12 % Schaden', max: 4, nimm: (b, n) => { b.schaden = 1 + 0.12 * n; }, bild: S('<path d="M17 42V20c0-8 4-13 7-16 3 3 7 8 7 16v22z" fill="currentColor"/><path d="M14 34h20v5H14z" fill="var(--akzent)"/>') },
  { id: 'durch', name: 'Stahlkern', text: 'Schüsse gehen durch Gegner und zerlegen Schilde doppelt so schnell', max: 1, nimm: (b) => { b.durch = true; }, bild: S(`<path d="M4 24h30" ${AK}/><path d="M32 15l13 9-13 9z" fill="var(--akzent)"/><path d="M14 8h8v11h-8zM14 29h8v11h-8z" fill="currentColor"/>`) },
  { id: 'letzte', name: 'Letzte Kugel', text: 'Der letzte Schuss im Magazin macht dreifachen Schaden', max: 1, nimm: (b) => { b.letzte = 3; }, bild: S('<path d="M8 40V28l3-5 3 5v12zM18 40V28l3-5 3 5v12z" fill="currentColor" opacity=".45"/><path d="M29 42V20l5.500-11 5.500 11v22z" fill="var(--akzent)"/>') },
  { id: 'leben', name: 'Zusatzplatten', text: '+25 Leben, sofort aufgefüllt', max: 3, nimm: (b, n) => { b.leben = 25 * n; }, bild: S(`<path d="M24 4l17 6v14c0 10-7 16-17 20C14 40 7 34 7 24V10z" ${ST}/><path d="M21 14h6v7h7v6h-7v7h-6v-7h-7v-6h7z" fill="var(--akzent)"/>`) },
  { id: 'kopf', name: 'Kühler Kopf', text: 'Kopfschuss-Treffer, die ausschalten, heilen 12', max: 2, nimm: (b, n) => { b.kopfHeilt = 12 * n; }, bild: S(`<path d="M12 10l7-6h10l7 6v18l-6 8H18l-6-8z" fill="currentColor"/><path d="M14 17h20v6H14z" fill="#101214"/><path d="M36 34v10M31 39h10" ${AK}/>`) },
  { id: 'tempo', name: 'Leichtes Gepäck', text: 'Du läufst 8 % schneller', max: 2, nimm: (b, n) => { b.tempo = 1 + 0.08 * n; }, bild: S(`<path d="M12 10l12 14-12 14M25 10l12 14-12 14" ${ST}/><path d="M2 18h8M2 30h8" ${AK}/>`) },
  { id: 'geraete', name: 'Kurzschluss', text: 'Fähigkeiten laden 25 % schneller', max: 3, nimm: (b, n) => { b.abkling = 1 + 0.33 * n; }, bild: S(`<path d="M27 3L11 27h11l-3 18 18-26H25z" fill="var(--akzent)"/><path d="M6 8v32M42 8v32" ${ST}/>`) },
  { id: 'ulti', name: 'Zweiter Akku', text: '+2 Ulti-Punkte zu Beginn jeder Welle', max: 2, nimm: (b, n) => { b.ulti = 2 * n; }, bild: S(`<path d="M8 14h28v22H8z" ${ST}/><path d="M37 20h5v10h-5z" fill="currentColor"/><path d="M13 19h7v12h-7zM23 19h7v12h-7z" fill="var(--akzent)"/>`) },
  { id: 'leise', name: 'Filzsohlen', text: 'Gegner hören deine Schritte nur halb so weit', max: 1, nimm: (b) => { b.schritt = 0.5; }, bild: S(`<path d="M10 34h20l10 4v5H10zM12 34V14h11v12l9 8" ${ST}/><path d="M32 8l10 10M42 8L32 18" ${AK}/>`) },
  { id: 'chance', name: 'Notstrom', text: 'Ein tödlicher Treffer lässt dich einmal mit 40 Leben stehen', max: 1, nimm: (b) => { b.chance = true; }, bild: S(`<path d="M4 26h10l5-13 8 24 6-16 3 5h8" ${AK}/><path d="M8 42h32" ${ST}/>`) },
];

const RATLISTE = ['koloss', 'ramme', 'schott', 'nadel'];

export class Ansturm {
  constructor(spiel) {
    this.spiel = spiel; this.an = false;
    $('wahl-karten').addEventListener('click', (e) => { const k = e.target.closest('[data-n]'); if (k) this.waehlen(+k.dataset.n); });
  }

  start(karte) {
    this.an = true; this.karte = karte; this.welle = 0; this.punkte = 0; this.stufen = {}; this.gesehen = new Set(); this.serie = 0; this.serieUhr = 0; this.warten = []; this.chanceWeg = false; this.boss = null; this.schutz = 0; this.boniNeu(); this.makellos = 0;
    this.spiel.zonenAufbauen(); this.welleNeu();
  }
  aus() { this.an = false; this.phase = null; for (const b of this.warten || []) b.entfernen(); this.warten = []; this.spiel.boni = {}; this.spiel.spieler.maxLeben = 100; $('wahl').classList.add('aus'); $('boss').classList.add('aus'); $('ansage').classList.add('aus'); this.spiel.spieler.gesperrt = null; }

  boniNeu() {
    const b = this.spiel.boni = {}; for (const s of STAERKEN) if (this.stufen[s.id]) s.nimm(b, this.stufen[s.id]); if (this.chanceWeg) b.chance = false;
    const p = this.spiel.spieler, alt = p.maxLeben || 100; p.maxLeben = 100 + (b.leben || 0); if (p.maxLeben > alt) p.leben += p.maxLeben - alt; this.spiel.waffe.anpassen(b);
  }

  // ---------- Wellen ----------
  aufstellung(n) {
    const L = [], N = Math.min(3 + n, 16), dazu = (t, k) => { for (let i = 0; i < k && L.length < N; i++) L.push(t); };
    if (n % 5 === 0) dazu('koloss', n >= 15 ? 2 : 1);
    if (n >= 2) dazu('ramme', Math.min(5, Math.floor(n / 2))); if (n >= 3) dazu('schott', Math.min(3, Math.floor(n / 3))); if (n >= 4) dazu('nadel', Math.min(3, Math.floor(n / 4)));
    dazu('soldat', 99);
    // mischen, der Koloss kommt nicht zuerst; neue Gegner treten früh auf
    const m = L.filter((t) => t !== 'koloss').map((t) => ({ t, k: Math.random() - (this.gesehen.has(t) || t === 'soldat' ? 0 : 0.5) })).sort((a, b) => a.k - b.k).map((q) => q.t); L.filter((t) => t === 'koloss').forEach((t, i) => m.splice(Math.min(m.length, 2 + i * 4), 0, t)); return m;
  }
  welleNeu() {
    const sp = this.spiel, n = ++this.welle, w = sp.waffe; this.phase = 'vor'; this.t = ANSTURM.vor; this.letzteSek = 9; this.dauer = 0; this.schadenVorher = sp.statistik.erlitten; this.naechster = 0.2; this.funkUhr = 3; this.hilfeUhr = 0; sp.spieler.gesperrt = null;
    for (const s of Object.values(w.satz)) s.reserve = s.w.reserve; if (w.zustand === 'bereit') w.mag = w.w.magazin;
    for (let i = 0; i < 1 + (sp.boni.ulti || 0); i++) sp.held.punkt();
    // Alle Gegner der Welle jetzt bauen, damit mitten im Gefecht nichts hängt
    const mehrLeben = 1 + Math.max(0, n - 7) * 0.06; this.warten = this.aufstellung(n).map((typ) => { const b = gegnerBauen(sp, { typ, pos: this.karte.spieler.pos, route: [], mehrLeben: typ === 'koloss' ? 1 + Math.max(0, n - 5) * 0.08 : mehrLeben }); b.wurzel.visible = false; b.fehl = 1 + Math.max(0, 7 - n) * 0.09; return b; });
    this.gesamt = this.warten.length; const neu = RATLISTE.find((t) => !this.gesehen.has(t) && this.warten.some((b) => b.typ === t)); for (const b of this.warten) this.gesehen.add(b.typ);
    sp.auftrag.ansage(`WELLE ${n}`, neu ? `Neu: ${TYPEN[neu].name}. ${TYPEN[neu].rat}` : `${this.gesamt} Gegner${this.warten.some((b) => b.typ === 'koloss') ? ' · Koloss im Anmarsch' : ''}`, neu ? 5.5 : 2.6, neu ? 'gefahr' : ''); if (n > 1) sp.ton.spielen('sturmHorn', { laut: 0.55, streu: 0, hall: 0.6 }); $('boss').classList.add('aus');
  }
  zugleich() { return Math.min(ein.touch ? 6 : 7, Math.floor(ANSTURM.zugleich[E.schwierigkeit] + this.welle * 0.5)); }

  // Auftauchen, wo der Spieler nicht hinsieht: weit genug weg, kein freier Blick auf Kopf oder Beine
  ort(typ) {
    const sp = this.spiel, W = sp.welt, a = sp.augePos().clone(), p = sp.spieler.pos; let best = null, bs = -1e9;
    for (const w of W.wegpunkte) {
      const d = Math.hypot(w.x - p.x, w.z - p.z) + Math.abs(w.y - p.y); if (d < 13 || !w.n.length || sp.bots.some((b) => !b.tot && Math.hypot(b.pos.x - w.x, b.pos.z - w.z) < 1.6)) continue;
      const s = Math.random() * 14 - Math.abs(d - 22) * 0.35 - (typ === 'koloss' && Math.abs(w.y - p.y) > 1 ? 8 : 0); if (s <= bs || W.sicht(a, V.set(w.x, w.y + 1.75, w.z)) || W.sicht(a, V.set(w.x, w.y + 0.7, w.z))) continue; bs = s; best = w;
    }
    return best;
  }
  einlassen() {
    const w = this.ort(this.warten[0].typ); if (!w) { this.naechster = 0.4; return; }
    const sp = this.spiel, b = this.warten.shift(); b.start = [w.x, w.z]; b.startHoehe = w.y; b.zuruecksetzen(); sp.bots.push(b); this.funken(b, 7);
    if (b.typ === 'koloss') { this.boss = b; $('boss').classList.remove('aus'); $('boss').firstElementChild.textContent = 'KOLOSS'; sp.ton.spielen('stampfen', { laut: 1, hall: 0.8 }); }
  }
  // Funkspruch: grobe Richtung, mehr nicht
  funken(b, fehler) { const p = this.spiel.spieler.pos, q = V.set(p.x + zf(-fehler, fehler), p.y, p.z + zf(-fehler, fehler)), w = this.spiel.welt.naechsterWegpunkt(q.x, q.y, q.z); if (!w || b.taub > 0 || b.stille > 0) return; b.wissen.letzte = new THREE.Vector3(w.x, w.y, w.z); b.wissen.zeit = this.spiel.zeit; b.zustand = 'alarm'; b.pfad = null; b.phaseZeit = 0; }

  // ---------- Punkte ----------
  kill(bot, zone) {
    const sp = this.spiel, b = sp.boni; this.serie = this.serieUhr > 0 ? this.serie + 1 : 1; this.serieUhr = ANSTURM.serie; const kopf = zone === 'kopf' || zone === 'akku', p = Math.round((bot.T.punkte + (kopf ? 50 : 0) + Math.min(4, this.serie - 1) * 25) * ANSTURM.mal[E.schwierigkeit]);
    this.munition(bot.typ === 'koloss' ? 3 : ANSTURM.beute); this.punkte += p; if (kopf && b.kopfHeilt) sp.spieler.leben = Math.min(sp.spieler.maxLeben, sp.spieler.leben + b.kopfHeilt);
    sp.hud.meldung(`+${p} · ${kopf ? 'Volltreffer · ' : ''}${bot.T.name}${this.serie > 1 ? ` · Serie ×${this.serie}` : ''}`);
  }

  // Nachschub in Magazinen: jeder Ausgeschaltete lässt etwas da, höchstens bis zur vollen Reserve
  munition(magazine) { const w = this.spiel.waffe; for (const id of w.plaetze) { const z = w.satz[id]; z.reserve = Math.min(z.w.reserve, z.reserve + Math.ceil(z.w.magazin * magazine)); } if (w.mag === 0 && w.reserve > 0 && w.zustand === 'bereit') w.autoNachladen = 0.2; }

  // Tödlicher Treffer: Notstrom?
  retten() {
    if (!this.an || !this.spiel.boni.chance) return false; const sp = this.spiel, s = sp.spieler; sp.boni.chance = false; this.chanceWeg = true; s.leben = 40; this.schutz = 1.2;
    sp.effekte.ringStart(s.pos, 9, 0xffc93a); sp.ton.spielen('zoneAuf', { laut: 0.9 }); sp.hud.hinweis('NOTSTROM · LETZTE CHANCE'); for (const b of sp.bots) if (!b.tot && b.pos.distanceTo(s.pos) < 9) b.taub = Math.max(b.taub, 1.6); return true;
  }

  // ---------- Verstärkung wählen ----------
  wahlZeigen() {
    const sp = this.spiel; this.phase = 'wahl'; this.wahlZeit = 0; sp.spieler.gesperrt = 'warten'; const topf = STAERKEN.filter((s) => (this.stufen[s.id] || 0) < s.max).map((s) => ({ s, k: Math.random() })).sort((a, b) => a.k - b.k).slice(0, 3).map((q) => q.s); this.karten = topf;
    if (!topf.length) { sp.spieler.gesperrt = null; this.welleNeu(); return; }
    $('wahl-titel').textContent = `WELLE ${this.welle} ÜBERSTANDEN`; $('wahl-text').textContent = ein.touch ? 'Tippe auf eine Verstärkung' : 'Wähle eine Verstärkung mit 1, 2 oder 3';
    $('wahl-karten').innerHTML = topf.map((s, i) => { const n = this.stufen[s.id] || 0; return `<button data-n="${i}"><kbd class="nur-maus">${i + 1}</kbd><span class="wbild">${s.bild}</span><b>${s.name}</b><i>${s.text}</i><span class="wstufe">${Array.from({ length: s.max }, (_, k) => `<u class="${k < n ? 'voll' : k === n ? 'neu' : ''}"></u>`).join('')}</span></button>`; }).join('');
    $('ansage').classList.add('aus'); $('wahl').classList.remove('aus');
  }
  waehlen(i) {
    if (this.phase !== 'wahl' || this.wahlZeit < 0.5 || !this.karten[i]) return; const s = this.karten[i]; this.stufen[s.id] = (this.stufen[s.id] || 0) + 1; this.boniNeu(); $('wahl').classList.add('aus'); this.spiel.ton.spielen('verstaerkt', { laut: 0.6, streu: 0 }); this.welleNeu();
  }

  welleGeschafft() {
    const sp = this.spiel, s = sp.spieler, ohne = sp.statistik.erlitten === this.schadenVorher, plus = Math.round((this.welle * 50 + (ohne ? 200 : 0)) * ANSTURM.mal[E.schwierigkeit]); this.punkte += plus; if (ohne) this.makellos++;
    this.phase = 'luft'; this.t = 1.5; s.leben = Math.min(s.maxLeben, s.leben + ANSTURM.heilung); sp.hud.meldung(`+${plus} · Welle ${this.welle}${ohne ? ' · Makellos' : ''}`); sp.ton.spielen('sieg', { laut: 0.55, streu: 0 }); $('boss').classList.add('aus'); this.boss = null;
  }

  // ---------- fester Takt ----------
  tick(dt) {
    const sp = this.spiel, B = sp.bots; this.t -= dt; this.serieUhr -= dt; this.schutz = Math.max(0, (this.schutz || 0) - dt);
    for (let i = B.length - 1; i >= 0; i--) if (B[i].weg) { B[i].entfernen(); B.splice(i, 1); }
    if (this.phase === 'vor') { const n = Math.ceil(this.t); if (n !== this.letzteSek && n <= 3 && n > 0) sp.ton.spielen('uhr', { laut: 0.3, streu: 0 }); this.letzteSek = n; if (this.t <= 0) this.phase = 'lauf'; return; }
    if (this.phase === 'luft') { if (this.t <= 0) this.wahlZeigen(); return; }
    if (this.phase === 'wahl') { this.wahlZeit += dt; for (let i = 0; i < 3; i++) if (ein.frisch.has('Digit' + (i + 1)) || ein.frisch.has('Numpad' + (i + 1))) { this.waehlen(i); break; } return; }
    if (this.phase === 'tot') { if (this.t <= 0) this.fertig(); return; }
    // Durchatmen: ohne Treffer erholt man sich langsam bis zur Hälfte
    const s = sp.spieler, [warte, tempo, bis] = ANSTURM.erholung; if (sp.statistik.erlitten !== this.erlittenAlt) { this.erlittenAlt = sp.statistik.erlitten; this.ruheUhr = 0; } else this.ruheUhr += dt; if (this.ruheUhr > warte && s.leben < s.maxLeben * bis) s.leben = Math.min(s.maxLeben * bis, s.leben + tempo * dt);
    this.dauer += dt; const leben = B.filter((b) => !b.tot);
    // Ganz leergeschossen: nach kurzer Zeit ein Notmagazin, sonst käme man nie weiter
    const leer = sp.waffe.plaetze.every((id) => { const z = sp.waffe.satz[id]; return !z.mag && !z.reserve; }); this.leerUhr = leer ? (this.leerUhr || 0) + dt : 0; if (this.leerUhr > 2.5) { this.munition(1); sp.hud.hinweis('NOTMAGAZIN GEFUNDEN'); }
    this.naechster -= dt; if (this.warten.length && this.naechster <= 0 && leben.length < this.zugleich()) { this.naechster = zf(...ANSTURM.nachruecken); this.einlassen(); }
    this.funkUhr -= dt; if (this.funkUhr <= 0) { this.funkUhr = zf(3.5, 5.5); for (const b of leben) if (b.zustand === 'wache' || b.zustand === 'suchen') this.funken(b, this.dauer > 40 ? 2 : 6); }
    // Die letzten sollen sich nicht verstecken: nach einer Weile kurz zeigen
    if (!this.warten.length && leben.length <= 2) { this.hilfeUhr += dt; if (this.hilfeUhr > 12) { this.hilfeUhr = 9; for (const b of leben) b.xrayAn(1.4, 0xff5a4a); } } else this.hilfeUhr = 0;
    if (!this.noch()) this.welleGeschafft();
  }

  spielerTot() { this.phase = 'tot'; this.t = 2.2; $('tod').classList.remove('aus'); $('boss').classList.add('aus'); $('ansage').classList.add('aus'); }

  fertig() {
    const sp = this.spiel, s = sp.statistik, W = this.welle, alt = holen('ansturm', E), wert = { welle: W, punkte: this.punkte }; sp.ende = true; ein.aktiv = false; $('tod').classList.add('aus');
    const zaehlt = !sp.testBenutzt, rekord = zaehlt && melden('ansturm', E, wert, (a, b) => a.punkte > b.punkte), m = medaille(W), q = s.schuesse ? Math.round(s.treffer / s.schuesse * 100) : 0, kq = s.treffer ? Math.round(s.kopf / s.treffer * 100) : 0;
    $('ende-titel').textContent = `WELLE ${W}`; $('ende-neu').textContent = 'Nochmal';
    $('ende-werte').innerHTML = `<span>Punkte</span><span class="dick">${punkteText(this.punkte)}</span><span>${rekord ? 'Neuer Rekord' : 'Rekord'}</span><span>${rekord ? (alt ? 'vorher ' + punkteText(alt.punkte) : 'der erste') : alt ? `${punkteText(alt.punkte)} · Welle ${alt.welle}` : '–'}</span>${m ? `<span>Medaille</span><span style="color:${m[2]}">${m[1]}</span>` : ''}<span>Ausgeschaltet</span><span>${s.kills}</span><span>Trefferquote · Kopf</span><span>${q} % · ${kq} %</span><span>Makellose Wellen</span><span>${this.makellos}</span>`;
    const L = STAERKEN.filter((x) => this.stufen[x.id]); $('ende-konto').innerHTML = zaehlt ? L.map((x) => `<span class="chip">${x.bild}${x.name}${this.stufen[x.id] > 1 ? ' ×' + this.stufen[x.id] : ''}</span>`).join('') : 'Mit Testtafel gespielt · zählt nicht';
    sp.endeZeigen();
  }

  bild() { const b = this.boss; if (b && !b.tot) { const k = Math.max(0, b.leben / b.lebenMax).toFixed(3); if (this._k !== k) { this._k = k; $('boss-balken').style.transform = `scaleX(${k})`; } } else if (b) { $('boss').classList.add('aus'); this.boss = this.spiel.bots.find((x) => x.typ === 'koloss' && !x.tot) || null; if (this.boss) $('boss').classList.remove('aus'); } }
  noch() { return this.warten.length + this.spiel.bots.reduce((n, b) => n + (b.tot ? 0 : 1), 0); }
}
