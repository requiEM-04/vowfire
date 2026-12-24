# Erzeugt alle Oberflächen-Texturen selbst (nur Rechnen, keine fremden Bilder).
# python werkzeug/texturen.py assets
# <name>.webp = Farbe, <name>_n.webp = R,G Normale, B Rauheit
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
AUS = sys.argv[1]; N = 1024
R = np.random.RandomState(11)
fx = np.fft.fftfreq(N)[:, None] * N; fy = np.fft.fftfreq(N)[None, :] * N
def rausch(lo, hi, k=1.0, zx=1.0, zy=1.0):
    """kachelbares Rauschen mit Frequenzen lo..hi (Wellen pro Kachel), zx/zy strecken; Mittel 0, Streuung 1"""
    f = np.sqrt((fx * zy) ** 2 + (fy * zx) ** 2) + 1e-6
    s = np.where((f >= lo) & (f <= hi), f ** -k, 0) * np.exp(2j * np.pi * R.rand(N, N))
    a = np.fft.ifft2(s).real; return (a - a.mean()) / (a.std() + 1e-9)
def weich(a, s):
    g = np.exp(-2 * (np.pi * s / N) ** 2 * (fx ** 2 + fy ** 2)); return np.fft.ifft2(np.fft.fft2(a) * g).real
def glatt(a, lo, hi): t = np.clip((a - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t)
Y, X = np.mgrid[0:N, 0:N] / N   # Y nach unten
def abstand(cx, cy):
    dx = np.abs(X - cx); dy = np.abs(Y - cy); return np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy))
def speichern(name, farbe, h, rauh, tiefe, q=88):
    """farbe linear 0..1, h Höhe in Metern-ähnlich, tiefe = Stärke"""
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * tiefe; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * tiefe
    l = np.sqrt(gx ** 2 + gy ** 2 + 1); n = np.stack([-gx / l, gy / l], -1) * 0.5 + 0.5
    f = np.clip(farbe, 0, 1); f = np.where(f <= 0.0031308, f * 12.92, 1.055 * f ** (1 / 2.4) - 0.055)
    Image.fromarray((f * 255 + R.rand(N, N, 1) - 0.5).clip(0, 255).round().astype(np.uint8)).save(f'{AUS}/{name}.webp', quality=q, method=6)
    nr = np.concatenate([n, np.clip(rauh, 0.04, 1)[..., None]], -1)
    Image.fromarray((nr * 255).clip(0, 255).round().astype(np.uint8)).save(f'{AUS}/{name}_n.webp', quality=q, method=6)
    print(name, os.path.getsize(f'{AUS}/{name}.webp') // 1024, os.path.getsize(f'{AUS}/{name}_n.webp') // 1024, 'KB')
def linien(pfade, breite):
    """Linienmaske (kachelbar), pfade = Liste von Punktlisten 0..1"""
    im = Image.new('L', (N, N)); d = ImageDraw.Draw(im)
    for p, b in pfade:
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1): d.line([((x + ox) * N, (y + oy) * N) for x, y in p], fill=255, width=max(1, int(round(b * breite))))
    return np.asarray(im, np.float32) / 255
def riss(x, y, w, n, l=0.02, k=0.5):
    p = [(x, y)]
    for _ in range(n): w += (R.rand() - 0.5) * k; x += np.cos(w) * l * (0.5 + R.rand()); y += np.sin(w) * l * (0.5 + R.rand()); p.append((x, y))
    return p

# ---------- Sichtbeton: 3,2 m Kachel, zwei Schaltafeln 1,6 x 3,2 ----------
def beton():
    wolk = rausch(1, 9, 1.3); mittel = rausch(8, 60, 1.0); fein = rausch(80, 500, 0.2); lauf = rausch(6, 160, 0.9, zx=1, zy=14)
    tafel = np.where(X < 0.5, 0.012, -0.012)
    f = 0.345 + wolk * 0.026 + mittel * 0.012 + fein * 0.012 + np.clip(lauf, -2, 2) * 0.012 + tafel
    h = wolk * 0.25 + mittel * 0.25 + fein * 0.13
    # Fugen
    dx = np.minimum(np.minimum(X, 1 - X), np.abs(X - 0.5)); dy = np.minimum(Y, 1 - Y)
    fuge = np.maximum(1 - glatt(dx, 0.0008, 0.0028), 1 - glatt(dy, 0.0008, 0.0028)); saum = np.maximum(np.exp(-dx / 0.012), np.exp(-dy / 0.012))
    f = f * (1 - 0.5 * fuge) * (1 - 0.13 * saum * (0.6 + 0.4 * np.clip(mittel, -1, 1))); h -= fuge * 5; 
    # waagerechte Brettstöße, kaum sichtbar
    for yb in (0.333, 0.667): h -= (1 - glatt(np.abs(Y - yb + mittel * 0.0002), 0.0005, 0.0014)) * 0.9; f *= 1 - 0.07 * np.exp(-np.abs(Y - yb) / 0.003)
    # Ankerlöcher
    for cx in (0.125, 0.375, 0.625, 0.875):
        for cy in (0.167, 0.5, 0.833):
            r = abstand(cx, cy); loch = 1 - glatt(r, 0.0062, 0.0085); rand = np.exp(-((r - 0.0105) / 0.0022) ** 2)
            f = f * (1 - 0.62 * loch) * (1 - 0.1 * rand); h -= loch * 9; h += rand * 0.7
            sp = np.exp(-(np.minimum(np.abs(X - cx), 1 - np.abs(X - cx)) / 0.006) ** 2) * np.where(Y > cy, np.exp(-(Y - cy) / 0.07), 0); f *= 1 - 0.2 * sp
    # Luftblasen
    pore = np.zeros((N, N))
    im = Image.new('L', (N, N)); d = ImageDraw.Draw(im)
    for _ in range(1500):
        x, y = R.rand(2) * N; r = 0.6 + R.rand() ** 4 * 3.2; d.ellipse([x - r, y - r, x + r, y + r], fill=int(150 + 105 * R.rand()))
    pore = np.asarray(im, np.float32) / 255; pw = weich(pore, 0.6); f *= 1 - 0.4 * pw; h -= pw * 3.5
    c = np.stack([f * 1.035, f, f * 0.945], -1); warm = glatt(rausch(1, 5, 1.2), 0.2, 2)[..., None]; c = c * (1 - warm * np.array([0.0, 0.04, 0.11]))
    speichern('beton', c, h, 0.80 + mittel * 0.03 - wolk * 0.035 + fuge * 0.1, 0.16)

# ---------- Estrich: 4 m Kachel ----------
def estrich():
    wolk = rausch(1, 7, 1.3); mittel = rausch(8, 70, 1.0); fein = rausch(90, 500, 0.15); kelle = rausch(4, 90, 1.0, zx=5, zy=1) * glatt(rausch(1, 6), -0.5, 1)
    korn = (rausch(150, 500, 0) > 2.1).astype(np.float32)
    f = 0.30 + wolk * 0.024 + mittel * 0.013 + fein * 0.011 + kelle * 0.009
    h = wolk * 0.2 + mittel * 0.2 + fein * 0.11 + kelle * 0.22 - korn * 0.5; f *= 1 - korn * 0.16
    d = np.minimum(np.minimum(X, 1 - X), np.minimum(Y, 1 - Y)); fuge = 1 - glatt(d, 0.0009, 0.0024); f = f * (1 - 0.62 * fuge) * (1 - 0.1 * np.exp(-d / 0.01)); h -= fuge * 5
    r = linien([(riss(0.2, 0.0, 1.3, 46, 0.018, 0.7), 1), (riss(0.62, 0.45, 0.4, 20, 0.018, 0.9), 1), (riss(0.44, 0.52, 3.6, 13), 1)], 1.6); rw = weich(r, 0.7); f *= 1 - 0.55 * rw; h -= rw * 3
    # Reifen-/Schleifspuren und Farbspritzer
    spur = glatt(rausch(2, 40, 0.8, zx=1, zy=10), 1.1, 2.4); f *= 1 - 0.13 * spur
    im = Image.new('L', (N, N)); dr = ImageDraw.Draw(im)
    for _ in range(120): x, y = R.rand(2) * N; q = 0.8 + R.rand() ** 5 * 7; dr.ellipse([x - q, y - q * 0.9, x + q, y + q], fill=255)
    sp = weich(np.asarray(im, np.float32) / 255, 0.5); f = f * (1 - sp) + sp * 0.46; h += sp * 0.5
    nass = glatt(rausch(1, 5, 1.6) + mittel * 0.12, 0.75, 1.5)      # feuchte Stellen: dunkler, glatt
    f *= 1 - 0.36 * nass; h *= 1 - 0.75 * nass
    rauh = 0.66 + mittel * 0.045 - wolk * 0.05 - kelle * 0.02; rauh = rauh * (1 - nass) + 0.16 * nass
    speichern('estrich', np.stack([f * 1.03, f, f * 0.95], -1), h, rauh, 0.16)

# ---------- Trapezblech: 2 m x 1 m ----------
def blech():
    p = (X * 10) % 1; prof = glatt(p, 0.08, 0.2) - glatt(p, 0.55, 0.67); kratz = rausch(20, 400, 0.4, zx=1, zy=18); wolk = rausch(1, 10, 1.2); fein = rausch(80, 500, 0.2)
    abrieb = glatt(kratz * 0.6 + wolk * 0.5 + (Y - 0.5) * 0.6, 1.25, 1.9); rost = glatt(rausch(2, 60, 1.1) + (Y - 0.6) * 2.2, 1.7, 2.7)
    lack = np.array([0.085, 0.12, 0.155]); roh = np.array([0.42, 0.42, 0.42]); ro = np.array([0.19, 0.075, 0.032])
    c = lack[None, None] * (1 + wolk[..., None] * 0.1 + fein[..., None] * 0.05); c = c * (1 - abrieb[..., None]) + roh * abrieb[..., None]; c = c * (1 - rost[..., None]) + ro * (1 + fein[..., None] * 0.25) * rost[..., None]
    c *= (0.80 + 0.2 * prof)[..., None]
    h = prof * 16 + wolk * 0.3 + rost * (fein * 0.5) - abrieb * 0.3
    for yb in (0.07, 0.93):
        for i in range(10): r = np.hypot((X - (i + 0.375) / 10) * 1, (Y - yb) * 0.5); s = 1 - glatt(r, 0.0035, 0.005); h += s * 3; c *= (1 - 0.35 * np.exp(-((r - 0.006) / 0.0015) ** 2))[..., None]
    speichern('blech', c, h, 0.5 + rost * 0.35 - abrieb * 0.08 + fein * 0.03, 0.2)

# ---------- Schaltafel/Kiste: 1,6 m, Bretter quer ----------
def holz():
    n = 9; b = np.floor(Y * n); t = Y * n - b; ton = np.array([0.94, 1.1, 0.86, 1.03, 0.9, 1.08, 0.97, 1.12, 0.88])[b.astype(int) % n]
    ver = (b * 0.37) % 1; welle = rausch(1, 8, 1.2); faser = np.sin((t * 3.2 + welle * 0.55 + ver * 9 + 0.4 * np.sin((X + ver) * 6.283)) * 6.283) * 0.5 + 0.5; fein = rausch(30, 500, 0.5, zx=20, zy=1); wolk = rausch(1, 9, 1.2)
    f = (0.30 + 0.055 * faser + fein * 0.028 + wolk * 0.022) * ton
    d = np.minimum(t, 1 - t) / n; spalt = 1 - glatt(d, 0.0018, 0.004); f = f * (1 - 0.8 * spalt) * (1 - 0.2 * np.exp(-d / 0.008)); h = faser * 0.4 + fein * 0.2 - spalt * 7
    for i in range(n):
        for cx in (0.06, 0.94): r = np.hypot(X - cx, Y - (i + 0.5) / n); s = 1 - glatt(r, 0.0035, 0.005); f *= 1 - 0.6 * s; h -= s * 2
    c = np.stack([f * 1.18, f * 0.8, f * 0.47], -1); grau = glatt(wolk, 0.3, 2)[..., None] * 0.35; c = c * (1 - grau) + f[..., None] * 0.8 * grau
    speichern('holz', c, h, 0.8 + fein * 0.03, 0.2)

# ---------- Kalksandstein, rissig, mit Sprühkreuz: 3 m x 3 m einmalig ----------
def ziegel():
    r, sp = 12, 6; zeile = np.floor(Y * r); vx = (X * sp + (zeile % 2) * 0.5); sx = np.floor(vx) % sp; tx = vx - np.floor(vx); ty = Y * r - zeile
    d = np.minimum(np.minimum(tx, 1 - tx) / sp, np.minimum(ty, 1 - ty) / r) + rausch(20, 150, 0.8) * 0.0007; fuge = 1 - glatt(d, 0.003, 0.0062)
    zuf = R.rand(12, 6)[zeile.astype(int), sx.astype(int)]; mittel = rausch(8, 80, 0.9); fein = rausch(90, 500, 0.1); wolk = rausch(1, 8, 1.2)
    f = 0.50 * (0.84 + 0.26 * zuf) + mittel * 0.016 + fein * 0.017 + wolk * 0.015; c = np.stack([f * 1.09, f * 0.92, f * 0.70], -1)
    c = c * (1 - fuge[..., None]) + np.array([0.30, 0.285, 0.26]) * (1 + fein[..., None] * 0.08) * fuge[..., None]; h = (1 - fuge) * 4 + (zuf - 0.5) * 1.2 + mittel * 0.4 + fein * 0.25
    pf = []
    for i in range(8): pf.append((riss(0.5 + (R.rand() - .5) * .1, 0.52 + (R.rand() - .5) * .1, i / 8 * 6.283 + R.rand() * .5, 22, 0.024, 0.5), 1.6 - 0.1 * i))
    for i in range(14): pf.append((riss(R.rand() * 0.8 + .1, R.rand() * .8 + .1, R.rand() * 6.28, 8, 0.02, 0.8), 0.7))
    k = weich(linien(pf, 5), 0.8); k2 = weich(linien(pf, 13), 5); c *= (1 - 0.86 * np.clip(k * 1.3, 0, 1) - 0.16 * k2)[..., None].clip(0.05, 1); h -= k * 12
    # fehlende Ecken
    aus = glatt(1 - abstand(0.5, 0.52) / 0.085 + mittel * 0.16, 0.25, 0.4); c = c * (1 - aus[..., None]) + np.array([0.17, 0.14, 0.105]) * (1 + fein[..., None] * 0.3) * aus[..., None]; h -= aus * (9 + mittel * 2)
    # Sprühfarbe: Kreuz im Kreis
    m = np.minimum(np.abs((X - .5) - (Y - .5)), np.abs((X - .5) + (Y - .5))) / 1.414; q = np.hypot(X - .5, Y - .5)
    s = np.maximum((1 - glatt(m, 0.010, 0.021)) * (q < 0.27), 1 - glatt(np.abs(q - 0.33), 0.009, 0.02)); s = s * (0.78 + 0.22 * np.clip(mittel, -1, 1)) * (1 - 0.45 * fuge) * (1 - aus) * (1 - 0.7 * k)
    c = c * (1 - s[..., None] * 0.93) + np.array([0.86, 0.15, 0.012]) * s[..., None] * 0.93
    speichern('ziegel', c, h, 0.9 + fein * 0.02 - s * 0.3, 0.17, 90)

# ---------- Schilder, Streifen, Flecken (mit Durchsicht) ----------
def schilder():
    P = '/usr/share/fonts/truetype/'; import glob
    F = [f for f in glob.glob(P + '**/*.ttf', recursive=True) if 'Bold' in f and 'Oblique' not in f and 'Italic' not in f and 'Mono' not in f and 'Serif' not in f]
    F = ['/usr/share/fonts/opentype/inter/InterDisplay-Bold.otf']; schrift = F[0]; print('Schrift', schrift)
    g = np.zeros((N, N, 4), np.float32); Z = 128
    mittel = rausch(6, 90, 0.8); fein = rausch(60, 500, 0.2); wolk = rausch(1, 9, 1.2)
    def feld(s, z, b, h): return np.s_[z * Z:(z + h) * Z, s * Z:(s + b) * Z]
    def text(t, s, z, b, h, farbe, fuell=0.86):
        W, H = b * Z, h * Z; im = Image.new('L', (W * 2, H * 2)); d = ImageDraw.Draw(im); gr = 400
        while True:
            f = ImageFont.truetype(schrift, gr); x0, y0, x1, y1 = d.textbbox((0, 0), t, font=f)
            if x1 - x0 < W * 2 * fuell and y1 - y0 < H * 2 * fuell: break
            gr -= 4
        d.text((W - (x0 + x1) / 2, H - (y0 + y1) / 2), t, font=f, fill=255)
        xx = 0  # Schablonen-Stege
        for ch in t:
            br = d.textlength(ch, font=f)
            if ch in 'OQDRPA0869BE': m = W - (x1 - x0) / 2 + xx + br / 2; d.rectangle([m - gr * 0.022, 0, m + gr * 0.022, H * 2], fill=0)
            xx += br
        a = np.asarray(im.resize((W, H), Image.LANCZOS), np.float32) / 255; sl = feld(s, z, b, h)
        a = a * glatt(mittel[sl] * 0.35 + fein[sl] * 0.18, -1.0, -0.35); g[sl][..., :3] = farbe; g[sl][..., 3] = a * 0.92
    W_ = (0.74, 0.73, 0.69); O = (0.82, 0.20, 0.025)
    text('E0', 0, 0, 2, 2, O); text('E1', 2, 0, 2, 2, O); text('E2', 4, 0, 2, 2, O); text('SEKTOR NORD', 0, 2, 4, 1, W_, .94); text('SEKTOR WEST', 4, 2, 4, 1, W_, .94); text('SEKTOR OST', 0, 3, 4, 1, W_, .94); text('SEKTOR SÜD', 4, 3, 4, 1, W_, .94); text('SPRENGBAR', 0, 7, 4, 1, O); text('BAHN 1', 4, 7, 2, 1, O)
    yy, xx = np.mgrid[0:128, 0:1024]; sl = feld(0, 4, 8, 1); st = glatt(np.abs(((xx + yy) / 128) % 1 - 0.5), 0.245, 0.255)
    g[sl][..., :3] = np.where(st[..., None] > 0.5, np.array([0.74, 0.44, 0.03]), np.array([0.018, 0.018, 0.02])); g[sl][..., 3] = 0.94 * glatt(mittel[sl] * 0.4 + fein[sl] * 0.25, -0.95, -0.2)
    yy, xx = np.mgrid[0:256, 0:256] / 256.0; q = np.hypot(xx - .5, yy - .5)
    def f2(s, z): return feld(s, z, 2, 2)
    sl = f2(6, 0); a = np.maximum((np.abs(xx - .5) < 0.09) & (yy > .4) & (yy < .9), (yy > .1) & (yy < .45) & (np.abs(xx - .5) < (yy - .1) * .95)).astype(np.float32); g[sl][..., :3] = O; g[sl][..., 3] = a
    sl = f2(0, 5); a = (1 - glatt(q + wolk[sl] * 0.05 + mittel[sl] * 0.022, 0.2, 0.42)); g[sl][..., :3] = (0.05, 0.046, 0.04); g[sl][..., 3] = np.clip(a * 0.42 + np.exp(-((q + wolk[sl] * .05 + mittel[sl] * .02 - .34) / .018) ** 2) * 0.22, 0, 1) * (1 - glatt(q, .44, .5))
    sl = f2(2, 5); im = Image.new('L', (512, 512)); d = ImageDraw.Draw(im)
    for i in range(7):
        x, y, w = 256, 256, i / 7 * 6.283 + R.rand()
        for j in range(17): w += (R.rand() - .5) * 1.1; nx, ny = x + np.cos(w) * 15, y + np.sin(w) * 15; d.line([x, y, nx, ny], fill=235, width=max(1, 6 - j // 3)); x, y = nx, ny
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(0.8)).resize((256, 256), Image.LANCZOS), np.float32) / 255; g[sl][..., :3] = (0.03, 0.028, 0.025); g[sl][..., 3] = a * 0.85 * (1 - glatt(q, .4, .5))
    sl = f2(4, 5); lz = rausch(3, 100, 0.8, zx=1, zy=30)[sl]; a = glatt(lz + 0.5 - yy * 1.5, -0.2, 1.4) * glatt(np.minimum(xx, 1 - xx), 0, .18) * glatt(1 - yy, 0, .35) * glatt(yy, 0, 0.03); g[sl][..., :3] = (0.075, 0.062, 0.048); g[sl][..., 3] = a * 0.62
    sl = f2(6, 5); m = np.minimum(np.abs(xx - yy), np.abs(xx + yy - 1)); a = (1 - glatt(m, .05, .09)) * (q < .42); g[sl][..., :3] = O; g[sl][..., 3] = a
    f = np.clip(g[..., :3], 0, 1); f = np.where(f <= 0.0031308, f * 12.92, 1.055 * f ** (1 / 2.4) - 0.055)
    Image.fromarray((np.concatenate([f, g[..., 3:]], -1) * 255).clip(0, 255).round().astype(np.uint8), 'RGBA').save(f'{AUS}/schilder.webp', quality=90, alpha_quality=92, method=6, exact=True)

for f in (beton, estrich, blech, holz, ziegel, schilder):
    if len(sys.argv) < 3 or f.__name__ in sys.argv[2:]: f()
