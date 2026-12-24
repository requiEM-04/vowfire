// Licht-Werte, die Spiel und Licht-Berechnung gemeinsam haben (ohne three.js)
export const SONNE = {
  rohbau: { farbe: [1.0, 0.61, 0.30], staerke: 15, himmel: 1 },
  kessel: { farbe: [1.0, 0.84, 0.62], staerke: 14, himmel: 2 }, // himmel 2 = kühler Morgen
  stand: { farbe: [1, 0.95, 0.9], staerke: 0, himmel: 0 },
};
// Raster der Licht-Proben für bewegte Dinge (Bots, Waffe, Trümmer)
export const PROBEN = {
  rohbau: { min: [-23.5, 0.3, -15.5], schritt: [1.88, 1.7, 1.94], n: [26, 5, 17] },
  kessel: { min: [-21.5, 0.3, -17.5], schritt: [1.87, 1.8, 1.945], n: [24, 5, 19] },
  stand: { min: [-5.5, 0.5, -45], schritt: [2.75, 2, 2.35], n: [5, 3, 21] },
};
