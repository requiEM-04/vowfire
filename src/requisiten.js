// Requisiten: Baustellen-Dinge aus einfachen Körpern, alle in EINEM Netz (ein Zeichenaufruf).
// Rein rechnend ohne three.js, damit werkzeug/licht dieselben Punkte beleuchten kann.

const lin = (h) => [16, 8, 0].map((s) => { const c = ((h >> s) & 255) / 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; });
// Stoffe: [Farbe, Rauheit, Metall, Leuchten]
const ST = {
  stahl: [lin(0x6d7276), 0.48, 0.75, 0], dunkel: [lin(0x34383c), 0.6, 0.6, 0], verzinkt: [lin(0x9aa3a8), 0.42, 0.8, 0], rost: [lin(0x7a4a32), 0.85, 0.35, 0],
  orange: [lin(0xe8621c), 0.5, 0.1, 0], gelb: [lin(0xd9a021), 0.55, 0.1, 0], blau: [lin(0x2f5d86), 0.55, 0.15, 0], schwarz: [lin(0x1b1d1f), 0.75, 0, 0],
  holz: [lin(0xb08a5a), 0.85, 0, 0], brett: [lin(0x9a7a50), 0.88, 0, 0], sack: [lin(0xb9b3a4), 0.95, 0, 0], sackB: [lin(0x4d7f8c), 0.9, 0, 0], beton: [lin(0xa8a49b), 0.92, 0, 0],
  plane: [lin(0x3f6f8f), 0.62, 0, 0], leuchte: [lin(0xeaf3ff), 0.5, 0, 9], strahler: [lin(0xffd9a0), 0.5, 0, 14], weiss: [lin(0xd8d6d0), 0.7, 0, 0],
  zink: [lin(0x6f7a78), 0.42, 0.45, 0], gruen: [lin(0x2f5a49), 0.5, 0.25, 0], gruenH: [lin(0x5c8a72), 0.45, 0.2, 0], creme: [lin(0xcabf9f), 0.55, 0.05, 0], kohle: [lin(0x17181a), 0.72, 0.1, 0], kohleH: [lin(0x2c2d30), 0.45, 0.15, 0], rot: [lin(0x8f3a1c), 0.45, 0.15, 0], messing: [lin(0xb8924a), 0.35, 0.85, 0], kupfer: [lin(0xa5623f), 0.4, 0.8, 0], guss: [lin(0x34383a), 0.6, 0.55, 0], daemm: [lin(0xb9b2a0), 0.9, 0, 0], glocke: [lin(0xffc98a), 0.5, 0, 12], anzeige: [lin(0xffb84a), 0.5, 0, 5], glut: [lin(0xff5a1c), 0.6, 0, 7],
};

class Bauer {
  constructor() { this.pos = []; this.nor = []; this.farbe = []; this.stoff = []; this.idx = []; this.M = [1, 0, 0, 0, 1, 0, 0, 0, 1]; this.T = [0, 0, 0]; this.stapel = []; this.s = 7; }
  zufall() { this.s = (this.s * 16807) % 2147483647; return this.s / 2147483647; }
  rein() { this.stapel.push([this.M.slice(), this.T.slice()]); return this; }
  raus() { [this.M, this.T] = this.stapel.pop(); return this; }
  schieb(x, y, z) { this.T = this.welt([x, y, z]); return this; }
  dreh(a, w) {
    const c = Math.cos(w), s = Math.sin(w), R = a === 'x' ? [1, 0, 0, 0, c, -s, 0, s, c] : a === 'y' ? [c, 0, s, 0, 1, 0, -s, 0, c] : [c, -s, 0, s, c, 0, 0, 0, 1], A = this.M, o = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(A[i * 3] * R[j] + A[i * 3 + 1] * R[3 + j] + A[i * 3 + 2] * R[6 + j]);
    this.M = o; return this;
  }
  ri(p) { const M = this.M; return [M[0] * p[0] + M[1] * p[1] + M[2] * p[2], M[3] * p[0] + M[4] * p[1] + M[5] * p[2], M[6] * p[0] + M[7] * p[1] + M[8] * p[2]]; }
  welt(p) { const q = this.ri(p); return [q[0] + this.T[0], q[1] + this.T[1], q[2] + this.T[2]]; }
  punkt(p, n, st, hell = 1) { this.pos.push(...this.welt(p)); this.nor.push(...this.ri(n)); this.farbe.push(st[0][0] * hell, st[0][1] * hell, st[0][2] * hell); this.stoff.push(st[1], st[2], st[3]); return this.pos.length / 3 - 1; }
  viereck(a, b, c, d, st, hell = 1) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n) || 1; n = n.map((x) => x / l);
    const e = [a, b, c, d].map((p) => this.punkt(p, n, st, hell)); this.idx.push(e[0], e[1], e[2], e[0], e[2], e[3]);
  }
  // Kasten um die Mitte; teile = Unterteilung der langen Seite (feineres Licht)
  kasten(x, y, z, w, h, d, st, hell = 1, teile = 1) {
    hell *= 0.93 + this.zufall() * 0.14;
    const lang = w >= h && w >= d ? 0 : h >= d ? 1 : 2, g = [w, h, d];
    for (let i = 0; i < teile; i++) {
      const m = [x, y, z], s = g.slice(); s[lang] = g[lang] / teile; m[lang] += (i + 0.5 - teile / 2) * s[lang];
      const [X, Y, Z] = s.map((q) => q / 2), P = (a, b, c) => [m[0] + a * X, m[1] + b * Y, m[2] + c * Z];
      const S = (a, vz) => a !== lang || (vz < 0 ? i === 0 : i === teile - 1);
      if (S(0, 1)) this.viereck(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), st, hell); if (S(0, -1)) this.viereck(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), st, hell);
      if (S(1, 1)) this.viereck(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), st, hell); if (S(1, -1)) this.viereck(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), st, hell);
      if (S(2, 1)) this.viereck(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), st, hell); if (S(2, -1)) this.viereck(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), st, hell);
    }
  }
  // Rohr von a nach b; r2 = Radius am Ende
  rohr(a, b, r, st, n = 8, teile = 1, r2 = r, deckel = true) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), k = d.map((q) => q / L), h = Math.abs(k[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    let u = [h[1] * k[2] - h[2] * k[1], h[2] * k[0] - h[0] * k[2], h[0] * k[1] - h[1] * k[0]]; const l = Math.hypot(...u); u = u.map((q) => q / l);
    const v = [k[1] * u[2] - k[2] * u[1], k[2] * u[0] - k[0] * u[2], k[0] * u[1] - k[1] * u[0]], hell = 0.92 + this.zufall() * 0.16, ringe = [];
    for (let t = 0; t <= teile; t++) {
      const f = t / teile, R = r + (r2 - r) * f, ring = [];
      for (let i = 0; i <= n; i++) { const w = i / n * Math.PI * 2, c = Math.cos(w), s = Math.sin(w), nn = [0, 1, 2].map((q) => u[q] * c + v[q] * s); ring.push(this.punkt([0, 1, 2].map((q) => a[q] + d[q] * f + nn[q] * R), nn, st, hell)); }
      ringe.push(ring);
    }
    for (let t = 0; t < teile; t++) for (let i = 0; i < n; i++) { const A = ringe[t][i], B = ringe[t][i + 1], C = ringe[t + 1][i + 1], D = ringe[t + 1][i]; this.idx.push(A, B, C, A, C, D); }
    if (deckel) for (const [p, R, vz] of [[a, r, -1], [b, r2, 1]]) {
      const nn = k.map((q) => q * vz), m = this.punkt(p, nn, st, hell), rg = [];
      for (let i = 0; i <= n; i++) { const w = i / n * Math.PI * 2, c = Math.cos(w) * R, s = Math.sin(w) * R; rg.push(this.punkt([0, 1, 2].map((q) => p[q] + u[q] * c + v[q] * s), nn, st, hell)); }
      for (let i = 0; i < n; i++) if (vz > 0) this.idx.push(m, rg[i], rg[i + 1]); else this.idx.push(m, rg[i + 1], rg[i]);
    }
  }
  // Tuch: Raster aus Punkten f(s,t), beidseitig sichtbar
  tuch(f, ns, nt, st) {
    for (const seite of [1, -1]) {
      const e = [];
      for (let j = 0; j <= nt; j++) for (let i = 0; i <= ns; i++) {
        const s = i / ns, t = j / nt, p = f(s, t), a = f(s + 0.01, t), b = f(s, t + 0.01), u = a.map((q, k) => q - p[k]), v = b.map((q, k) => q - p[k]);
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) * seite || 1;
        const q = n.map((x) => x / l); e.push(this.punkt([p[0] + q[0] * 0.006, p[1] + q[1] * 0.006, p[2] + q[2] * 0.006], q, st));
      }
      for (let j = 0; j < nt; j++) for (let i = 0; i < ns; i++) { const A = j * (ns + 1) + i, B = A + 1, C = B + ns + 1, D = A + ns + 1; if (seite > 0) this.idx.push(e[A], e[B], e[C], e[A], e[C], e[D]); else this.idx.push(e[A], e[C], e[B], e[A], e[D], e[C]); }
    }
  }
  traeger(a, b, h, br, st, teile = 8) { // Doppel-T, waagerecht entlang x oder z
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), m = [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2], x = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]);
    const K = (dy, w, hh) => this.kasten(m[0], m[1] + dy, m[2], x ? L : w, hh, x ? w : L, st, 1, teile);
    K(h / 2, br, 0.025); K(-h / 2, br, 0.025); K(0, 0.02, h);
  }
}

// ---------- einzelne Dinge ----------
function langleuchte(b, x, z, decke, tief) {
  const y = decke - tief;
  b.kasten(x, y + 0.05, z, 3.2, 0.09, 0.34, ST.weiss, 0.8, 4); b.kasten(x, y, z, 3.04, 0.02, 0.24, ST.leuchte);
  for (const s of [-1.3, 1.3]) b.rohr([x + s, y + 0.09, z], [x + s, decke, z], 0.008, ST.dunkel, 4);
}
function bewehrung(b, x, y, z, w, d, n1, n2, h = 0.62) { // Anschluss-Eisen, die oben aus dem Beton ragen
  for (let i = 0; i < n1; i++) for (let j = 0; j < n2; j++) {
    if (n1 > 2 && n2 > 2 && i > 0 && i < n1 - 1 && j > 0 && j < n2 - 1) continue;
    const px = x + (n1 > 1 ? (i / (n1 - 1) - 0.5) * w : 0), pz = z + (n2 > 1 ? (j / (n2 - 1) - 0.5) * d : 0), k = (b.zufall() - 0.5) * 0.1, l = (b.zufall() - 0.5) * 0.1;
    b.rohr([px, y - 0.02, pz], [px + k, y + h * (0.75 + b.zufall() * 0.4), pz + l], 0.011, ST.rost, 5, 2);
  }
}
function handlauf(b, c, farbe = ST.orange) { // auf den Blech-Brüstungen
  const x = c.max[0] - c.min[0] > c.max[2] - c.min[2], y = c.max[1], mx = (c.min[0] + c.max[0]) / 2, mz = (c.min[2] + c.max[2]) / 2, L = x ? c.max[0] - c.min[0] : c.max[2] - c.min[2];
  b.kasten(mx, y + 0.015, mz, x ? L : 0.16, 0.05, x ? 0.16 : L, farbe, 1, Math.ceil(L));
  b.kasten(mx, c.min[1] + 0.06, mz, x ? L : 0.14, 0.12, x ? 0.14 : L, ST.dunkel, 1, Math.ceil(L));
  const n = Math.max(1, Math.round(L / 1.6));
  for (let i = 0; i <= n; i++) { const t = -L / 2 + 0.05 + (L - 0.1) * i / n; b.kasten(mx + (x ? t : 0), (c.min[1] + y) / 2, mz + (x ? 0 : t), x ? 0.07 : 0.17, y - c.min[1], x ? 0.17 : 0.07, ST.dunkel); }
}
function kistenRahmen(b, c) { // Kanthölzer und Winkel an den Kisten
  const [x0, y0, z0] = c.min, [x1, y1, z1] = c.max, e = 0.012, r = 0.11;
  for (const x of [x0, x1]) for (const z of [z0, z1]) b.kasten(x + (x === x0 ? r / 2 - e : -r / 2 + e), (y0 + y1) / 2, z + (z === z0 ? r / 2 - e : -r / 2 + e), r, y1 - y0 + e, r, ST.holz, 0.9, 2);
  for (const y of [y0 + 0.055, y1 - 0.055 + e]) {
    for (const z of [z0, z1]) b.kasten((x0 + x1) / 2, y, z + (z === z0 ? 0.03 - e : -0.03 + e), x1 - x0 - r * 1.7, 0.11, 0.06, ST.holz, 1, 2);
    for (const x of [x0, x1]) b.kasten(x + (x === x0 ? 0.03 - e : -0.03 + e), y, (z0 + z1) / 2, 0.06, 0.11, z1 - z0 - r * 1.7, ST.holz, 1, 2);
  }
}
function kabeltrommel(b, x, z) {
  b.rein().schieb(x, 0.75, z).dreh('y', 0);
  for (const s of [-0.42, 0.42]) { b.rohr([s - 0.035, 0, 0], [s + 0.035, 0, 0], 0.75, ST.holz, 22); b.rohr([s * 1.1 - 0.02, 0, 0], [s * 1.1 + 0.02, 0, 0], 0.16, ST.dunkel, 10); for (let i = 0; i < 6; i++) { const w = i / 6 * 6.283; b.rohr([s * 1.1, Math.cos(w) * 0.5, Math.sin(w) * 0.5], [s * 1.1 + Math.sign(s) * 0.02, Math.cos(w) * 0.5, Math.sin(w) * 0.5], 0.025, ST.dunkel, 6); } }
  for (let i = 0; i < 11; i++) b.rohr([-0.38 + i * 0.069, 0, 0], [-0.38 + (i + 1) * 0.069, 0, 0], 0.5 + (i % 2) * 0.02, i % 2 ? ST.schwarz : ST.dunkel, 18);
  b.raus();
}
function palette(b, x, y, z) {
  for (let i = 0; i < 6; i++) b.kasten(x - 0.5 + i * 0.2, y + 0.135, z, 0.13, 0.025, 0.8, ST.brett);
  for (const dz of [-0.35, 0, 0.35]) { b.kasten(x, y + 0.11, z + dz, 1.13, 0.025, 0.1, ST.brett); for (const dx of [-0.5, 0, 0.5]) b.kasten(x + dx, y + 0.055, z + dz, 0.13, 0.09, 0.1, ST.brett, 0.8); }
}
function saecke(b, x, y, z, lagen) {
  for (let l = 0; l < lagen; l++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    if (l === lagen - 1 && i + j === 2) continue;
    b.rein().schieb(x - 0.29 + i * 0.58, y + l * 0.135, z - 0.2 + j * 0.4).dreh('y', (b.zufall() - 0.5) * 0.14);
    b.kasten(0, 0.065, 0, 0.5, 0.125, 0.34, ST.sack, 1); b.kasten(0, 0.065, 0, 0.55, 0.075, 0.3, ST.sack, 0.95); b.kasten(0, 0.068, 0, 0.2, 0.128, 0.345, ST.sackB); b.raus();
  }
}
function fass(b, x, y, z, st) {
  b.rohr([x, y, z], [x, y + 0.88, z], 0.29, st, 16, 3); for (const h of [0.02, 0.3, 0.58, 0.86]) b.rohr([x, y + h - 0.015, z], [x, y + h + 0.015, z], 0.305, st, 16);
  b.rohr([x + 0.16, y + 0.88, z], [x + 0.16, y + 0.9, z], 0.035, ST.dunkel, 8);
}
function geruest(b, x, z0, z1, etagen) {
  const n = Math.round((z1 - z0) / 2.1), d = 0.42;
  for (let i = 0; i <= n; i++) { const z = z0 + (z1 - z0) * i / n; for (const s of [-d, d]) { b.rohr([x + s, 0.04, z], [x + s, etagen * 2.0 + 1.1, z], 0.024, ST.verzinkt, 7, 5); b.kasten(x + s, 0.02, z, 0.15, 0.03, 0.15, ST.dunkel); } for (let e = 1; e <= etagen; e++) b.rohr([x - d, e * 2 - 0.06, z], [x + d, e * 2 - 0.06, z], 0.02, ST.verzinkt, 6); }
  for (let e = 1; e <= etagen; e++) {
    for (let k = 0; k < 3; k++) b.kasten(x - 0.27 + k * 0.27, e * 2, (z0 + z1) / 2, 0.25, 0.04, z1 - z0 + 0.2, ST.brett, 1, 5);
    for (const h of [0.5, 1.0]) b.rohr([x - d, e * 2 + h, z0], [x - d, e * 2 + h, z1], 0.02, ST.verzinkt, 6, 5);
    b.kasten(x - d, e * 2 + 0.1, (z0 + z1) / 2, 0.025, 0.15, z1 - z0, ST.gelb, 1, 4);
  }
  for (let i = 0; i < n; i++) { const a = z0 + (z1 - z0) * i / n, c = z0 + (z1 - z0) * (i + 1) / n; b.rohr([x - d - 0.03, i % 2 ? 2 : 0.1, a], [x - d - 0.03, i % 2 ? 0.1 : 2, c], 0.018, ST.verzinkt, 6, 3); }
}
function mischer(b, x, z) {
  b.rein().schieb(x, 0, z).dreh('y', -0.5);
  for (const s of [-0.32, 0.32]) { b.rohr([s, 0.06, 0.45], [s * 0.8, 0.85, 0], 0.025, ST.orange, 6); b.rohr([s, 0.18, -0.42], [s * 0.8, 0.85, 0], 0.025, ST.orange, 6); b.rohr([s - 0.03, 0.18, -0.42], [s + 0.03, 0.18, -0.42], 0.18, ST.schwarz, 12); }
  b.rohr([-0.32, 0.06, 0.45], [0.32, 0.06, 0.45], 0.022, ST.orange, 6); b.kasten(0.42, 0.75, 0, 0.2, 0.42, 0.34, ST.orange);
  b.rein().schieb(0, 0.92, 0).dreh('x', -0.65); b.rohr([0, -0.42, 0], [0, -0.1, 0], 0.22, ST.orange, 16, 1, 0.4); b.rohr([0, -0.1, 0], [0, 0.12, 0], 0.4, ST.orange, 16, 1, 0.4, false); b.rohr([0, 0.12, 0], [0, 0.5, 0], 0.4, ST.orange, 16, 2, 0.24, false); b.rohr([0, 0.47, 0], [0, 0.5, 0], 0.255, ST.dunkel, 16); b.rohr([0, -0.02, 0], [0, 0.03, 0], 0.425, ST.dunkel, 20); b.raus();
  b.raus();
}
function schubkarre(b, x, z) {
  b.rein().schieb(x, 0, z);
  b.rohr([0.62, 0.19, -0.04], [0.62, 0.19, 0.04], 0.19, ST.schwarz, 14); b.rohr([0.62, 0.19, -0.06], [0.62, 0.19, 0.06], 0.05, ST.verzinkt, 8);
  for (const s of [-1, 1]) { b.rohr([0.62, 0.19, s * 0.08], [-0.15, 0.36, s * 0.24], 0.017, ST.dunkel, 6); b.rohr([-0.15, 0.36, s * 0.24], [-0.72, 0.52, s * 0.29], 0.017, ST.dunkel, 6); b.rohr([-0.72, 0.52, s * 0.29], [-0.58, 0.48, s * 0.28], 0.024, ST.orange, 6); b.rohr([-0.2, 0.36, s * 0.24], [-0.26, 0.01, s * 0.24], 0.017, ST.dunkel, 6); }
  const u = [[-0.3, 0.36, 0.2], [0.34, 0.33, 0.16], [0.34, 0.33, -0.16], [-0.3, 0.36, -0.2]], o = [[-0.5, 0.62, 0.32], [0.6, 0.66, 0.28], [0.6, 0.66, -0.28], [-0.5, 0.62, -0.32]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.viereck(u[i], u[j], o[j], o[i], ST.blau); b.viereck(u[j], u[i], o[i], o[j], ST.blau, 0.8); }
  b.viereck(u[3], u[2], u[1], u[0], ST.blau); b.viereck([-0.42, 0.52, 0.26], [0.47, 0.54, 0.22], [0.47, 0.54, -0.22], [-0.42, 0.52, -0.26], ST.beton);
  b.raus();
}
function stahlbuendel(b, x, z, L) {
  for (let i = 0; i < 26; i++) { const r = i % 9, l = Math.floor(i / 9); b.rohr([x - L / 2 + b.zufall() * 0.2, 0.09 + l * 0.035, z - 0.18 + r * 0.045 + l * 0.02], [x + L / 2 - b.zufall() * 0.3, 0.09 + l * 0.035, z - 0.18 + r * 0.045 + l * 0.02], 0.016, ST.rost, 5, 4); }
  for (const s of [-0.38, 0, 0.38]) { b.kasten(x + s * L, 0.035, z, 0.1, 0.07, 0.58, ST.brett); }
}
function strahler(b, x, y, z, w) { // Baustrahler auf Stativ, w = Blickrichtung
  b.rein().schieb(x, y, z).dreh('y', w);
  for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283; b.rohr([0, 0.55, 0], [Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4], 0.013, ST.gelb, 5); } b.rohr([0, 0.4, 0], [0, 1.55, 0], 0.017, ST.gelb, 6);
  b.kasten(0, 1.55, 0, 0.6, 0.03, 0.03, ST.gelb);
  for (const s of [-0.2, 0.2]) { b.kasten(s, 1.68, 0, 0.28, 0.22, 0.09, ST.schwarz); b.kasten(s, 1.68, -0.05, 0.24, 0.18, 0.012, ST.strahler); }
  b.raus();
}
function luftkanal(b, a, c, y, r) { b.rohr([a[0], y, a[1]], [c[0], y, c[1]], r, ST.verzinkt, 14, 14); const L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.round(L / 3); for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (c[0] - a[0]) * t, z = a[1] + (c[1] - a[1]) * t, X = c[0] !== a[0]; b.rohr([x - (X ? 0.03 : 0), y, z - (X ? 0 : 0.03)], [x + (X ? 0.03 : 0), y, z + (X ? 0 : 0.03)], r + 0.025, ST.stahl, 14); b.rohr([x, y + r, z], [x, 9, z], 0.008, ST.dunkel, 4); } }

// ---------- Kesselhaus ----------
function glocke(b, x, y, z, oben) { // Emaille-Glocke an der Kette oder unter der Decke
  b.rohr([x, y, z], [x, y + 0.2, z], 0.34, ST.gruen, 18, 1, 0.12, false); b.rohr([x, y + 0.004, z], [x, y + 0.19, z], 0.325, ST.weiss, 18, 1, 0.11, false); b.rohr([x, y + 0.2, z], [x, y + 0.34, z], 0.085, ST.guss, 12); b.rohr([x, y + 0.03, z], [x, y + 0.045, z], 0.26, ST.glocke, 18);
  if (oben - y > 0.4) b.rohr([x, y + 0.34, z], [x, oben, z], 0.012, ST.guss, 5, 2);
}
function flansch(b, p, achse, r, st = ST.guss) { const q = p.slice(), e = p.slice(); q[achse] -= 0.03; e[achse] += 0.03; b.rohr(q, e, r * 1.38, st, 16); }
function rohrzug(b, pts, r, st, abst = 2.6) { // Leitung mit Bögen (Kugelecken aus kurzen Stücken) und Flanschen
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], c = pts[i + 1], ax = [0, 1, 2].find((k) => Math.abs(a[k] - c[k]) > 1e-3), L = Math.abs(a[ax] - c[ax]), vz = Math.sign(c[ax] - a[ax]), p = a.slice(), q = c.slice(), R = r * 1.5; if (i) p[ax] += vz * R; if (i < pts.length - 2) q[ax] -= vz * R;
    b.rohr(p, q, r, st, 14, Math.max(1, Math.round(L / 1.2))); const n = Math.max(1, Math.round(L / abst)); for (let k = i ? 0 : 1; k <= n; k++) { const f = p.slice(); f[ax] += (q[ax] - p[ax]) * k / n; flansch(b, f, ax, r); }
    if (i < pts.length - 2) { const d = pts[i + 2], bx = [0, 1, 2].find((k) => Math.abs(d[k] - c[k]) > 1e-3), vb = Math.sign(d[bx] - c[bx]); let v = q; for (let k = 1; k <= 4; k++) { const w = k / 4 * Math.PI / 2, e = c.slice(); e[ax] = c[ax] - vz * R * (1 - Math.sin(w)); e[bx] = c[bx] + vb * R * (1 - Math.cos(w)); b.rohr(v, e, r, st, 14, 1, r, false); v = e; } }
  }
}
function handrad(b, x, y, z, achse, r = 0.16, st = ST.rot) { // Ventilrad quer zur Achse
  const P = (w, q) => { const c = Math.cos(w) * q, s = Math.sin(w) * q; return achse === 0 ? [x, y + c, z + s] : achse === 1 ? [x + c, y, z + s] : [x + c, y + s, z]; };
  for (let i = 0; i < 12; i++) b.rohr(P(i / 12 * 6.2832, r), P((i + 1) / 12 * 6.2832, r), 0.014, st, 6, 1, 0.014, false); for (let i = 0; i < 4; i++) b.rohr(P(0, 0), P(i / 4 * 6.2832, r), 0.011, st, 5, 1, 0.011, false);
}
function uhrwerk(b, x, y, z, r, vz = 1) { b.rohr([x, y, z], [x, y, z + vz * 0.05], r, ST.messing, 18); b.rohr([x, y, z + vz * 0.05], [x, y, z + vz * 0.055], r * 0.84, ST.weiss, 18); b.rein().schieb(x, y, z + vz * 0.058).dreh('z', b.zufall() * 4 - 2); b.kasten(0, r * 0.3, 0, r * 0.09, r * 0.72, 0.006, ST.schwarz); b.raus(); }
function kesselTrommel(b, x, i) {
  const y = 2.75, v = -9.62, h = -15.4, R = 1.5; // Trommel liegt halb im Mauerwerk
  b.rohr([x, y, h], [x, y, v], R, ST.gruen, 32, 7); for (let k = 0; k < 6; k++) { const z = h + 0.35 + k * 1.02; b.rohr([x, y, z - 0.05], [x, y, z + 0.05], R + 0.018, ST.guss, 32); for (let n = 0; n < 11; n++) { const w = (n + 0.5) / 11 * Math.PI; for (const s of [-0.12, 0.12]) b.rohr([x + Math.cos(w) * R, y + Math.sin(w) * R, z + s], [x + Math.cos(w) * (R + 0.018), y + Math.sin(w) * (R + 0.018), z + s], 0.022, ST.gruenH, 5); } }
  // Stirnseite unter dem Steg: Feuertüren, Schürze, Uhren
  b.kasten(x, 1.35, -9.46, 3.5, 2.5, 0.09, ST.guss, 1, 4); for (const s of [-1, 1]) {
    const X = x + s * 0.86; b.rohr([X, 0.92, -9.44], [X, 0.92, -9.34], 0.52, ST.gruen, 24); b.rohr([X, 0.92, -9.34], [X, 0.92, -9.29], 0.40, ST.guss, 24); b.kasten(X, 0.92, -9.275, 0.42, 0.05, 0.03, ST.glut); b.kasten(X, 0.80, -9.275, 0.36, 0.035, 0.03, ST.glut); b.kasten(X, 1.04, -9.275, 0.36, 0.035, 0.03, ST.glut);
    b.kasten(X - s * 0.47, 0.92, -9.29, 0.10, 0.24, 0.08, ST.stahl); b.rohr([X + s * 0.34, 0.92, -9.28], [X + s * 0.34, 0.92, -9.17], 0.02, ST.stahl, 6); b.rohr([X + s * 0.34, 0.78, -9.17], [X + s * 0.34, 1.06, -9.17], 0.02, ST.messing, 8); b.kasten(X, 0.24, -9.36, 0.72, 0.3, 0.12, ST.guss); b.kasten(X, 0.24, -9.29, 0.2, 0.04, 0.05, ST.messing);
    for (let n = 0; n < 10; n++) { const w = n / 10 * 6.2832; b.rohr([X + Math.cos(w) * 0.46, 0.92 + Math.sin(w) * 0.46, -9.34], [X + Math.cos(w) * 0.46, 0.92 + Math.sin(w) * 0.46, -9.325], 0.022, ST.stahl, 6); }
  }
  for (const [dx, r] of [[-1.35, 0.15], [1.35, 0.12]]) uhrwerk(b, x + dx, 2.2, -9.42, r); b.rohr([x + 1.62, 1.4, -9.36], [x + 1.62, 2.3, -9.36], 0.03, ST.messing, 8); handrad(b, x + 1.62, 1.35, -9.28, 2, 0.12);
  // Dom, Ventil, Dampfleitung nach oben zum Sammler, Rauchabzug zur Nordwand
  b.rohr([x, y + R - 0.1, -11.2], [x, y + R + 0.42, -11.2], 0.42, ST.gruen, 20); flansch(b, [x, y + R + 0.45, -11.2], 1, 0.34); rohrzug(b, [[x, y + R + 0.45, -11.2], [x, 7.3, -11.2]], 0.17, ST.daemm, 1.4); b.kasten(x, 5.6, -11.2, 0.42, 0.34, 0.42, ST.guss); b.rohr([x, 5.6, -11.2], [x, 5.6, -10.7], 0.035, ST.stahl, 8); handrad(b, x, 5.6, -10.7, 2, 0.26);
  b.rohr([x, y + R - 0.2, -14.4], [x, 6.6, -14.4], 0.46, ST.guss, 22, 4); b.kasten(x, 6.9, -16.1, 1.1, 1.0, 4.4, ST.guss, 1.1, 5); for (const z of [-14.2, -15.6, -17]) b.kasten(x, 6.9, z, 1.2, 1.1, 0.08, ST.stahl);
  for (const [dx, dz] of [[-0.7, -12.6], [0.7, -13.2]]) { b.rohr([x + dx, y + 1.3, dz], [x + dx, y + 1.85, dz], 0.05, ST.messing, 10); b.rohr([x + dx - 0.12, y + 1.75, dz], [x + dx + 0.22, y + 1.75, dz], 0.018, ST.messing, 6); }
}
function turbine(b, x, z, laengs) { // Turbinensatz auf Sockel: Dampfteil, Kupplung, Generator. Länge 6 m entlang x
  b.rein().schieb(x, 0, z); if (!laengs) b.dreh('y', Math.PI / 2);
  b.kasten(0, 0.2, 0, 6, 0.4, 2.2, ST.beton, 0.85, 6); b.kasten(0, 0.43, 0, 5.9, 0.06, 2.0, ST.guss, 1, 6); const y = 0.98;
  b.rohr([-2.8, y, 0], [-2.45, y, 0], 0.34, ST.gruen, 24, 1, 0.6); b.rohr([-2.45, y, 0], [-1.6, y, 0], 0.6, ST.gruen, 28, 2, 0.62); b.rohr([-1.6, y, 0], [-0.5, y, 0], 0.62, ST.gruen, 28, 2, 0.5); for (const X of [-2.45, -1.6, -0.5]) b.rohr([X - 0.05, y, 0], [X + 0.05, y, 0], 0.66, ST.guss, 28); b.kasten(-1.5, y, 0, 2.2, 0.09, 1.42, ST.guss, 1, 3);
  for (let i = 0; i < 9; i++) for (const s of [-0.67, 0.67]) b.rohr([-2.4 + i * 0.23, y - 0.05, s], [-2.4 + i * 0.23, y + 0.09, s], 0.026, ST.stahl, 6); b.kasten(-1.5, 0.62, 0, 2.0, 0.4, 0.9, ST.guss);
  b.rohr([-0.5, y, 0], [0.45, y, 0], 0.13, ST.stahl, 16); b.rohr([-0.14, y, 0], [0.1, y, 0], 0.27, ST.gelb, 20); b.kasten(-0.02, 0.62, 0, 0.5, 0.36, 0.7, ST.guss);
  b.rohr([0.45, y, 0], [2.4, y, 0], 0.60, ST.gruenH, 28, 4); for (const X of [0.45, 1.42, 2.4]) b.rohr([X - 0.05, y, 0], [X + 0.05, y, 0], 0.64, ST.guss, 28); for (let i = 0; i < 14; i++) { const w = i / 14 * 6.2832; b.rein().schieb(1.42, y + Math.sin(w) * 0.61, Math.cos(w) * 0.61).dreh('x', -w); b.kasten(0, 0, 0, 1.7, 0.03, 0.05, ST.gruen); b.raus(); }
  b.rohr([2.45, y, 0], [2.85, y, 0], 0.36, ST.guss, 22, 1, 0.3); b.rohr([2.86, y, 0], [2.88, y, 0], 0.12, ST.messing, 14); b.kasten(1.42, 0.55, 0, 1.9, 0.3, 1.2, ST.guss); b.kasten(1.42, 1.02, 0.66, 0.6, 0.34, 0.12, ST.guss); b.kasten(1.42, 1.02, 0.725, 0.5, 0.16, 0.012, ST.messing);
  b.rein().schieb(-1.9, 1.6, 0).dreh('y', 0); b.rohr([0, -0.1, 0], [0, 0.02, 0], 0.2, ST.guss, 16); b.raus(); uhrwerk(b, -1.1, 1.05, 0.72, 0.11); uhrwerk(b, -0.82, 1.05, 0.72, 0.09); handrad(b, -2.95, y, 0, 0, 0.2);
  b.raus();
}
function pumpe(b, x, z, L, w) { // stehender Motor, Schneckengehäuse, Rohre in die Wand
  b.rein().schieb(x, 0, z); b.kasten(0, 0.12, 0, w, 0.24, L, ST.beton, 0.85, 3);
  for (const s of [-1, 1]) { const Z = s * L * 0.25; b.rohr([0, 0.62, Z - 0.16], [0, 0.62, Z + 0.16], 0.40, ST.blau, 22); b.rohr([0, 0.62, Z - 0.22], [0, 0.62, Z - 0.16], 0.30, ST.guss, 20); b.rohr([0, 0.62, Z + 0.16], [0, 0.62, Z + 0.22], 0.30, ST.guss, 20); b.kasten(0, 0.3, Z, 0.5, 0.2, 0.36, ST.guss); b.rohr([0.28, 0.62, Z], [0.28, 1.3, Z], 0.11, ST.blau, 14); flansch(b, [0.28, 1.28, Z], 1, 0.11); }
  b.rohr([0, 0.62, -L * 0.1], [0, 0.62, L * 0.1], 0.22, ST.gruen, 18); for (let i = 0; i < 5; i++) b.rohr([0, 0.62, -L * 0.08 + i * L * 0.04 - 0.008], [0, 0.62, -L * 0.08 + i * L * 0.04 + 0.008], 0.25, ST.gruen, 18); b.raus();
}
function kohlehaufen(b, x, z, w, d, h) {
  const H = (s, t) => { const X = s * 2 - 1, Z = t * 2 - 1, r = Math.max(Math.abs(X), Math.abs(Z)) * 0.55 + Math.hypot(X, Z) * 0.45, f = Math.max(0, 1 - r ** 1.5); return h * f * (0.94 + 0.1 * Math.sin(s * 17 + t * 9) * Math.cos(t * 13 - s * 5)) + 0.05 * Math.sin(s * 41) * Math.sin(t * 37) * f; };
  b.tuch((s, t) => [x + (t - 0.5) * d, Math.max(0.01, H(s, t)), z + (s - 0.5) * w], 26, 26, ST.kohle);
  for (let i = 0; i < 230; i++) { const s = 0.03 + b.zufall() * 0.94, t = 0.03 + b.zufall() * 0.94, g = 0.05 + b.zufall() ** 2 * 0.17; b.rein().schieb(x + (t - 0.5) * d * 1.04, Math.max(0, H(s, t)) + g * 0.2, z + (s - 0.5) * w * 1.04).dreh('y', b.zufall() * 6).dreh('x', b.zufall() * 6); b.kasten(0, 0, 0, g, g * 0.7, g * 0.85, i % 3 ? ST.kohle : ST.kohleH, 1.2); b.raus(); }
}
function kesselhaus(b, karte, collider) {
  const g = ST.gruen;
  for (const [x, z, , y = karte.lampenLicht.y] of karte.lampen) glocke(b, x, y, z, y < 3 ? 3 : 9.1);
  [-11, -3.5, 4].forEach((x, i) => kesselTrommel(b, x, i));
  // Dampfsammler über den Kesseln, von dort zu den Turbinen; Wasserleitungen
  rohrzug(b, [[-14.5, 7.45, -11.2], [8.6, 7.45, -11.2], [8.6, 7.45, 6.2], [8.6, 7.45, 7.2]], 0.24, ST.daemm); rohrzug(b, [[-1.5, 7.0, -11.2], [-1.5, 7.0, 6.5], [-1.5, 1.7, 6.5]], 0.2, ST.daemm); rohrzug(b, [[7, 7.45, 7.6], [7, 1.7, 7.6]], 0.2, ST.daemm); b.rohr([7, 7.45, 7.2], [8.6, 7.45, 7.2], 0.24, ST.daemm, 14, 2); b.rohr([7, 7.45, 7.0], [7, 7.45, 7.8], 0.26, ST.guss, 14);
  for (const [y, r, st] of [[2.62, 0.07, ST.kupfer], [2.42, 0.05, ST.messing], [5.1, 0.12, g]]) rohrzug(b, [[-21.6, y, 17.85], [13.6, y, 17.85]], r, st, 4); rohrzug(b, [[-21.8, 4.6, -17.7], [21.7, 4.6, -17.7], [21.7, 4.6, 3]], 0.13, g, 4);
  rohrzug(b, [[21.75, 0.5, 5], [21.75, 0.5, 17.6]], 0.14, ST.blau, 2.2); rohrzug(b, [[14.5, 2.55, 17.7], [21.6, 2.55, 17.7]], 0.09, ST.kupfer, 2); rohrzug(b, [[21.75, 2.3, 4.5], [21.75, 2.3, 17.5]], 0.11, ST.blau, 2.4); handrad(b, 21.5, 2.3, 11, 0, 0.17); b.rohr([21.5, 2.3, 11], [21.75, 2.3, 11], 0.03, ST.stahl, 6); handrad(b, 21.5, 1.2, 9.8, 0, 0.2); b.rohr([21.5, 1.2, 9.8], [21.8, 1.2, 9.8], 0.03, ST.stahl, 6); b.rohr([21.75, 0.5, 9.8], [21.75, 2.3, 9.8], 0.09, ST.blau, 12, 2);
  turbine(b, -3, 6.5, true); turbine(b, 7, 9.5, false); pumpe(b, 20.6, 14.6, 2.6, 1.6); pumpe(b, 15.6, 15.8, 2.2, 1.4);
  // Genietete Stützen und Fachwerkbinder
  for (const c of collider) if (c.requisit && c.max[1] === 10) { const x = (c.min[0] + c.max[0]) / 2, z = (c.min[2] + c.max[2]) / 2; for (const s of [-0.17, 0.17]) b.kasten(x + s, 5, z, 0.045, 10, 0.36, g, 1, 12); b.kasten(x, 5, z, 0.32, 10, 0.045, g, 0.85, 12); b.kasten(x, 0.06, z, 0.62, 0.12, 0.62, ST.guss); b.kasten(x, 0.75, z, 0.40, 0.18, 0.40, ST.gelb); b.kasten(x, 8.9, z, 0.7, 0.1, 0.7, g); for (let i = 0; i < 12; i++) for (const s of [-0.198, 0.198]) for (const t of [-0.12, 0.12]) b.rohr([x + s - 0.004, 1.2 + i * 0.62, z + t], [x + s + 0.004, 1.2 + i * 0.62, z + t], 0.02, ST.gruenH, 5); }
  for (const z of [-13, -6.9, 3, 8.5, 13.5]) { b.traeger([-22, 9.7, z], [22, 9.7, z], 0.34, 0.24, g, 16); b.traeger([-22, 8.7, z], [22, 8.7, z], 0.2, 0.2, g, 16); for (let i = 0; i < 22; i++) { const x = -22 + i * 2; b.rohr([x, 8.75, z], [x + 1, 9.6, z], 0.035, g, 6); b.rohr([x + 1, 9.6, z], [x + 2, 8.75, z], 0.035, g, 6); } }
  // Oberlicht: Sprossen und Rahmen
  for (let i = 0; i <= 15; i++) b.traeger([-15 + i * 2, 10.3, -3], [-15 + i * 2, 10.3, 1.5], 0.16, 0.1, g, 3); for (const z of [-3, -1.5, 0, 1.5]) b.kasten(0, 10.42, z, 30, 0.07, 0.07, g, 1, 14);
  // Fenster: Eisensprossen, einzelne Scheiben mit Brettern vernagelt
  let nr = 0;
  for (const c of collider) if (c.nurSpieler && c.m === 'unsichtbar' && c.max[1] < 9.5) {
    nr++; const x = c.max[0] - c.min[0] > 2, m = [(c.min[0] + c.max[0]) / 2, (c.min[1] + c.max[1]) / 2, (c.min[2] + c.max[2]) / 2], L = x ? c.max[0] - c.min[0] : c.max[2] - c.min[2], h = c.max[1] - c.min[1];
    for (let i = 0; i <= 5; i++) { const t = -L / 2 + L * i / 5; b.kasten(m[0] + (x ? t : 0), m[1], m[2] + (x ? 0 : t), x ? 0.045 : 0.06, h, x ? 0.06 : 0.045, ST.guss, 1, 4); } const n = Math.round(h / 0.75); for (let i = 0; i <= n; i++) b.kasten(m[0], c.min[1] + h * i / n, m[2], x ? L : 0.06, 0.045, x ? 0.06 : L, ST.guss, 1, 4);
    b.kasten(m[0], c.min[1] - 0.05, m[2], x ? L + 0.3 : 1.12, 0.1, x ? 1.12 : L + 0.3, ST.beton, 0.9, 3); if (nr % 4 === 2) for (let k = 0; k < 2; k++) { b.rein().schieb(m[0] + (x ? L * 0.3 * (k ? 1 : -1) : 0), c.min[1] + 0.45 + k * 0.3, m[2] + (x ? 0 : L * 0.3 * (k ? 1 : -1))).dreh(x ? 'z' : 'x', 0.08 - k * 0.17); b.kasten(0, 0, 0, x ? 1.2 : 0.05, 0.24, x ? 0.05 : 1.2, ST.brett); b.raus(); }
  }
  // Kohle: Haufen, Bunkertrichter darüber, Rutsche
  kohlehaufen(b, -19.6, 1.2, 5.2, 4.8, 1.85); { const X = -19.6, Z = 1.0, k = (r, y) => [[X - r, y, Z - r], [X + r, y, Z - r], [X + r, y, Z + r], [X - r, y, Z + r]], o = k(2.1, 9.2), m = k(2.1, 7.2), u = k(0.45, 5.0); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.viereck(m[j], m[i], o[i], o[j], ST.guss, 1.5); b.viereck(u[j], u[i], m[i], m[j], ST.guss, 1.4); b.rohr(u[i], m[i], 0.05, g, 6, 3); b.rohr(m[i], o[i], 0.05, g, 6, 2); } b.viereck(u[0], u[1], u[2], u[3], ST.schwarz); b.kasten(X, 7.2, Z - 2.12, 4.3, 0.14, 0.1, g); b.kasten(X, 7.2, Z + 2.12, 4.3, 0.14, 0.1, g); b.kasten(X - 2.12, 7.2, Z, 0.1, 0.14, 4.3, g); b.kasten(X + 2.12, 7.2, Z, 0.1, 0.14, 4.3, g); b.kasten(X, 4.92, Z, 1.05, 0.16, 1.05, ST.stahl); }
  schubkarre(b, -15.4, 3.2);
  // Großes Schiebetor im Westen
  b.kasten(-21.92, 2.1, -9.6 - 3, 0.12, 4.2, 4.4, g, 1, 4); for (let i = 0; i < 6; i++) b.kasten(-21.83, 2.1, -14.6 + i * 0.8, 0.08, 4.1, 0.07, ST.gruenH, 1, 3); for (const y of [0.3, 2.1, 3.9]) b.kasten(-21.83, y, -12.6, 0.09, 0.14, 4.4, ST.gruenH, 1, 3); b.kasten(-21.86, 4.35, -11.5, 0.12, 0.12, 8, ST.guss, 1, 5); for (let i = 0; i < 8; i++) b.kasten(-21.78, 0.55, -14.5 + i * 0.55, 0.02, 0.26, 0.24, i % 2 ? ST.gelb : ST.schwarz);
  // Waschkaue: Spinde, Bank, Rinne mit Hähnen, Haken
  for (let i = 0; i < 8; i++) { const z = 10.75 + i * 0.5; b.kasten(-21.55, 0.98, z, 0.8, 1.84, 0.48, i === 5 ? ST.creme : ST.gruenH, 0.9 + (i % 3) * 0.06, 2); b.kasten(-21.13, 0.98, z, 0.03, 1.74, 0.42, i === 5 ? ST.creme : ST.gruenH, 1, 2); for (let k = 0; k < 4; k++) b.kasten(-21.11, 1.56 + k * 0.05, z, 0.012, 0.015, 0.24, ST.schwarz); b.kasten(-21.1, 1.0, z + 0.14, 0.03, 0.1, 0.03, ST.messing); } b.kasten(-21.55, 0.03, 12.5, 0.8, 0.06, 4, ST.schwarz);
  for (let i = 0; i < 3; i++) b.kasten(-16.5, 0.46, 16.72 + i * 0.18, 3, 0.05, 0.15, ST.holz, 1, 3); for (const s of [-1.3, 0, 1.3]) { b.kasten(-16.5 + s, 0.22, 16.9, 0.06, 0.44, 0.44, ST.guss); }
  b.kasten(-16, 0.72, 11.6, 3.4, 0.10, 0.8, ST.zink, 1, 4); b.kasten(-16, 0.90, 11.23, 3.4, 0.36, 0.06, ST.zink, 1, 4); b.kasten(-16, 0.90, 11.97, 3.4, 0.36, 0.06, ST.zink, 1, 4); for (const s of [-1.67, 1.67]) b.kasten(-16 + s, 0.9, 11.6, 0.06, 0.36, 0.8, ST.zink); for (const s of [-1.3, 0, 1.3]) b.kasten(-16 + s, 0.34, 11.6, 0.3, 0.68, 0.5, ST.beton, 0.55); b.rohr([-17.6, 1.32, 11.6], [-14.4, 1.32, 11.6], 0.035, ST.kupfer, 8, 4); for (let i = 0; i < 6; i++) { const x = -17.4 + i * 0.56; for (const s of [-1, 1]) b.rohr([x, 1.32, 11.6], [x, 1.2, 11.6 + s * 0.18], 0.018, ST.messing, 6); } for (const s of [-1.6, 1.6]) b.rohr([-16 + s, 0.75, 11.6], [-16 + s, 1.32, 11.6], 0.03, ST.kupfer, 8);
  for (let i = 0; i < 9; i++) { const x = -21 + i * 0.9; b.rohr([x, 1.8, 17.98], [x, 1.76, 17.86], 0.014, ST.messing, 6); if (i % 3 === 1) b.tuch((s, t) => [x - 0.2 + s * 0.4 + Math.sin(t * 5) * 0.02, 0.85 + t * 0.95, 17.84 + 0.05 * Math.sin(s * 9) * (1 - t)], 8, 6, i === 4 ? ST.gelb : ST.blau); }
  // Leitstand: Schaltpult und Schränke
  b.kasten(21.45, 3.62, 8, 0.85, 0.84, 4, ST.gruenH, 1, 5); b.rein().schieb(21.2, 4.1, 8).dreh('z', -0.32); b.kasten(0, 0, 0, 0.8, 0.05, 4, ST.creme, 1, 5); for (let i = 0; i < 16; i++) { b.rohr([-0.22, 0.02, -1.8 + i * 0.24], [-0.22, 0.05, -1.8 + i * 0.24], 0.035, i % 5 === 2 ? ST.glut : i % 3 ? ST.anzeige : ST.schwarz, 8); b.kasten(0.02, 0.05, -1.8 + i * 0.24, 0.05, 0.07, 0.03, ST.schwarz); if (i % 4 === 1) { b.kasten(0.25, 0.04, -1.7 + i * 0.24, 0.2, 0.04, 0.5, ST.schwarz); b.kasten(0.25, 0.063, -1.7 + i * 0.24, 0.16, 0.006, 0.44, ST.weiss); } } b.raus();
  for (let i = 0; i < 4; i++) { const z = 9.8 + i * 0.8; b.kasten(15.2, 4.15, z, 0.66, 1.88, 0.78, ST.gruenH, 0.92 + (i % 2) * 0.08, 2); for (const s of [-1, 1]) { b.kasten(15.2 + s * 0.34, 4.15, z, 0.02, 1.76, 0.70, ST.gruen, 1.15, 2); b.kasten(15.2 + s * 0.355, 4.72, z, 0.01, 0.22, 0.42, i % 2 ? ST.weiss : ST.schwarz); b.rohr([15.2 + s * 0.345, 4.35, z + 0.2], [15.2 + s * 0.39, 4.35, z + 0.2], 0.03, ST.rot, 8); b.rohr([15.2 + s * 0.345, 4.35, z], [15.2 + s * 0.37, 4.35, z], 0.025, ST.anzeige, 8); } }
  // Stegträger, Konsolen, Ketten, Fässer, Kleinkram
  for (const z of [-9.2, -7.6]) b.traeger([-15, 2.86, z], [22, 2.86, z], 0.2, 0.12, g, 16); for (const x of [20, 21.8]) b.traeger([x, 2.86, -7.4], [x, 2.86, 3.8], 0.2, 0.12, g, 6); for (let x = 14.8; x < 22; x += 1.75) b.traeger([x, 2.88, 4.2], [x, 2.88, 18], 0.18, 0.12, g, 7);
  for (const x of [-10.5, -6, 3.5, 11.5]) { b.rohr([x, 2.98, -8.4], [x, 2.4, -8.4], 0.008, ST.guss, 4); b.kasten(x, 2.34, -8.4, 0.12, 0.12, 0.12, ST.guss); }
  for (const [x, z, st] of [[-21.4, -5.4, ST.gelb], [-21.4, -6.1, g], [21.5, -17.4, ST.blau], [13.4, -17.5, ST.gruenH]]) fass(b, x, 0, z, st); palette(b, 17.0, 0, -16.9); saecke(b, 17.0, 0.15, -16.9, 3);
  // Laufkran über der Halle
  b.traeger([-22, 8.2, 11.2], [22, 8.2, 11.2], 0.42, 0.26, ST.gelb, 16); b.kasten(1.5, 7.75, 11.2, 0.9, 0.5, 0.7, ST.gelb); for (const s of [-0.12, 0.12]) b.rohr([1.5 + s, 7.5, 11.2], [1.5 + s, 5.2, 11.2], 0.01, ST.guss, 4, 3); b.kasten(1.5, 5.05, 11.2, 0.36, 0.36, 0.22, ST.gelb); b.rohr([1.5, 4.88, 11.2], [1.5, 4.7, 11.2], 0.035, ST.stahl, 8); b.rohr([1.5, 4.7, 11.2], [1.63, 4.58, 11.2], 0.03, ST.stahl, 8); b.rohr([1.63, 4.58, 11.2], [1.5, 4.46, 11.2], 0.028, ST.stahl, 8); b.rohr([1.5, 4.46, 11.2], [1.37, 4.55, 11.2], 0.022, ST.stahl, 8);
}

export function requisiten(karte, collider) {
  const b = new Bauer();
  for (const c of collider) { if (c.m === 'metall') handlauf(b, c, ST[karte.handlauf || 'orange']); if (c.m === 'kiste') kistenRahmen(b, c); }
  if (karte.licht.licht === 'stand') {
    for (const [x, z] of karte.lampen) langleuchte(b, x, z, 6, 0.5);
    for (const s of [-1, 1]) { // Schienen und Schallschluck-Streifen
      for (let i = 0; i < 9; i++) { b.kasten(s * 5.93, 2.1, -4 - i * 4.6, 0.12, 2.6, 2.9, ST.schwarz, 1.5, 2); b.kasten(s * 5.86, 2.1, -4 - i * 4.6, 0.02, 2.5, 0.06, ST.orange); }
      b.rohr([s * 5.3, 5.5, 3], [s * 5.3, 5.5, -45], 0.16, ST.verzinkt, 10, 16);
    }
    for (const z of [-15, -22, -28]) { b.kasten(0, 0.012, z, 11.4, 0.024, 0.1, ST.dunkel, 1, 6); }
    for (let i = 0; i < 6; i++) b.kasten(-5 + i * 2, 1.5, -45.75, 1.9, 3, 0.4, ST.holz, 0.8, 2);
    b.kasten(4.6, 1.06, 0, 0.5, 0.1, 0.24, ST.dunkel); b.kasten(-4.6, 1.08, 0, 0.4, 0.14, 0.22, ST.orange);
    return b;
  }
  if (karte.licht.licht === 'kessel') { kesselhaus(b, karte, collider); return b; }
  for (const [x, z] of karte.lampen) langleuchte(b, x, z, 9, 1.5);
  // Anschluss-Eisen auf den halbhohen Wänden
  for (const c of collider) if (c.m === 'wand2' && Math.abs(c.max[1] - 3.2) < 0.01) { const x = c.max[0] - c.min[0] > c.max[2] - c.min[2], L = x ? c.max[0] - c.min[0] : c.max[2] - c.min[2]; bewehrung(b, (c.min[0] + c.max[0]) / 2, 3.2, (c.min[2] + c.max[2]) / 2, x ? L - 0.2 : 0.22, x ? 0.22 : L - 0.2, x ? Math.round(L / 0.3) : 2, x ? 2 : Math.round(L / 0.3)); }
  // Dachträger, Träger über dem Loch, Kran
  for (const z of [-13, -8, 9, 13.5]) b.traeger([-24, 8.72, z], [24, 8.72, z], 0.5, 0.26, ST.stahl, 24);
  for (const x of [-7.3, 7.3]) b.traeger([x, 8.7, -8], [x, 8.7, 9], 0.44, 0.24, ST.stahl, 10);
  for (let i = 0; i < 5; i++) b.traeger([-5.4 + i * 2.7, 9.3, -3.6], [-5.4 + i * 2.7, 9.3, 4.6], 0.26, 0.16, ST.rost, 6);
  b.traeger([-7.2, 9.02, 0.5], [7.2, 9.02, 0.5], 0.2, 0.14, ST.rost, 6);
  b.kasten(2.6, 8.55, 0.5, 0.7, 0.5, 0.5, ST.gelb); for (const s of [-0.1, 0.1]) b.rohr([2.6 + s, 8.3, 0.5], [2.6 + s, 6.1, 0.5], 0.009, ST.dunkel, 4, 3); b.kasten(2.6, 5.95, 0.5, 0.34, 0.34, 0.2, ST.gelb); b.rohr([2.6, 5.8, 0.5], [2.6, 5.6, 0.5], 0.03, ST.stahl, 8); b.rohr([2.6, 5.6, 0.5], [2.72, 5.5, 0.5], 0.028, ST.stahl, 8); b.rohr([2.72, 5.5, 0.5], [2.6, 5.4, 0.5], 0.026, ST.stahl, 8); b.rohr([2.6, 5.4, 0.5], [2.47, 5.48, 0.5], 0.02, ST.stahl, 8);
  luftkanal(b, [-23, -10.2], [23, -10.2], 7.7, 0.34); luftkanal(b, [22.2, -9], [22.2, 15.5], 7.9, 0.24);
  b.kasten(-14.5, 8.3, 0, 0.5, 0.06, 31, ST.verzinkt, 0.8, 16); for (const s of [-0.24, 0.24]) b.kasten(-14.5 + s, 8.36, 0, 0.02, 0.12, 31, ST.verzinkt, 0.9, 16); for (let i = 0; i < 4; i++) b.rohr([-14.65 + i * 0.1, 8.36, -15.4], [-14.65 + i * 0.1, 8.36, 15.4], 0.025, i === 1 ? ST.orange : ST.schwarz, 5, 12);
  // Fensterstützen und Absturzsicherung in den Öffnungen
  for (const c of collider) if (c.nurSpieler && c.m === 'unsichtbar' && c.max[1] < 8.9) {
    const x = c.max[0] - c.min[0] > 2, m = [(c.min[0] + c.max[0]) / 2, 0, (c.min[2] + c.max[2]) / 2], L = x ? c.max[0] - c.min[0] : c.max[2] - c.min[2];
    for (const h of [0.55, 1.05]) b.kasten(m[0], c.min[1] + h, m[2], x ? L : 0.04, 0.14, x ? 0.04 : L, ST.brett, 1, 5);
    for (const t of [-L / 3, L / 3]) b.rohr([m[0] + (x ? t : 0), c.min[1], m[2] + (x ? 0 : t)], [m[0] + (x ? t : 0), c.max[1], m[2] + (x ? 0 : t)], 0.035, ST.rost, 7, 4);
  }
  // Planen vor zwei Fenstern
  const plane = (x0, x1, z, y0, y1, vz) => b.tuch((s, t) => [x0 + (x1 - x0) * s, y0 + (y1 - y0) * t + Math.sin(s * 9) * 0.05 * (1 - t), z + vz * (0.05 + 0.09 * Math.sin(s * 21) * (1 - t * 0.6) + 0.14 * Math.sin(s * 5 + 1) * (1 - t))], 22, 6, ST.plane);
  plane(-22, -16.4, 15.95, 5.6, 8.3, -1); plane(10.4, 16, -15.95, 4.9, 8.3, 1);
  // Am Boden
  kabeltrommel(b, -18.9, 15.1); palette(b, -19.1, 0, -11.2); saecke(b, -19.1, 0.15, -11.2, 6); schubkarre(b, -13.2, 15.4); stahlbuendel(b, 11.2, 15.65, 6);
  fass(b, 23.05, 0, 15.62, ST.blau); fass(b, 23.66, 0, 15.6, ST.orange); fass(b, 23.6, 0, 15.0, ST.blau); mischer(b, 23.35, -7.6); geruest(b, 23.45, -1.6, 4.6, 2);
  strahler(b, 23.3, 5, -15.4, 0.8); strahler(b, -23.4, 3, 15.4, -0.8);
  palette(b, -23.2, 3, -13.6); saecke(b, -23.2, 3.15, -13.6, 2);
  for (const c of collider) if (c.m === 'saeule') { // Stahlmanschetten
    const mx = (c.min[0] + c.max[0]) / 2, mz = (c.min[2] + c.max[2]) / 2;
    for (const y of [0.06, 3.2]) for (const s of [-0.515, 0.515]) { b.kasten(mx + s, y, mz, 0.03, 0.1, 1.06, ST.dunkel); b.kasten(mx, y, mz + s, 1.06, 0.1, 0.03, ST.dunkel); }
  }
  return b;
}
