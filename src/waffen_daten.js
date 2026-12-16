// Werte der Waffen. Alles in der Testtafel (F2) live änderbar.
function muster() {
  // feste, lernbare Garbe (Grad, kumuliert): erst 7 Schuss steil nach oben, dann seitliches Pendeln
  const nick = [0, 0.55, 0.62, 0.68, 0.7, 0.66, 0.58, 0.42, 0.28, 0.22, 0.2, 0.18, 0.18, 0.16, 0.16, 0.15, 0.15, 0.14, 0.14, 0.13, 0.13, 0.12, 0.12, 0.12, 0.12];
  const gier = [0, 0.04, -0.06, 0.07, -0.05, 0.09, 0.12, 0.3, 0.36, 0.38, 0.34, 0.28, 0.1, -0.3, -0.42, -0.44, -0.42, -0.36, -0.28, -0.1, 0.25, 0.34, 0.36, 0.3, 0.22];
  const out = []; let n = 0, g = 0;
  for (let i = 0; i < 25; i++) { n += nick[i]; g += gier[i]; out.push([n, g]); }
  return out;
}

export const HAUER = {
  name: 'HAUER',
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

export const BOT_WAFFE = { schaden: { kopf: 60, rumpf: 18, beine: 14 }, kadenz: 520, magazin: 25 };
