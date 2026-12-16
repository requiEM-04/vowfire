// Welt: Bild aus Kartendaten, Collider, Raycasts, Bodenhöhe, Wegnetz
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- Texturen ----------
function rasterTextur(grund, linie, staerke = 1) {
  const g = 512, c = document.createElement('canvas'); c.width = c.height = g;
  const x = c.getContext('2d');
  x.fillStyle = grund; x.fillRect(0, 0, g, g);
  // feines Rauschen (Beton)
  const id = x.getImageData(0, 0, g, g), d = id.data;
  let s = 1234567;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 16807) % 2147483647; const n = ((s / 2147483647) - 0.5) * 10 * staerke;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  x.putImageData(id, 0, 0);
  // Viertelmeter
  x.strokeStyle = linie; x.globalAlpha = 0.18; x.lineWidth = 2;
  for (let i = 1; i < 4; i++) { const p = i * g / 4; x.beginPath(); x.moveTo(p, 0); x.lineTo(p, g); x.moveTo(0, p); x.lineTo(g, p); x.stroke(); }
  // Meterlinie
  x.globalAlpha = 0.55; x.lineWidth = 5;
  x.strokeRect(0, 0, g, g);
  x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function rissTextur() {
  const g = 512, c = document.createElement('canvas'); c.width = c.height = g;
  const x = c.getContext('2d');
  x.fillStyle = '#9a9690'; x.fillRect(0, 0, g, g);
  let s = 99;
  const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  x.strokeStyle = '#2a2826'; x.lineCap = 'round';
  for (let k = 0; k < 9; k++) {
    let px = g / 2 + (r() - 0.5) * 60, py = g / 2 + (r() - 0.5) * 60;
    let a = r() * Math.PI * 2; x.lineWidth = 5;
    x.beginPath(); x.moveTo(px, py);
    for (let i = 0; i < 14; i++) {
      a += (r() - 0.5) * 0.9; const l = 14 + r() * 26;
      px += Math.cos(a) * l; py += Math.sin(a) * l; x.lineTo(px, py);
      x.lineWidth = Math.max(1, 5 - i * 0.35);
    }
    x.stroke();
  }
  // Warnstreifen am Rand
  x.fillStyle = 'rgba(255,106,26,.55)';
  for (let i = -g; i < g * 2; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 28, 0); x.lineTo(i + 28 - 20, 20); x.lineTo(i - 20, 20); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const FARBEN = {
  boden: 0x8d9094, grube: 0x7a7d81, wand: 0xa3a6aa, wand2: 0x9b9ea2, decke: 0x8f9296, galerie: 0x84888d, podest: 0x777b80,
  deckung: 0xb4b6b8, deckung2: 0xaaadb0, saeule: 0x9fa2a6, kiste: 0x8f8a80, metall: 0x7d828a, bruch: 0xffffff, beton: 0xc9c6bd,
};

export class Welt {
  constructor(szene) {
    this.szene = szene;
    this.gruppe = new THREE.Group(); szene.add(this.gruppe);
    this.collider = [];
    this.wegpunkte = [];
    this.raster = rasterTextur('#9a9da1', '#3b3e42');
    this.risse = rissTextur();
    this.mats = {};
    for (const [k, f] of Object.entries(FARBEN)) {
      const metall = k === 'metall';
      this.mats[k] = new THREE.MeshStandardMaterial({
        map: k === 'bruch' ? this.risse : this.raster, color: f,
        roughness: metall ? 0.5 : 0.92, metalness: metall ? 0.35 : 0.0,
      });
    }
  }

  leeren() {
    this.gruppe.clear();
    this.collider = []; this.wegpunkte = [];
  }

  bauen(karte) {
    this.leeren();
    this.karte = karte;
    const proMat = {};
    let id = 0;
    for (const bl of karte.bloecke) {
      const [cx, y0, cz, w, h, d] = bl.b;
      const c = {
        typ: 'box', id: id++, min: [cx - w / 2, y0, cz - d / 2], max: [cx + w / 2, y0 + h, cz + d / 2],
        m: bl.m, aktiv: true, zer: !!bl.zer, bruch: !!bl.bruch, nurSpieler: !!bl.nurSpieler,
        stoff: bl.m === 'metall' || bl.m === 'kiste' ? 'metall' : 'beton',
      };
      this.collider.push(c);
      if (bl.m === 'unsichtbar') continue;
      const geo = boxGeo(c.min, c.max, bl.m === 'bruch');
      if (c.zer || c.bruch) {
        const mesh = new THREE.Mesh(geo, this.mats[bl.m]);
        mesh.castShadow = mesh.receiveShadow = true;
        this.gruppe.add(mesh); c.mesh = mesh;
      } else (proMat[bl.m] ||= []).push(geo);
    }
    for (const r of karte.rampen) {
      const [x0, z0, x1, z1, yu, yo, achse, ri] = r;
      const c = {
        typ: 'rampe', id: id++, min: [Math.min(x0, x1), yu, Math.min(z0, z1)], max: [Math.max(x0, x1), yo, Math.max(z0, z1)],
        yu, yo, achse, ri, m: 'galerie', aktiv: true, stoff: 'beton',
      };
      // Bodenreferenz: Unterkante der Rampe liegt auf yu (bzw. darunter); Ebene a*x+b*z+c
      const L = achse === 'x' ? c.max[0] - c.min[0] : c.max[2] - c.min[2];
      const k = (yo - yu) / L * ri;
      if (achse === 'x') { c.a = k; c.b = 0; c.c = (ri > 0 ? yu - k * c.min[0] : yu - k * c.max[0]); }
      else { c.a = 0; c.b = k; c.c = (ri > 0 ? yu - k * c.min[2] : yu - k * c.max[2]); }
      c.boden = Math.min(yu, yo) - 0.0;
      this.collider.push(c);
      (proMat.galerie ||= []).push(rampenGeo(c));
    }
    for (const [m, geos] of Object.entries(proMat)) {
      const mesh = new THREE.Mesh(mergeGeometries(geos), this.mats[m]);
      mesh.castShadow = m !== 'decke' && m !== 'grube'; mesh.receiveShadow = true;
      this.gruppe.add(mesh);
    }
    // Deckenlampen (leuchtende Flächen, kein eigenes Licht)
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff4e6 });
    const lampGeo = new THREE.BoxGeometry(3.2, 0.06, 0.5);
    for (const [x, z] of karte.lampen) {
      const l = new THREE.Mesh(lampGeo, lampMat); l.position.set(x, karte.decke - 0.04, z); this.gruppe.add(l);
    }
    // Entfernungsmarken im Schießstand
    if (karte.marken) for (const m of karte.marken) this.markeBauen(m);
    // Wegnetz
    for (const w of karte.wegpunkte) {
      const y = this.boden(w[0], w[1], 0.05, karte.decke - 1);
      this.wegpunkte.push({ i: this.wegpunkte.length, x: w[0], z: w[1], y, deckung: !!w[2], n: [] });
    }
    this.netzVerbinden();
  }

  markeBauen(m) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const x = c.getContext('2d'); x.fillStyle = 'rgba(0,0,0,0)'; x.fillRect(0, 0, 256, 128);
    x.fillStyle = '#ff8a3d'; x.font = 'bold 90px Bahnschrift, Segoe UI, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(m + ' m', 128, 66);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const schild = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    schild.rotation.x = -Math.PI / 2; schild.position.set(-4.4, 0.012, 2 - m - 0.6 + 0.6); this.gruppe.add(schild);
    const streifen = new THREE.Mesh(new THREE.PlaneGeometry(12, 0.08), new THREE.MeshBasicMaterial({ color: 0xff8a3d }));
    streifen.rotation.x = -Math.PI / 2; streifen.position.set(0, 0.011, 2 - m); this.gruppe.add(streifen);
  }

  // ---------- Abfragen ----------
  hoeheRampe(c, x, z) {
    const cx = Math.min(Math.max(x, c.min[0]), c.max[0]);
    const cz = Math.min(Math.max(z, c.min[2]), c.max[2]);
    return c.a * cx + c.b * cz + c.c;
  }

  // Höchste begehbare Fläche unter maxY im Kreis (x,z,r)
  boden(x, z, r, maxY) {
    let best = -Infinity;
    for (const c of this.collider) {
      if (!c.aktiv) continue;
      if (x + r < c.min[0] || x - r > c.max[0] || z + r < c.min[2] || z - r > c.max[2]) continue;
      if (c.typ === 'box') {
        if (r > 0 && !kreisRechteck(x, z, r, c)) continue;
        if (c.max[1] <= maxY && c.max[1] > best) best = c.max[1];
      } else {
        const h = this.hoeheRampe(c, x, z);
        if (h <= maxY && h > best) best = h;
      }
    }
    return best;
  }

  // Kreis aus Feststoff drücken. fuss = Fußhöhe, kopf = Kopfhöhe, stufe = Stufenhöhe
  schieben(p, r, fuss, kopf, stufe) {
    let beruehrt = false;
    for (let it = 0; it < 3; it++) {
      let bewegt = false;
      for (const c of this.collider) {
        if (!c.aktiv) continue;
        if (p.x + r < c.min[0] || p.x - r > c.max[0] || p.z + r < c.min[2] || p.z - r > c.max[2]) continue;
        let oben;
        if (c.typ === 'box') oben = c.max[1];
        else {
          // Rampe: nur dort fest, wo die Fläche zu hoch zum Steigen ist
          const qx = Math.min(Math.max(p.x, c.min[0]), c.max[0]);
          const qz = Math.min(Math.max(p.z, c.min[2]), c.max[2]);
          oben = c.a * qx + c.b * qz + c.c;
        }
        if (oben <= fuss + stufe || c.min[1] >= kopf) continue;
        const qx = Math.min(Math.max(p.x, c.min[0]), c.max[0]);
        const qz = Math.min(Math.max(p.z, c.min[2]), c.max[2]);
        let dx = p.x - qx, dz = p.z - qz; const d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2), f = (r - d) / d; p.x += dx * f; p.z += dz * f;
        } else {
          // Mitte steckt drin: kürzester Weg hinaus
          const l = p.x - c.min[0], rr = c.max[0] - p.x, n = p.z - c.min[2], s = c.max[2] - p.z;
          const m = Math.min(l, rr, n, s);
          if (m === l) p.x = c.min[0] - r; else if (m === rr) p.x = c.max[0] + r; else if (m === n) p.z = c.min[2] - r; else p.z = c.max[2] + r;
        }
        bewegt = beruehrt = true;
      }
      if (!bewegt) break;
    }
    return beruehrt;
  }

  // Unterkante der niedrigsten Decke über fuss im Kreis
  decke(x, z, r, fuss) {
    let best = Infinity;
    for (const c of this.collider) {
      if (!c.aktiv || c.typ !== 'box') continue;
      if (!kreisRechteck(x, z, r, c)) continue;
      if (c.min[1] > fuss + 0.3 && c.min[1] < best) best = c.min[1];
    }
    return best;
  }

  // Strahl gegen Welt. Rückgabe {t, normale:[x,y,z], c} oder null
  strahl(o, d, maxT, filter) {
    let best = maxT, treffer = null;
    for (const c of this.collider) {
      if (!c.aktiv || c.nurSpieler) continue;
      if (filter && !filter(c)) continue;
      const r = strahlBox(o, d, c.min, c.max, best);
      if (!r) continue;
      if (c.typ === 'box') { best = r.t; treffer = { t: r.t, normale: r.n, c }; continue; }
      // Rampe
      const ex = o.x + d.x * r.t, ey = o.y + d.y * r.t, ez = o.z + d.z * r.t;
      if (ey <= c.a * ex + c.b * ez + c.c + 1e-4) { best = r.t; treffer = { t: r.t, normale: r.n, c }; continue; }
      const nen = d.y - c.a * d.x - c.b * d.z;
      if (Math.abs(nen) < 1e-9) continue;
      const t = (c.a * o.x + c.b * o.z + c.c - o.y) / nen;
      if (t < r.t || t > r.tAus || t >= best || t < 0) continue;
      const l = Math.hypot(c.a, 1, c.b);
      best = t; treffer = { t, normale: [-c.a / l, 1 / l, -c.b / l], c };
    }
    return treffer;
  }

  sicht(a, b) {
    const d = new THREE.Vector3().subVectors(b, a); const L = d.length(); d.divideScalar(L);
    return !this.strahl(a, d, L - 0.05);
  }

  colliderEntfernen(c) { c.aktiv = false; if (c.mesh) { c.mesh.parent && c.mesh.parent.remove(c.mesh); } this.aufAenderung && this.aufAenderung(); }

  colliderHinzu(c) { c.id = this.collider.length + 1000; c.aktiv = true; this.collider.push(c); return c; }

  // ---------- Wegnetz ----------
  begehbar(a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
    if (L > 11) return false;
    const n = Math.max(2, Math.ceil(L / 0.25));
    let y = a.y;
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = a.x + dx * t, z = a.z + dz * t;
      const g = this.boden(x, z, 0.12, y + 0.55);
      if (g === -Infinity || y - g > 0.6) return false;
      // Durchgang frei? Körper 0.3 m Radius zwischen Knie und Kopf
      for (const c of this.collider) {
        if (!c.aktiv || c.nurSpieler) continue;
        if (c.typ !== 'box') { const h = this.hoeheRampe(c, x, z); if (x > c.min[0] - 0.28 && x < c.max[0] + 0.28 && z > c.min[2] - 0.28 && z < c.max[2] + 0.28 && h > g + 0.55) return false; continue; }
        if (c.max[1] <= g + 0.5 || c.min[1] >= g + 1.75) continue;
        if (kreisRechteck(x, z, 0.28, c)) return false;
      }
      y = g;
    }
    return Math.abs(y - b.y) < 0.6;
  }

  netzVerbinden() {
    for (const w of this.wegpunkte) w.n = [];
    const W = this.wegpunkte;
    for (let i = 0; i < W.length; i++) for (let j = i + 1; j < W.length; j++) {
      const a = W[i], b = W[j];
      if (Math.hypot(a.x - b.x, a.z - b.z) > 11) continue;
      if (this.begehbar(a, b) && this.begehbar(b, a)) { a.n.push(j); b.n.push(i); }
    }
  }

  naechsterWegpunkt(x, y, z) {
    let best = null, bd = Infinity;
    const o = new THREE.Vector3(), z2 = new THREE.Vector3();
    for (const w of this.wegpunkte) {
      const d = Math.hypot(w.x - x, w.z - z) + Math.abs(w.y - y) * 3;
      if (d >= bd) continue;
      o.set(x, y + 0.8, z); z2.set(w.x, w.y + 0.8, w.z);
      if (d > 0.5 && !this.sicht(o, z2)) continue;
      bd = d; best = w;
    }
    return best;
  }

  weg(von, nach) {
    if (!von || !nach) return null;
    const W = this.wegpunkte, offen = new Set([von.i]), g = new Map([[von.i, 0]]), vor = new Map(), f = new Map([[von.i, 0]]);
    const h = (a) => Math.hypot(W[a].x - nach.x, W[a].z - nach.z);
    while (offen.size) {
      let cur = -1, cf = Infinity;
      for (const i of offen) { const v = f.get(i); if (v < cf) { cf = v; cur = i; } }
      if (cur === nach.i) {
        const pfad = [W[cur]]; while (vor.has(cur)) { cur = vor.get(cur); pfad.unshift(W[cur]); }
        return pfad;
      }
      offen.delete(cur);
      for (const nb of W[cur].n) {
        const ng = g.get(cur) + Math.hypot(W[cur].x - W[nb].x, W[cur].z - W[nb].z, W[cur].y - W[nb].y);
        if (ng < (g.get(nb) ?? Infinity)) { vor.set(nb, cur); g.set(nb, ng); f.set(nb, ng + h(nb)); offen.add(nb); }
      }
    }
    return null;
  }
}

// ---------- Hilfen ----------
export function kreisRechteck(x, z, r, c) {
  const qx = Math.min(Math.max(x, c.min[0]), c.max[0]);
  const qz = Math.min(Math.max(z, c.min[2]), c.max[2]);
  const dx = x - qx, dz = z - qz;
  return dx * dx + dz * dz <= r * r;
}

export function strahlBox(o, d, mn, mx, maxT) {
  // ohne Hilfs-Arrays: läuft für jeden Strahl gegen jeden Block, darf keinen Müll erzeugen
  let tE = 0, tA = maxT, nAchse = -1, nVz = 0;
  for (let a = 0; a < 3; a++) {
    const O = a === 0 ? o.x : a === 1 ? o.y : o.z, D = a === 0 ? d.x : a === 1 ? d.y : d.z;
    if (Math.abs(D) < 1e-12) { if (O < mn[a] || O > mx[a]) return null; continue; }
    const inv = 1 / D;
    let t1 = (mn[a] - O) * inv, t2 = (mx[a] - O) * inv, vz = -1;
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s; vz = 1; }
    if (t1 > tE) { tE = t1; nAchse = a; nVz = vz; }
    if (t2 < tA) tA = t2;
    if (tE > tA) return null;
  }
  if (nAchse < 0) return null; // Ursprung innen
  const n = [0, 0, 0]; n[nAchse] = nVz;
  return { t: tE, tAus: tA, n };
}

function weltUV(geo) {
  const p = geo.attributes.position, nr = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(nr.getX(i)), ny = Math.abs(nr.getY(i)), nz = Math.abs(nr.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ny >= nx && ny >= nz) uv.setXY(i, x, z);
    else if (nx >= nz) uv.setXY(i, z, y);
    else uv.setXY(i, x, y);
  }
  uv.needsUpdate = true;
}

export function boxGeo(mn, mx, einmalUV = false) {
  const w = mx[0] - mn[0], h = mx[1] - mn[1], d = mx[2] - mn[2];
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2);
  if (einmalUV) {
    // Risstextur einmal über die Fläche
    const p = g.attributes.position, nr = g.attributes.normal, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const nx = Math.abs(nr.getX(i)), nz = Math.abs(nr.getZ(i));
      const a = nx >= nz ? (p.getZ(i) - mn[2]) / d : (p.getX(i) - mn[0]) / w;
      uv.setXY(i, a, (p.getY(i) - mn[1]) / h);
    }
  } else weltUV(g);
  return g.toNonIndexed();
}

function rampenGeo(c) {
  const [x0, , z0] = c.min, [x1, , z1] = c.max;
  const H = (x, z) => c.a * x + c.b * z + c.c;
  const yb = Math.min(c.yu, c.yo) - 0.001;
  const P = {
    a: [x0, yb, z0], b: [x1, yb, z0], cc: [x1, yb, z1], d: [x0, yb, z1],
    A: [x0, H(x0, z0), z0], B: [x1, H(x1, z0), z0], C: [x1, H(x1, z1), z1], D: [x0, H(x0, z1), z1],
  };
  const quads = [['A', 'D', 'C', 'B'], ['a', 'b', 'B', 'A'], ['b', 'cc', 'C', 'B'], ['cc', 'd', 'D', 'C'], ['d', 'a', 'A', 'D']];
  const pos = [];
  for (const [p, q, r, s] of quads) {
    for (const k of [p, q, r, p, r, s]) pos.push(...(k === 'cc' ? P.cc : P[k]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  g.computeVertexNormals();
  // Dreiecke ohne Höhe (Rampen-Spitze) bleiben, sind unsichtbar. Normalen nach außen sicherstellen:
  const n = g.attributes.normal, p = g.attributes.position;
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3 - mx, cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3 - mz;
    const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 - (yb + 0.5);
    const dot = n.getX(i) * cx + n.getY(i) * cy + n.getZ(i) * cz;
    if (dot < 0) { // Dreieck umdrehen
      for (const arr of [p]) { const tx = arr.getX(i + 1), ty = arr.getY(i + 1), tz = arr.getZ(i + 1); arr.setXYZ(i + 1, arr.getX(i + 2), arr.getY(i + 2), arr.getZ(i + 2)); arr.setXYZ(i + 2, tx, ty, tz); }
    }
  }
  g.computeVertexNormals();
  weltUV(g);
  return g;
}
