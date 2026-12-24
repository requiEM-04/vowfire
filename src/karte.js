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

// Außenwand mit Fensteröffnungen. achse 'x' = Wand quer zu x (läuft entlang z). fenster: [Mitte, Breite]
function aussenwand(achse, wo, von, bis, unten, oben, fenster, yu, yo) {
  const out = [], b = (a, e, y0, y1, extra) => {
    if (e - a < 0.01) return; const m = (a + e) / 2, l = e - a;
    out.push({ b: achse === 'x' ? [wo, y0, m, 1, y1 - y0, l] : [m, y0, wo, l, y1 - y0, 1], m: 'wand', ...extra });
  };
  b(von, bis, unten, yu); b(von, bis, yo, oben);
  let a = von;
  for (const [m, w] of fenster) { b(a, m - w / 2, yu, yo); b(m - w / 2, m + w / 2, yu, yo, { m: 'unsichtbar', nurSpieler: 1 }); a = m + w / 2; }
  b(a, bis, yu, yo);
  return out;
}
// Decke mit rechteckigen Öffnungen: Streifen entlang z
function deckeMitLoch(x0, x1, z0, z1, y, [lx0, lx1, lz0, lz1]) {
  const f = (a, b, c, d, extra) => ({ b: [(a + b) / 2, y, (c + d) / 2, b - a, 1, d - c], m: 'decke', ...extra });
  return [f(x0, x1, z0, lz0), f(x0, x1, lz1, z1), f(x0, lx0, lz0, lz1), f(lx1, x1, lz0, lz1), f(lx0, lx1, lz0, lz1, { m: 'unsichtbar', nurSpieler: 1 })];
}
// Unsichtbarer Körper für Requisiten, an denen man hängen bleibt
const kq = (x, y, z, w, h, d, stoff = 'beton') => ({ b: [x, y, z, w, h, d], m: 'requisit', requisit: 1, stoff });
// Felder der Schilder-Textur (8 x 8 Raster)
const F = (s, z, b, h) => [s / 8, 1 - (z + h) / 8, (s + b) / 8, 1 - z / 8];
export const FELD = {
  E0: F(0, 0, 2, 2), E1: F(2, 0, 2, 2), E2: F(4, 0, 2, 2), hoch: F(6, 0, 2, 2),
  nord: F(0, 2, 4, 1), west: F(4, 2, 4, 1), ost: F(0, 3, 4, 1), sued: F(4, 3, 4, 1), streifen: F(0, 4, 8, 1),
  fleck: F(0, 5, 2, 2), riss: F(2, 5, 2, 2), laeufer: F(4, 5, 2, 2), kreuz: F(6, 5, 2, 2), sprengbar: F(0, 7, 4, 1), stand: F(4, 7, 2, 1), pfeil: F(6, 7, 2, 1),
};

export const ROHBAU = {
  name: 'Rohbau',
  groesse: [48, 32], decke: 9,
  licht: { richtung: [0.62, -0.6, -0.5], schattenBreite: 50, schattenTiefe: 34, licht: 'rohbau' },
  bloecke: [
    // Boden
    { b: [0, -2, 1, 11, 1, 9], m: 'grube' },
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
    ...aussenwand('z', -16.5, -25, 25, -2, 10, [[-17, 5], [-9.5, 5], [-2, 5], [5.5, 5], [13, 5]], 4.4, 8.1),
    ...aussenwand('z', 16.5, -25, 25, -2, 10, [[-19, 5], [-11.4, 5], [-3.8, 5], [3.8, 5], [11.4, 5], [19, 5]], 4.2, 8.1),
    ...aussenwand('x', -24.5, -16, 16, -2, 10, [[-11.5, 5], [-3.8, 5], [3.9, 5], [11.6, 5]], 4.4, 8.1),
    { b: [24.5, -2, 0, 1, 12, 32], m: 'wand' },
    ...deckeMitLoch(-25, 25, -17, 17, 9, [-7, 7, -3.5, 4.5]),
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
    // Requisiten zum Dahinterstehen (Aussehen in requisiten.js)
    kq(-18.9, 0, 15.1, 0.95, 1.5, 1.5, 'holz'),        // Kabeltrommel
    kq(-19.1, 0, -11.2, 1.3, 1.0, 0.9),                // Palette Zement
    kq(-13.2, 0, 15.4, 1.5, 0.6, 0.75, 'metall'),      // Schubkarre
    kq(11.2, 0, 15.65, 6.0, 0.3, 0.6, 'metall'),       // Stahlbündel
    kq(23.35, 0, 15.35, 1.2, 0.9, 1.2, 'metall'),      // Fässer
    kq(23.4, 0, -7.6, 1.1, 1.45, 1.4, 'metall'),       // Mischer
    { b: [23.45, 0, 1.5, 1.0, 5.6, 6.4], m: 'requisit', requisit: 1, nurSpieler: 1 }, // Gerüst
  ],
  schilder: [
    [FELD.nord, 13.5, 1.75, -12, 2, 1, 4.6, 1.15], [FELD.E1, -5.5, 1.6, -12, 2, 1, 1.9, 1.9], [FELD.west, -20, 1.75, -3, 0, 1, 4.6, 1.15],
    [FELD.ost, 24, 2.3, 10.5, 0, -1, 6, 1.5], [FELD.sued, -14, 2.5, 16, 2, -1, 6, 1.5], [FELD.E2, 18, 3.9, -11.6, 0, -1, 1.4, 1.4],
    [FELD.E0, 16.2, 1.7, 3.2, 0, 1, 1.7, 1.7],
    [FELD.streifen, 0, 0, -3.25, 1, 1, 10, 0.4], [FELD.streifen, 0, 0, 5.25, 1, 1, 10, 0.4],
    [FELD.sprengbar, 7.8, 3.1, 9.5, 0, -1, 0.72, 0.18], [FELD.sprengbar, -12.2, 3.1, 7.5, 0, -1, 0.72, 0.18],
    [FELD.fleck, -14, 0, 12, 1, 1, 3.4, 3], [FELD.fleck, 11, 0, 1.5, 1, 1, 2.6, 2.8, 0.8], [FELD.fleck, 19, 0, 13, 1, 1, 3, 2.4, 2], [FELD.fleck, -4, 0, -8.6, 1, 1, 2.6, 2.2, 1.1], [FELD.fleck, 0.4, -1, 2.6, 1, 1, 3, 2.4, 0.3],
    [FELD.riss, -13.8, 0, 3.4, 1, 1, 3, 3, 0.5], [FELD.riss, 15, 0, 0.6, 1, 1, 3, 3, 2.2], [FELD.riss, 5, 0, 7.5, 1, 1, 2.6, 2.6, 4], [FELD.riss, 24, 6.8, -5, 0, -1, 3, 3],
    [FELD.laeufer, -15.2, 3.4, 16, 2, -1, 1.6, 2], [FELD.laeufer, 0, 3.4, 16, 2, -1, 1.6, 2], [FELD.laeufer, 7.6, 3.4, 16, 2, -1, 1.6, 2],
    [FELD.laeufer, 24, 7.6, 3, 0, -1, 2, 2.6], [FELD.laeufer, 24, 7.6, -8, 0, -1, 2, 2.6],
  ],
  rampen: [
    [2, -1, 5, 3, -1, 0, 'x', 1],            // Grube Ost
    [2, -12, 8, -9.5, 0, 3, 'x', 1],         // Rampe A zur Nordgalerie
    [-20, 4, -17.5, 10, 0, 3, 'z', -1],      // Rampe B zur Westgalerie
  ],
  lampen: [[-12, -6], [0, -6], [12, -6], [-12, 6], [0, 6], [12, 6], [-20, 0], [20, 0], [20, -12.5, 0.35], [-3, 14.6, 0.8], [20, 12, 0.8]],
  spieler: { pos: [-16, 14.8], blick: -0.75 },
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
  // Modus "Kern": Plätze [x, z], Startpunkte [x, z, Blick], mögliche Startorte der Bots
  kern: {
    A: [-0.5, -8.9], B: [21.4, 7],
    angriff: { start: [[-16, 14.8, -0.75], [-14.5, 12.5, -0.75]], bots: [[-16, 14.6], [-14, 12], [-18, 11.5], [-10, 12], [-13, 9.4], [-16, 11]] },
    abwehr: { start: [[15, -4, 1.3], [17, -2, 1.3]], bots: [[15, -4], [20, 2], [20, -7], [12, 4.7], [18, -4.6], [14, 0.5]] },
  },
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
  groesse: [12, 50], decke: 6, mitteZ: -21,
  licht: { richtung: [-0.2, -1, 0.15], schattenBreite: 16, schattenTiefe: 56, licht: 'stand' },
  schilder: [
    [FELD.streifen, 0, 0, 0.45, 1, 1, 10, 0.4], [FELD.stand, -6, 2.6, 2.6, 0, 1, 2.4, 1.2],
    [FELD.fleck, 2, 0, -8, 1, 1, 3, 2.6], [FELD.fleck, -3, 0, -25, 1, 1, 3.4, 3, 1], [FELD.riss, 3, 0, -17, 1, 1, 3, 3, 1], [FELD.laeufer, -6, 4.4, -12, 0, 1, 2, 2.6], [FELD.laeufer, 6, 4.4, -31, 0, -1, 2, 2.6],
  ],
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
