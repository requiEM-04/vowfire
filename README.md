# Vowfire

Taktischer Helden-Shooter in Ego-Sicht im Browser. Vorerst Solo gegen Bots, die sehen, hören und Deckung suchen.

**Live:** https://requiem-04.github.io/vowfire/

## Spielen
- **Räumen:** 5 Bots ausschalten, auf Zeit.
- **Ansturm:** Wellen ohne Ende. Nach jeder Welle eine von drei Verstärkungen wählen, jede fünfte Welle bringt einen Koloss. Medaillen bei Welle 5, 10 und 15.
- **Gegner:** Bot, Ramme (stürmt mit Schrotflinte), Schott (Schild, Beine frei), Nadel (roter Strahl vor jedem Schuss), Koloss (Akku am Rücken).
- **Rekorde:** je Modus, Karte und Schwierigkeit, nur auf diesem Gerät.
- **Karten:** Rohbau (Baustelle am Abend) und Kesselhaus (altes Klinker-Kraftwerk am Morgen).
- **Waffen:** Hauer (Sturmgewehr) oder Senkblei (Scharfschützengewehr), dazu immer die Pistole Dorn. Wechsel mit 1, 2 oder Mausrad.
- **Kern:** Runden mit Ziel, zuerst 4 gewonnene. Im Angriff den Zündkern an Platz A oder B legen, in der Abwehr das verhindern oder entschärfen (F halten). Seitenwechsel nach jeder Runde.
- **Schießstand:** feste und fahrende Ziele, 5–40 m.
- **Held Rebar:** C Schnellbeton · Q Ankerbolzen · E Klopfprobe · X Abriss (Ulti).
- **Held Hush:** C Stillezone · Q Echo-Köder · E Echolot · X Totenstille (Ulti). Gewählt wird im Hauptmenü.
- **Held Glare:** C Blendlaterne · Q Trugbild · E Lichtschranke · X Brennglas (Ulti).
- **Am Handy:** links ziehen läuft, rechts ziehen schaut, Knöpfe rechts. Quer halten. Vollbild am iPhone: Teilen → Zum Home-Bildschirm.
- **F2:** Testtafel.

## Technik
- Statische Seite, Vanilla-ES-Module, kein Build-Schritt. three.js r187 (WebGL 2), eigene Kollision gegen Kartenblöcke.
- Alle Modul-Importe tragen dieselbe `?v=` (beim Hochzählen überall ändern, auch in `src/laden.js`, `stil.css` und `werkzeug/bauen.py`).
- **Licht:** Umgebungslicht ist vorberechnet (eigener Strahlenrechner), nur die Sonne ist ein echtes Licht. Ihr Schatten wird nur neu gezeichnet, wenn sich die Karte ändert.
- **Töne:** alle per Code erzeugt (`src/ton.js`).
- **Eingabe:** Das Spiel fragt Aktionen ab (`taste('ducken')`), Tastatur/Maus (`src/eingabe.js`) und Handy (`src/touch.js`) füllen sie. Neue Fähigkeiten brauchen am Handy keinen eigenen Knopf, ihre HUD-Kachel ist der Knopf.
- **Helden:** gemeinsame Grundlage `src/held.js`, je Held eine Datei. **Kern-Modus:** `src/auftrag.js` (Regeln, Bot-Aufträge, Anzeige), Plätze und Startpunkte stehen in `src/karte.js`.
- **Gegner:** Grundlage und Werte (`TYPEN`) in `src/bots.js`, Verhalten der besonderen in `src/gegner.js`. **Ansturm:** `src/ansturm.js` (Wellen, `STAERKEN`, Punkte). **Rekorde:** `src/rekorde.js`.
- **Waffen:** Werte in `src/waffen_daten.js`, Verhalten in `src/waffe.js`.
- **Neue Karte:** Daten in `src/karte.js` (Liste `KARTEN`), Licht-Werte in `src/licht_werte.js`, Aussehen in `src/requisiten.js`, Name in `werkzeug/licht/szene.mjs`, `packen.py`, `spiegel.mjs` und `spiegel.py`, Auswahl in `index.html`.
- Look und Effekte: `werkzeug/REGIE.md`.

## Werkzeuge (nur zum Ändern nötig, Ergebnisse liegen in `assets/`)
Python mit bpy 5.3, numpy und Pillow; für das Licht zusätzlich gcc und Node.

| Was | Befehl |
|---|---|
| Modelle | `python werkzeug/modelle.py -- assets [hauer bot …]` |
| Oberflächen | `python werkzeug/texturen.py assets [beton …]` |
| Rauch, Feuer, Einschüsse | `python werkzeug/teilchen.py assets` |
| Himmel | `python werkzeug/himmel.py assets [morgen]` |
| **Licht, nach jeder Kartenänderung** | `sh werkzeug/licht/rechnen.sh rohbau 400`, `… kessel 256`, `… stand 200` |
| Spiegelung, nach dem Licht | `node werkzeug/spiegel.mjs http://localhost:8000 /tmp` und `python werkzeug/spiegel.py /tmp assets` |
| Menübild | `python werkzeug/menuebild.py -- assets` |
| App-Symbol | `node werkzeug/symbol.mjs assets` |
| Einzeldatei | `python werkzeug/bauen.py . dist/Vowfire.html` |

Lokal testen: `python -m http.server` im Repo, dann `http://localhost:8000/`.

Lizenz three.js: `vendor/LIZENZ-three.txt` (MIT).
