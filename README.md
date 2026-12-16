# Vowfire

Taktischer Helden-Shooter in Ego-Sicht im Browser. Vorerst Solo gegen Bots, die sehen, hören und Deckung suchen. Graubox-Phase.

**Live:** https://requiem-04.github.io/vowfire/

## Spielen
- **Räumen:** 5 Bots in der Map „Rohbau“ ausschalten.
- **Schießstand:** feste und fahrende Ziele, 5–40 m.
- **Held Rebar:** C Schnellbeton · Q Ankerbolzen · E Klopfprobe · X Abriss (Ulti).
- **F2:** Testtafel.

## Technik
- Statische Seite, Vanilla-ES-Module, kein Build-Schritt. three.js r187 (WebGL 2), eigene Kollision gegen Kartenblöcke.
- Alle Modul-Importe tragen dieselbe `?v=` (beim Hochzählen überall ändern).
- Modelle per Blender-Python: `werkzeug/modelle.py` (bpy 5.3) → `assets/*.glb`.
- Töne: alle per Code erzeugt (`src/ton.js`).
- Einzeldatei zum Weitergeben: `python werkzeug/bauen.py . dist/Vowfire.html`.
- Lokal testen: `python -m http.server` im Repo, dann `http://localhost:8000/`.

Lizenz three.js: `vendor/LIZENZ-three.txt` (MIT).
