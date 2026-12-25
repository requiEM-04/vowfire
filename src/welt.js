// Welt: Bild aus Kartendaten (mit vorberechnetem Licht), Collider, Raycasts, Bodenhöhe, Wegnetz
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bauen, colliderAus } from './bau.js?v=0.11.1';
import { requisiten } from './requisiten.js?v=0.11.1';
import { textur, rohdaten } from './laden.js?v=0.11.1';
import { lichtMaterial, Proben, halb } from './material.js?v=0.11.1';
import { strahlenBauen, staubBauen } from './himmel.js?v=0.11.1';
import { SONNE, PROBEN } from './licht_werte.js?v=0.11.1';

const OBERFLAECHEN = { beton: {}, estrich: { normal: 1.0 }, blech: { metall: 0.35 }, holz: {}, ziegel: { einmal: true }, klinker: {}, fliese: {}, schach: {}, riffel: { metall: 0.5 } };

export class Welt {
  constructor(szene) {
    this.szene = szene;
    this.gruppe = new THREE.Group(); szene.add(this.gruppe);
    this.collider = []; this.wegpunkte = []; this.fertig = {}; this.tex = {};
    this.zeit = { value: 0 };
  }

  // Texturen und Licht laden (einmal beim Start)
  async laden(karten, aniso) {
    const T = this.tex;
    await Promise.all([
      ...Object.keys(OBERFLAECHEN).flatMap((n) => [textur(n + '.webp', { aniso }).then((t) => { T[n] = t; }), textur(n + '_n.webp', { srgb: false, aniso }).then((t) => { T[n + '_n'] = t; })]),
      ...[...new Set(karten.map((k) => k.schilderBild || 'schilder'))].map((n) => textur(n + '.webp', { kacheln: false, aniso }).then((t) => { T[n] = t; })),
      ...karten.map(async (k) => {
        const n = k.licht.licht, [lm, roh] = await Promise.all([textur(`licht_${n}.webp`, { kacheln: false, mip: false, aniso: 1 }), rohdaten(`licht_${n}.bin`)]);
        const [nv, np] = new Uint32Array(roh, 0, 2); lm.channel = 1;
        T['licht_' + n] = lm; this.fertig[n] = { punkte: new Uint8Array(roh, 8, nv * 4), proben: new Proben(halb(new Uint16Array(roh.slice(8 + nv * 4, 8 + nv * 4 + np * 24))), PROBEN[n]) };
      }),
    ]);
  }

  aniso(a) { for (const t of Object.values(this.tex)) if (t.generateMipmaps && t.anisotropy !== a) { t.anisotropy = a; t.needsUpdate = true; } }

  // Lichtkeile und Staub: auf Leicht aus, auf Mittel halb so viele Staubkörner
  schoenStufe(g) { this.stufe = g; for (const F of Object.values(this.fertig)) for (const o of F.schoen || []) { o.visible = g !== 'leicht'; if (o.isPoints) o.geometry.setDrawRange(0, g === 'hoch' ? Infinity : 350); } }

  // Bild einer Karte zusammensetzen; bleibt danach im Speicher, jede neue Runde stellt nur die Dreiecke wieder her
  bildBauen(karte) {
    const n = karte.licht.licht, F = this.fertig[n], T = this.tex, g = new THREE.Group(), collider = colliderAus(karte), bau = bauen(collider, karte);
    F.gruppe = g; F.netze = [];
    const tiefe = (this.tiefeMat ||= new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    for (const [s, N] of Object.entries(bau.netze)) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(N.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N.nor, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(N.uv, 2)); geo.setAttribute('uv1', new THREE.Float32BufferAttribute(N.uv1, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(N.ton, 3));
      const idx = new Uint16Array(N.idx); geo.setIndex(new THREE.BufferAttribute(idx.slice(), 1)); geo.computeBoundingSphere();
      const schild = s === 'schild', O = OBERFLAECHEN[s] || {};
      const mat = lichtMaterial(new THREE.MeshStandardMaterial(schild
        ? { map: T[karte.schilderBild || 'schilder'], lightMap: T['licht_' + n], vertexColors: true, roughness: 0.75, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }
        : { map: T[s], normalMap: T[s + '_n'], lightMap: T['licht_' + n], vertexColors: true, roughness: 1, metalness: O.metall || 0 }), 'karte', { gepackt: !schild });
      const m = new THREE.Mesh(geo, mat); m.name = s; m.receiveShadow = true; m.castShadow = !schild; if (schild) m.renderOrder = 1; m.matrixAutoUpdate = false; g.add(m);
      F.netze.push({ geo, idx, bereiche: N.bereiche });
      if (!schild) { const v = new THREE.Mesh(geo, tiefe); v.renderOrder = -5; v.name = 'tiefe'; v.matrixAutoUpdate = false; g.add(v); } // Tiefe zuerst: teure Pixel nur einmal rechnen
    }
    const R = requisiten(karte, collider), geo = new THREE.BufferGeometry(), nv = R.pos.length / 3;
    if (nv * 4 !== F.punkte.length) console.warn('Licht der Requisiten passt nicht zur Karte: werkzeug/licht neu rechnen');
    geo.setAttribute('position', new THREE.Float32BufferAttribute(R.pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(R.nor.map((x) => Math.round(x * 127))), 3, true));
    geo.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(R.farbe.map((x) => Math.round(Math.min(1, x) * 255))), 3, true)); geo.setAttribute('aStoff', new THREE.BufferAttribute(new Uint8Array(R.stoff.map((x, i) => (i % 3 === 2 ? x * 15 : x * 255))), 3, true));
    geo.setAttribute('aLicht', new THREE.BufferAttribute(F.punkte, 4, true)); geo.setIndex(R.idx); geo.computeBoundingSphere();
    const rm = new THREE.Mesh(geo, lichtMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), 'punkt')); rm.name = 'requisiten'; rm.castShadow = rm.receiveShadow = true; rm.matrixAutoUpdate = false; g.add(rm);
    // Außenwände und Decke als volle Körper nur für den Schatten: ohne sie blitzt Sonne an den Fußleisten durch. Sichtbar liegen sie knapp hinter den Wänden und füllen Haarrisse
    const huelle = collider.filter((c) => c.typ === 'box' && (c.m === 'wand' || c.m === 'decke')).map((c) => boxGeo(c.min, c.max));
    const hm = new THREE.Mesh(mergeGeometries(huelle), new THREE.MeshBasicMaterial({ color: 0x4a4843, shadowSide: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 6, polygonOffsetUnits: 6 })); hm.name = 'schattenhuelle'; hm.castShadow = true; hm.frustumCulled = false;
    g.add(hm);
    const so = SONNE[n]; F.schoen = [];
    if (so.staerke > 0) for (const o of [strahlenBauen(collider, karte.licht.richtung, so.farbe), staubBauen(collider, karte.licht.richtung, so.farbe)]) if (o) { o.material.uniforms.uZeit = this.zeit; F.schoen.push(o); g.add(o); }
    this.schoenStufe(this.stufe || 'mittel');
    if (karte.marken) for (const m of karte.marken) this.markeBauen(m, g);
  }

  bauen(karte) {
    const n = karte.licht.licht, F = this.fertig[n];
    if (!F.gruppe) this.bildBauen(karte);
    else for (const N of F.netze) if (N.geaendert) { N.geo.index.array.set(N.idx); N.geo.index.needsUpdate = true; N.geaendert = false; }
    this.gruppe.clear(); this.gruppe.add(F.gruppe); this.karte = karte; this.proben = F.proben; this.schoen = F.schoen;
    this.collider = colliderAus(karte); this.wegpunkte = [];
    for (const w of karte.wegpunkte) {
      const y = this.boden(w[0], w[1], 0.05, w[3] ?? karte.decke - 1);
      this.wegpunkte.push({ i: this.wegpunkte.length, x: w[0], z: w[1], y, deckung: !!w[2], n: [] });
    }
    this.netzVerbinden();
  }

  markeBauen(m, gruppe) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128;
    const x = c.getContext('2d'); x.fillStyle = 'rgba(0,0,0,0)'; x.fillRect(0, 0, 256, 128);
    x.fillStyle = '#ff8a3d'; x.font = 'bold 90px Bahnschrift, Segoe UI, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(m + ' m', 128, 66);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const schild = new THREE.Mesh(new THREE.PlaneGeometry(2, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
    schild.rotation.x = -Math.PI / 2; schild.position.set(-4.4, 0.012, 2 - m - 0.6 + 0.6); gruppe.add(schild);
    const streifen = new THREE.Mesh(new THREE.PlaneGeometry(12, 0.08), new THREE.MeshBasicMaterial({ color: 0xff8a3d }));
    streifen.rotation.x = -Math.PI / 2; streifen.position.set(0, 0.011, 2 - m); gruppe.add(streifen);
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

  colliderEntfernen(c) {
    c.aktiv = false; if (c.mesh) c.mesh.removeFromParent();
    else for (const N of this.fertig[this.karte.licht.licht].netze) { // feste Blöcke: ihre Dreiecke auf null setzen
      const b = N.bereiche.get(c.id); if (!b) continue; for (const [a, l] of b) N.geo.index.array.fill(0, a, a + l); N.geo.index.needsUpdate = true; N.geaendert = true;
    }
    this.aufAenderung && this.aufAenderung();
  }

  colliderHinzu(c) { c.id = this.collider.length + 100000; c.aktiv = true; this.collider.push(c); return c; }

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

function boxGeo(mn, mx) { const [w, h, d] = [0, 1, 2].map((i) => mx[i] - mn[i]); return new THREE.BoxGeometry(w, h, d).translate((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2); }
