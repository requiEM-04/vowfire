// Einstellungen: Werte, Speichern (localStorage "vowfire.einstellungen"), Standard
const SCHLUESSEL = 'vowfire.einstellungen';
const STAND_VERSION = 2;

const reduziert = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export const STANDARD = {
  empfindlichkeit: 1.0,       // Grad pro Mauszählung = 0,07 * Wert (übliche Umrechnung taktischer Shooter)
  zielEmpfindlichkeit: 1.0,   // Faktor beim Zielen
  touchEmpf: 1.0, touchZielEmpf: 0.7, // Handy: Faktor auf Grad je Bildpunkt
  zielhilfe: 'normal', zielArt: 'tippen', feuerLinks: true, knopfGroesse: 1,
  sichtfeld: 100,             // horizontal, Grad
  kreuz: { farbe: '#7dff6a', laenge: 6, abstand: 4, dicke: 2, punkt: false, umriss: true, dynamisch: true },
  ton: true, lautstaerke: 0.8,
  blitze: reduziert ? 'gedaempft' : 'voll',
  wackeln: reduziert ? 'halb' : 'voll',
  grafik: 'mittel',
  schwierigkeit: 'mittel',
  zahlen: true,
  fpsZeigen: false,
  tasten: {
    vor: 'KeyW', zurueck: 'KeyS', links: 'KeyA', rechts: 'KeyD',
    springen: 'Space', ducken: 'ControlLeft', leise: 'ShiftLeft',
    nachladen: 'KeyR', beton: 'KeyC', anker: 'KeyQ', klopf: 'KeyE', abriss: 'KeyX',
  },
};

function tief(a) { return JSON.parse(JSON.stringify(a)); }

export const E = tief(STANDARD);

export function laden() {
  try {
    const s = JSON.parse(localStorage.getItem(SCHLUESSEL) || 'null');
    if (s && typeof s === 'object') {
      if ((s.version || 1) < 2 && s.empfindlichkeit === 0.35) delete s.empfindlichkeit; // alter Standard -> neuer Standard
      for (const k of Object.keys(STANDARD)) {
        if (s[k] === undefined) continue;
        if (typeof STANDARD[k] === 'object') Object.assign(E[k], s[k]);
        else E[k] = s[k];
      }
    }
  } catch (_) { /* egal */ }
}

export function speichern() {
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify({ ...E, version: STAND_VERSION })); } catch (_) { /* egal */ }
}

export function zuruecksetzen() {
  const s = tief(STANDARD);
  for (const k of Object.keys(s)) E[k] = s[k];
  speichern();
}

// Wackel-Faktor 1 / 0.5 / 0
export function wackelFaktor() { return E.wackeln === 'voll' ? 1 : E.wackeln === 'halb' ? 0.5 : 0; }
export function blitzFaktor() { return E.blitze === 'voll' ? 1 : 0.5; }

// cm pro 360° bei 800 DPI. Grad pro Zählung = 0.022 * sens * (Ganzzahl-Skala)
export const GRAD_PRO_ZAEHLUNG = 0.07;
export function cmPro360(sens) {
  const zaehlungen = 360 / (GRAD_PRO_ZAEHLUNG * sens);
  return zaehlungen / 800 * 2.54;
}

export const TASTEN_NAMEN = {
  vor: 'Vorwärts', zurueck: 'Rückwärts', links: 'Links', rechts: 'Rechts', springen: 'Springen', ducken: 'Ducken',
  leise: 'Leise gehen', nachladen: 'Nachladen', beton: 'Schnellbeton (C)', anker: 'Ankerbolzen (Q)', klopf: 'Klopfprobe (E)', abriss: 'Abriss (X)',
};
