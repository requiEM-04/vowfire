// Nimmt die Spiegelung (Rundumbild) aus dem laufenden Spiel auf: node werkzeug/spiegel.mjs <Adresse> <Ausgabe-Ordner>
// Ergebnis sind rohe Bilder (512x256, RGB, 32-Bit-Fließkomma), die spiegel.py zu assets/spiegel_*.webp macht.
import { createRequire } from 'node:module'; import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright'); const [, , adresse, aus] = process.argv;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 320, height: 200 } });
await p.goto(adresse + '/?ohnefang'); await p.waitForFunction(() => window.__vw && window.__vw.modus === 'raeumen', null, { timeout: 120000 });
for (const [name, modus, ort] of [['rohbau', 'raeumen', [-6, 2.2, 4]], ['kessel', 'raeumen', [2.5, 2.2, 6]], ['stand', 'stand', [0, 1.8, -6]]]) {
  const d = await p.evaluate(async ([modus, ort, name]) => {
    const THREE = await import('three'), s = window.__vw; s.einst.karte = name; s.modusStart(modus, true); s.pausiert = true; for (const x of s.bots) x.wurzel.visible = false; const env = s.szene.environment; s.szene.environment = null; s.schattenNeu(3); s.bild(0, 0); s.bild(0, 0);
    const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.FloatType }), k = new THREE.CubeCamera(0.05, 200, rt); k.position.set(...ort); k.updateMatrixWorld(true); s.renderer.autoClear = true; k.update(s.renderer, s.szene); s.renderer.autoClear = false; s.szene.environment = env;
    // Würfel in ein Rundumbild umrechnen
    const m = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: 'uniform samplerCube t; varying vec2 u; void main(){ float a = ( u.x - 0.5 ) * 6.2831853, h = ( u.y - 0.5 ) * 3.1415927; vec3 d = vec3( cos( a ) * cos( h ), sin( h ), sin( a ) * cos( h ) ); gl_FragColor = vec4( textureCube( t, vec3( -d.x, d.yz ) ).rgb, 1.0 ); }', depthTest: false });
    const q = new THREE.Scene(); q.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); const e = new THREE.WebGLRenderTarget(512, 256, { type: THREE.FloatType }); s.renderer.setRenderTarget(e); s.renderer.render(q, new THREE.Camera()); const f = new Float32Array(512 * 256 * 4); s.renderer.readRenderTargetPixels(e, 0, 0, 512, 256, f); s.renderer.setRenderTarget(null);
    const u = new Uint8Array(f.buffer); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t);
  }, [modus, ort, name]); writeFileSync(`${aus}/spiegel_${name}.raw`, Buffer.from(d, 'base64'));
}
await b.close();
