// HUD: Fadenkreuz, Treffermarken, Richtungsbögen, Leben, Munition, Fähigkeiten, Meldungen, Schadenszahlen
import * as THREE from 'three';
import { E } from './einstellungen.js?v=0.4.3';

const CACHE = {};
const $ = (id) => CACHE[id] || (CACHE[id] = document.getElementById(id));
function text(el, t) { t = String(t); if (el._t !== t) { el._t = t; el.textContent = t; } }
function stil(el, k, v) { const key = '_s' + k; if (el[key] !== v) { el[key] = v; el.style[k] = v; } }

const SYMBOLE = {
  beton: '<svg viewBox="0 0 26 26"><path d="M3 20h20v3H3z M6 13h14v6H6z" fill="#e8e6e1"/><path d="M8 12c0-3 2-5 5-5s5 2 5 5" stroke="#ffb27a" stroke-width="2" fill="none"/></svg>',
  anker: '<svg viewBox="0 0 26 26"><path d="M4 22L18 8" stroke="#e8e6e1" stroke-width="2.5"/><path d="M15 5l6 6-3 1-4-4z" fill="#ffb27a"/><circle cx="5" cy="21" r="2.5" fill="none" stroke="#e8e6e1" stroke-width="1.5"/></svg>',
  klopf: '<svg viewBox="0 0 26 26"><path d="M12 4h10v6H12z" fill="#e8e6e1"/><path d="M16 10v10" stroke="#e8e6e1" stroke-width="2.5"/><path d="M2 23c4-3 18-3 22 0" stroke="#ffb27a" stroke-width="1.8" fill="none"/></svg>',
  abriss: '<svg viewBox="0 0 26 26"><path d="M5 8h16v11H5z" fill="#ff8a3d"/><path d="M9 8v11M17 8v11" stroke="#222" stroke-width="2"/><path d="M13 3v5" stroke="#e8e6e1" stroke-width="1.5"/></svg>',
};

export class Hud {
  constructor(spiel) {
    this.spiel = spiel;
    this.kreuz = $('fadenkreuz'); this.kx = this.kreuz.getContext('2d');
    this.marke = $('treffermarke'); this.markeZeit = 0;
    this.boegen = []; this.zahlen = [];
    const f = $('faehigkeiten'); f.innerHTML = '';
    this.slots = {};
    for (const [k, taste, name] of [['beton', 'C', 'BETON'], ['anker', 'Q', 'ANKER'], ['klopf', 'E', 'KLOPFEN'], ['abriss', 'X', 'ABRISS']]) {
      const d = document.createElement('div'); d.className = 'faeh' + (k === 'abriss' ? ' ulti' : '');
      d.innerHTML = `<div class="abkling"></div><span class="taste">${taste}</span><div class="symbol">${SYMBOLE[k]}</div><div class="name">${name}</div><div class="zeit"></div>` +
        (k === 'beton' ? '<div class="ladungen"><i></i><i></i></div>' : '') + (k === 'abriss' ? '<div class="ulti-rauten">' + '<i></i>'.repeat(7) + '</div>' : '');
      f.appendChild(d); this.slots[k] = d;
    }
    this.kreuzZeichnen();
  }

  taste(name) { return name; }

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
    // art: 'rumpf' | 'kopf' | 'kill'
    const m = this.marke;
    m.style.color = art === 'kopf' ? '#ffcc33' : art === 'kill' ? '#ff4433' : '#ffffff';
    const s = art === 'kill' ? 46 : art === 'kopf' ? 38 : 30;
    m.style.width = m.style.height = s + 'px';
    m.style.opacity = 1; this.markeZeit = art === 'kill' ? 0.3 : 0.12;
  }

  richtungTreffer(quelle, sp) {
    if (!quelle) return;
    const dx = quelle.x - sp.pos.x, dz = quelle.z - sp.pos.z;
    const winkel = Math.atan2(dx, -dz) + sp.gier; // 0 = vorne
    const el = document.createElement('div'); el.className = 'richtung-bogen';
    el.style.transform = `rotate(${winkel}rad)`;
    $('richtung').appendChild(el); this.boegen.push({ el, t: 1.2 });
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
    const el = $('xray-hinweis'); el.textContent = n > 0 ? `KLOPFPROBE · ${n} GEGNER AUF DEINER EBENE` : 'KLOPFPROBE · NIEMAND AUF DEINER EBENE';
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
    if (this.markeZeit > 0) { this.markeZeit -= dt; if (this.markeZeit <= 0) this.marke.style.opacity = 0; else this.marke.style.opacity = Math.min(1, this.markeZeit * 10); }
    // Bögen
    for (let i = this.boegen.length - 1; i >= 0; i--) { const b = this.boegen[i]; b.t -= dt; b.el.style.opacity = Math.max(0, b.t); if (b.t <= 0) { b.el.remove(); this.boegen.splice(i, 1); } }
    // Zahlen
    for (let i = this.zahlen.length - 1; i >= 0; i--) {
      const z = this.zahlen[i]; z.t -= dt; z.p.y += dt * 0.6;
      const v = z.p.clone().project(sp.kamera);
      if (v.z > 1 || z.t <= 0) { z.el.remove(); this.zahlen.splice(i, 1); continue; }
      z.el.style.left = ((v.x + 1) / 2 * innerWidth + z.dx) + 'px'; z.el.style.top = ((1 - v.y) / 2 * innerHeight) + 'px';
      z.el.style.opacity = Math.min(1, z.t * 3);
    }
    // Leben
    text($('leben-zahl'), Math.ceil(s.leben));
    stil($('leben-balken'), 'width', s.leben + '%');
    stil($('leben-balken'), 'background', s.leben < 35 ? '#ff5a4a' : '#e9e6df');
    stil($('vignette'), 'opacity', String(s.leben < 40 ? Math.round((1 - s.leben / 40) * 90) / 100 : 0));
    // Munition
    const mag = $('muni-mag'); text(mag, w.mag); if (mag._leer !== (w.mag <= 5)) { mag._leer = w.mag <= 5; mag.classList.toggle('leer', mag._leer); }
    text($('muni-res'), sp.test.unendlich ? ' / ∞' : ' / ' + w.reserve);
    text($('nachlade-hinweis'), w.zustand === 'nachladen' ? 'NACHLADEN' : (w.mag === 0 && w.reserve === 0 ? 'KEINE MUNITION' : ''));
    // Fähigkeiten
    const st = sp.rebar.status();
    this.slot('beton', st.beton.ladungen > 0, st.beton.ladungen > 0 ? 0 : 1 - st.beton.anteil, st.beton.ladungen > 0 ? '' : Math.ceil(st.beton.rest));
    if (this._lad !== st.beton.ladungen) { this._lad = st.beton.ladungen; this.slots.beton.querySelectorAll('.ladungen i').forEach((el, i) => el.classList.toggle('leer', i >= st.beton.ladungen)); }
    this.slot('anker', st.anker.rest <= 0, st.anker.rest > 0 ? 1 - st.anker.anteil : 0, st.anker.rest > 0 ? Math.ceil(st.anker.rest) : '');
    this.slot('klopf', st.klopf.rest <= 0, st.klopf.rest > 0 ? 1 - st.klopf.anteil : 0, st.klopf.rest > 0 ? Math.ceil(st.klopf.rest) : '');
    const voll = st.abriss.punkte >= st.abriss.max;
    this.slot('abriss', voll, 0, '');
    if (this._ulti !== st.abriss.punkte) { this._ulti = st.abriss.punkte; this.slots.abriss.querySelectorAll('.ulti-rauten i').forEach((el, i) => el.classList.toggle('voll', i < st.abriss.punkte)); }
    // Runde
    if (sp.modus === 'raeumen') {
      const t = sp.rundenZeit; text($('runde-zeit'), `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`);
      let rest = 0; for (const b of sp.bots) if (!b.tot) rest++; text($('runde-gegner'), `${rest} GEGNER`);
    } else { text($('runde-zeit'), sp.modus === 'leistung' ? 'LEISTUNGSTEST ' + Math.max(0, Math.ceil(26 - (sp.leistung.t || 0))) + ' s' : 'SCHIESSSTAND'); text($('runde-gegner'), ''); }
  }

  slot(k, bereit, abkling, zeit) {
    const d = this.slots[k]; if (d._b !== bereit) { d._b = bereit; d.classList.toggle('bereit', bereit); }
    d._a ||= d.querySelector('.abkling'); d._z ||= d.querySelector('.zeit');
    stil(d._a, 'height', Math.round(abkling * 1000) / 10 + '%'); text(d._z, zeit);
  }

  leeren() {
    for (const b of this.boegen) b.el.remove(); this.boegen = [];
    for (const z of this.zahlen) z.el.remove(); this.zahlen = [];
    $('meldungen').innerHTML = '';
  }
}
