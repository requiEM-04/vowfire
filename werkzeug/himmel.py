# Abendhimmel mit Wolken und Stadtsilhouette als Rundbild. u = atan2(x, z), Höhe -12 bis +48 Grad.
# python werkzeug/himmel.py assets [morgen]   (morgen = kühler Dunst für das Kesselhaus)
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
B, H = 4096, 768; R = np.random.RandomState(3)
el = np.radians(48 - (np.arange(H) + 0.5) / H * 60)[:, None]; az = ((np.arange(B) + 0.5) / B - 0.5)[None, :] * 2 * np.pi
MORGEN = 'morgen' in sys.argv
sd = np.array([0.45, 0.62, 0.64] if MORGEN else [-0.62, 0.6, 0.5]); sd /= np.linalg.norm(sd)
D = np.stack([np.sin(az) * np.cos(el), np.sin(el) + 0 * az, np.cos(az) * np.cos(el)], -1).astype(np.float32)
s = np.clip((D * sd).sum(-1), 0, 1); s_az = np.clip(np.cos(az - np.arctan2(sd[0], sd[2])), -1, 1) * 0.5 + 0.5
h = np.clip(np.sin(el), 0, 1)
def m(a, b, t): return a * (1 - t[..., None]) + b * t[..., None]
oben = np.array([0.13, 0.27, 0.56]); mitte = np.array([0.42, 0.53, 0.70]); hor_w = np.array([1.35, 0.74, 0.36]); hor_k = np.array([0.72, 0.56, 0.55])
if MORGEN: oben, mitte, hor_w, hor_k = np.array([0.20, 0.36, 0.60]), np.array([0.50, 0.62, 0.74]), np.array([1.30, 1.10, 0.86]), np.array([0.66, 0.73, 0.80])
hor = m(hor_k, hor_w, (s_az ** 1.6) * np.ones_like(s))
t1 = np.clip(h / 0.62, 0, 1) ** 0.75 * np.ones_like(s); t0 = np.exp(-h * 7.5) * np.ones_like(s)
c = m(m(mitte + 0 * D, oben, t1), hor, t0) + np.array([1.5, 0.72, 0.25]) * (s ** 14)[..., None] * 0.5 + np.array([1.6, 1.0, 0.5]) * (s ** 90)[..., None] * 1.3 + (s ** 2600)[..., None] * np.array([9, 7, 4.5])
# Wolken auf einer Ebene über der Stadt (Perspektive inklusive)
G = [R.rand(128, 128).astype(np.float32) for _ in range(7)]
def r2(x, y, g):
    X, Y = np.floor(x), np.floor(y); f, k = x - X, y - Y; f = f * f * (3 - 2 * f); k = k * k * (3 - 2 * k); X = X.astype(int) % 128; Y = Y.astype(int) % 128; X1, Y1 = (X + 1) % 128, (Y + 1) % 128
    return (g[Y, X] * (1 - f) + g[Y, X1] * f) * (1 - k) + (g[Y1, X] * (1 - f) + g[Y1, X1] * f) * k
def fbm(x, y): return sum(r2(x * 2.05 ** i + i * 17, y * 2.05 ** i + i * 9, G[i]) * 0.5 ** i for i in range(7)) / 1.98
k = 1 / np.maximum(D[..., 1] + 0.085, 0.03); px, pz = D[..., 0] * k * 1.25, D[..., 2] * k * 1.25
w = fbm(px * 0.8 + 3, pz * 1.7 + 5); w2 = fbm(px * 0.8 + 3 - sd[0] * 0.16, pz * 1.7 + 5 + sd[2] * 0.3)
d = np.clip((w - 0.5) / 0.17, 0, 1); d = d * d * (3 - 2 * d); licht = np.clip((w - w2) * 4.2 + 0.5, 0, 1); aus = np.clip((D[..., 1] - 0.015) / 0.09, 0, 1)
wf = m(np.array([0.50, 0.57, 0.66] if MORGEN else [0.40, 0.36, 0.45]) + 0 * D, np.array([1.5, 1.36, 1.18] if MORGEN else [1.75, 1.1, 0.72]), licht * (0.35 + 0.65 * s_az)) + np.array([1.2, 0.6, 0.25]) * (s ** 8)[..., None] * 0.5
c = m(c, wf, d * aus * 0.86)
schleier = np.clip((fbm(px * 0.25 + 40, pz * 2.4) - 0.52) / 0.2, 0, 1) * aus * 0.35; c = m(c, np.array([1.05, 1.02, 0.98] if MORGEN else [1.25, 0.86, 0.72]) + 0 * D, schleier)
# Stadt: 5 Ebenen Häuser, hinten dunstig
def zeile(e): return int((48 - e) / 60 * H)
for eb, (e0, e1, br, dunst) in enumerate([(3.0, 7.5, (18, 70), .80), (2.0, 7.0, (24, 90), .64), (0.0, 5.5, (34, 120), .47), (-3, 3.2, (60, 170), .30), (-8, -1.5, (90, 260), .14)]):
    im = Image.new('L', (B * 2, H * 2)); dr = ImageDraw.Draw(im); fe = Image.new('L', (B * 2, H * 2)); fd = ImageDraw.Draw(fe); x = 0
    while x < B:
        b = R.randint(*br); e = e0 + (e1 - e0) * R.rand() ** 1.7; y = zeile(e); dr.rectangle([x * 2, y * 2, (x + b) * 2, H * 2], fill=255)
        q = R.rand()
        if q < 0.3: dr.rectangle([(x + b * .3) * 2, (y - 5) * 2, (x + b * .6) * 2, y * 2], fill=255)
        elif q < 0.45: dr.line([(x + b * .5) * 2, (y - 18) * 2, (x + b * .5) * 2, y * 2], fill=255, width=2)
        elif q < 0.52 and eb in (1, 2, 3): # Kran
            X = (x + b * .5) * 2; T = (y - 46 + eb * 5) * 2; l = (46 + R.randint(20)) * 2; r = R.choice([-1, 1]); dr.line([X, T - 12, X, y * 2], fill=255, width=4); dr.line([X - r * l * .3, T, X + r * l, T], fill=255, width=4); dr.line([X, T - 12, X + r * l * .8, T], fill=255, width=2); dr.line([X, T - 12, X - r * l * .28, T], fill=255, width=2); dr.line([X + r * l * .6, T, X + r * l * .6, T + 40], fill=255, width=1); dr.rectangle([X - r * l * .3 - 4, T, X - r * l * .3 + 4, T + 8], fill=255)
        sx, sy = (5, 6) if eb < 2 else (8, 9) if eb < 4 else (14, 15)
        for fy in range(y + 5, min(H, y + 230), sy):
            for fxx in range(x + 4, x + b - 4, sx):
                z = R.rand()
                if z < 0.07: fd.rectangle([fxx * 2, fy * 2, fxx * 2 + sx - 1, fy * 2 + sy - 2], fill=255)
                elif z < 0.75: fd.rectangle([fxx * 2, fy * 2, fxx * 2 + sx - 1, fy * 2 + sy - 2], fill=70)
        x += b + (R.randint(0, 14) if R.rand() < 0.35 else 0)
    a = np.asarray(im.resize((B, H), Image.BOX), np.float32) / 255; f = np.asarray(fe.resize((B, H), Image.BOX), np.float32) / 255
    yy = np.arange(H)[:, None] * np.ones((1, B)); tief = np.clip((yy - zeile(4)) / (H - zeile(4)), 0, 1)
    ton = m(np.array([0.085, 0.10, 0.15]) + 0 * D, hor * (0.92 if MORGEN else 0.8), np.clip(dunst + (0.14 if MORGEN else 0) + 0 * s, 0, 1) * (1 - 0.35 * tief)); ton = ton + np.array([0.5, 0.25, 0.1]) * (s_az ** 3 * dunst * 0.3 * np.ones_like(s))[..., None]
    ton = ton * (1 - 0.18 * np.clip(f * 3.6, 0, 1) * (f < 0.6))[..., None] + np.array([1.7, 1.0, 0.45]) * (np.clip((f - 0.35) / 0.65, 0, 1) * (1 - dunst * 0.65) * (0.35 if MORGEN else 1))[..., None]
    c = m(c, ton, a)
# Speichern: Wurzel-Kurve, Skala 4
v = np.clip(c / 4, 0, 1); v = np.where(v <= 0.0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - 0.055); v = v * 255 + R.rand(H, B, 1) - 0.5
Image.fromarray(v.clip(0, 255).round().astype(np.uint8)).save(sys.argv[1] + ('/himmel_morgen.webp' if MORGEN else '/himmel.webp'), quality=90, method=6)
