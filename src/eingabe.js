// Eingabe: Tasten nach e.code, Maus roh, Pointer Lock mit Rückfall, Browser-Kürzel
import { E } from './einstellungen.js?v=0.10.0';

export const ein = {
  gedrueckt: new Set(),
  frisch: new Set(),       // in diesem Bild neu gedrückt (Codes)
  maus: [false, false, false],
  mausFrisch: [false, false, false],
  dx: 0, dy: 0,
  gefangen: false,
  aktiv: false,            // Spiel will Eingaben
  aufFang: null,           // Rückruf bei Fang-Änderung
  tasteWarten: null,       // Rückruf für Tasten-Neubelegung
  // Touch (touch.js): Aktionen statt Tasten, Stick -1..1, Blick in Grad
  touch: false, akt: new Set(), aktFrisch: new Set(), stick: { x: 0, y: 0 }, tx: 0, ty: 0,
};

export function taste(aktion) { return ein.gedrueckt.has(E.tasten[aktion]) || ein.akt.has(aktion); }
export function tasteFrisch(aktion) { return ein.frisch.has(E.tasten[aktion]) || ein.aktFrisch.has(aktion); }

let leinwand;

export function eingabeStarten(canvas) {
  leinwand = canvas;
  addEventListener('keydown', (e) => {
    if (ein.tasteWarten) { e.preventDefault(); const f = ein.tasteWarten; ein.tasteWarten = null; f(e.code); return; }
    if (ein.aktiv && ein.gefangen) {
      // Browser-Kürzel abfangen, soweit möglich (Strg = Ducken)
      if (e.code !== 'Escape' && e.code !== 'F11' && e.code !== 'F12') e.preventDefault();
    }
    if (!e.repeat) ein.frisch.add(e.code);
    ein.gedrueckt.add(e.code);
  });
  addEventListener('keyup', (e) => { ein.gedrueckt.delete(e.code); });
  addEventListener('blur', () => { ein.gedrueckt.clear(); ein.maus = [false, false, false]; });
  addEventListener('mousedown', (e) => {
    if (!ein.gefangen) return;
    ein.maus[e.button] = true; ein.mausFrisch[e.button] = true;
  });
  addEventListener('mouseup', (e) => { ein.maus[e.button] = false; });
  addEventListener('wheel', (e) => { if (ein.gefangen && Math.abs(e.deltaY) > 2) ein.aktFrisch.add('wechseln'); }, { passive: true });
  addEventListener('contextmenu', (e) => e.preventDefault());
  let letzteDx = 0, letzteDy = 0;
  addEventListener('mousemove', (e) => {
    if (!ein.gefangen) return;
    const mx = e.movementX, my = e.movementY;
    // Ausreißer: plötzlicher Riesensprung ohne Vorlauf -> verwerfen (kein "Herumspringen" der Kamera)
    if ((Math.abs(mx) > 300 && Math.abs(mx) > Math.abs(letzteDx) * 8 + 60) || (Math.abs(my) > 300 && Math.abs(my) > Math.abs(letzteDy) * 8 + 60)) { letzteDx = letzteDy = 0; return; }
    letzteDx = mx; letzteDy = my;
    ein.dx += mx; ein.dy += my;
  });
  document.addEventListener('pointerlockchange', () => {
    if (ein.touch) return;
    ein.gefangen = document.pointerLockElement === leinwand;
    if (!ein.gefangen) { ein.maus = [false, false, false]; ein.gedrueckt.clear(); }
    ein.aufFang && ein.aufFang(ein.gefangen);
  });
  document.addEventListener('fullscreenchange', () => {
    try {
      if (document.fullscreenElement && navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock();
      else if (navigator.keyboard && navigator.keyboard.unlock) navigator.keyboard.unlock();
    } catch (_) { /* egal */ }
  });
  addEventListener('beforeunload', (e) => {
    if (ein.aktiv && !ein.touch) { e.preventDefault(); e.returnValue = ''; }
  });
}

// Am Handy gibt es nichts zu fangen: "gefangen" heißt dort nur, dass die Finger das Spiel steuern
function touchFang(an) { if (ein.gefangen === an) return; ein.gefangen = an; if (!an) { ein.maus = [false, false, false]; ein.akt.clear(); ein.stick.x = ein.stick.y = 0; } ein.aufFang && ein.aufFang(an); }

export async function fangen() {
  if (ein.touch) { touchFang(true); return; }
  if (!leinwand || document.pointerLockElement === leinwand) return;
  try {
    const p = leinwand.requestPointerLock({ unadjustedMovement: true });
    if (p && p.then) await p;
  } catch (_) {
    try { const p = leinwand.requestPointerLock(); if (p && p.then) await p; } catch (_e) { /* abgelehnt */ }
  }
}

export function loslassen() { if (ein.touch) touchFang(false); else if (document.pointerLockElement) document.exitPointerLock(); }

export function bildEnde(tickLief) {
  if (tickLief) frischLeeren();
  ein.dx = 0; ein.dy = 0; ein.tx = 0; ein.ty = 0;
}

export function frischLeeren() { ein.frisch.clear(); ein.aktFrisch.clear(); ein.mausFrisch = [false, false, false]; }
