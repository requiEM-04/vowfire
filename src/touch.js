// Handy-Steuerung: Stick links (schwebt dort, wo der Daumen aufsetzt), Blick rechts, Knöpfe rechts unten.
// Schreibt nur in "ein" (eingabe.js), das Spiel dahinter ist dasselbe wie mit Maus und Tastatur.
import * as THREE from 'three';
import { ein, loslassen } from './eingabe.js?v=0.11.1';
import { E } from './einstellungen.js?v=0.11.1';

const $ = (id) => document.getElementById(id), DEG = Math.PI / 180;
const GRAD_PRO_PUNKT = 0.26, STICK_R = 54;
const grob = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const finger = new Map();   // Berührung -> { rolle, x, y, t, el }

const ACHTECK = '<path class="rand" d="M31 4H69L96 31V69L69 96H31L4 69V31z"/>';
const BILD = {
  feuer: '<path d="M42 74V43c0-9 4-16 8-21 4 5 8 12 8 21v31z" fill="currentColor"/><path d="M40 79h20" stroke="currentColor" stroke-width="5"/>',
  zielen: '<path d="M34 30h32l7 7v22l-7 7H34l-7-7V37z" transform="translate(0 2)" fill="none" stroke="currentColor" stroke-width="5"/><path d="M50 18v16M50 66v16M18 50h16M66 50h16" stroke="currentColor" stroke-width="5"/><path d="M46 46h8v8h-8z" fill="currentColor"/>',
  springen: '<path d="M27 52l23-22 23 22M27 72l23-22 23 22" fill="none" stroke="currentColor" stroke-width="7"/>',
  ducken: '<path d="M27 28l23 22 23-22M27 48l23 22 23-22" fill="none" stroke="currentColor" stroke-width="7"/>',
  nachladen: '<path d="M71 40A25 25 0 1 0 75 55" fill="none" stroke="currentColor" stroke-width="6"/><path d="M78 24v22H56z" fill="currentColor"/>',
  wechseln: '<path d="M22 36h42v11H45l-4 12H29l3-12H22z" fill="currentColor"/><path d="M66 30l12 11-12 11M34 66l-12 9 12 9M24 75h50" fill="none" stroke="currentColor" stroke-width="5"/>',
  nutzen: '<path d="M34 74L24 52l7-4 7 9V28h7v22h3V24h7v26h3V28h7v24h3V36h7v26L68 78z" fill="currentColor"/>',
  pause: '<path d="M38 30v40M62 30v40" stroke="currentColor" stroke-width="9"/>',
};
const KNOEPFE = [['feuer', 'Feuer'], ['feuer2', 'Feuer links'], ['zielen', 'Zielen'], ['springen', 'Springen'], ['ducken', 'Ducken'], ['nachladen', 'Nachladen'], ['wechseln', 'Waffe wechseln'], ['nutzen', 'Kern legen oder entschärfen'], ['pause', 'Pause']];

export const istIos = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const alsApp = () => navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;
export const hochkant = () => innerHeight > innerWidth;

export class Touch {
  constructor(spiel) {
    this.spiel = spiel; this.ziel = null; this.sichtUhr = 0;
    const box = $('touch');
    box.insertAdjacentHTML('beforeend', '<div id="stick"><i></i></div>' + KNOEPFE.map(([k, n]) => `<div class="tk" data-t="${k}" role="button" aria-label="${n}"><svg viewBox="0 0 100 100">${ACHTECK}${BILD[k === 'feuer2' ? 'feuer' : k]}</svg></div>`).join(''));
    this.stick = $('stick'); this.knopf = Object.fromEntries([...box.querySelectorAll('.tk')].map((e) => [e.dataset.t, e]));
    this.modus(grob && navigator.maxTouchPoints > 0);
    // Umschalten, wenn jemand am Laptop auf den Bildschirm tippt oder am Tablet eine Maus benutzt
    addEventListener('pointerdown', (e) => { if (!ein.gefangen && (e.pointerType === 'touch') !== ein.touch && e.pointerType !== 'pen') this.modus(e.pointerType === 'touch'); }, true);
    const o = { passive: false };
    addEventListener('touchstart', (e) => this.auf(e), o); addEventListener('touchmove', (e) => this.zieh(e), o);
    addEventListener('touchend', (e) => this.ab(e), o); addEventListener('touchcancel', (e) => this.ab(e), o);
    for (const n of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(n, (e) => e.preventDefault(), o); // kein Zoomen
    document.addEventListener('visibilitychange', () => { if (document.hidden && ein.touch && ein.gefangen) loslassen(); });
    const drehen = () => this.drehen(); addEventListener('resize', drehen); addEventListener('orientationchange', () => setTimeout(drehen, 250));
    this.anwenden();
  }

  modus(an) {
    ein.touch = an; document.body.classList.toggle('touch', an); this.leeren();
    document.body.classList.toggle('ios-tab', an && istIos && !alsApp());
    if (this.spiel.hud) this.spiel.hud.tastenZeigen(); if (this.spiel.menue) this.spiel.menue.heldBauen(); if (this.spiel.renderer) this.spiel.grafikAnwenden();
  }
  anwenden() { document.body.style.setProperty('--k', (E.knopfGroesse * Math.min(1, Math.max(0.8, Math.max(innerWidth, innerHeight) / 800))).toFixed(3)); this.knopf.feuer2.classList.toggle('aus', !E.feuerLinks); }

  leeren() {
    finger.clear(); ein.akt.clear(); ein.stick.x = ein.stick.y = 0; ein.maus = [false, false, false];
    this.stickRuhe(); for (const k of Object.values(this.knopf)) k.classList.remove('an');
  }

  // Hochkant wird angehalten, quer geht es von selbst weiter
  drehen() {
    this.anwenden(); const sp = this.spiel; if (!ein.touch || sp.modus === 'menue' || sp.ende) return;
    if (hochkant()) { if (ein.gefangen) { loslassen(); this.wartetQuer = true; } }
    else if (this.wartetQuer) { this.wartetQuer = false; if (sp.menue.offen('pause')) sp.weiter(); }
  }

  spielt() { const sp = this.spiel; return ein.touch && sp.modus !== 'menue' && !sp.pausiert && !sp.ende; }

  auf(e) {
    if (!ein.touch) return; const ton = this.spiel.ton; if (ton.ctx && ton.ctx.state !== 'running') ton.starten();
    if (!this.spielt()) return;
    for (const t of e.changedTouches) {
      const el = t.target.closest ? t.target.closest('[data-t]') : null, art = el && el.dataset.t;
      if (!el && !(t.target.closest && t.target.closest('#touch, #hud, #leinwand, #tod'))) continue;
      e.preventDefault();
      if (art === 'pause') { if (this.spiel.leistung.aktiv) this.spiel.leistung.abbrechen(); else { this.leeren(); loslassen(); } return; }
      if (!ein.gefangen) continue;
      const f = { rolle: 'blick', x: t.clientX, y: t.clientY, t: e.timeStamp, el, art };
      if (art) { f.rolle = 'knopf'; el.classList.add('an'); this.druck(art, true); }
      else if (t.clientX < innerWidth * 0.42 && ![...finger.values()].some((q) => q.rolle === 'stick')) { f.rolle = 'stick'; f.x0 = Math.max(STICK_R * 0.7, t.clientX); f.y0 = Math.min(innerHeight - STICK_R * 0.6, t.clientY); this.stickZeigen(f); }
      finger.set(t.identifier, f);
    }
  }

  zieh(e) {
    if (!ein.touch || !finger.size) return; e.preventDefault();
    for (const t of e.changedTouches) {
      const f = finger.get(t.identifier); if (!f) continue;
      if (f.rolle === 'stick') { f.x = t.clientX; f.y = t.clientY; this.stickZeigen(f); continue; }
      if (f.art === 'feuer2') continue; // der linke Daumen soll den Blick nicht verreißen
      const dx = t.clientX - f.x, dy = t.clientY - f.y, dt = Math.max(4, e.timeStamp - f.t); f.x = t.clientX; f.y = t.clientY; f.t = e.timeStamp;
      // schnelles Wischen dreht weiter: langsam bleibt genau, schnell reicht für eine Kehrtwende
      const g = GRAD_PRO_PUNKT * (1 + 0.9 * Math.min(1, Math.max(0, (Math.hypot(dx, dy) / dt - 0.5) / 1.8)));
      ein.tx += dx * g; ein.ty += dy * g * 0.8;
    }
  }

  ab(e) {
    if (!ein.touch) return;
    for (const t of e.changedTouches) {
      const f = finger.get(t.identifier); if (!f) continue; finger.delete(t.identifier); if (e.cancelable) e.preventDefault();
      if (f.rolle === 'stick') { ein.stick.x = ein.stick.y = 0; this.stickRuhe(); }
      if (f.rolle === 'knopf') { if (f.art !== 'ducken' && f.art !== 'zielen') f.el.classList.remove('an'); this.druck(f.art, false); }
    }
  }

  druck(art, an) {
    if (art === 'feuer' || art === 'feuer2') { ein.maus[0] = an || [...finger.values()].some((f) => f.art === 'feuer' || f.art === 'feuer2'); if (an) ein.mausFrisch[0] = true; }
    else if (art === 'zielen') { if (E.zielArt === 'halten') ein.maus[2] = an; else if (an) ein.maus[2] = !ein.maus[2]; }
    else if (art === 'ducken') { if (an) { if (ein.akt.has('ducken')) ein.akt.delete('ducken'); else ein.akt.add('ducken'); } }
    else if (art === 'nutzen') { if (an) ein.akt.add('nutzen'); else ein.akt.delete('nutzen'); }
    else if (an) { if (art === 'springen') ein.akt.delete('ducken'); ein.aktFrisch.add(art); }
  }

  stickRuhe() { const el = this.stick; el.classList.remove('an', 'lauf'); el.style.transform = el.firstChild.style.transform = ''; }
  stickZeigen(f) {
    let dx = f.x - f.x0, dy = f.y - f.y0; const L = Math.hypot(dx, dy);
    if (L > STICK_R) { const k = (L - STICK_R) / L; f.x0 += dx * k; f.y0 += dy * k; dx -= dx * k; dy -= dy * k; } // Mitte wandert mit
    const s = Math.min(1, L / STICK_R), tot = 0.14, w = s <= tot ? 0 : (s - tot) / (1 - tot), n = Math.hypot(dx, dy) || 1;
    ein.stick.x = dx / n * w; ein.stick.y = dy / n * w;
    const el = this.stick; el.classList.add('an'); el.classList.toggle('lauf', w >= 0.72); el.style.transform = `translate(${f.x0}px, ${f.y0}px)`; el.firstChild.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  // je Bild vor dem Drehen: Blick aus den Fingern plus Zielhilfe. Verändert spieler.gier / nick
  bild(dt) {
    const sp = this.spiel, s = sp.spieler, k = DEG * E.touchEmpf * (sp.waffe.zielen > 0.5 ? E.touchZielEmpf * (sp.waffe.w.fernrohr ? 0.42 : 1) : 1);
    // Umschalter zeigen, was wirklich gilt (auch nach Tod oder Neustart)
    for (const [n, an] of [['zielen', ein.maus[2]], ['ducken', ein.akt.has('ducken')]]) if (this.knopf[n]._an !== an) { this.knopf[n]._an = an; this.knopf[n].classList.toggle('an', an); }
    if (s.tot) { this.ziel = null; return; }
    const hilfe = { aus: 0, normal: 1, stark: 1.7 }[E.zielhilfe] ?? 1;
    let brems = 1;
    if (hilfe && dt > 0) {
      const alt = this.ziel, z = this.zielSuchen(dt); this.ziel = z;
      if (z) {
        const nah = 1 - Math.min(1, Math.max(0, z.ab - z.r) / (z.weit - z.r)); brems = 1 - 0.42 * nah * Math.min(1.25, hilfe);
        const taetig = ein.maus[0] || ein.stick.x || ein.stick.y || ein.tx || ein.ty;
        // mitgehen: ein Teil der Bewegung des Ziels wird übernommen, dazu beim Schießen oder Zielen ein leichter Zug zur Mitte
        if (alt && alt.b === z.b && taetig) { const m = Math.min(0.8, 0.5 * hilfe) * nah; s.gier += winkel(z.gier - alt.gier) * m; s.nick += (z.nick - alt.nick) * m; }
        if (ein.maus[0] || sp.waffe.zielen > 0.5) { const zug = 9 * hilfe * nah * DEG * dt, dg = winkel(z.gier - s.gier), dn = z.nick - s.nick, L = Math.hypot(dg, dn); if (L > z.r * 0.35) { const q = Math.min(1, zug / L); s.gier += dg * q; s.nick += dn * q; } }
      }
    }
    s.gier -= ein.tx * k * brems; s.nick = THREE.MathUtils.clamp(s.nick - ein.ty * k * brems, -89 * DEG, 89 * DEG);
  }

  zielSuchen(dt) {
    const sp = this.spiel, s = sp.spieler, a = sp.augePos(); let best = null;
    for (const b of sp.bots) {
      if (b.tot) continue; const dx = b.pos.x - a.x, dy = b.pos.y + 1.32 - b.duck * 0.42 - a.y, dz = b.pos.z - a.z, d = Math.hypot(dx, dz); if (d > 45 || d < 0.8) continue;
      const gier = Math.atan2(-dx, -dz), nick = Math.atan2(dy, d), ab = Math.hypot(winkel(gier - s.gier), nick - s.nick), r = Math.atan(0.30 / d), weit = r * 2.2 + 2.2 * DEG;
      if (ab < weit && (!best || ab < best.ab)) best = { b, gier, nick, ab, r, weit, p: { x: b.pos.x, y: a.y + dy, z: b.pos.z } };
    }
    if (!best) return null;
    this.sichtUhr -= dt; if (this.sichtUhr <= 0 || this.sichtBot !== best.b) { this.sichtUhr = 0.1; this.sichtBot = best.b; this.sichtFrei = sp.welt.sicht(a, new THREE.Vector3(best.p.x, best.p.y, best.p.z)); }
    return this.sichtFrei ? best : null;
  }
}
const winkel = (x) => Math.atan2(Math.sin(x), Math.cos(x));
