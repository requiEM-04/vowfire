// Schreibt Dreiecke, Lampen und Messpunkte einer Karte für backen.c. Aufruf: node szene.mjs <karte> <ziel.bin> <info.json>
import { writeFileSync } from 'node:fs';
import { ROHBAU, STAND, KESSEL } from '../../src/karte.js';
import { bauen, colliderAus, texelPunkt } from '../../src/bau.js';
import { requisiten } from '../../src/requisiten.js';
import { SONNE, PROBEN } from '../../src/licht_werte.js';

const [, , name, ziel, infoZiel] = process.argv, karte = { rohbau: ROHBAU, stand: STAND, kessel: KESSEL }[name];
const collider = colliderAus(karte), bau = bauen(collider, karte), req = requisiten(karte, collider);
const ALBEDO = { beton: [0.36, 0.345, 0.32], estrich: [0.3, 0.29, 0.275], blech: [0.2, 0.24, 0.27], holz: [0.42, 0.29, 0.17], ziegel: [0.5, 0.42, 0.3], klinker: [0.2, 0.085, 0.06], fliese: [0.32, 0.31, 0.24], schach: [0.2, 0.17, 0.135], riffel: [0.4, 0.38, 0.36] };
const tri = [];
for (const [s, N] of Object.entries(bau.netze)) {
  if (s === 'schild') continue; const A = ALBEDO[s];
  for (let i = 0; i < N.idx.length; i += 3) { const t = N.idx.slice(i, i + 3); for (const k of t) tri.push(...N.pos.slice(k * 3, k * 3 + 3)); tri.push(...A.map((a, q) => a * N.ton[t[0] * 3 + q])); }
}
for (let i = 0; i < req.idx.length; i += 3) { const t = req.idx.slice(i, i + 3); for (const k of t) tri.push(...req.pos.slice(k * 3, k * 3 + 3)); tri.push(...req.farbe.slice(t[0] * 3, t[0] * 3 + 3)); }
// Außenhülle voll schließen, damit kein Strahl durch Fugen entkommt
for (const c of collider) if (c.m === 'wand' || c.m === 'decke') {
  const [a, b] = [c.min, c.max], P = (i) => [i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]];
  for (const [p, q, r, t] of [[1, 3, 7, 5], [0, 4, 6, 2], [2, 6, 7, 3], [0, 1, 5, 4], [4, 5, 7, 6], [0, 2, 3, 1]]) for (const d of [[p, q, r], [p, r, t]]) { for (const i of d) tri.push(...P(i)); tri.push(0.35, 0.34, 0.32); }
}
// Lampen: Mitte, halbe Seite u, halbe Seite v, Normale, Leuchtdichte
const lampen = [], yL = name === 'stand' ? 5.48 : 7.48, KALT = name === 'stand' ? [84, 86, 88] : [56, 64, 72];
const LL = karte.lampenLicht;
if (LL) for (const [x, z, st = 1, y = LL.y] of karte.lampen) lampen.push(x, y - 0.03, z, LL.halb[0], 0, 0, 0, 0, LL.halb[1], 0, -1, 0, ...LL.farbe.map((k) => k * st));
else for (const [x, z, st = 1] of karte.lampen) lampen.push(x, yL, z, 1.52, 0, 0, 0, 0, 0.12, 0, -1, 0, ...KALT.map((k) => k * st));
if (name === 'rohbau') for (const [x, y, z, w] of [[23.3, 5, -15.4, 0.8], [-23.4, 3, 15.4, -0.8 + Math.PI * 0]]) {
  const n = [-Math.sin(w), 0, -Math.cos(w)], u = [Math.cos(w), 0, -Math.sin(w)];
  lampen.push(x + n[0] * 0.09, y + 1.68, z + n[2] * 0.09, u[0] * 0.3, 0, u[2] * 0.3, 0, 0.09, 0, ...n, 110, 72, 40);
}
// Messpunkte: Licht-Texel, Requisiten-Punkte
const pkt = [], tex = [];
bau.karten.forEach((k) => {
  for (let j = -1; j <= (k.quer ? k.tw : k.th); j++) for (let i = -1; i <= (k.quer ? k.th : k.tw); i++) {
    const p = texelPunkt(k, i, j); pkt.push(...p, ...k.n); tex.push(k.x + i, k.y + j);
  }
});
const nTex = tex.length / 2;
for (let i = 0; i < req.pos.length / 3; i++) pkt.push(...req.pos.slice(i * 3, i * 3 + 3), ...req.nor.slice(i * 3, i * 3 + 3));
const P = PROBEN[name], proben = [];
for (let k = 0; k < P.n[2]; k++) for (let j = 0; j < P.n[1]; j++) for (let i = 0; i < P.n[0]; i++) proben.push(P.min[0] + i * P.schritt[0], P.min[1] + j * P.schritt[1], P.min[2] + k * P.schritt[2]);
const S = SONNE[name], kopf = new Int32Array([tri.length / 12, lampen.length / 15, pkt.length / 6, proben.length / 3]);
const L = Math.hypot(...karte.licht.richtung), sonne = [...karte.licht.richtung.map((x) => -x / L), ...S.farbe.map((f) => f * S.staerke), S.himmel];
writeFileSync(ziel, Buffer.concat([Buffer.from(kopf.buffer), ...[sonne, tri, lampen, pkt, proben].map((a) => Buffer.from(new Float32Array(a).buffer))]));
writeFileSync(infoZiel, JSON.stringify({ breite: bau.breite, hoehe: bau.hoehe, nTex, nPunkt: req.pos.length / 3, nProben: proben.length / 3, tex, karten: bau.karten.map((k) => [k.x, k.y, k.quer ? k.th : k.tw, k.quer ? k.tw : k.th]) }));
console.log(name, 'Dreiecke', kopf[0], 'Lampen', kopf[1], 'Texel', nTex, 'Punkte', req.pos.length / 3, 'Proben', kopf[3]);
