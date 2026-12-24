# Erzeugt die Bilder für Rauch, Feuer, Funken und Einschussspuren selbst (nur Rechnen).
# python werkzeug/teilchen.py assets
# teilchen.webp: 4x4 Felder; 0-3 Rauch, 4-7 Mündungsfeuer vorn, 8-9 Flamme seitlich, 10 Schein, 11 Funke, 12-13 Feuerball, 14 Krümel, 15 Staubkranz
# spuren.webp:   grau = unverändert, dunkler/heller = Untergrund abdunkeln/aufhellen; Reihe 0-1 Einschüsse (Beton, Metall, Holz, Ziegel), unten Brandfleck und Schutt
import sys, os
import numpy as np
from PIL import Image
AUS = sys.argv[1]; K = 256; R = np.random.RandomState(5)
def rausch(n, lo, hi, k=1.0, drei=False):
    if drei: f = np.sqrt(sum(a ** 2 for a in np.meshgrid(*[np.fft.fftfreq(n) * n] * 3, indexing='ij')))
    else: f = np.hypot(*np.meshgrid(*[np.fft.fftfreq(n) * n] * 2, indexing='ij'))
    f = f + 1e-6; a = np.fft.ifftn(np.where((f >= lo) & (f <= hi), f ** -k, 0) * np.exp(2j * np.pi * R.rand(*f.shape))).real; return (a - a.mean()) / a.std()
def glatt(a, lo, hi): t = np.clip((a - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)
def gross(a, n=K): return np.asarray(Image.fromarray(a.astype(np.float32)).resize((n, n), Image.BICUBIC))
y, x = np.mgrid[0:K, 0:K] / (K - 1) * 2 - 1; r = np.hypot(x, y); w = np.arctan2(y, x)
def rauch(hart):
    """Wolke aus 3D-Dichte, von oben beleuchtet"""
    n = 96; g = np.linspace(-1, 1, n); Y, X, Z = np.meshgrid(g, g, g, indexing='ij'); q = np.sqrt(X * X + Y * Y + Z * Z)
    d = np.clip((0.62 - q) * 2.6 + rausch(n, 1, 24, 2.1, True) * 0.42, 0, 1) * glatt(-q, -0.97, -0.72)
    schatten = np.exp(-(np.cumsum(d, 0) - d) * 0.10 * hart); licht = 0.35 + 0.65 * schatten; vor = np.exp(-(np.cumsum(d, 2) - d) * 0.09)
    a = 1 - np.exp(-d.sum(2) * 0.09); s = (licht * d * vor).sum(2) / ((d * vor).sum(2) + 1e-4)
    return np.dstack([gross(s)] * 3), gross(a)
def feuerfarbe(t):
    """0..1 -> tiefrot, orange, gelb, weiß"""
    t = np.clip(t, 0, 1)[..., None]; return np.clip(np.concatenate([t * 2.2, t ** 1.7 * 1.35, t ** 3.6 * 0.95], -1), 0, 1)
def vorn(zacken):
    ph = R.rand(3) * 6.3; form = 0.34 + 0.40 * np.abs(np.cos(w * zacken / 2 + ph[0])) ** 5 + 0.07 * np.sin(w * (zacken + 3) + ph[1]); n = rausch(K, 3, 60, 1.5) * 0.10
    t = np.clip(1.25 - r / np.maximum(form, 0.12) + n, 0, 1); t = np.maximum(t ** 0.8, np.exp(-(r / 0.16) ** 2) * 1.1); return feuerfarbe(t), np.clip(t * 1.6, 0, 1)
def seite():
    u = (x + 1) / 2; n = rausch(K, 2, 50, 1.5); breite = 0.34 * np.sin(np.clip(u, 0, 1) ** 0.45 * np.pi) ** 0.9 * (1 - u * 0.55) + 0.02
    t = np.clip(1.1 - np.abs(y + n * 0.05 * u) / breite, 0, 1) * (1 - u) ** 0.8 * (1 + n * 0.18); return feuerfarbe(np.clip(t * 1.35, 0, 1)), np.clip(t * 1.8, 0, 1)
def ball():
    n = rausch(K, 2, 80, 1.6); ader = np.exp(-np.abs(rausch(K, 2, 26, 1.5)) * 2.2); t = np.clip((0.86 - r) * 1.5 + n * 0.16, 0, 1); return feuerfarbe(t * (0.45 + 0.6 * ader)), glatt(t, 0.02, 0.35)
def kruemel():
    a = np.zeros((K, K)); 
    for _ in range(34): c = R.rand(2) * 1.5 - 0.75; s = 0.02 + R.rand() ** 2 * 0.07; a = np.maximum(a, glatt(-np.hypot((x - c[0]) * (1 + R.rand()), y - c[1]) - 0.4 * s * np.sin(w * 5), -s, -s * 0.6))
    return np.dstack([0.55 + 0.45 * (y < 0)] * 3), a
def kranz():
    s = rausch(K, 1, 40, 1.2); st = np.interp(w, np.linspace(-np.pi, np.pi, 90), np.convolve(np.r_[R.rand(90), R.rand(90)[:0]], [0.2, 0.6, 0.2], 'same')); a = glatt(st + s * 0.1 - r * 0.8, -0.1, 0.55) * glatt(-r, -0.98, -0.5); return np.dstack([0.75 + 0.1 * s] * 3), a * 0.9
felder = [rauch(1.0), rauch(1.2), rauch(0.9), rauch(1.1), vorn(5), vorn(6), vorn(7), vorn(4), seite(), seite()]
g = np.clip(1 - r, 0, 1); felder.append((np.dstack([np.ones((K, K))] * 3), g ** 2.4)); sp = np.exp(-(y / 0.16) ** 2) * np.clip(1 - np.abs(x), 0, 1) ** 0.7; felder.append((np.dstack([np.ones((K, K))] * 3), sp)); felder += [ball(), ball(), kruemel(), kranz()]
bild = np.zeros((4 * K, 4 * K, 4)); rand = glatt(-np.maximum(np.abs(x), np.abs(y)), -0.985, -0.93)
for i, (c, a) in enumerate(felder): bild[i // 4 * K:(i // 4 + 1) * K, i % 4 * K:(i % 4 + 1) * K] = np.dstack([c, np.clip(a, 0, 1) * rand])
Image.fromarray((bild.clip(0, 1) * 255).round().astype(np.uint8), 'RGBA').save(f'{AUS}/teilchen.webp', quality=88, method=6, exact=True)

# ---------- Spuren ----------
def hell(h, st): gy = np.gradient(h, axis=0); gx = np.gradient(h, axis=1); return (gy * 0.85 - gx * 0.35) * st   # Licht von oben links
def einschuss(art):
    n = rausch(K, 2, 40, 1.2); fein = rausch(K, 20, 120, 0.4); ph = R.rand() * 6.3
    if art == 'metall':
        rr = r * (1 + 0.05 * np.sin(w * 3 + ph)); h = -np.exp(-(rr / 0.2) ** 2) * 1.0 + np.exp(-((rr - 0.27) / 0.07) ** 2) * 0.35; v = 0.5 + hell(h, 9)
        v += glatt(-np.abs(rr - 0.30 + fein * 0.02), -0.07, 0) * 0.20; v = np.where(rr < 0.13 + 0.02 * n, 0.03, v); v -= np.exp(-(rr / 0.5) ** 2) * 0.10
    elif art == 'holz':
        q = np.hypot(x, y * 0.42 + 0.02 * np.sin(x * 40)); fas = np.convolve(R.rand(K), np.ones(3) / 3, 'same')[None, :]; split = glatt(0.22 + 0.26 * (fas - 0.5) * 2 - q, 0, 0.06) * (np.abs(x) < 0.33); v = 0.5 + split * (0.12 + 0.25 * (fas - 0.4)) ; v = np.where(r * (1 + 0.1 * n) < 0.13, 0.05, v); v -= np.exp(-(r / 0.24) ** 2) * 0.18
    else:
        k = 0.46 if art == 'beton' else 0.52; rand_ = k * (1 + 0.16 * np.sin(w * 3 + ph) + 0.10 * np.sin(w * 7 + ph * 2) + 0.07 * n); t = glatt(rand_ - r, 0, 0.10); h = -t * (0.7 + 0.12 * n) - np.exp(-(r / 0.16) ** 2) * 0.8
        v = 0.5 + hell(h, 5.5) + t * (0.10 + 0.04 * fein); v = v - np.exp(-(r / 0.15) ** 2) * 0.42 - glatt(-r, -0.95, -0.3) * 0.03
        for _ in range(5):
            a = R.rand() * 6.28; l = 0.55 + R.rand() * 0.35; d = np.abs(np.sin(w - a + 0.12 * np.sin(r * 14 + ph))) * r; v = np.where((np.cos(w - a) > 0) & (r < l) & (r > 0.2), v - 0.22 * glatt(-d, -0.014, -0.002) * (1 - r / l), v)
    return 0.5 + (v - 0.5) * glatt(-r, -0.97, -0.75)
S = np.full((1024, 1024), 0.5)
for z in range(2):
    for i, a in enumerate(('beton', 'metall', 'holz', 'ziegel')): S[z * K:(z + 1) * K, i * K:(i + 1) * K] = einschuss(a)
G = 512; y, x = np.mgrid[0:G, 0:G] / (G - 1) * 2 - 1; r = np.hypot(x, y); w = np.arctan2(y, x); n = rausch(G, 2, 90, 1.4); st = np.interp(w, np.linspace(-np.pi, np.pi, 160), np.convolve(np.r_[R.rand(160)], np.ones(3) / 3, 'same'))
st = st * glatt(r, 0.1, 0.5) + 0.5 * (1 - glatt(r, 0.1, 0.5)); b = glatt(0.62 + 0.20 * (st - 0.5) * 2 - r + n * 0.09, 0, 0.75); S[512:, :512] = 0.5 - 0.36 * b * glatt(-r, -0.98, -0.8)
v = np.zeros((G, G))
for _ in range(420):
    c = R.randn(2) * 0.30; s = 0.008 + R.rand() ** 3 * 0.045; ex = 1 + R.rand(); a = R.rand() * 3; X = (x - c[0]) * np.cos(a) + (y - c[1]) * np.sin(a); Y = -(x - c[0]) * np.sin(a) + (y - c[1]) * np.cos(a); q = np.maximum(np.abs(X) * ex, np.abs(Y)) + 0.35 * np.minimum(np.abs(X) * ex, np.abs(Y))
    v = np.where(q < s, 0.16 + 0.16 * ((y - c[1]) < 0) + R.rand() * 0.06, np.where((q < s * 1.5) & ((y - c[1]) > 0), -0.24, v))
S[512:, 512:] = 0.5 + (v + glatt(-r, -0.95, -0.1) * 0.13 * (1 + n * 0.3)) * glatt(-r, -0.98, -0.75)
Image.fromarray((S.clip(0, 1) * 255).round().astype(np.uint8), 'L').convert('RGB').save(f'{AUS}/spuren.webp', quality=90, method=6)
for f in ('teilchen', 'spuren'): print(f, os.path.getsize(f'{AUS}/{f}.webp') // 1024, 'KB')
