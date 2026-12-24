# python werkzeug/spiegel.py <Ordner mit .raw> assets   (Aufnahme: spiegel.mjs). Werte werden durch 6 geteilt, helle Stellen gekappt
import sys, numpy as np
from PIL import Image
for n in ('rohbau', 'kessel', 'stand'):
    a = np.fromfile(f'{sys.argv[1]}/spiegel_{n}.raw', np.float32).reshape(256, 512, 4)[::-1, :, :3]; print(n, 'Mittel', a.mean((0, 1)).round(3), 'Max', a.max().round(1))
    v = np.clip(a / 6, 0, 1); v = np.where(v <= 0.0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - 0.055); Image.fromarray((v * 255).round().astype(np.uint8)).save(f'{sys.argv[2]}/spiegel_{n}.webp', quality=92, method=6)
