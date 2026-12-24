// App-Symbol für den Home-Bildschirm: node werkzeug/symbol.mjs assets
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), aus = process.argv[2];
const b = await chromium.launch();
for (const g of [180, 512]) {
  const p = await b.newPage({ viewport: { width: g, height: g } });
  await p.setContent(`<body style="margin:0;background:#14171b"><svg viewBox="0 0 100 100" width="${g}" height="${g}" style="display:block"><defs><linearGradient id="h" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b2f35"/><stop offset="1" stop-color="#101214"/></linearGradient><linearGradient id="o" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb070"/><stop offset="1" stop-color="#ff6a1a"/></linearGradient></defs>
  <rect width="100" height="100" fill="url(#h)"/><g fill="none" stroke-width="13" stroke-miterlimit="6"><path d="M20 22L47 78" stroke="#f1eee8"/><path d="M80 22L53 78" stroke="url(#o)"/></g><path d="M10 71L92 56" stroke="#181b1f" stroke-width="4"/></svg>`);
  await p.screenshot({ path: `${aus}/symbol-${g}.png` });
}
await b.close();
