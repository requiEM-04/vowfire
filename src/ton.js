// Töne: alles selbst per Code erzeugt (keine fremden Dateien). Schichten, Hall, Begrenzer.
import { E } from './einstellungen.js?v=0.11.1';

const SR = 44100;

// ---------- kleine DSP-Hilfen ----------
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 * 2 - 1; }; }
function biquad(typ, f, q = 0.707, gainDb = 0) {
  const w = 2 * Math.PI * f / SR, cw = Math.cos(w), sw = Math.sin(w), al = sw / (2 * q), A = Math.pow(10, gainDb / 40);
  let b0, b1, b2, a0, a1, a2;
  if (typ === 'lp') { b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
  else if (typ === 'hp') { b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = b0; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
  else if (typ === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; }
  else { b0 = 1 + al * A; b1 = -2 * cw; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cw; a2 = 1 - al / A; }
  const k = [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
  return (x) => { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = k[0] * x[i] + k[1] * x1 + k[2] * x2 - k[3] * y1 - k[4] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
}
function rauschen(n, seed) { const r = rng(seed), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = r(); return a; }
function huelle(n, start, an, tau, staerke = 1) {
  const a = new Float32Array(n), s0 = Math.floor(start * SR), na = Math.max(1, Math.floor(an * SR));
  for (let i = s0; i < n; i++) { const t = (i - s0); a[i] = staerke * (t < na ? t / na : Math.exp(-(t - na) / (tau * SR))); }
  return a;
}
function mal(a, b) { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] * b[i]; return o; }
function dazu(ziel, q, g = 1) { for (let i = 0; i < ziel.length && i < q.length; i++) ziel[i] += q[i] * g; }
function ton(n, fA, fB, dauerSweep, form = 'sin') {
  const a = new Float32Array(n); let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, f = fB + (fA - fB) * Math.exp(-t / dauerSweep);
    ph += 2 * Math.PI * f / SR;
    a[i] = form === 'sin' ? Math.sin(ph) : form === 'dreieck' ? (2 / Math.PI) * Math.asin(Math.sin(ph)) : Math.sin(ph) + 0.33 * Math.sin(3 * ph) + 0.2 * Math.sin(5 * ph);
  }
  return a;
}
function teiltoene(n, start, freqs, taus, gains) {
  const a = new Float32Array(n), s0 = Math.floor(start * SR);
  for (let k = 0; k < freqs.length; k++) for (let i = s0; i < n; i++) { const t = (i - s0) / SR; a[i] += Math.sin(2 * Math.PI * freqs[k] * t) * Math.exp(-t / taus[k]) * gains[k] * Math.min(1, t * 3000); }
  return a;
}
function normal(a, spitze = 0.9) { let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); if (m > 0) for (let i = 0; i < a.length; i++) a[i] *= spitze / m; return a; }
function weichEnde(a, ms = 20) { const n = Math.floor(ms / 1000 * SR); for (let i = 0; i < n; i++) a[a.length - 1 - i] *= i / n; return a; }

function saettigen(a, k) { for (let i = 0; i < a.length; i++) a[i] = Math.tanh(a[i] * k) / Math.tanh(k); return a; }
const REGEN = (n, seed, anzahl, dauer, f0, f1, g) => { const o = new Float32Array(n), r = rng(seed); for (let k = 0; k < anzahl; k++) { const t = Math.abs(r()) ** 1.3 * dauer; dazu(o, mal(biquad('bp', f0 + Math.abs(r()) * f1, 2.5)(rauschen(n, seed + 1 + k)), huelle(n, t, 0.0004, 0.004 + Math.abs(r()) * 0.008)), g * (1 - t / dauer * 0.7)); } return o; };

// ---------- Rezepte ----------
const REZEPTE = {
  schuss(v) {
    const n = Math.floor(0.42 * SR), out = new Float32Array(n), s = 100 + v * 17, p = 1 + (v - 1.5) * 0.03;
    dazu(out, mal(biquad('hp', 1400)(rauschen(n, s)), huelle(n, 0, 0.0004, 0.007)), 1.0);              // Knall
    dazu(out, mal(biquad('hp', 4000)(rauschen(n, s + 1)), huelle(n, 0, 0.0002, 0.0025)), 0.7);         // Anschlag
    dazu(out, mal(ton(n, 170 * p, 52 * p, 0.05), huelle(n, 0, 0.001, 0.05)), 1.1);                     // Druck
    dazu(out, mal(biquad('lp', 380)(rauschen(n, s + 2)), huelle(n, 0, 0.0008, 0.035)), 1.6);           // Körper
    dazu(out, mal(biquad('bp', 2600, 3)(rauschen(n, s + 3)), huelle(n, 0.012, 0.0003, 0.004)), 0.35);  // Verschluss
    dazu(out, mal(biquad('bp', 1900, 4)(rauschen(n, s + 4)), huelle(n, 0.045, 0.0003, 0.006)), 0.22);
    saettigen(out, 1.7);                                                                               // Druck verdichten
    dazu(out, mal(biquad('bp', 620 + v * 40, 0.7)(rauschen(n, s + 5)), huelle(n, 0.010, 0.006, 0.075)), 0.42); // Raum antwortet
    dazu(out, mal(biquad('lp', 240)(rauschen(n, s + 6)), huelle(n, 0.004, 0.004, 0.10)), 0.55);        // Nachdruck
    let o = biquad('pk', 120, 0.9, 5)(out); o = biquad('hp', 38)(o); o = biquad('lp', 11500)(o);
    return weichEnde(normal(o, 0.95));
  },
  schussDorn(v) { // Pistole: heller, kürzer, trocken
    const n = Math.floor(0.32 * SR), out = new Float32Array(n), s = 700 + v * 13, p = 1.3 + (v - 1) * 0.03;
    dazu(out, mal(biquad('hp', 1900)(rauschen(n, s)), huelle(n, 0, 0.0003, 0.005)), 1.0);
    dazu(out, mal(ton(n, 230 * p, 78 * p, 0.03), huelle(n, 0, 0.0008, 0.030)), 0.95);
    dazu(out, mal(biquad('lp', 620)(rauschen(n, s + 2)), huelle(n, 0, 0.0008, 0.022)), 1.2);
    dazu(out, mal(biquad('bp', 3200, 4)(rauschen(n, s + 3)), huelle(n, 0.028, 0.0003, 0.004)), 0.4);  // Schlitten
    dazu(out, mal(biquad('bp', 2300, 4)(rauschen(n, s + 4)), huelle(n, 0.058, 0.0003, 0.005)), 0.3);
    saettigen(out, 1.6); dazu(out, mal(biquad('bp', 900, 0.7)(rauschen(n, s + 5)), huelle(n, 0.008, 0.005, 0.05)), 0.32);
    return weichEnde(normal(biquad('lp', 12000)(biquad('hp', 60)(out)), 0.85));
  },
  schussSenk(v) { // Scharfschützengewehr: harter Schlag, tiefer Druck, langer Nachhall
    const n = Math.floor(1.15 * SR), out = new Float32Array(n), s = 800 + v * 17, p = 1 + (v - 1) * 0.03;
    dazu(out, mal(biquad('hp', 1100)(rauschen(n, s)), huelle(n, 0, 0.0004, 0.013)), 1.15);
    dazu(out, mal(ton(n, 135 * p, 34 * p, 0.09), huelle(n, 0, 0.001, 0.11)), 1.5);
    dazu(out, mal(biquad('lp', 300)(rauschen(n, s + 2)), huelle(n, 0, 0.001, 0.07)), 1.9);
    saettigen(out, 2.3);
    dazu(out, mal(biquad('bp', 520, 0.6)(rauschen(n, s + 5)), huelle(n, 0.014, 0.010, 0.18)), 0.6);
    dazu(out, mal(biquad('lp', 210)(rauschen(n, s + 6)), huelle(n, 0.03, 0.03, 0.30)), 0.7);
    return weichEnde(normal(biquad('lp', 10500)(biquad('hp', 32)(out)), 0.97), 60);
  },
  kammer() { // Kammergriff: Riegel, Schleifen, Anschlag
    const n = Math.floor(0.3 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('bp', 2500, 3)(rauschen(n, 61)), huelle(n, 0, 0.0002, 0.005)), 0.8);
    dazu(o, mal(biquad('bp', 1500, 1.4)(rauschen(n, 62)), huelle(n, 0.02, 0.02, 0.05)), 0.32);
    dazu(o, mal(biquad('bp', 1900, 2)(rauschen(n, 63)), huelle(n, 0.12, 0.0003, 0.008)), 1);
    dazu(o, teiltoene(n, 0.12, [980, 2240, 3710], [0.06, 0.035, 0.02], [0.2, 0.13, 0.06]));
    return weichEnde(normal(o, 0.75));
  },
  waffeWeg() { // Wechsel: Gurt und leichter Metallklick
    const n = Math.floor(0.28 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('bp', 850, 0.8)(rauschen(n, 71)), huelle(n, 0, 0.03, 0.06)), 0.7);
    dazu(o, mal(biquad('bp', 2600, 3)(rauschen(n, 72)), huelle(n, 0.16, 0.0003, 0.005)), 0.6); dazu(o, teiltoene(n, 0.16, [1500, 3100], [0.03, 0.02], [0.12, 0.08]));
    return weichEnde(normal(o, 0.5));
  },
  schussBot(v) { // tiefer und rauer, damit man eigene und fremde Schüsse unterscheidet
    const n = Math.floor(0.5 * SR), out = new Float32Array(n), s = 300 + v * 19, p = 0.82 + v * 0.02;
    dazu(out, mal(biquad('hp', 900)(rauschen(n, s)), huelle(n, 0, 0.0005, 0.010)), 1.0);
    dazu(out, mal(ton(n, 135 * p, 44 * p, 0.06), huelle(n, 0, 0.001, 0.065)), 1.2);
    dazu(out, mal(biquad('lp', 320)(rauschen(n, s + 2)), huelle(n, 0, 0.001, 0.05)), 1.7);
    saettigen(out, 2.2); dazu(out, mal(biquad('bp', 480, 0.7)(rauschen(n, s + 5)), huelle(n, 0.012, 0.008, 0.10)), 0.5);
    return weichEnde(normal(biquad('lp', 8000)(biquad('hp', 36)(out)), 0.95));
  },
  magRaus() {
    const n = Math.floor(0.3 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('bp', 3000, 3)(rauschen(n, 7)), huelle(n, 0, 0.0002, 0.003)), 0.8);
    dazu(o, mal(biquad('bp', 1300, 1.5)(rauschen(n, 8)), huelle(n, 0.02, 0.01, 0.05)), 0.5);
    dazu(o, teiltoene(n, 0.005, [1250, 2810], [0.03, 0.02], [0.2, 0.12]));
    return weichEnde(normal(o, 0.6));
  },
  magRein() {
    const n = Math.floor(0.3 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('bp', 1800, 2)(rauschen(n, 9)), huelle(n, 0, 0.0003, 0.008)), 1);
    dazu(o, mal(ton(n, 220, 160, 0.02), huelle(n, 0, 0.0005, 0.02)), 0.6);
    dazu(o, mal(biquad('bp', 3500, 4)(rauschen(n, 10)), huelle(n, 0.03, 0.0002, 0.003)), 0.5);
    return weichEnde(normal(o, 0.7));
  },
  verschluss() {
    const n = Math.floor(0.35 * SR), o = new Float32Array(n);
    for (const [t, g] of [[0, 0.8], [0.085, 1]]) {
      dazu(o, mal(biquad('bp', 2200, 2)(rauschen(n, 11 + t * 100)), huelle(n, t, 0.0002, 0.006)), g);
      dazu(o, teiltoene(n, t, [1180, 2730, 4100], [0.05, 0.03, 0.02], [0.18 * g, 0.12 * g, 0.06 * g]));
    }
    return weichEnde(normal(o, 0.7));
  },
  leer() {
    const n = Math.floor(0.12 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('bp', 2800, 3)(rauschen(n, 12)), huelle(n, 0, 0.0002, 0.004)), 1);
    dazu(o, teiltoene(n, 0, [1900], [0.02], [0.15]));
    return weichEnde(normal(o, 0.45));
  },
  huelse(v) {
    const n = Math.floor(0.4 * SR), o = new Float32Array(n), r = rng(30 + v);
    let t = 0, g = 0.5;
    for (let k = 0; k < 3; k++) {
      dazu(o, teiltoene(n, t, [3600 + r() * 600, 5300 + r() * 700, 7100 + r() * 500], [0.03, 0.02, 0.012], [g, g * 0.6, g * 0.3]));
      t += 0.07 + r() * 0.05; g *= 0.45;
    }
    return weichEnde(normal(o, 0.25));
  },
  einschlagBeton(v) {
    const n = Math.floor(0.3 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('bp', 950 + v * 80, 1.2)(rauschen(n, 40 + v)), huelle(n, 0, 0.0003, 0.012)), 1);
    dazu(o, mal(biquad('lp', 2200)(rauschen(n, 50 + v)), huelle(n, 0.005, 0.003, 0.05)), 0.4);
    dazu(o, mal(ton(n, 180, 90, 0.02), huelle(n, 0, 0.0005, 0.015)), 0.35);
    dazu(o, REGEN(n, 700 + v * 31, 7, 0.22, 1800, 3200, 0.16)); // Krümel rieseln
    return weichEnde(normal(o, 0.5));
  },
  einschlagHolz(v) {
    const n = Math.floor(0.25 * SR), o = new Float32Array(n);
    dazu(o, teiltoene(n, 0, [310 + v * 25, 545, 830], [0.045, 0.03, 0.018], [0.7, 0.4, 0.25])); dazu(o, mal(biquad('bp', 1600, 1)(rauschen(n, 64 + v)), huelle(n, 0, 0.0003, 0.009)), 0.8); dazu(o, REGEN(n, 66 + v * 9, 4, 0.12, 2500, 2500, 0.3));
    return weichEnde(normal(o, 0.5));
  },
  einschlagMetall(v) {
    const n = Math.floor(0.4 * SR), o = new Float32Array(n);
    dazu(o, teiltoene(n, 0, [1870 + v * 90, 3120, 4630], [0.08, 0.05, 0.03], [0.5, 0.3, 0.2]));
    dazu(o, mal(biquad('hp', 2500)(rauschen(n, 60 + v)), huelle(n, 0, 0.0002, 0.004)), 0.6);
    return weichEnde(normal(o, 0.45));
  },
  trefferBot() {
    const n = Math.floor(0.2 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('lp', 450)(rauschen(n, 70)), huelle(n, 0, 0.0005, 0.03)), 1.2);
    dazu(o, mal(ton(n, 150, 95, 0.03), huelle(n, 0, 0.0005, 0.03)), 0.7);
    dazu(o, mal(biquad('bp', 2400, 2)(rauschen(n, 71)), huelle(n, 0, 0.0002, 0.003)), 0.35);
    return weichEnde(normal(o, 0.6));
  },
  kopf() {
    const n = Math.floor(0.25 * SR), o = new Float32Array(n);
    dazu(o, teiltoene(n, 0, [1040, 1610, 2480, 3700], [0.05, 0.035, 0.02, 0.012], [0.6, 0.45, 0.3, 0.15]));
    dazu(o, mal(biquad('hp', 3000)(rauschen(n, 72)), huelle(n, 0, 0.0001, 0.002)), 0.5);
    dazu(o, mal(ton(n, 240, 160, 0.02), huelle(n, 0, 0.0005, 0.025)), 0.4);
    return weichEnde(normal(o, 0.75));
  },
  kill() {
    const n = Math.floor(0.45 * SR), o = new Float32Array(n);
    dazu(o, mal(ton(n, 120, 60, 0.06), huelle(n, 0, 0.001, 0.07)), 0.9);
    dazu(o, mal(biquad('lp', 600)(rauschen(n, 73)), huelle(n, 0, 0.001, 0.05)), 0.6);
    dazu(o, mal(ton(n, 660, 660, 1, 'dreieck'), huelle(n, 0.02, 0.003, 0.09)), 0.28);
    dazu(o, mal(ton(n, 990, 990, 1, 'dreieck'), huelle(n, 0.085, 0.003, 0.12)), 0.24);
    return weichEnde(normal(biquad('lp', 5000)(o), 0.7));
  },
  schritt(v) {
    const n = Math.floor(0.18 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('lp', 700 + v * 60)(rauschen(n, 80 + v)), huelle(n, 0, 0.002, 0.025)), 1);
    dazu(o, mal(biquad('bp', 2100, 2)(rauschen(n, 90 + v)), huelle(n, 0.012, 0.0004, 0.004)), 0.35);
    dazu(o, mal(biquad('lp', 3000)(rauschen(n, 95 + v)), huelle(n, 0.03, 0.01, 0.03)), 0.12);
    return weichEnde(normal(o, 0.5));
  },
  landen() {
    const n = Math.floor(0.3 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('lp', 500)(rauschen(n, 99)), huelle(n, 0, 0.002, 0.05)), 1);
    dazu(o, mal(ton(n, 110, 60, 0.04), huelle(n, 0, 0.002, 0.05)), 0.6);
    return weichEnde(normal(o, 0.6));
  },
  getroffen() {
    const n = Math.floor(0.35 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('lp', 260)(rauschen(n, 101)), huelle(n, 0, 0.001, 0.07)), 1.4);
    dazu(o, mal(ton(n, 90, 50, 0.06), huelle(n, 0, 0.002, 0.08)), 0.8);
    dazu(o, mal(biquad('bp', 1200, 1)(rauschen(n, 102)), huelle(n, 0, 0.0005, 0.01)), 0.3);
    return weichEnde(normal(o, 0.75));
  },
  schaum() {
    const n = Math.floor(0.9 * SR), o = new Float32Array(n);
    const z = rauschen(n, 110), e = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / SR; e[i] = Math.min(1, t / 0.08) * Math.exp(-Math.max(0, t - 0.15) / 0.3); }
    dazu(o, mal(biquad('hp', 2500)(z), e), 0.5);
    const b = biquad('bp', 300, 2)(rauschen(n, 111)); for (let i = 0; i < n; i++) b[i] *= (0.5 + 0.5 * Math.sin(i / SR * 2 * Math.PI * 23)) * e[i];
    dazu(o, b, 1.2);
    dazu(o, mal(ton(n, 140, 70, 0.1), huelle(n, 0, 0.005, 0.12)), 0.5);
    return weichEnde(normal(o, 0.6));
  },
  wurf() {
    const n = Math.floor(0.25 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('bp', 900, 1)(rauschen(n, 115)), huelle(n, 0, 0.03, 0.06)), 1);
    return weichEnde(normal(o, 0.35));
  },
  bolzen() {
    const n = Math.floor(0.6 * SR), o = new Float32Array(n);
    dazu(o, mal(ton(n, 160, 70, 0.03), huelle(n, 0, 0.001, 0.04)), 1);
    dazu(o, mal(biquad('bp', 2500, 3)(rauschen(n, 120)), huelle(n, 0, 0.0002, 0.004)), 0.6);
    // Seil surrt: Rauschen mit steigendem Band
    const z = rauschen(n, 121); const s = new Float32Array(n);
    let y1 = 0; for (let i = 0; i < n; i++) { const t = i / SR, f = 600 + 2600 * Math.min(1, t / 0.35); const a = Math.exp(-2 * Math.PI * f / SR); y1 = (1 - a) * z[i] + a * y1; s[i] = (z[i] - y1) * Math.sin(Math.PI * Math.min(1, t / 0.4)) * (0.6 + 0.4 * Math.sin(t * 2 * Math.PI * 70)); }
    dazu(o, s, 0.45);
    return weichEnde(normal(o, 0.65));
  },
  einrasten() {
    const n = Math.floor(0.2 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('bp', 1600, 2)(rauschen(n, 125)), huelle(n, 0, 0.0003, 0.01)), 1);
    dazu(o, teiltoene(n, 0, [880, 2100], [0.06, 0.03], [0.2, 0.1]));
    return weichEnde(normal(o, 0.5));
  },
  hammer() {
    const n = Math.floor(1.4 * SR), o = new Float32Array(n);
    dazu(o, mal(ton(n, 95, 38, 0.18), huelle(n, 0, 0.002, 0.22)), 1.2);
    dazu(o, mal(biquad('lp', 600)(rauschen(n, 130)), huelle(n, 0, 0.001, 0.09)), 1);
    dazu(o, teiltoene(n, 0, [620, 1490], [0.35, 0.18], [0.08, 0.05]));
    dazu(o, mal(biquad('bp', 3000, 2)(rauschen(n, 131)), huelle(n, 0, 0.0002, 0.004)), 0.5);
    return weichEnde(normal(o, 0.85));
  },
  piep() {
    const n = Math.floor(0.09 * SR);
    const o = mal(ton(n, 1760, 1760, 1, 'eckig'), huelle(n, 0, 0.002, 0.04));
    return weichEnde(normal(biquad('lp', 6000)(o), 0.35), 10);
  },
  explosion() {
    const n = Math.floor(2.6 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('hp', 1200)(rauschen(n, 140)), huelle(n, 0, 0.0003, 0.012)), 1);
    dazu(o, mal(ton(n, 85, 26, 0.35), huelle(n, 0, 0.003, 0.5)), 1.3);
    dazu(o, mal(biquad('lp', 260)(rauschen(n, 141)), huelle(n, 0, 0.005, 0.8)), 1.8);
    dazu(o, mal(biquad('bp', 1500, 0.8)(rauschen(n, 142)), huelle(n, 0.0, 0.01, 0.25)), 0.5);
    // Brocken prasseln
    const r = rng(143);
    for (let k = 0; k < 26; k++) { const t = 0.25 + Math.pow(Math.abs(r()), 0.6) * 1.6; dazu(o, mal(biquad('bp', 700 + Math.abs(r()) * 1500, 2)(rauschen(n, 150 + k)), huelle(n, t, 0.0005, 0.012)), 0.25 * (1 - t / 2.2)); }
    saettigen(o, 1.5); let x = biquad('pk', 70, 0.8, 5)(o); x = biquad('hp', 30)(x);
    return weichEnde(normal(x, 0.98), 200);
  },
  vorbei() {
    const n = Math.floor(0.25 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('hp', 2500)(rauschen(n, 210)), huelle(n, 0, 0.0002, 0.004)), 1);
    const z = biquad('bp', 1800, 1.2)(rauschen(n, 211)); const e = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / SR; e[i] = Math.min(1, t / 0.01) * Math.exp(-t / 0.05); }
    dazu(o, mal(z, e), 0.7);
    return weichEnde(normal(o, 0.55));
  },
  wind() { // leiser Zug durch den Rohbau, nahtlose Schleife
    const n = 8 * SR, u = Math.floor(0.8 * SR), z = biquad('lp', 420)(biquad('lp', 700)(rauschen(n + u, 220))), h = biquad('bp', 760, 5)(rauschen(n + u, 221)), o = new Float32Array(n);
    const f = (i) => { const t = i / n * 2 * Math.PI; return z[i] * (0.65 + 0.25 * Math.sin(t) + 0.10 * Math.sin(t * 3 + 1)) + h[i] * 0.16 * Math.max(0, Math.sin(t * 2 + 2)) ** 2; };
    for (let i = 0; i < n; i++) { const k = i < u ? i / u : 1; o[i] = f(i) * Math.sqrt(k) + (i < u ? f(n + i) * Math.sqrt(1 - k) : 0); }
    return normal(o, 0.5);
  },
  schussStill(v) { // Schuss in der Stillezone: nur Mechanik und ein dumpfer Stoß
    const n = Math.floor(0.16 * SR), o = new Float32Array(n), s = 500 + v * 13;
    dazu(o, mal(biquad('lp', 520)(rauschen(n, s)), huelle(n, 0, 0.0015, 0.018)), 1.2); dazu(o, mal(ton(n, 120, 62, 0.03), huelle(n, 0, 0.002, 0.022)), 0.7);
    dazu(o, mal(biquad('bp', 2500, 3)(rauschen(n, s + 1)), huelle(n, 0.012, 0.0003, 0.004)), 0.30); dazu(o, mal(biquad('bp', 1800, 4)(rauschen(n, s + 2)), huelle(n, 0.045, 0.0003, 0.005)), 0.22);
    return weichEnde(normal(o, 0.42));
  },
  zoneAuf() { // Luft wird weggezogen, dann ein weicher Schlag und Ruhe
    const n = Math.floor(1.0 * SR), o = new Float32Array(n), z = rauschen(n, 520); let y = 0;
    for (let i = 0; i < n; i++) { const t = i / SR, f = t < 0.32 ? 400 + 5200 * (t / 0.32) ** 2 : 300, a = Math.exp(-2 * Math.PI * f / SR); y = (1 - a) * z[i] + a * y; o[i] = y * (t < 0.32 ? (t / 0.32) ** 2 * 0.8 : 0.5 * Math.exp(-(t - 0.32) / 0.02)); }
    dazu(o, mal(ton(n, 98, 41, 0.09), huelle(n, 0.33, 0.004, 0.17)), 1.0); dazu(o, teiltoene(n, 0.33, [523, 784, 1175], [0.22, 0.15, 0.09], [0.10, 0.06, 0.03]));
    return weichEnde(normal(o, 0.7), 60);
  },
  zoneZu() {
    const n = Math.floor(0.5 * SR), o = new Float32Array(n), z = biquad('bp', 900, 0.8)(rauschen(n, 530));
    for (let i = 0; i < n; i++) { const t = i / SR; o[i] = z[i] * Math.sin(Math.PI * Math.min(1, t / 0.45)) ** 2 * 0.6; } dazu(o, teiltoene(n, 0.02, [784, 523], [0.12, 0.2], [0.12, 0.10]));
    return weichEnde(normal(o, 0.45), 60);
  },
  koederAus() {
    const n = Math.floor(0.5 * SR), o = new Float32Array(n);
    dazu(o, mal(ton(n, 1500, 140, 0.12, 'dreieck'), huelle(n, 0, 0.002, 0.12)), 0.5); dazu(o, REGEN(n, 540, 12, 0.3, 2200, 4000, 0.4)); dazu(o, mal(biquad('lp', 700)(rauschen(n, 541)), huelle(n, 0.02, 0.002, 0.06)), 0.5);
    return weichEnde(normal(o, 0.5));
  },
  lot() { // weicher Ping, der im Raum steht
    const n = Math.floor(1.2 * SR), o = new Float32Array(n);
    dazu(o, teiltoene(n, 0, [1174, 1181, 2349, 587], [0.30, 0.34, 0.10, 0.18], [0.5, 0.4, 0.12, 0.25])); dazu(o, mal(biquad('bp', 1200, 6)(rauschen(n, 550)), huelle(n, 0, 0.01, 0.12)), 0.25);
    return weichEnde(normal(biquad('lp', 4200)(o), 0.5), 100);
  },
  lotTreffer() {
    const n = Math.floor(0.22 * SR), o = new Float32Array(n);
    dazu(o, teiltoene(n, 0, [1760, 2637], [0.05, 0.03], [0.5, 0.2])); dazu(o, teiltoene(n, 0.07, [2349], [0.06], [0.35]));
    return weichEnde(normal(o, 0.4));
  },
  gabel() { // Stimmgabel: heller Anschlag, langer reiner Ton, dann saugt es den Klang weg
    const n = Math.floor(2.2 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('hp', 2600)(rauschen(n, 560)), huelle(n, 0, 0.0003, 0.006)), 0.5); dazu(o, teiltoene(n, 0, [440, 441.6, 2756, 5190], [0.9, 1.0, 0.16, 0.05], [0.6, 0.5, 0.28, 0.14]));
    dazu(o, mal(ton(n, 74, 33, 0.25), huelle(n, 0.05, 0.03, 0.42)), 1.1); const z = biquad('lp', 900)(rauschen(n, 561)), e = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / SR; e[i] = t < 0.5 ? (t / 0.5) ** 3 : Math.exp(-(t - 0.5) / 0.05); } dazu(o, mal(z, e), 0.7);
    return weichEnde(normal(o, 0.8), 200);
  },
  blendeLaden() { const n = Math.floor(0.4 * SR), o = new Float32Array(n); dazu(o, mal(ton(n, 700, 3400, 0.22), huelle(n, 0, 0.22, 0.03)), 0.5); dazu(o, teiltoene(n, 0, [1900, 3100], [0.03, 0.02], [0.4, 0.2])); return weichEnde(normal(o, 0.5)); },
  blende() { // Verschluss klappt auf, Glas singt nach
    const n = Math.floor(0.9 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('hp', 1800)(rauschen(n, 700)), huelle(n, 0, 0.0004, 0.02)), 0.9); dazu(o, mal(ton(n, 210, 60, 0.05), huelle(n, 0, 0.001, 0.09)), 0.9); dazu(o, mal(biquad('bp', 3200, 1.2)(rauschen(n, 701)), huelle(n, 0.01, 0.01, 0.12)), 0.4);
    dazu(o, teiltoene(n, 0.01, [1318, 1975, 2637, 4186], [0.3, 0.24, 0.16, 0.08], [0.24, 0.2, 0.14, 0.07])); return weichEnde(normal(o, 0.8), 80);
  },
  trugAn() { // Bild baut sich auf: flatternde Quinte
    const n = Math.floor(0.7 * SR), o = new Float32Array(n), a = teiltoene(n, 0, [523, 784, 1568], [0.3, 0.26, 0.12], [0.4, 0.3, 0.14]); for (let i = 0; i < n; i++) { const t = i / SR; o[i] = a[i] * (0.55 + 0.45 * Math.sign(Math.sin(2 * Math.PI * (18 + t * 60) * t))); }
    dazu(o, mal(biquad('bp', 2400, 1.5)(rauschen(n, 710)), huelle(n, 0, 0.12, 0.08)), 0.3); return weichEnde(normal(biquad('lp', 6000)(o), 0.55), 60);
  },
  trugAus() { const n = Math.floor(0.5 * SR), o = new Float32Array(n); dazu(o, mal(ton(n, 1250, 180, 0.13, 'dreieck'), huelle(n, 0, 0.002, 0.12)), 0.4); dazu(o, REGEN(n, 720, 16, 0.3, 3000, 5000, 0.35)); return weichEnde(normal(o, 0.5)); },
  schrankeAn() { const n = Math.floor(0.55 * SR), o = new Float32Array(n); dazu(o, mal(biquad('bp', 1100, 1.4)(rauschen(n, 730)), huelle(n, 0, 0.0005, 0.02)), 0.9); dazu(o, teiltoene(n, 0.004, [390, 1210], [0.05, 0.03], [0.4, 0.2])); dazu(o, teiltoene(n, 0.16, [988, 1976], [0.16, 0.08], [0.35, 0.12])); return weichEnde(normal(o, 0.6)); },
  schrankeAlarm() { const n = Math.floor(0.5 * SR), o = new Float32Array(n); for (const [t, f] of [[0, 1319], [0.1, 988], [0.2, 1319]]) dazu(o, teiltoene(n, t, [f, f * 2], [0.07, 0.03], [0.5, 0.15])); return weichEnde(normal(o, 0.55)); },
  linse() { // Glas dreht sich ins Licht: tiefer Zug, dann ein klarer Akkord
    const n = Math.floor(1.6 * SR), o = new Float32Array(n); dazu(o, mal(ton(n, 48, 150, 0.4), huelle(n, 0, 0.35, 0.16)), 0.8); dazu(o, mal(biquad('bp', 1500, 0.9)(rauschen(n, 740)), huelle(n, 0, 0.36, 0.07)), 0.35);
    dazu(o, teiltoene(n, 0.36, [440, 659, 988, 1760], [0.55, 0.5, 0.4, 0.2], [0.35, 0.3, 0.24, 0.1])); return weichEnde(normal(o, 0.75), 200);
  },
  kernAn() { // Klauen greifen in den Beton, dann läuft der Zünder an
    const n = Math.floor(1.3 * SR), o = new Float32Array(n);
    for (const t of [0, 0.09, 0.17]) { dazu(o, mal(biquad('bp', 900, 1.5)(rauschen(n, 600 + t * 100)), huelle(n, t, 0.0005, 0.03)), 0.9); dazu(o, teiltoene(n, t, [420, 1130, 2210], [0.08, 0.05, 0.03], [0.3, 0.2, 0.1])); }
    dazu(o, mal(ton(n, 60, 190, 0.5), huelle(n, 0.3, 0.45, 0.2)), 0.7); dazu(o, teiltoene(n, 0.78, [880, 1320], [0.16, 0.12], [0.4, 0.25]));
    return weichEnde(normal(o, 0.8), 80);
  },
  kernPiep() { const n = Math.floor(0.22 * SR), o = new Float32Array(n); dazu(o, teiltoene(n, 0, [987, 1974, 2961], [0.07, 0.04, 0.02], [0.6, 0.22, 0.1])); dazu(o, mal(biquad('bp', 2000, 3)(rauschen(n, 610)), huelle(n, 0, 0.0004, 0.004)), 0.3); return weichEnde(normal(o, 0.6)); },
  kernAus() { const n = Math.floor(1.0 * SR), o = new Float32Array(n); dazu(o, mal(ton(n, 620, 55, 0.22), huelle(n, 0, 0.004, 0.30)), 0.7); dazu(o, mal(biquad('hp', 2500)(rauschen(n, 620)), huelle(n, 0.05, 0.02, 0.18)), 0.25); dazu(o, teiltoene(n, 0.34, [659, 988], [0.2, 0.2], [0.35, 0.3])); return weichEnde(normal(o, 0.7), 60); },
  uhr() { const n = Math.floor(0.1 * SR), o = new Float32Array(n); dazu(o, teiltoene(n, 0, [740, 1480], [0.03, 0.015], [0.6, 0.2])); return weichEnde(normal(o, 0.5)); },
  sieg() { // drei Stahlstäbe aufwärts
    const n = Math.floor(1.6 * SR), o = new Float32Array(n); [[0, 392], [0.13, 523], [0.26, 784]].forEach(([t, f], i) => dazu(o, teiltoene(n, t, [f, f * 2.76, f * 5.4], [0.5 + i * 0.12, 0.14, 0.05], [0.5, 0.14, 0.05]))); dazu(o, mal(ton(n, 98, 98, 1), huelle(n, 0.26, 0.01, 0.4)), 0.4); return weichEnde(normal(o, 0.6), 200);
  },
  niederlage() { const n = Math.floor(1.6 * SR), o = new Float32Array(n); [[0, 330], [0.18, 262], [0.40, 196]].forEach(([t, f], i) => dazu(o, teiltoene(n, t, [f, f * 2.4], [0.42 + i * 0.15, 0.1], [0.5, 0.1]))); dazu(o, mal(ton(n, 82, 49, 0.4), huelle(n, 0.4, 0.02, 0.5)), 0.6); return weichEnde(normal(biquad('lp', 2600)(o), 0.6), 200); },
  welle() {
    const n = Math.floor(1.1 * SR), o = new Float32Array(n);
    const z = rauschen(n, 160); let y1 = 0;
    for (let i = 0; i < n; i++) { const t = i / SR, f = 300 + 1200 * t; const a = Math.exp(-2 * Math.PI * f / SR); y1 = (1 - a) * z[i] + a * y1; o[i] = y1 * Math.sin(Math.PI * Math.min(1, t / 1.05)); }
    return weichEnde(normal(o, 0.35));
  },
  // ----- besondere Gegner -----
  schussFlinte(v) { // zwei Läufe auf einmal: breit, tief, kurzer Nachdruck
    const n = Math.floor(0.7 * SR), out = new Float32Array(n), s = 900 + v * 23, p = 1 + (v - 1) * 0.04;
    dazu(out, mal(biquad('hp', 700)(rauschen(n, s)), huelle(n, 0, 0.0005, 0.018)), 1.0); dazu(out, mal(biquad('hp', 900)(rauschen(n, s + 1)), huelle(n, 0.011, 0.0005, 0.014)), 0.7);
    dazu(out, mal(ton(n, 118 * p, 36 * p, 0.08), huelle(n, 0, 0.001, 0.09)), 1.5); dazu(out, mal(biquad('lp', 420)(rauschen(n, s + 2)), huelle(n, 0, 0.001, 0.06)), 1.9); saettigen(out, 2.4);
    dazu(out, mal(biquad('bp', 560, 0.7)(rauschen(n, s + 5)), huelle(n, 0.016, 0.01, 0.13)), 0.55);
    return weichEnde(normal(biquad('lp', 8500)(biquad('hp', 34)(out)), 0.97), 50);
  },
  flinteAn() { // Hähne spannen: zwei harte Klacks
    const n = Math.floor(0.3 * SR), o = new Float32Array(n);
    for (const [t, g] of [[0, 0.8], [0.075, 1]]) { dazu(o, mal(biquad('bp', 1500, 2)(rauschen(n, 910 + t * 100)), huelle(n, t, 0.0003, 0.009)), g); dazu(o, mal(ton(n, 260, 150, 0.02), huelle(n, t, 0.0005, 0.02)), 0.5 * g); dazu(o, teiltoene(n, t, [830, 1960, 3240], [0.06, 0.035, 0.02], [0.2 * g, 0.12 * g, 0.06 * g])); }
    return weichEnde(normal(o, 0.75));
  },
  schildAuf() { // schwere Platte schleift zur Seite
    const n = Math.floor(0.42 * SR), o = new Float32Array(n);
    dazu(o, mal(biquad('bp', 620, 1.2)(rauschen(n, 920)), huelle(n, 0, 0.08, 0.09)), 0.9); dazu(o, teiltoene(n, 0.02, [196, 433, 911], [0.16, 0.10, 0.05], [0.25, 0.18, 0.08])); dazu(o, mal(biquad('lp', 500)(rauschen(n, 921)), huelle(n, 0.24, 0.001, 0.03)), 1);
    return weichEnde(normal(o, 0.6));
  },
  schildTreffer(v) { // Kugel auf dicker Stahlplatte: dumpfer Gong, kein Glöckchen
    const n = Math.floor(0.45 * SR), o = new Float32Array(n), f = 1 + v * 0.07;
    dazu(o, teiltoene(n, 0, [272 * f, 641 * f, 1105 * f, 1873 * f], [0.12, 0.08, 0.045, 0.02], [0.5, 0.38, 0.25, 0.14])); dazu(o, mal(biquad('bp', 2100, 1.2)(rauschen(n, 930 + v)), huelle(n, 0, 0.0002, 0.006)), 0.8); dazu(o, mal(ton(n, 150, 85, 0.03), huelle(n, 0, 0.0008, 0.035)), 0.5);
    return weichEnde(normal(o, 0.6));
  },
  schildBruch() {
    const n = Math.floor(1.1 * SR), o = new Float32Array(n);
    for (const [t, g] of [[0, 1], [0.16, 0.5], [0.29, 0.35], [0.38, 0.22]]) { dazu(o, teiltoene(n, t, [163, 388, 702, 1291], [0.26, 0.17, 0.09, 0.04], [0.5 * g, 0.4 * g, 0.24 * g, 0.12 * g])); dazu(o, mal(biquad('bp', 1300, 1)(rauschen(n, 940 + t * 100)), huelle(n, t, 0.0004, 0.02)), 0.8 * g); }
    dazu(o, REGEN(n, 950, 9, 0.6, 1400, 2800, 0.18)); return weichEnde(normal(o, 0.8), 80);
  },
  nadelZiel() { // Kondensator lädt, Ton steigt und reißt kurz vor dem Schuss ab
    const n = Math.floor(1.35 * SR), o = new Float32Array(n); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / SR, k = Math.min(1, t / 1.1), f = 210 + 560 * k * k; ph += 2 * Math.PI * f / SR; const a = t < 1.1 ? 0.12 + 0.55 * k * k : 0; o[i] = (Math.sin(ph) + 0.35 * Math.sin(2.01 * ph) + 0.18 * Math.sin(3 * ph)) * a * (0.8 + 0.2 * Math.sin(t * 2 * Math.PI * (9 + 22 * k))) * Math.min(1, t * 30) * Math.min(1, Math.max(0, (1.1 - t) * 60)); }
    dazu(o, mal(biquad('bp', 1700, 3)(rauschen(n, 960)), huelle(n, 1.11, 0.0003, 0.006)), 0.7); return weichEnde(normal(biquad('lp', 3200)(o), 0.55));
  },
  mgAnlauf() { // Laufbündel dreht hoch
    const n = Math.floor(1.0 * SR), o = new Float32Array(n), z = biquad('bp', 900, 0.8)(rauschen(n, 970)); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / SR, k = Math.min(1, t / 0.9); ph += 2 * Math.PI * (28 + 132 * k * k) / SR; const q = Math.tanh(2.2 * Math.sin(ph)); o[i] = (q * 0.5 + 0.3 * Math.sin(ph * 2.5) + z[i] * (0.3 + 0.5 * k) * (0.6 + 0.4 * q)) * (0.25 + 0.75 * k); }
    return weichEnde(normal(biquad('lp', 2600)(o), 0.7), 40);
  },
  mgAus() { // läuft aus, Dampf
    const n = Math.floor(1.3 * SR), o = new Float32Array(n), z = biquad('hp', 2200)(rauschen(n, 980)); let ph = 0;
    for (let i = 0; i < n; i++) { const t = i / SR, k = Math.max(0, 1 - t / 1.1); ph += 2 * Math.PI * (24 + 130 * k * k) / SR; o[i] = Math.tanh(2 * Math.sin(ph)) * 0.45 * k + z[i] * 0.5 * Math.min(1, t * 12) * Math.exp(-t / 0.35); }
    return weichEnde(normal(biquad('lp', 5200)(o), 0.6), 80);
  },
  stampfen(v) {
    const n = Math.floor(0.4 * SR), o = new Float32Array(n);
    dazu(o, mal(ton(n, 82 + v * 5, 34, 0.05), huelle(n, 0, 0.002, 0.08)), 1.2); dazu(o, mal(biquad('lp', 420)(rauschen(n, 990 + v)), huelle(n, 0, 0.001, 0.04)), 1); dazu(o, teiltoene(n, 0.02, [290, 720], [0.07, 0.04], [0.14, 0.08]));
    return weichEnde(normal(o, 0.8));
  },
  sturmHorn() { // Werkssirene in zwei Stößen: die nächste Welle rückt an
    const n = Math.floor(1.9 * SR), o = new Float32Array(n); let ph = 0, p2 = 0;
    for (let i = 0; i < n; i++) { const t = i / SR, a = t < 0.55 ? Math.min(1, t / 0.05) * Math.min(1, (0.55 - t) / 0.07) : t < 0.68 ? 0 : Math.min(1, (t - 0.68) / 0.06) * Math.min(1, Math.max(0, (1.75 - t) / 0.45)), f = 146 * (1 - 0.05 * Math.exp(-(t % 0.68) / 0.06)); ph += 2 * Math.PI * f / SR; p2 += 2 * Math.PI * f * 1.498 / SR; o[i] = a * (Math.tanh(1.8 * Math.sin(ph) + 0.7 * Math.sin(2 * ph)) + 0.55 * Math.tanh(1.6 * Math.sin(p2))); }
    return weichEnde(normal(biquad('lp', 1900)(biquad('hp', 90)(o)), 0.6), 120);
  },
  verstaerkt() { // Teil rastet ein, warmer Nachklang
    const n = Math.floor(0.9 * SR), o = new Float32Array(n);
    for (const t of [0, 0.1]) dazu(o, mal(biquad('bp', 1700, 2)(rauschen(n, 1000 + t * 100)), huelle(n, t, 0.0003, 0.010)), 0.8); dazu(o, teiltoene(n, 0.1, [294, 440, 587, 1174], [0.34, 0.28, 0.2, 0.07], [0.4, 0.3, 0.2, 0.06])); return weichEnde(normal(o, 0.55), 60);
  },
  bruch() {
    const n = Math.floor(0.5 * SR), o = new Float32Array(n), r = rng(170);
    for (let k = 0; k < 10; k++) { const t = Math.abs(r()) * 0.25; dazu(o, mal(biquad('bp', 500 + Math.abs(r()) * 900, 1.5)(rauschen(n, 171 + k)), huelle(n, t, 0.0005, 0.02)), 0.6); }
    dazu(o, mal(biquad('lp', 400)(rauschen(n, 190)), huelle(n, 0, 0.002, 0.12)), 0.8);
    return weichEnde(normal(o, 0.6));
  },
};

// Hall-Impulsantwort für einen großen, halb offenen Betonraum (bei 44,1 kHz gerechnet)
function hallDaten() {
  const n = Math.floor(1.7 * SR), aus = [];
  for (let ch = 0; ch < 2; ch++) {
    const z = rauschen(n, 200 + ch), d = new Float32Array(n); let y = 0;
    for (let i = 0; i < n; i++) { const t = i / SR, a = 0.50 + 0.44 * Math.min(1, t / 1.2); y = (1 - a) * z[i] + a * y; d[i] = y * (Math.exp(-t / 0.22) + 0.35 * Math.exp(-t / 0.5)) * (t < 0.012 ? t / 0.012 : 1); }
    for (const [t, g] of [[0.013, 0.5], [0.023, 0.36], [0.031, 0.3], [0.047, 0.26], [0.071, 0.18]]) d[Math.floor(t * SR) + ch * 13] += g;
    aus.push(weichEnde(d, 100));
  }
  return aus;
}
// Der Faltungshall nimmt nur Puffer in der Abtastrate des Geräts (oft 48 kHz): bei Bedarf umrechnen
function hallPuffer(ctx, daten) {
  const v = SR / ctx.sampleRate, n = Math.floor(daten[0].length / v), b = ctx.createBuffer(2, n, ctx.sampleRate);
  daten.forEach((q, ch) => { const d = b.getChannelData(ch); if (v === 1) { d.set(q.subarray(0, n)); return; } for (let i = 0; i < n; i++) { const x = i * v, k = Math.floor(x); d[i] = q[k] + ((q[k + 1] || 0) - q[k]) * (x - k); } });
  return b;
}
const VARIANTEN = { schuss: 4, schussDorn: 3, schussSenk: 2, schussStill: 3, schussBot: 3, huelse: 4, einschlagBeton: 4, einschlagMetall: 4, einschlagHolz: 3, schritt: 6, schussFlinte: 3, schildTreffer: 3, stampfen: 2 };

const VERDECKBAR = new Set(['schussBot', 'schuss', 'schritt', 'magRein', 'explosion', 'bruch', 'einrasten', 'kernPiep', 'leer', 'schussFlinte', 'schussSenk', 'schussDorn', 'stampfen', 'mgAnlauf', 'mgAus', 'flinteAn', 'schildAuf', 'nadelZiel', 'trugAn', 'trugAus', 'blendeLaden']);

export class Ton {
  constructor() { this.ctx = null; this.puffer = {}; this.schussStimmen = []; this.bereit = false; this.verdeckt = null; }

  // Alle Töne während des Ladebildschirms ausrechnen, damit der erste Klick nicht hängt. In kleinen Stücken, der Balken läuft weiter
  async vorbereiten(fortschritt) {
    const liste = Object.entries(REZEPTE).flatMap(([k, f]) => Array.from({ length: VARIANTEN[k] || 1 }, (_, v) => [k, f, v])); let pause = performance.now();
    for (let i = 0; i < liste.length; i++) { const [k, f, v] = liste[i]; (this.roh ||= {}); (this.roh[k] ||= []).push(f(v)); if (performance.now() - pause > 30) { fortschritt && fortschritt(i / liste.length); await new Promise((r) => setTimeout(r)); pause = performance.now(); } }
    this.hallRoh = hallDaten();
  }

  // Ton darf das Spiel nie aufhalten: scheitert der Start, läuft alles ohne Ton weiter
  starten() {
    try { this.startenRoh(); } catch (e) { console.warn('Ton aus:', e); this.bereit = false; }
  }

  startenRoh() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {}); // iOS kennt auch 'interrupted' (Anruf, App-Wechsel)
      return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    let ctx;
    try { ctx = new AC({ latencyHint: 'interactive', sampleRate: SR }); } catch (e) { ctx = new AC({ latencyHint: 'interactive' }); }
    this.ctx = ctx;
    this.haupt = ctx.createGain();
    const komp = ctx.createDynamicsCompressor(); komp.threshold.value = -10; komp.ratio.value = 3; komp.attack.value = 0.003; komp.release.value = 0.15;
    const begr = ctx.createDynamicsCompressor(); begr.threshold.value = -1.5; begr.knee.value = 0; begr.ratio.value = 20; begr.attack.value = 0.001; begr.release.value = 0.08;
    this.dumpf = ctx.createBiquadFilter(); this.dumpf.type = 'lowpass'; this.dumpf.frequency.value = 20000; this.dumpf.Q.value = 0.5; this.haupt.connect(this.dumpf); this.dumpf.connect(komp); komp.connect(begr); begr.connect(ctx.destination);
    this.hall = ctx.createConvolver(); this.hall.buffer = hallPuffer(ctx, this.hallRoh || hallDaten());
    this.hallGain = ctx.createGain(); this.hallGain.gain.value = 0.55;
    this.hall.connect(this.hallGain); this.hallGain.connect(this.haupt);
    this.lautstaerke();
    const roh = this.roh || Object.fromEntries(Object.entries(REZEPTE).map(([k, f]) => [k, [f(0)]]));
    for (const [k, l] of Object.entries(roh)) this.puffer[k] = l.map((a) => { const b = ctx.createBuffer(1, a.length, SR); b.getChannelData(0).set(a); return b; });
    this.roh = this.hallRoh = null;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0; this.windGain.connect(this.haupt); const w = ctx.createBufferSource(); w.buffer = this.puffer.wind[0]; w.loop = true; w.connect(this.windGain); w.start();
    this.bereit = true;
  }

  raum(an) { if (this.windGain) this.windGain.gain.setTargetAtTime(an ? 0.055 : 0, this.ctx.currentTime, 0.6); }

  // Totenstille: alles klingt wie unter Wasser
  stille(an) { if (this.dumpf && this.dumpfAn !== an) { this.dumpfAn = an; const t = this.ctx.currentTime, f = this.dumpf.frequency; f.cancelScheduledValues(t); f.setTargetAtTime(an ? 620 : 20000, t + (an ? 0.5 : 0), an ? 0.25 : 0.5); } }

  lautstaerke() { if (this.haupt) this.haupt.gain.value = E.ton ? E.lautstaerke : 0; }

  hoerer(pos, vor) {
    if (!this.ctx) return;
    const L = this.ctx.listener;
    if (L.positionX) {
      const t = this.ctx.currentTime;
      L.positionX.setTargetAtTime(pos.x, t, 0.01); L.positionY.setTargetAtTime(pos.y, t, 0.01); L.positionZ.setTargetAtTime(pos.z, t, 0.01);
      L.forwardX.setTargetAtTime(vor.x, t, 0.01); L.forwardY.setTargetAtTime(vor.y, t, 0.01); L.forwardZ.setTargetAtTime(vor.z, t, 0.01);
      L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    } else { L.setPosition(pos.x, pos.y, pos.z); L.setOrientation(vor.x, vor.y, vor.z, 0, 1, 0); }
  }

  // name, { pos, laut, hall, tief(Hz), tonhoehe }
  spielen(name, o = {}) {
    if (!this.bereit || !E.ton) return;
    const ctx = this.ctx, liste = this.puffer[name]; if (!liste) return;
    // hinter einer Wand: dumpfer und leiser, dafür mehr Raum
    const zu = o.pos && this.verdeckt && VERDECKBAR.has(name) && this.verdeckt(o.pos); const tief = zu ? Math.min(o.tief || 1e9, name === 'explosion' ? 900 : 1100) : o.tief;
    const src = ctx.createBufferSource(); src.buffer = liste[Math.floor(Math.random() * liste.length)];
    src.playbackRate.value = (o.tonhoehe || 1) * (1 + (Math.random() - 0.5) * (o.streu ?? 0.06));
    const g = ctx.createGain(); g.gain.value = (o.laut ?? 1) * (zu ? 0.72 : 1);
    let kette = src;
    if (tief) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = tief; kette.connect(f); kette = f; }
    kette.connect(g);
    let aus = g;
    if (o.pos) {
      const p = ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = o.ref ?? 2.5; p.rolloffFactor = 1; p.maxDistance = 200;
      if (p.positionX) { p.positionX.value = o.pos.x; p.positionY.value = o.pos.y; p.positionZ.value = o.pos.z; } else p.setPosition(o.pos.x, o.pos.y, o.pos.z);
      g.connect(p); aus = p;
    }
    aus.connect(this.haupt);
    const h = (o.hall ?? 0.25) * (zu ? 1.3 : 1);
    if (h > 0) { const hs = ctx.createGain(); hs.gain.value = h; aus.connect(hs); hs.connect(this.hall); }
    src.start();
    if (name.startsWith('schuss')) {
      // höchstens 6 Schuss-Stimmen; älteste weich ausblenden statt hart schneiden
      this.schussStimmen.push(g);
      if (this.schussStimmen.length > 6) { const alt = this.schussStimmen.shift(); alt.gain.setTargetAtTime(0, ctx.currentTime, 0.02); }
      src.onended = () => { const i = this.schussStimmen.indexOf(g); if (i >= 0) this.schussStimmen.splice(i, 1); };
    }
    return src;
  }
}
