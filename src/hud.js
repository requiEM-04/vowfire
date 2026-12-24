// HUD: Fadenkreuz, Treffermarken, Richtungsbögen, Leben, Munition, Fähigkeiten, Meldungen, Schadenszahlen
import * as THREE from 'three';
import { E } from './einstellungen.js?v=0.6.0';
import { ein } from './eingabe.js?v=0.6.0';

const CACHE = {};
const $ = (id) => CACHE[id] || (CACHE[id] = document.getElementById(id));
function text(el, t) { t = String(t); if (el._t !== t) { el._t = t; el.textContent = t; } }
function stil(el, k, v) { const key = '_s' + k; if (el[key] !== v) { el[key] = v; el.style[k] = v; } }

export const SYMBOLE = {
  beton: '<svg viewBox="0 0 32 32"><path d="M3 21h26v6H3z" fill="currentColor"/><path d="M6 19v-5l3-3 3 2 4-5 4 4 3-2 3 4v5z" fill="none" stroke="var(--akzent)" stroke-width="2.2" stroke-linejoin="bevel"/></svg>',
  anker: '<svg viewBox="0 0 32 32"><path d="M4 28L20 12" stroke="currentColor" stroke-width="2.4" stroke-dasharray="4 2"/><path d="M17 8l7 7 5-12z" fill="var(--akzent)"/><path d="M13 13l6 6" stroke="currentColor" stroke-width="3"/></svg>',
  klopf: '<svg viewBox="0 0 32 32"><path d="M9 3h16v8H9z" fill="currentColor"/><path d="M17 11v11" stroke="currentColor" stroke-width="3"/><path d="M8 29l4-4h10l4 4M2 29l5-8M30 29l-5-8" stroke="var(--akzent)" stroke-width="2.2" fill="none"/></svg>',
  abriss: '<svg viewBox="0 0 32 32"><path d="M5 13h22v14H5z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M9 13v14M23 13v14" stroke="currentColor" stroke-width="2.4"/><path d="M13 18h6v5h-6zM16 10l-3-3 5-1-1-4 5 4" fill="var(--akzent)"/></svg>',
};
const KOPF = '<svg viewBox="0 0 16 16"><path d="M3 5l3-3h4l3 3v6l-2 3H5l-2-3z" fill="currentColor"/><path d="M4 6.5h8v2H4z" fill="#101214"/></svg>';

const sp0 = (spiel) => spiel.waffe.w.magazin;
export function tastenName(c) { return ({ Space: 'Leer', ControlLeft: 'Strg', ControlRight: 'Strg', ShiftLeft: 'Umsch', ShiftRight: 'Umsch', AltLeft: 'Alt' })[c] || String(c).replace(/^Key|^Digit/, ''); }

export class Hud {
  constructor(spiel) {
    this.spiel = spiel;
    this.kreuz = $('fadenkreuz'); this.kx = this.kreuz.getContext('2d');
    this.marke = $('treffermarke'); this.markeZeit = 0;
    this.boegen = []; this.zahlen = [];
    const f = $('faehigkeiten'); f.innerHTML = '';
    this.slots = {};
    for (const [k, name] of [['beton', 'Beton'], ['anker', 'Anker'], ['klopf', 'Klopfen'], ['abriss', 'Abriss']]) {
      const d = document.createElement('div'); d.className = 'faeh' + (k === 'abriss' ? ' ulti' : ''); d.dataset.t = k; // am Handy zugleich der Knopf
      d.innerHTML = `<div class="kachel"><div class="abkling"></div><div class="symbol">${SYMBOLE[k]}</div><div class="zeit"></div></div><div class="fuss"><span class="taste"></span><span class="name">${name}</span></div>` +
        (k === 'beton' ? '<div class="ladungen"><i></i><i></i></div>' : '') + (k === 'abriss' ? '<div class="ladungen punkte">' + '<i></i>'.repeat(7) + '</div>' : '');
      f.appendChild(d); this.slots[k] = d;
    }
    $('muni-striche').innerHTML = '<i></i>'.repeat(sp0(spiel)); this.striche = [...$('muni-striche').children]; this.koepfe = []; this.spur = 100;
    this.tastenZeigen(); this.kreuzZeichnen();
  }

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
    const m = this.marke; m.className = art; this.markeZeit = this.markeMax = art === 'kill' ? 0.42 : art === 'kopf' ? 0.2 : 0.14; this.markeGr = art === 'kill' ? 46 : art === 'kopf' ? 36 : 28;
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

  xrayHinweis(n) {
    const el = $('xray-hinweis'); el.textContent = n === 1 ? 'KLOPFPROBE · 1 GEGNER AUF DEINER EBENE' : n > 0 ? `KLOPFPROBE · ${n} GEGNER AUF DEINER EBENE` : 'KLOPFPROBE · NIEMAND AUF DEINER EBENE';
    el.style.opacity = 1; clearTimeout(this.xrayT); this.xrayT = setTimeout(() => { el.style.opacity = 0; }, 2200);
  }

  bild(dt) {
    const sp = this.spiel, s = sp.spieler, w = sp.waffe;
    // Fadenkreuz (beim Zielen ausgeblendet, Rotpunkt übernimmt)
    const aus = w.streuung(s);
    stil(this.kreuz, 'opacity', w.zielen > 0.6 || sp.rebar.aktiv() ? '0' : '1');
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
    stil($('leben-balken'), 'transform', `scaleX(${s.leben / 100})`); this.spur = Math.max(s.leben, this.spur - dt * 45); if (s.leben >= 100) this.spur = 100; stil($('leben-spur'), 'transform', `scaleX(${(this.spur / 100).toFixed(3)})`);
    if (this._knapp !== s.leben < 35) { this._knapp = s.leben < 35; $('leben-box').classList.toggle('knapp', this._knapp); }
    stil($('vignette'), 'opacity', String(s.leben < 40 ? Math.round((1 - s.leben / 40) * 90) / 100 : 0));
    // Munition
    const mag = $('muni-mag'); text(mag, w.mag); if (mag._leer !== (w.mag <= 5)) { mag._leer = w.mag <= 5; mag.classList.toggle('leer', mag._leer); }
    text($('muni-res'), sp.test.unendlich ? '∞' : w.reserve);
    if (this._mag !== w.mag) { this._mag = w.mag; this.striche.forEach((el, i) => el.classList.toggle('weg', i >= w.mag)); }
    const laedt = w.zustand === 'nachladen'; text($('nachlade-hinweis'), laedt ? '' : w.mag === 0 && w.reserve === 0 ? 'KEINE MUNITION' : w.mag <= 5 ? ein.touch ? 'NACHLADEN' : `${tastenName(E.tasten.nachladen)} · NACHLADEN` : '');
    stil($('nachlade-balken'), 'opacity', laedt ? '1' : '0'); if (laedt) $('nachlade-balken').firstChild.style.transform = `scaleX(${Math.min(1, w.zeit / w.nachladeDauer).toFixed(3)})`;
    // Fähigkeiten
    const st = sp.rebar.status();
    this.slot('beton', st.beton.ladungen > 0, st.beton.ladungen > 0 ? 0 : 1 - st.beton.anteil, st.beton.ladungen > 0 ? '' : Math.ceil(st.beton.rest));
    if (this._lad !== st.beton.ladungen) { this._lad = st.beton.ladungen; this.slots.beton.querySelectorAll('.ladungen i').forEach((el, i) => el.classList.toggle('leer', i >= st.beton.ladungen)); }
    this.slot('anker', st.anker.rest <= 0, st.anker.rest > 0 ? 1 - st.anker.anteil : 0, st.anker.rest > 0 ? Math.ceil(st.anker.rest) : '');
    this.slot('klopf', st.klopf.rest <= 0, st.klopf.rest > 0 ? 1 - st.klopf.anteil : 0, st.klopf.rest > 0 ? Math.ceil(st.klopf.rest) : '');
    const voll = st.abriss.punkte >= st.abriss.max;
    this.slot('abriss', voll, 0, '');
    if (this._ulti !== st.abriss.punkte) { this._ulti = st.abriss.punkte; this.slots.abriss.querySelectorAll('.punkte i').forEach((el, i) => el.classList.toggle('voll', i < st.abriss.punkte)); }
    // Runde
    if (sp.modus === 'raeumen') {
      const t = sp.rundenZeit; text($('runde-zeit'), `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
      const g = $('runde-gegner'); if (this.koepfe.length !== sp.bots.length || g._nr !== sp.rundenNr) { g._nr = sp.rundenNr; g.innerHTML = sp.bots.map(() => `<i>${KOPF}</i>`).join(''); this.koepfe = [...g.children]; g._t = null; }
      sp.bots.forEach((b, i) => { const k = this.koepfe[i]; if (k._tot !== b.tot) { k._tot = b.tot; k.classList.toggle('tot', b.tot); } });
    } else { text($('runde-zeit'), sp.modus === 'leistung' ? 'LEISTUNGSTEST ' + Math.max(0, Math.ceil(26 - (sp.leistung.t || 0))) + ' s' : 'SCHIESSSTAND'); text($('runde-gegner'), ''); this.koepfe = []; }
  }

  slot(k, bereit, abkling, zeit) {
    const d = this.slots[k]; if (d._b !== bereit) { d._b = bereit; d.classList.toggle('bereit', bereit); }
    d._a ||= d.querySelector('.abkling'); d._z ||= d.querySelector('.zeit');
    stil(d._a, 'transform', `scaleY(${abkling.toFixed(3)})`); text(d._z, zeit);
  }

  leeren() {
    for (const b of this.boegen) b.el.remove(); this.boegen = [];
    for (const z of this.zahlen) z.el.remove(); this.zahlen = [];
    $('meldungen').innerHTML = '';
  }
}
