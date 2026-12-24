// Bau: macht aus den Kartendaten Flächen (Position, UV, Licht-UV). Rein rechnend und ohne three.js,
// damit das Spiel und die Licht-Berechnung (werkzeug/licht) genau dieselbe Geometrie benutzen.

export const TEXEL = 12;           // Licht-Texel pro Meter
export const LICHT_BREITE = 2048;  // Breite der Licht-Textur
const FASE = 0.022;                // gebrochene Kanten (m)

// Kachelgröße der Texturen in Metern [Breite, Höhe]
export const KACHEL = { beton: [3.2, 3.2], estrich: [4, 4], blech: [2, 1], holz: [1.6, 1.6], ziegel: [3, 3], klinker: [2.4, 2.4], fliese: [1.6, 3.2], schach: [4, 4], riffel: [1.2, 1.2] };

// Block-Material -> Oberfläche oben / seitlich, Farbton, gebrochene Kanten
const STOFFE = {
  boden: { oben: 'estrich', seite: 'beton', ton: [0.95, 0.94, 0.92] },
  grube: { oben: 'estrich', seite: 'beton', ton: [0.8, 0.8, 0.82] },
  wand: { oben: 'beton', seite: 'beton', ton: [0.98, 0.97, 0.95] },
  wand2: { oben: 'beton', seite: 'beton', ton: [0.9, 0.9, 0.9], fase: 1 },
  decke: { oben: 'beton', seite: 'beton', ton: [0.8, 0.8, 0.82] },
  galerie: { oben: 'estrich', seite: 'beton', ton: [0.93, 0.92, 0.9], fase: 1 },
  podest: { oben: 'estrich', seite: 'beton', ton: [0.86, 0.87, 0.9], fase: 1 },
  deckung: { oben: 'beton', seite: 'beton', ton: [1.16, 1.13, 1.07], fase: 1 },
  deckung2: { oben: 'beton', seite: 'beton', ton: [1.12, 1.1, 1.06], fase: 1 },
  saeule: { oben: 'beton', seite: 'beton', ton: [1.0, 0.99, 0.97], fase: 1 },
  kiste: { oben: 'holz', seite: 'holz', ton: [1, 1, 1], fase: 1 },
  metall: { oben: 'blech', seite: 'blech', ton: [1, 1, 1] },
  bruch: { oben: 'ziegel', seite: 'ziegel', ton: [1, 1, 1], fase: 1 },
};

const inBox = (p, b) => p[0] > b.min[0] && p[0] < b.max[0] && p[1] > b.min[1] && p[1] < b.max[1] && p[2] > b.min[2] && p[2] < b.max[2];
function inRampe(p, r) { return inBox(p, r) && p[1] < r.a * p[0] + r.b * p[2] + r.c; }

// Zahl 0..1 je Block, immer gleich
function streu(i) { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

export function bauen(collider, karte) {
  const fest = collider.filter((c) => c.typ === 'box' && !c.nurSpieler && !c.zer && !c.bruch && !c.requisit);
  const rampen = collider.filter((c) => c.typ === 'rampe');
  const [gx, gz] = karte.groesse, H = karte.decke, zm = karte.mitteZ || 0;
  const draussen = (p) => Math.abs(p[0]) > gx / 2 + 0.95 || Math.abs(p[2] - zm) > gz / 2 + 0.95 || p[1] > H + 0.4 || p[1] < -1.95;
  const verdeckt = (p, eigen) => draussen(p) || fest.some((c) => c !== eigen && inBox(p, c)) || rampen.some((r) => r !== eigen && inRampe(p, r));

  const karten = [];   // Licht-Karten: Rechtecke {o,u,v,n,w,h}
  const netze = {};    // Oberfläche -> Punkte
  const netz = (s) => (netze[s] ||= { pos: [], nor: [], uv: [], karte: [], luv: [], ton: [], idx: [], bereiche: new Map() });

  // Rechteck in der Licht-Textur anmelden
  const anmelden = (o, u, v, n, w, h) => { karten.push({ o, u, v, n, w, h }); return karten.length - 1; };
  const eintrag = (N, p, n, uv, k, ton) => {
    const K = karten[k], d = [p[0] - K.o[0], p[1] - K.o[1], p[2] - K.o[2]];
    const a = d[0] * K.u[0] + d[1] * K.u[1] + d[2] * K.u[2], b = d[0] * K.v[0] + d[1] * K.v[1] + d[2] * K.v[2];
    N.pos.push(...p); N.nor.push(...n); N.uv.push(...uv); N.karte.push(k);
    N.luv.push(Math.min(K.w, Math.max(0, a)), Math.min(K.h, Math.max(0, b))); N.ton.push(...ton);
    return N.pos.length / 3 - 1;
  };
  const bereich = (N, c, start) => { const b = N.bereiche.get(c.id) || []; b.push([start, N.idx.length - start]); N.bereiche.set(c.id, b); };

  const uvVon = (stoff, p, a, c) => {
    const [kw, kh] = KACHEL[stoff];
    if (stoff === 'ziegel') { // einmal über die ganze Wand
      const w = c.max[2] - c.min[2] > c.max[0] - c.min[0] ? p[2] - c.min[2] : p[0] - c.min[0];
      return a === 1 ? [w / kw, p[0] / kh] : [(a === 0 ? p[2] - c.min[2] : w) / kw, (p[1] - c.min[1]) / kh];
    }
    if (stoff === 'blech' || stoff === 'holz') { const y = (p[1] - c.min[1]) / kh; return a === 1 ? [p[0] / kw, p[2] / kh] : a === 0 ? [p[2] / kw, y] : [p[0] / kw, y]; }
    return a === 1 ? [p[0] / kw, p[2] / kh] : a === 0 ? [p[2] / kw, p[1] / kh] : [p[0] / kw, p[1] / kh];
  };

  for (const c of collider) {
    if (c.typ !== 'box' || c.m === 'unsichtbar' || c.nurSpieler || c.requisit) continue;
    const S = (karte.stoffe && karte.stoffe[c.m]) || STOFFE[c.m], g = 1 + (streu(c.id) - 0.5) * 0.09, ton = S.ton.map((t) => t * g);
    // welche der 6 Seiten sieht man?
    const da = [[false, false], [false, false], [false, false]];
    for (let a = 0; a < 3; a++) for (let s = 0; s < 2; s++) {
      const b1 = (a + 1) % 3, b2 = (a + 2) % 3; let frei = false;
      const n1 = Math.max(3, Math.min(24, Math.ceil((c.max[b1] - c.min[b1]) / 0.4))), n2 = Math.max(3, Math.min(24, Math.ceil((c.max[b2] - c.min[b2]) / 0.4)));
      for (let i = 0; i < n1 && !frei; i++) for (let j = 0; j < n2 && !frei; j++) {
        const p = [0, 0, 0]; p[a] = s ? c.max[a] + 0.01 : c.min[a] - 0.01;
        p[b1] = c.min[b1] + (i + 0.5) / n1 * (c.max[b1] - c.min[b1]); p[b2] = c.min[b2] + (j + 0.5) / n2 * (c.max[b2] - c.min[b2]);
        if (!verdeckt(p, c)) frei = true;
      }
      da[a][s] = frei;
    }
    const f = S.fase ? FASE : 0;
    const ein = (a, s) => (f && da[a][s] ? f : 0);       // Rücksprung an einer Kante, wenn die Nachbarseite sichtbar ist
    const ecke = (a, s, b1, t1, b2, t2) => {
      const p = [0, 0, 0]; p[a] = s ? c.max[a] : c.min[a];
      p[b1] = t1 ? c.max[b1] - ein(b1, 1) : c.min[b1] + ein(b1, 0); p[b2] = t2 ? c.max[b2] - ein(b2, 1) : c.min[b2] + ein(b2, 0); return p;
    };
    const kid = [[-1, -1], [-1, -1], [-1, -1]];
    const nVon = (a, s) => { const n = [0, 0, 0]; n[a] = s ? 1 : -1; return n; };
    for (let a = 0; a < 3; a++) for (let s = 0; s < 2; s++) {
      if (!da[a][s]) continue;
      const b1 = a === 1 ? 0 : a === 0 ? 2 : 0, b2 = a === 1 ? 2 : 1;
      const u = [0, 0, 0], v = [0, 0, 0]; u[b1] = 1; v[b2] = 1;
      const o = c.min.slice(); o[a] = s ? c.max[a] : c.min[a];
      kid[a][s] = anmelden(o, u, v, nVon(a, s), c.max[b1] - c.min[b1], c.max[b2] - c.min[b2]);
      const stoff = a === 1 && s ? S.oben : S.seite, N = netz(stoff), start = N.idx.length, n = nVon(a, s);
      const e = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => { const p = ecke(a, s, b1, i, b2, j); return eintrag(N, p, n, uvVon(stoff, p, a, c), kid[a][s], ton); });
      // Drehsinn nach außen: (u x v) zeigt für x:-, y:-, z:+
      const plus = a === 2 ? s : !s;
      if (plus) N.idx.push(e[0], e[1], e[2], e[0], e[2], e[3]); else N.idx.push(e[0], e[2], e[1], e[0], e[3], e[2]);
      bereich(N, c, start);
    }
    if (!f) continue;
    // Fasen an Kanten (weich über die Normalen) und Ecken
    const stoff = S.seite, N = netz(stoff), start = N.idx.length;
    const dreieck = (i, j, k) => { // Drehsinn an der Normale ausrichten
      const P = (q) => [N.pos[q * 3], N.pos[q * 3 + 1], N.pos[q * 3 + 2]], A = P(i), B = P(j), C = P(k);
      const x = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], y = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      const kx = x[1] * y[2] - x[2] * y[1], ky = x[2] * y[0] - x[0] * y[2], kz = x[0] * y[1] - x[1] * y[0];
      const nx = N.nor[i * 3] + N.nor[j * 3] + N.nor[k * 3], ny = N.nor[i * 3 + 1] + N.nor[j * 3 + 1] + N.nor[k * 3 + 1], nz = N.nor[i * 3 + 2] + N.nor[j * 3 + 2] + N.nor[k * 3 + 2];
      if (kx * nx + ky * ny + kz * nz >= 0) N.idx.push(i, j, k); else N.idx.push(i, k, j);
    };
    const hell = ton.map((t) => t * 1.1); // abgestoßene Kanten etwas heller
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) for (let s = 0; s < 2; s++) for (let t = 0; t < 2; t++) {
      if (!da[a][s] || !da[b][t]) continue;
      const d = 3 - a - b, k = kid[b === 1 ? a : a === 1 ? b : a][b === 1 ? s : a === 1 ? t : s], ax = b === 1 ? a : a === 1 ? b : a;
      const q = [];
      for (const w of [0, 1]) { const p1 = ecke(a, s, b, t, d, w), p2 = ecke(b, t, a, s, d, w); q.push([p1, nVon(a, s)], [p2, nVon(b, t)]); }
      const e = q.map(([p, n]) => eintrag(N, p, n, uvVon(stoff, p, ax, c), k, hell));
      dreieck(e[0], e[1], e[3]); dreieck(e[0], e[3], e[2]);
    }
    for (let i = 0; i < 8; i++) {
      const s = [i & 1, (i >> 1) & 1, (i >> 2) & 1]; if (!da[0][s[0]] || !da[1][s[1]] || !da[2][s[2]]) continue;
      const e = [0, 1, 2].map((a) => { const p = ecke(a, s[a], (a + 1) % 3, s[(a + 1) % 3], (a + 2) % 3, s[(a + 2) % 3]); return eintrag(N, p, nVon(a, s[a]), uvVon(stoff, p, 0, c), kid[0][s[0]], hell); });
      dreieck(e[0], e[1], e[2]);
    }
    bereich(N, c, start);
  }

  // Rampen: schräge Lauffläche + senkrechte Seiten
  for (const c of rampen) {
    const [x0, , z0] = c.min, [x1, , z1] = c.max, Hh = (x, z) => c.a * x + c.b * z + c.c, yb = Math.min(c.yu, c.yo);
    const R = (karte.stoffe && karte.stoffe.rampe) || { oben: 'estrich', seite: 'beton', ton: [0.93, 0.92, 0.9] }, ton = R.ton, l = Math.hypot(c.a, 1, c.b), n = [-c.a / l, 1 / l, -c.b / l];
    const N = netz(R.oben), start = N.idx.length;
    const u = c.achse === 'x' ? [1 / Math.hypot(1, c.a), c.a / Math.hypot(1, c.a), 0] : [1, 0, 0];
    const v = c.achse === 'x' ? [0, 0, 1] : [0, c.b / Math.hypot(1, c.b), 1 / Math.hypot(1, c.b)];
    const L = c.achse === 'x' ? (x1 - x0) * Math.hypot(1, c.a) : x1 - x0, T = c.achse === 'x' ? z1 - z0 : (z1 - z0) * Math.hypot(1, c.b);
    const k = anmelden([x0, Hh(x0, z0), z0], u, v, n, L, T);
    const e = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => eintrag(N, [x, Hh(x, z), z], n, [x / KACHEL[R.oben][0], z / KACHEL[R.oben][1]], k, ton));
    N.idx.push(e[0], e[2], e[1], e[0], e[3], e[2]); bereich(N, c, start);
    const B = netz(R.seite), s2 = B.idx.length;
    for (const [a, w, vz] of [[0, x0, -1], [0, x1, 1], [2, z0, -1], [2, z1, 1]]) {
      const lo = a === 0 ? z0 : x0, hi = a === 0 ? z1 : x1, P = (t, y) => (a === 0 ? [w, y, t] : [t, y, w]);
      const h0 = a === 0 ? Hh(w, lo) : Hh(lo, w), h1 = a === 0 ? Hh(w, hi) : Hh(hi, w); if (Math.max(h0, h1) - yb < 0.02) continue;
      const mitte = P((lo + hi) / 2, yb + 0.05); mitte[a] += vz * 0.02; const oben = P((lo + hi) / 2, Math.max(h0, h1) - 0.05); oben[a] += vz * 0.02;
      if (verdeckt(mitte, c) && verdeckt(oben, c)) continue;
      const nn = [0, 0, 0]; nn[a] = vz; const uu = a === 0 ? [0, 0, 1] : [1, 0, 0];
      const kk = anmelden(P(lo, yb), uu, [0, 1, 0], nn, hi - lo, Math.max(h0, h1) - yb);
      const q = [[lo, yb], [hi, yb], [hi, h1], [lo, h0]].map(([t, y]) => { const p = P(t, y); return eintrag(B, p, nn, [t / KACHEL[R.seite][0], y / KACHEL[R.seite][1]], kk, ton); });
      const plus = a === 2 ? vz > 0 : vz < 0;
      if (plus) B.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else B.idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
    bereich(B, c, s2);
  }

  // Aufgemaltes und Flecken: liegen auf einer vorhandenen Fläche und benutzen deren Licht
  for (const [feld, x, y, z, a, vz, b, h, dreh = 0] of karte.schilder || []) {
    const p = [x, y, z], i1 = a === 1 ? 0 : a === 0 ? 2 : 0, i2 = a === 1 ? 2 : 1;
    const k = karten.findIndex((K) => K.n[a] * vz > 0.99 && Math.abs(K.o[a] - p[a]) < 0.06 && p[i1] >= K.o[i1] - 0.01 && p[i1] <= K.o[i1] + K.w + 0.01 && p[i2] >= K.o[i2] - 0.01 && p[i2] <= K.o[i2] + K.h + 0.01);
    if (k < 0) { console.warn('Schild ohne Fläche', feld, p); continue; }
    const N = netz('schild'), n = [0, 0, 0]; n[a] = vz; const [u0, v0, u1, v1] = feld, C = Math.cos(dreh), Si = Math.sin(dreh);
    const spiegel = a === 0 ? vz > 0 : a === 2 ? vz < 0 : false; // Schrift von vorn lesbar
    const e = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
      const q = p.slice(); q[a] = karten[k].o[a] + vz * 0.004; q[i1] += (i * b / 2) * C - (j * h / 2) * Si; q[i2] += (i * b / 2) * Si + (j * h / 2) * C;
      const uu = (spiegel ? -i : i) > 0 ? u1 : u0, vv = (a === 1 ? -j : j) > 0 ? v1 : v0; return eintrag(N, q, n, [uu, vv], k, [1, 1, 1]);
    });
    const plus = a === 2 ? vz > 0 : vz < 0;
    if (plus) N.idx.push(e[0], e[1], e[2], e[0], e[2], e[3]); else N.idx.push(e[0], e[2], e[1], e[0], e[3], e[2]);
  }

  // Licht-Textur packen (Regale nach Höhe), je Seite 1 Texel Rand
  const ord = karten.map((k, i) => { k.tw = Math.max(2, Math.ceil(k.w * TEXEL)) + 1; k.th = Math.max(2, Math.ceil(k.h * TEXEL)) + 1; k.quer = k.th > k.tw; k.bw = (k.quer ? k.th : k.tw) + 2; k.bh = (k.quer ? k.tw : k.th) + 2; return i; });
  ord.sort((a, b) => karten[b].bh - karten[a].bh || karten[b].bw - karten[a].bw || a - b);
  const regale = []; let y = 0;
  for (const i of ord) {
    const k = karten[i]; let r = regale.find((q) => q.x + k.bw <= LICHT_BREITE && q.h >= k.bh);
    if (!r) { r = { x: 0, y, h: k.bh }; regale.push(r); y += k.bh; }
    k.x = r.x + 1; k.y = r.y + 1; r.x += k.bw;
  }
  const hoehe = Math.ceil(y / 4) * 4;
  for (const N of Object.values(netze)) {
    N.uv1 = [];
    for (let i = 0; i < N.karte.length; i++) {
      const k = karten[N.karte[i]], a = N.luv[i * 2] / k.w * (k.tw - 1), b = N.luv[i * 2 + 1] / k.h * (k.th - 1);
      const tx = k.x + (k.quer ? b : a) + 0.5, ty = k.y + (k.quer ? a : b) + 0.5;
      N.uv1.push(tx / LICHT_BREITE, ty / hoehe);
    }
  }
  return { netze, karten, breite: LICHT_BREITE, hoehe };
}

// Weltpunkt eines Licht-Texels (für die Berechnung)
export function texelPunkt(k, i, j) {
  const innen = (t, l) => Math.min(l - Math.min(0.03, l / 4), Math.max(Math.min(0.03, l / 4), t * l)); // knapp neben der Kante messen, sonst schaut der Punkt durch die Fuge ins Freie
  const a = innen((k.quer ? j : i) / (k.tw - 1), k.w), b = innen((k.quer ? i : j) / (k.th - 1), k.h);
  return [0, 1, 2].map((q) => k.o[q] + k.u[q] * a + k.v[q] * b);
}

// Kartendaten -> Kollisionskörper (auch hier: eine Quelle für Spiel und Licht-Berechnung)
export function colliderAus(karte) {
  const out = []; let id = 0;
  for (const bl of karte.bloecke) {
    const [cx, y0, cz, w, h, d] = bl.b;
    out.push({
      typ: 'box', id: id++, min: [cx - w / 2, y0, cz - d / 2], max: [cx + w / 2, y0 + h, cz + d / 2],
      m: bl.m, aktiv: true, zer: !!bl.zer, bruch: !!bl.bruch, nurSpieler: !!bl.nurSpieler, requisit: !!bl.requisit,
      stoff: bl.stoff || (bl.m === 'metall' ? 'metall' : bl.m === 'kiste' ? 'holz' : bl.m === 'bruch' ? 'ziegel' : 'beton'),
    });
  }
  for (const [x0, z0, x1, z1, yu, yo, achse, ri] of karte.rampen) {
    const c = { typ: 'rampe', id: id++, min: [Math.min(x0, x1), yu, Math.min(z0, z1)], max: [Math.max(x0, x1), yo, Math.max(z0, z1)], yu, yo, achse, ri, m: 'galerie', aktiv: true, stoff: 'beton' };
    const L = achse === 'x' ? c.max[0] - c.min[0] : c.max[2] - c.min[2], k = (yo - yu) / L * ri;
    if (achse === 'x') { c.a = k; c.b = 0; c.c = ri > 0 ? yu - k * c.min[0] : yu - k * c.max[0]; }
    else { c.a = 0; c.b = k; c.c = ri > 0 ? yu - k * c.min[2] : yu - k * c.max[2]; }
    out.push(c);
  }
  return out;
}
