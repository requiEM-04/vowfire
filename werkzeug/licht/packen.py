# Ergebnis der Licht-Berechnung -> assets/licht_<karte>.webp (RGB = Licht, A = Schmutz) + .bin (Requisiten + Proben)
# python packen.py szene.bin ergebnis.bin info.json assets/licht_rohbau
import sys, json, struct
import numpy as np
from PIL import Image
sz, erg, info, ziel = sys.argv[1:5]
I = json.load(open(info)); nT, nV, nP = I['nTex'], I['nPunkt'], I['nProben']
roh = open(sz, 'rb').read(); tri, lam, pkt, pr = struct.unpack('4i', roh[:16])
P = np.frombuffer(roh, np.float32, offset=16 + 28 + tri * 48 + lam * 60, count=pkt * 6).reshape(-1, 6)
d = np.fromfile(erg, np.float32); E = d[:pkt * 4].reshape(-1, 4); S = d[pkt * 4:].reshape(-1, 13)
SKALA = 8.0
B, H = I['breite'], I['hoehe']
bild = np.zeros((H, B, 4), np.float32); pos = np.zeros((H, B, 6), np.float32)
tex = np.array(I['tex']).reshape(-1, 2)
ok = (tex[:, 0] >= 0) & (tex[:, 1] >= 0) & (tex[:, 0] < B) & (tex[:, 1] < H)
bild[tex[ok, 1], tex[ok, 0]] = E[:nT][ok]; pos[tex[ok, 1], tex[ok, 0]] = P[:nT][ok]
# je Fläche: ungültige Texel (unter anderen Blöcken) aus Nachbarn füllen, dann kantenschonend glätten
def schieb(a, dy, dx):
    a = np.roll(a, (dy, dx), (0, 1)); 
    if dy > 0: a[:dy] = a[dy:dy + 1]
    if dy < 0: a[dy:] = a[dy - 1:dy]
    if dx > 0: a[:, :dx] = a[:, dx:dx + 1]
    if dx < 0: a[:, dx:] = a[:, dx - 1:dx]
    return a
for x, y, w, h in I['karten']:
    sl = np.s_[y - 1:y + h + 1, x - 1:x + w + 1]; k = bild[sl].copy(); c = k[..., :3]; gut = (k[..., 3] < 0.5).astype(np.float32)
    if gut.sum() == 0: bild[sl][..., :3] = 0.05; continue
    for _ in range(60):
        if gut.min() > 0: break
        s = np.zeros_like(c); g = np.zeros_like(gut)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)): s += schieb(c * gut[..., None], dy, dx); g += schieb(gut, dy, dx)
        neu = (gut == 0) & (g > 0); c[neu] = s[neu] / g[neu][:, None]; gut[neu] = 1
    for schritt in (1, 2, 1):
        if min(c.shape[:2]) <= 2 * schritt: continue
        l = np.log(c.sum(-1) + 0.03); s = c.copy(); g = np.ones_like(l)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dy == dx == 0: continue
                q = schieb(c, dy * schritt, dx * schritt); ql = np.log(q.sum(-1) + 0.03); f = np.exp(-((ql - l) / 0.35) ** 2) * (0.8 if dy == 0 or dx == 0 else 0.55); s += q * f[..., None]; g += f
        c = s / g[..., None]
    bild[sl][..., :3] = c
# Schmutz: Rauschen im Raum, dunkler am Wandfuß
rs = np.random.RandomState(5); G = rs.rand(48, 48, 48).astype(np.float32)
def rausch(p):
    q = np.floor(p).astype(int); f = p - q; f = f * f * (3 - 2 * f); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): r = r + G[(q[..., 0] + a) % 48, (q[..., 1] + b) % 48, (q[..., 2] + c) % 48] * (f[..., 0] if a else 1 - f[..., 0]) * (f[..., 1] if b else 1 - f[..., 1]) * (f[..., 2] if c else 1 - f[..., 2])
    return r
X, N = pos[..., :3], pos[..., 3:]
n1 = rausch(X * 0.35 + 7) * 0.5 + rausch(X * 0.9 + 3) * 0.3 + rausch(X * 2.6) * 0.2
wand = np.abs(N[..., 1]) < 0.5
str_ = rausch(X * np.array([1.9, 0.16, 1.9], np.float32) + 11)
m = 1 - np.clip((n1 - 0.44) * 1.1, 0, 0.32)
m = np.where(wand, m * (1 - np.clip(str_ - 0.55, 0, 1) * 0.55), m)
fuss = np.minimum(np.abs(X[..., 1] - 0), np.minimum(np.abs(X[..., 1] - 3), np.abs(X[..., 1] + 1)))
m = np.where(wand & (X[..., 1] < 3.6), m * (1 - 0.3 * np.exp(-fuss * 5) * (0.5 + n1)), m)
a = np.clip(m, 0.35, 1)
v = np.clip(bild[..., :3] / SKALA, 0, 1); s = np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)
s = s * 255 + rs.rand(H, B, 1) - 0.5
aus = np.concatenate([s, a[..., None] * 255], -1).clip(0, 255).round().astype(np.uint8)
Image.fromarray(aus[::-1], 'RGBA').save(ziel + '.webp', quality=93, alpha_quality=80, method=6)
V = E[nT:nT + nV, :3] / SKALA; mx = np.maximum(V.max(1), 1e-5); M = np.clip(np.ceil(np.sqrt(np.clip(mx, 0, 1)) * 255), 1, 255) / 255
rgb = np.clip(np.round(V / (M[:, None] ** 2) * 255), 0, 255); vb = np.concatenate([rgb, M[:, None] * 255], 1).round().astype(np.uint8)
# Proben in Wänden aus Nachbarn füllen
PR = {'rohbau': (26, 5, 17), 'kessel': (24, 5, 19), 'stand': (5, 3, 21)}[ziel.rsplit('_', 1)[1]]
g = S[:, :12].reshape(PR[2], PR[1], PR[0], 12).copy(); gut = (S[:, 12].reshape(PR[2], PR[1], PR[0]) < 0.5).astype(np.float32); roh_ungueltig = int((gut == 0).sum())
for _ in range(40):
    if gut.min() > 0: break
    s = np.zeros_like(g); w = np.zeros_like(gut)
    for ax in range(3):
        for r in (1, -1):
            q = np.roll(g * gut[..., None], r, ax); qg = np.roll(gut, r, ax); sl = [slice(None)] * 3; sl[ax] = 0 if r == 1 else -1; q[tuple(sl)] = 0; qg[tuple(sl)] = 0; s += q; w += qg
    neu = (gut == 0) & (w > 0); g[neu] = s[neu] / w[neu][:, None]; gut[neu] = 1
open(ziel + '.bin', 'wb').write(struct.pack('<II', nV, nP) + vb.tobytes() + g.astype('<f2').tobytes())
print(ziel, 'Licht Mittel', bild[..., :3].mean((0, 1)).round(3), 'p50/p99', np.percentile(bild[..., 1], [50, 99]).round(2), 'ungültige Proben', roh_ungueltig)
