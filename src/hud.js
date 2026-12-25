// HUD: Fadenkreuz, Treffermarken, Richtungsbögen, Leben, Munition, Fähigkeiten, Meldungen, Schadenszahlen
import * as THREE from 'three';
import { E } from './einstellungen.js?v=0.11.1';
import { HELDEN, ULTI_PUNKTE } from './held.js?v=0.11.1';
import { WAFFEN } from './waffen_daten.js?v=0.11.1';
import { punkteText } from './rekorde.js?v=0.11.1';
import { ein } from './eingabe.js?v=0.11.1';

const CACHE = {};
const $ = (id) => CACHE[id] || (CACHE[id] = document.getElementById(id));
function text(el, t) { t = String(t); if (el._t !== t) { el._t = t; el.textContent = t; } }
function stil(el, k, v) { const key = '_s' + k; if (el[key] !== v) { el[key] = v; el.style[k] = v; } }

export const SYMBOLE = {
  beton: '<svg viewBox="0 0 32 32"><path d="M3 21h26v6H3z" fill="currentColor"/><path d="M6 19v-5l3-3 3 2 4-5 4 4 3-2 3 4v5z" fill="none" stroke="var(--akzent)" stroke-width="2.2" stroke-linejoin="bevel"/></svg>',
  anker: '<svg viewBox="0 0 32 32"><path d="M4 28L20 12" stroke="currentColor" stroke-width="2.4" stroke-dasharray="4 2"/><path d="M17 8l7 7 5-12z" fill="var(--akzent)"/><path d="M13 13l6 6" stroke="currentColor" stroke-width="3"/></svg>',
  klopf: '<svg viewBox="0 0 32 32"><path d="M9 3h16v8H9z" fill="currentColor"/><path d="M17 11v11" stroke="currentColor" stroke-width="3"/><path d="M8 29l4-4h10l4 4M2 29l5-8M30 29l-5-8" stroke="var(--akzent)" stroke-width="2.2" fill="none"/></svg>',
  abriss: '<svg viewBox="0 0 32 32"><path d="M5 13h22v14H5z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M9 13v14M23 13v14" stroke="currentColor" stroke-width="2.4"/><path d="M13 18h6v5h-6zM16 10l-3-3 5-1-1-4 5 4" fill="var(--akzent)"/></svg>',
  zone: '<svg viewBox="0 0 32 32"><path d="M4 26a12 13 0 0 1 24 0" fill="none" stroke="var(--akzent)" stroke-width="2.4"/><path d="M2 27h28" stroke="currentColor" stroke-width="2.4"/><path d="M12 25v-5M16 25v-9M20 25v-5" stroke="currentColor" stroke-width="2.6"/></svg>',
  koeder: '<svg viewBox="0 0 32 32"><path d="M9 11h5l6-5v16l-6-5H9z" fill="currentColor"/><path d="M13 19l-5 9M15 19v10M17 20l4 8" stroke="currentColor" stroke-width="2"/><path d="M23 10l3 4-3 4M27 7l4 7-4 7" fill="none" stroke="var(--akzent)" stroke-width="2.2"/></svg>',
  lot: '<svg viewBox="0 0 32 32"><path d="M6 18a14 14 0 0 1 20 0M10 22a8.5 8.5 0 0 1 12 0" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M2 14a20 20 0 0 1 28 0" fill="none" stroke="var(--akzent)" stroke-width="2.4"/><path d="M14 25h4v4h-4z" fill="var(--akzent)"/></svg>',
  stille: '<svg viewBox="0 0 32 32"><path d="M10 3v10l6 6 6-6V3" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="bevel"/><path d="M16 19v11" stroke="currentColor" stroke-width="3.6"/><path d="M3 6l4 4M3 14l4-1M29 6l-4 4M29 14l-4-1" stroke="var(--akzent)" stroke-width="2.4"/></svg>',
  blende: '<svg viewBox="0 0 32 32"><path d="M12 11h8l3 5-3 5h-8l-3-5z" fill="currentColor"/><path d="M16 2v5M16 25v5M4 6l5 4M28 6l-5 4M4 26l5-4M28 26l-5-4M1 16h5M26 16h5" stroke="var(--akzent)" stroke-width="2.4"/></svg>',
  trug: '<svg viewBox="0 0 32 32"><path d="M8 4h7v6H8zM6 12h11v9h-3v9H9v-9H6z" fill="currentColor"/><path d="M20 4h5v6h-4M20 12h7v9h-3v9h-5v-8" fill="none" stroke="var(--akzent)" stroke-width="2.2" stroke-dasharray="3.4 1.8"/></svg>',
  schranke: '<svg viewBox="0 0 32 32"><path d="M2 8h6v16H2zM24 8h6v16h-6z" fill="currentColor"/><path d="M9 16h14" stroke="var(--akzent)" stroke-width="2.6"/><path d="M16 8v4M16 20v4" stroke="var(--akzent)" stroke-width="2"/></svg>',
  linse: '<svg viewBox="0 0 32 32"><circle cx="18" cy="13" r="9" fill="none" stroke="currentColor" stroke-width="3"/><path d="M12 20L4 29" stroke="currentColor" stroke-width="4"/><path d="M9 13h20M25 9l4 4-4 4" fill="none" stroke="var(--akzent)" stroke-width="2.4"/></svg>',
};
const KOPF = '<svg viewBox="0 0 16 16"><path d="M3 5l3-3h4l3 3v6l-2 3H5l-2-3z" fill="currentColor"/><path d="M4 6.5h8v2H4z" fill="#101214"/></svg>';

export function tastenName(c) { return ({ Space: 'Leer', ControlLeft: 'Strg', ControlRight: 'Strg', ShiftLeft: 'Umsch', ShiftRight: 'Umsch', AltLeft: 'Alt' })[c] || String(c).replace(/^Key|^Digit/, ''); }

export class Hud {
  constructor(spiel) {
    this.spiel = spiel;
    this.kreuz = $('fadenkreuz'); this.kx = this.kreuz.getContext('2d');
    this.marke = $('treffermarke'); this.markeZeit = 0;
    this.boegen = []; this.zahlen = [];
    this.slots = {};
    this.striche = []; this.koepfe = []; this.spur = 100;
    this.kreuzZeichnen();
  }

  // Kacheln für die vier Fähigkeiten des Helden bauen; am Handy sind sie zugleich die Knöpfe
  heldZeigen(id) {
    const f = $('faehigkeiten'); f.innerHTML = ''; this.slots = {}; for (const h of Object.keys(HELDEN)) document.body.classList.toggle('held-' + h, h === id);
    for (const [k, p] of Object.entries(HELDEN[id].plaetze)) {
      const d = document.createElement('div'); d.className = 'faeh' + (k === 'faehX' ? ' ulti' : ''); d.dataset.t = k;
      d.innerHTML = `<div class="kachel"><div class="abkling"></div><div class="symbol">${SYMBOLE[p.bild]}</div><div class="zeit"></div><div class="laeuft"></div></div><div class="fuss"><span class="taste"></span><span class="name">${p.kurz}</span></div>` +
        (p.ladungen ? `<div class="ladungen">${'<i></i>'.repeat(p.ladungen)}</div>` : '') + (k === 'faehX' ? `<div class="ladungen punkte">${'<i></i>'.repeat(ULTI_PUNKTE)}</div>` : '');
      f.appendChild(d); this.slots[k] = d;
    }
    this.tastenZeigen();
  }

  taste(akt) { return tastenName(E.tasten[akt]); }
  // Tasten so anzeigen, wie sie eingestellt sind
  tastenZeigen() { for (const [k, d] of Object.entries(this.slots)) d.querySelector('.taste').textContent = tastenName(E.tasten[k]); }

  kreuzZeichnen(ausbreitung = 0, ziel = this.kx, groesse = 160) {
    const k = E.kreuz, x = ziel, c = groesse / 2;
    x.clearRect(0, 0, groesse, groesse);
    const ab = k.abstand + (k.dynamisch ? ausbreitung : 0), L = k.laenge, d = k.dicke;
    const striche = [[c - d / 2, c - ab - L, d, L], [c - d / 2, c + ab, d, L], [c - ab - L, c - d / 2, L, d], [c + ab, c - d / 2, L, d]];
    if (k.umriss) { x.fillStyle = 'rgba(0,0,0,.8)'; for (const [a, b, w, h] of striche) if (L > 0) x.fillRect(a - 1, b - 1, w + 2, h + 2); if (k.punkt) x.fillRect(c - d / 2 - 1, c - d / 2 - 1, d + 2, d + 2); }
    x.fillStyle = k.farbe;
    if (L > 0) for (const [a, b, w, h] of striche) x.fillRect(a, b, w, h);
    if (k.punkt) x.fillRect(c - d / 2, c - d / 2, d, d);
  }

  treffer(art) {
    // art: 'rumpf' | 'kopf' | 'kill'. Marke springt kurz auf und zieht sich zusammen
    const m = this.marke; m.className = art; this.markeZeit = this.markeMax = art === 'kill' ? 0.42 : art === 'kopf' || art === 'akku' ? 0.2 : 0.14; this.markeGr = art === 'kill' ? 46 : art === 'kopf' || art === 'akku' ? 36 : art === 'platte' ? 20 : 28;
  }

  richtungTreffer(quelle, sp) {
    if (!quelle) return;
    const dx = quelle.x - sp.pos.x, dz = quelle.z - sp.pos.z;
    const winkel = Math.atan2(dx, -dz) + sp.gier; // 0 = vorne
    const el = document.createElement('div'); el.className = 'richtung-bogen';
    el.style.transform = `rotate(${winkel}rad)`;
    $('richtung').appendChild(el); this.boegen.push({ el, t: 1.2, quelle: { x: quelle.x, z: quelle.z } }); while (this.boegen.length > 5) this.boegen.shift().el.remove();
  }

  zahl(wert, kopf, weltPos, ziel) {
    if (!E.zahlen) return;
    // Treffer auf dasselbe Ziel kurz hintereinander zusammenzählen statt stapeln
    const alt = ziel && this.zahlen.find((z) => z.ziel === ziel && z.t > 0.45);
    if (alt) { alt.wert += wert; alt.el.textContent = Math.round(alt.wert); alt.t = 0.8; alt.p.copy(weltPos); if (kopf) alt.el.classList.add('kopf'); return; }
    const el = document.createElement('div'); el.className = 'schadenszahl' + (kopf ? ' kopf' : ''); el.textContent = Math.round(wert);
    $('zahlen').appendChild(el);
    this.zahlen.push({ el, p: weltPos.clone(), t: 0.8, dx: (Math.random() - 0.5) * 30, ziel, wert });
  }

  meldung(text) {
    const d = document.createElement('div'); d.textContent = text; const m = $('meldungen');
    m.appendChild(d); while (m.children.length > 3) m.removeChild(m.firstChild);
    setTimeout(() => d.remove(), 3000);
  }

  hinweis(t) { const el = $('xray-hinweis'); el.textContent = t; el.style.opacity = 1; clearTimeout(this.xrayT); this.xrayT = setTimeout(() => { el.style.opacity = 0; }, 2200); }

  bild(dt) {
    const sp = this.spiel, s = sp.spieler, w = sp.waffe;
    // Fadenkreuz (beim Zielen ausgeblendet, Rotpunkt übernimmt)
    const aus = w.streuung(s);
    stil(this.kreuz, 'opacity', w.zielen > 0.6 || w.w.fernrohr && w.zielen > 0.2 || sp.faehigkeitAktiv() ? '0' : '1');
    const key = Math.round(aus * 4);
    if (key !== this.letzteAusbreitung) { this.letzteAusbreitung = key; this.kreuzZeichnen(Math.min(22, aus * 3.2)); }
    // Treffermarke
    if (this.markeZeit > 0) { this.markeZeit -= dt; const k = Math.max(0, this.markeZeit / this.markeMax), g = this.markeGr * (0.82 + 0.4 * k * k); this.marke.style.opacity = Math.min(1, k * 2.2); this.marke.style.width = this.marke.style.height = g.toFixed(1) + 'px'; }
    // Bögen
    for (let i = this.boegen.length - 1; i >= 0; i--) { const b = this.boegen[i]; b.t -= dt; b.el.style.opacity = Math.max(0, b.t); b.el.style.transform = `rotate(${(Math.atan2(b.quelle.x - s.pos.x, s.pos.z - b.quelle.z) + s.gier).toFixed(3)}rad)`; if (b.t <= 0) { b.el.remove(); this.boegen.splice(i, 1); } }
    // Zahlen
    for (let i = this.zahlen.length - 1; i >= 0; i--) {
      const z = this.zahlen[i]; z.t -= dt; z.p.y += dt * 0.6;
      const v = z.p.clone().project(sp.kamera);
      if (v.z > 1 || z.t <= 0) { z.el.remove(); this.zahlen.splice(i, 1); continue; }
      z.el.style.left = ((v.x + 1) / 2 * sp.breite + z.dx) + 'px'; z.el.style.top = ((1 - v.y) / 2 * sp.hoehe) + 'px';
      z.el.style.opacity = Math.min(1, z.t * 3);
    }
    // Leben
    text($('leben-zahl'), Math.ceil(s.leben));
    stil($('leben-balken'), 'transform', `scaleX(${(s.leben / s.maxLeben).toFixed(3)})`); this.spur = Math.max(s.leben, this.spur - dt * 45); if (s.leben >= s.maxLeben) this.spur = s.maxLeben; stil($('leben-spur'), 'transform', `scaleX(${Math.min(1, this.spur / s.maxLeben).toFixed(3)})`);
    if (this._knapp !== s.leben < 35) { this._knapp = s.leben < 35; $('leben-box').classList.toggle('knapp', this._knapp); }
    stil($('vignette'), 'opacity', String(s.leben < 40 ? Math.round((1 - s.leben / 40) * 90) / 100 : 0));
    // Munition
    if (this._w !== w.w || this._p0 !== w.plaetze[0]) {
      this._w = w.w; this._p0 = w.plaetze[0]; this._mag = -1; $('muni-striche').innerHTML = '<i></i>'.repeat(w.w.magazin); this.striche = [...$('muni-striche').children]; $('muni-striche').classList.toggle('dick', w.w.magazin < 10);
      $('waffen-name').innerHTML = w.plaetze.map((n, i) => `<span class="${i === w.platz ? 'an' : ''}"><kbd>${tastenName(E.tasten['waffe' + (i + 1)])}</kbd>${WAFFEN[n].name}</span>`).join('');
    }
    const rohr = w.imFernrohr && sp.modus !== 'menue'; if (this._rohr !== rohr) { this._rohr = rohr; $('fernrohr').classList.toggle('aus', !rohr); }
    const knapp = Math.max(1, Math.floor(w.w.magazin * 0.2));
    const mag = $('muni-mag'); text(mag, w.mag); if (mag._leer !== (w.mag <= knapp)) { mag._leer = w.mag <= knapp; mag.classList.toggle('leer', mag._leer); }
    text($('muni-res'), sp.test.unendlich ? '∞' : w.reserve);
    if (this._mag !== w.mag) { this._mag = w.mag; this.striche.forEach((el, i) => el.classList.toggle('weg', i >= w.mag)); }
    const laedt = w.zustand === 'nachladen'; text($('nachlade-hinweis'), laedt ? '' : w.mag === 0 && w.reserve === 0 ? 'KEINE MUNITION' : w.mag <= knapp ? ein.touch ? 'NACHLADEN' : `${tastenName(E.tasten.nachladen)} · NACHLADEN` : '');
    stil($('nachlade-balken'), 'opacity', laedt ? '1' : '0'); if (laedt) $('nachlade-balken').firstChild.style.transform = `scaleX(${Math.min(1, w.zeit / w.nachladeDauer).toFixed(3)})`;
    // Fähigkeiten
    for (const [k, a] of Object.entries(sp.held.status())) {
      const d = this.slots[k]; if (d._b !== a.bereit) { d._b = a.bereit; d.classList.toggle('bereit', a.bereit); }
      d._a ||= d.querySelector('.abkling'); d._z ||= d.querySelector('.zeit'); d._w ||= d.querySelector('.laeuft');
      stil(d._a, 'transform', `scaleY(${a.abkling.toFixed(3)})`); text(d._z, a.rest > 0 ? Math.ceil(a.rest) : ''); stil(d._w, 'transform', `scaleX(${(a.laeuft || 0).toFixed(3)})`);
      const n = a.punkte ?? a.ladungen; if (n !== undefined && d._n !== n) { d._n = n; const voll = a.punkte !== undefined; d.querySelectorAll('.ladungen i').forEach((el, i) => el.classList.toggle(voll ? 'voll' : 'leer', voll ? i < n : i >= n)); }
    }
    // Runde
    if (sp.modus === 'ansturm') { const A = sp.ansturm; text($('runde-zeit'), `WELLE ${A.welle}`); const g = $('runde-gegner'), t = `${KOPF.replace('<svg', '<svg class="k"')}<b>${A.noch()}</b><em>${punkteText(A.punkte)}</em>`; if (g._t !== t) { g._t = t; g._nr = -1; g.innerHTML = t; } this.koepfe = []; return; }
    if (sp.modus === 'raeumen' || sp.modus === 'kern') {
      const t = sp.rundenZeit; if (sp.modus === 'raeumen') text($('runde-zeit'), `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
      const g = $('runde-gegner'); if (this.koepfe.length !== sp.bots.length || g._nr !== sp.rundenNr) { // neue Runde
        g._nr = sp.rundenNr; g.innerHTML = sp.bots.map(() => `<i>${KOPF}</i>`).join(''); this.koepfe = [...g.children]; g._t = null; }
      sp.bots.forEach((b, i) => { const k = this.koepfe[i]; if (k._tot !== b.tot) { k._tot = b.tot; k.classList.toggle('tot', b.tot); } });
    } else { text($('runde-zeit'), sp.modus === 'leistung' ? 'LEISTUNGSTEST ' + Math.max(0, Math.ceil(26 - (sp.leistung.t || 0))) + ' s' : 'SCHIESSSTAND'); text($('runde-gegner'), ''); this.koepfe = []; }
  }

  leeren() {
    for (const b of this.boegen) b.el.remove(); this.boegen = [];
    for (const z of this.zahlen) z.el.remove(); this.zahlen = [];
    $('meldungen').innerHTML = '';
  }
}
