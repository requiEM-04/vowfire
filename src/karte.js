// Karten als Daten. Block: [mitteX, unterkanteY, mitteZ, breite(x), höhe(y), tiefe(z)]
// Rampe: [x0, z0, x1, z1, yUnten, yOben, achse, richtung(+1 steigt zu x1/z1, -1 zu x0/z0)]

function treppe(x0, x1, zStart, zEnde, y0, stufen, hoehe, m = 'galerie') {
  // Stufen entlang z (zStart unten -> zEnde oben)
  const out = []; const tiefe = (zEnde - zStart) / stufen;
  for (let i = 1; i <= stufen; i++) {
    const za = zStart + (i - 1) * tiefe, zb = zStart + i * tiefe;
    out.push({ b: [(x0 + x1) / 2, y0, (za + zb) / 2, Math.abs(x1 - x0), hoehe * i / stufen, Math.abs(tiefe)], m });
  }
  return out;
}
function treppeX(z0, z1, xStart, xEnde, y0, stufen, hoehe, m = 'podest') {
  const out = []; const tiefe = (xEnde - xStart) / stufen;
  for (let i = 1; i <= stufen; i++) {
    const xa = xStart + (i - 1) * tiefe, xb = xStart + i * tiefe;
    out.push({ b: [(xa + xb) / 2, y0, (z0 + z1) / 2, Math.abs(tiefe), hoehe * i / stufen, Math.abs(z1 - z0)], m });
  }
  return out;
}

export const ROHBAU = {
  name: 'Rohbau',
  groesse: [48, 32], decke: 9,
  licht: { richtung: [-0.35, -1, 0.25], schattenBreite: 54, schattenTiefe: 40 },
  bloecke: [
    // Boden
    { b: [0, -2, 0, 48, 1, 32], m: 'grube' },
    { b: [0, -1, -9.5, 48, 1, 13], m: 'boden' },
    { b: [0, -1, 10.5, 48, 1, 11], m: 'boden' },
    { b: [-14.5, -1, 1, 19, 1, 8], m: 'boden' },
    { b: [14.5, -1, 1, 19, 1, 8], m: 'boden' },
    // Grube: Stufen West, Deckung
    { b: [-4.65, -1, 1, 0.7, 0.67, 3], m: 'grube' },
    { b: [-3.95, -1, 1, 0.7, 0.34, 3], m: 'grube' },
    { b: [0, -1, -1, 2.4, 1, 0.6], m: 'deckung', zer: 1 },
    { b: [-1.5, -1, 3, 0.6, 1, 2], m: 'deckung', zer: 1 },
    // Außenwände + Decke
    { b: [0, -2, -16.5, 50, 12, 1], m: 'wand' },
    { b: [0, -2, 16.5, 50, 12, 1], m: 'wand' },
    { b: [-24.5, -2, 0, 1, 12, 34], m: 'wand' },
    { b: [24.5, -2, 0, 1, 12, 34], m: 'wand' },
    { b: [0, 9, 0, 50, 1, 34], m: 'decke' },
    // Galerie Nord (3 m) und West (3 m)
    { b: [0, 0, -14, 48, 3, 4], m: 'galerie' },
    { b: [-22, 0, 2, 4, 3, 28], m: 'galerie' },
    { b: [9, 0, -10.75, 2, 3, 2.5], m: 'galerie' },      // Absatz oben an Rampe A
    { b: [-18.75, 0, 3, 2.5, 3, 2], m: 'galerie' },      // Absatz oben an Rampe B
    // Brüstungen Galerie
    { b: [-15.05, 3, -11.95, 9.9, 1, 0.1], m: 'metall' },
    { b: [-2.0, 3, -11.95, 12, 1, 0.1], m: 'metall' },
    { b: [12, 3, -11.95, 4, 1, 0.1], m: 'metall' },
    { b: [-19.95, 3, -7, 0.1, 1, 9.8], m: 'metall' },
    { b: [-19.95, 3, 10.5, 0.1, 1, 11], m: 'metall' },
    // Hochpodest (5 m) Nordost + Treppe von der Galerie
    { b: [21, 0, -13, 6, 5, 6], m: 'podest' },
    ...treppeX(-16, -14, 12, 18, 3, 6, 2, 'podest'),
    { b: [21, 5, -10.05, 6, 1, 0.1], m: 'metall' },
    { b: [18.05, 5, -12, 0.1, 1, 4], m: 'metall' },
    // Treppe zur Nordgalerie
    ...treppe(-10, -8, -6.6, -12, 0, 9, 3),
    // Kistenstapel (Sprung)
    { b: [15, 0, -7.5, 1.6, 0.9, 1.6], m: 'kiste' },
    { b: [15, 0, -9.4, 1.6, 1.85, 2.2], m: 'kiste' },
    { b: [15, 0, -11.25, 1.6, 2.8, 1.5], m: 'kiste' },
    // Lange Mauer mit Fenster und Bruchwand 1
    { b: [8, 0, 2, 0.4, 3.2, 4], m: 'wand2' },
    { b: [8, 0, 4.75, 0.4, 1.1, 1.5], m: 'wand2' },
    { b: [8, 1.8, 4.75, 0.4, 1.4, 1.5], m: 'wand2' },
    { b: [8, 0, 6.75, 0.4, 3.2, 2.5], m: 'wand2' },
    { b: [8, 0, 9.5, 0.4, 3, 3], m: 'bruch', bruch: 1 },
    { b: [8, 3, 9.5, 0.4, 0.2, 3], m: 'wand2' },
    { b: [8, 0, 11.5, 0.4, 3.2, 1], m: 'wand2' },
    // Enger Gang Süd (2 m breit, 12 m lang)
    { b: [-2, 0, 13.8, 12, 3.2, 0.4], m: 'wand2' },
    // Trennwand West mit Tür und Bruchwand 2
    { b: [-12, 0, -4, 0.4, 3.2, 4], m: 'wand2' },
    { b: [-12, 2.4, -1, 0.4, 0.8, 2], m: 'wand2' },
    { b: [-12, 0, 3, 0.4, 3.2, 6], m: 'wand2' },
    { b: [-12, 0, 7.5, 0.4, 3, 3], m: 'bruch', bruch: 1 },
    { b: [-12, 3, 7.5, 0.4, 0.2, 3], m: 'wand2' },
    { b: [-12, 0, 9.5, 0.4, 3.2, 1], m: 'wand2' },
    // Trennwand Ost mit Tür
    { b: [16, 0, 3.5, 0.4, 3.2, 3], m: 'wand2' },
    { b: [16, 2.4, 6, 0.4, 0.8, 2], m: 'wand2' },
    { b: [16, 0, 8.5, 0.4, 3.2, 3], m: 'wand2' },
    // Säulen 1x1 bis zur Decke
    { b: [-6, 0, -5, 1, 9, 1], m: 'saeule' },
    { b: [4, 0, -5, 1, 9, 1], m: 'saeule' },
    { b: [-6, 0, 9, 1, 9, 1], m: 'saeule' },
    { b: [12, 0, -3, 1, 9, 1], m: 'saeule' },
    { b: [20, 0, 4, 1, 9, 1], m: 'saeule' },
    // Hüfthohe Deckung (1,0 m)
    { b: [-2, 0, -6.5, 2.4, 1, 0.6], m: 'deckung', zer: 1 },
    { b: [10, 0, -5, 0.6, 1, 2.4], m: 'deckung', zer: 1 },
    { b: [-16, 0, -6, 2.4, 1, 0.6], m: 'deckung', zer: 1 },
    { b: [12, 0, 12, 2.4, 1, 0.6], m: 'deckung', zer: 1 },
    { b: [-8, 0, 6, 0.6, 1, 2.4], m: 'deckung', zer: 1 },
    { b: [20, 0, -6, 2.4, 1, 0.6], m: 'deckung', zer: 1 },
    { b: [-18, 0, 13, 2.4, 1, 0.6], m: 'deckung', zer: 1 },
    { b: [-14, 3, -14.5, 0.6, 1, 1.6], m: 'deckung', zer: 1 },
    { b: [0, 3, -13, 1.6, 1, 0.6], m: 'deckung', zer: 1 },
    { b: [-22, 3, 8, 1.6, 1, 0.6], m: 'deckung', zer: 1 },
    // Kopfhohe Deckung (1,8 m)
    { b: [2, 0, 9, 1.2, 1.8, 1.2], m: 'deckung2', zer: 1 },
    { b: [-16, 0, 1, 1.2, 1.8, 1.2], m: 'deckung2', zer: 1 },
    { b: [20, 0, 10, 1.2, 1.8, 2.4], m: 'deckung2', zer: 1 },
    { b: [-3, 0, -10.5, 1.2, 1.8, 1.2], m: 'deckung2', zer: 1 },
    { b: [12, 0, 6, 1.2, 1.8, 1.2], m: 'deckung2', zer: 1 },
  ],
  rampen: [
    [2, -1, 5, 3, -1, 0, 'x', 1],            // Grube Ost
    [2, -12, 8, -9.5, 0, 3, 'x', 1],         // Rampe A zur Nordgalerie
    [-20, 4, -17.5, 10, 0, 3, 'z', -1],      // Rampe B zur Westgalerie
  ],
  lampen: [[-12, -6], [0, -6], [12, -6], [-12, 6], [0, 6], [12, 6], [-20, 0], [20, 0]],
  spieler: { pos: [-16, 14.8], blick: -2.4 },
  // Wegpunkte: [x, z, deckung?]
  wegpunkte: [
    [-18, 11.5], [-16, 11], [-16, -0.3, 1], [-15, 2.3, 1], [-16, -7, 1], [-14, -9], [-18, -3], [-14, 6], [-14, -1],
    [-18.75, 9], [-18.75, 6.5], [-18.75, 3], [-22, 3], [-23.4, 8], [-20.6, 8], [-22, 8.9, 1], [-22, 13], [-22, -5], [-22, -10],
    [-18, -14], [-21.5, -14], [-16, -12.8], [-13.2, -14.5, 1], [-9, -14], [-9, -7], [-9, -9.5], [-9, -12.8],
    [0, -14, 1], [6, -14], [9, -14], [9, -10.75], [5, -10.75], [1.2, -10.75],
    [13, -14.6], [17.3, -15], [19.5, -14.8], [21, -11.5, 1], [22.5, -14],
    [-6, -9], [-2, -7.4, 1], [-2, -5.6, 1], [4, -9], [4, -6.2, 1], [10, -8], [9.1, -5, 1], [10.9, -5, 1],
    [12, -1.6, 1], [15, -4], [20, -7, 1], [20, -4.9, 1], [21, -1],
    [-3, 1], [0, 0.1, 1], [-2.4, 3, 1], [3.5, 1], [6, 1], [-5.9, 1], [-4.65, 1], [-3.6, 1],
    [10, 2], [9, 4.75, 1], [7.1, 4.75, 1], [12, 7.3, 1], [12, 4.7, 1], [14, 9], [15, 6], [17.2, 6],
    [21.3, 10, 1], [18.7, 10, 1], [22, 14], [12, 13, 1], [12, 11, 1], [20, 2],
    [6, 13], [4.8, 15], [0, 15], [-4, 15], [-8.8, 15], [-10, 12], [2, 7.7, 1], [2, 10.3, 1], [-4, 9],
    [-8.9, 6, 1], [-7.1, 6, 1], [7.1, 2, 1], [7.1, 10, 1], [-12.9, -1], [-11.1, -1],
    [9, 9.5], [-13, 7.5], [-11, 7.5], [-6.5, 2], [-9, 1],
  ],
  bots: [
    { pos: [20, 8], route: [[21.3, 10], [22, 14], [14, 9], [15, 6], [20, 2]] },
    { pos: [10, -8], route: [[10, -8], [15, -4], [21, -1], [12, -1.6], [4, -9]] },
    { pos: [0, -14], route: [[0, -14], [-9, -14], [-18, -14], [-9, -14], [9, -14]] },
    { pos: [21, -11.5], route: [[21, -11.5], [22.5, -14], [19.5, -14.8]] },
    { pos: [-3, 1], route: [[-3, 1], [3.5, 1], [6, 1], [-2.4, 3], [-6.5, 2]] },
  ],
};

// Schießstand: lange Halle, Schütze bei z≈2, Bahn Richtung -z
export const STAND = {
  name: 'Schießstand',
  groesse: [12, 50], decke: 6,
  licht: { richtung: [-0.2, -1, 0.15], schattenBreite: 16, schattenTiefe: 56 },
  bloecke: [
    { b: [0, -1, -21, 12, 1, 50], m: 'boden' },
    { b: [0, -1, -46.5, 14, 8, 1], m: 'wand' },
    { b: [0, -1, 4.5, 14, 8, 1], m: 'wand' },
    { b: [-6.5, -1, -21, 1, 8, 52], m: 'wand' },
    { b: [6.5, -1, -21, 1, 8, 52], m: 'wand' },
    { b: [0, 6, -21, 14, 1, 52], m: 'decke' },
    { b: [0, 0, 0, 12, 1.0, 0.3], m: 'metall' },                 // Brüstung
    { b: [0, 1.0, 0, 12, 5, 0.3], m: 'unsichtbar', nurSpieler: 1 }, // Sperre für den Spieler
  ],
  rampen: [],
  lampen: [[0, 0], [0, -10], [0, -20], [0, -30], [0, -40]],
  spieler: { pos: [0, 2], blick: 0 },
  wegpunkte: [],
  bots: [],
  marken: [5, 10, 20, 30, 40],
  puppen: [
    { pos: [-3, -10] }, { pos: [3, -10] }, { pos: [-1.5, -20] }, { pos: [1.5, -30] }, { pos: [0, -40] },
    { pos: [-5, -15], bahn: [-5, 5], tempo: 2 },
    { pos: [5, -22], bahn: [-5, 5], tempo: 3 },
    { pos: [-5, -28], bahn: [-5, 5], tempo: 4 },
  ],
};
