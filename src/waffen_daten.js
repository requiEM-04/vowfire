// Werte der Waffen. Alles in der Testtafel (F2) live änderbar.
function muster() {
  // feste, lernbare Garbe (Grad, kumuliert): erst 7 Schuss steil nach oben, dann seitliches Pendeln
  const nick = [0, 0.55, 0.62, 0.68, 0.7, 0.66, 0.58, 0.42, 0.28, 0.22, 0.2, 0.18, 0.18, 0.16, 0.16, 0.15, 0.15, 0.14, 0.14, 0.13, 0.13, 0.12, 0.12, 0.12, 0.12];
  const gier = [0, 0.04, -0.06, 0.07, -0.05, 0.09, 0.12, 0.3, 0.36, 0.38, 0.34, 0.28, 0.1, -0.3, -0.42, -0.44, -0.42, -0.36, -0.28, -0.1, 0.25, 0.34, 0.36, 0.3, 0.22];
  const out = []; let n = 0, g = 0;
  for (let i = 0; i < 25; i++) { n += nick[i]; g += gier[i]; out.push([n, g]); }
  return out;
}

function pistolenMuster() { const o = []; for (let i = 0; i < 12; i++) o.push([i * 0.62 - i * i * 0.012, Math.sin(i * 1.7) * 0.22]); return o; }

// Gemeinsame Zusatzwerte: rueck = Stärke der Waffenbewegung, laut = Hörweite für Bots (m), tempo = Lauftempo,
// ruhe / zielPos = Lage im Bild aus der Hüfte und beim Zielen, zielZeit = s bis zum Visier
export const HAUER = {
  id: 'hauer', name: 'HAUER', kurz: 'Sturmgewehr', ton: 'schuss', rueck: 1, laut: 40, tempo: 1, zielZeit: 0.16, punkt: true,
  ruhe: [0.19, -0.205, -0.50], zielPos: [0, -0.0992, -0.26], offenLeer: 0.03, hub: 0.035,
  kadenz: 600,              // Schuss pro Minute
  magazin: 25, reserve: 75,
  nachladenLeer: 2.3, nachladen: 1.9, ziehen: 0.9,
  schaden: { kopf: 137, rumpf: 36, beine: 29 },
  abfallAb: 30, abfall: 0.10,
  streuStehen: 0.08,        // Grad
  streuLaufen: 3.0, streuLeise: 1.2, streuSprung: 6.0, streuGeduckt: 0.7,
  streuJeSchuss: 0.045, streuMax: 0.7,
  erholung: 0.35,           // s ohne Schuss bis das Muster neu beginnt
  kameraAnteil: 0.30,       // so viel des Musters macht die Kamera mit
  zielenFov: 0.87, zielenMuster: 0.85, zielenStreu: 0.6,
  zufall: 0.04,             // Hauch Zufall am Muster (Grad)
  muster: muster(),
};

// Zweitwaffe: schnell gezogen, je Klick ein Schuss, genau im Stand, schwach auf Entfernung
export const DORN = {
  id: 'dorn', name: 'DORN', kurz: 'Pistole', ton: 'schussDorn', rueck: 1.15, laut: 34, tempo: 1.06, zielZeit: 0.12, halbauto: true,
  ruhe: [0.17, -0.150, -0.47], zielPos: [0, -0.0372, -0.34], offenLeer: 0.028, hub: 0.03,
  kadenz: 380, magazin: 12, reserve: 36,
  nachladenLeer: 1.75, nachladen: 1.45, ziehen: 0.42,
  schaden: { kopf: 110, rumpf: 30, beine: 24 },
  abfallAb: 16, abfall: 0.28,
  streuStehen: 0.16, streuLaufen: 2.0, streuLeise: 0.8, streuSprung: 5.0, streuGeduckt: 0.7,
  streuJeSchuss: 0.22, streuMax: 1.5, erholung: 0.32, kameraAnteil: 0.4,
  zielenFov: 0.9, zielenMuster: 0.85, zielenStreu: 0.55, zufall: 0.05, muster: pistolenMuster(),
};

// Scharfschützengewehr: ein Treffer genügt, dafür Kammer von Hand, ungenau aus der Hüfte, langsam und laut
export const SENKBLEI = {
  id: 'senkblei', name: 'SENKBLEI', kurz: 'Scharfschützengewehr', ton: 'schussSenk', rueck: 2.6, laut: 60, tempo: 0.9, zielZeit: 0.24, fernrohr: true,
  ruhe: [0.185, -0.20, -0.52], zielPos: [0, -0.085, -0.20], offenLeer: 0, hub: 0, kammer: [0.28, 1.02],
  kadenz: 46, magazin: 5, reserve: 20,
  nachladenLeer: 3.1, nachladen: 2.6, ziehen: 1.05,
  schaden: { kopf: 260, rumpf: 130, beine: 82 },
  abfallAb: 200, abfall: 0,
  streuHuefte: 4.5, streuStehen: 0.03, streuLaufen: 5.0, streuLeise: 1.6, streuSprung: 9.0, streuGeduckt: 0.7,
  streuJeSchuss: 0, streuMax: 0, erholung: 0.35, kameraAnteil: 0, stoss: 2.4,
  zielenFov: 0.26, zielenMuster: 1, zielenStreu: 0.6, zufall: 0, muster: [[0, 0]],
};
export const WAFFEN = { hauer: HAUER, dorn: DORN, senkblei: SENKBLEI };

export const BOT_WAFFE = { schaden: { kopf: 60, rumpf: 18, beine: 14 }, kadenz: 520, magazin: 25 };
