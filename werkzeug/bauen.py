# Baut eine einzelne, eigenständige HTML-Datei (läuft per Doppelklick, ohne Server)
import json, base64, os, re, sys
W = sys.argv[1]; AUS = sys.argv[2]
def lies(p): return open(os.path.join(W, p), encoding='utf-8').read()
module = {}
for d, _, fs in os.walk(os.path.join(W, 'src')):
    for f in fs:
        if f.endswith('.js'): module['src/' + f] = lies('src/' + f)
for p in ['vendor/three.module.js', 'vendor/three.core.js', 'vendor/addons/loaders/GLTFLoader.js', 'vendor/addons/utils/BufferGeometryUtils.js', 'vendor/addons/utils/SkeletonUtils.js']:
    module[p] = lies(p)
assets = {}
for f in os.listdir(os.path.join(W, 'assets')):
    if f.endswith(('.glb', '.bin', '.webp')): assets[f] = base64.b64encode(open(os.path.join(W, 'assets', f), 'rb').read()).decode()
html = lies('index.html')
css = re.sub(r'url\(assets/([\w.]+)\?v=[\d.]+\)', lambda m: 'url(data:image/webp;base64,' + assets[m[1]] + ')', lies('stil.css'))
assets.pop('menue.webp'); assets.pop('menue_hush.webp'); assets.pop('menue_glare.webp')
html = html.replace('<link rel="stylesheet" href="stil.css?v=0.11.0">', '<style>\n' + css + '\n</style>')
html = re.sub(r'<link rel="(manifest|apple-touch-icon|icon)"[^>]*>\n', '', html)
html = re.sub(r'<script type="importmap">.*?</script>\n', '', html, flags=re.S)
def js_json(o): return json.dumps(o).replace('</', '<\\/')
boot = '''<script>window.__VW_ASSETS = ''' + js_json(assets) + ''';</script>
<script type="application/json" id="vw-module">''' + js_json(module) + '''</script>
<script>
(function () {
  var Q = JSON.parse(document.getElementById('vw-module').textContent), urls = {};
  function aufloesen(von, spec) {
    spec = spec.split('?')[0];
    if (spec === 'three') return 'vendor/three.module.js';
    if (spec.indexOf('three/addons/') === 0) return 'vendor/addons/' + spec.slice(13);
    if (spec[0] === '.') { var teile = von.split('/'); teile.pop(); spec.split('/').forEach(function (t) { if (t === '..') teile.pop(); else if (t !== '.') teile.push(t); }); return teile.join('/'); }
    return null;
  }
  function laden(pfad) {
    if (urls[pfad]) return urls[pfad];
    var zeilen = Q[pfad].split('\\n');
    for (var i = 0; i < zeilen.length; i++) {
      var z = zeilen[i], t = z.trim();
      if (t[0] === '*' || t.indexOf('//') === 0 || t.indexOf('/*') === 0) continue;
      zeilen[i] = z.replace(/(\\bfrom\\s*|\\bimport\\s*)(['"])([^'"]+)\\2/g, function (m, a, q, spec) {
        var p = aufloesen(pfad, spec); return (p && Q[p]) ? a + q + laden(p) + q : m;
      });
    }
    urls[pfad] = URL.createObjectURL(new Blob([zeilen.join('\\n')], { type: 'text/javascript' }));
    return urls[pfad];
  }
  import(laden('src/main.js')).catch(function (e) { document.getElementById('laden-text').textContent = 'Fehler: ' + e.message; });
})();
</script>'''
sb = lies('vendor/supabase.js')
assert '</script' not in sb.lower()
boot = '<script type="text/plain" id="vw-supabase">' + sb + '</script>\n' + boot
html = html.replace('<script type="module" src="src/main.js?v=0.11.0"></script>', boot)
open(AUS, 'w', encoding='utf-8').write(html)
print('OK', AUS, round(os.path.getsize(AUS) / 1e6, 2), 'MB')
