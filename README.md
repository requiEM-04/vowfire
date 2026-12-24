# Vowfire

Taktischer Helden-Shooter in Ego-Sicht im Browser. Vorerst Solo gegen Bots, die sehen, hören und Deckung suchen.

**Live:** https://requiem-04.github.io/vowfire/

## Spielen
- **Räumen:** 5 Bots in der Map „Rohbau“ ausschalten.
- **Schießstand:** feste und fahrende Ziele, 5–40 m.
- **Held Rebar:** C Schnellbeton · Q Ankerbolzen · E Klopfprobe · X Abriss (Ulti).
- **Am Handy:** links ziehen läuft, rechts ziehen schaut, Knöpfe rechts. Quer halten. Vollbild am iPhone: Teilen → Zum Home-Bildschirm.
- **F2:** Testtafel.

## Technik
- Statische Seite, Vanilla-ES-Module, kein Build-Schritt. three.js r187 (WebGL 2), eigene Kollision gegen Kartenblöcke.
- Alle Modul-Importe tragen dieselbe `?v=` (beim Hochzählen überall ändern, auch in `src/laden.js`, `stil.css` und `werkzeug/bauen.py`).
- **Licht:** Umgebungslicht ist vorberechnet (eigener Strahlenrechner), nur die Sonne ist ein echtes Licht. Ihr Schatten wird nur neu gezeichnet, wenn sich die Karte ändert.
- **Töne:** alle per Code erzeugt (`src/ton.js`).
- **Eingabe:** Das Spiel fragt Aktionen ab (`taste('ducken')`), Tastatur/Maus (`src/eingabe.js`) und Handy (`src/touch.js`) füllen sie. Neue Fähigkeiten brauchen am Handy keinen eigenen Knopf, ihre HUD-Kachel ist der Knopf.
- Look und Effekte: `werkzeug/REGIE.md`.

## Werkzeuge (nur zum Ändern nötig, Ergebnisse liegen in `assets/`)
Python mit bpy 5.3, numpy und Pillow; für das Licht zusätzlich gcc und Node.

| Was | Befehl |
|---|---|
| Modelle | `python werkzeug/modelle.py -- assets [hauer bot …]` |
| Oberflächen | `python werkzeug/texturen.py assets [beton …]` |
| Rauch, Feuer, Einschüsse | `python werkzeug/teilchen.py assets` |
| Himmel | `python werkzeug/himmel.py assets` |
| **Licht, nach jeder Kartenänderung** | `sh werkzeug/licht/rechnen.sh rohbau 400` und `… stand 200` |
| Spiegelung, nach dem Licht | `node werkzeug/spiegel.mjs http://localhost:8000 /tmp` und `python werkzeug/spiegel.py /tmp assets` |
| Menübild | `python werkzeug/menuebild.py -- assets` |
| App-Symbol | `node werkzeug/symbol.mjs assets` |
| Einzeldatei | `python werkzeug/bauen.py . dist/Vowfire.html` |

Lokal testen: `python -m http.server` im Repo, dann `http://localhost:8000/`.

Lizenz three.js: `vendor/LIZENZ-three.txt` (MIT).
