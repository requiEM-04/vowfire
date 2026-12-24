# Regie-Blatt: Rohbau am Abend (v0.5)

**Der eine Moment:** Tiefe Abendsonne fällt durch offene Fenster und das Dachloch in einen Rohbau. Warme Lichtkeile auf kaltem Beton, Staub in der Luft. Karminrote Gegner stechen sofort heraus.

| | |
|---|---|
| Sonne | tief aus Südwest, warm `#ffb46b` |
| Himmel/Schatten | kühl `#7f9ec4`, nie schwarz: Gegner müssen im Schatten lesbar bleiben |
| Beton | Schalungsfugen, Ankerlöcher, Wasserläufer, warmes Grau |
| Akzent | Orange `#ff6a1a` nur für Rebar, Technik, Bruchwände |
| Gegner | Karmin `#c4122f` mit hellem Visier, sonst nirgends Rot in der Karte |

**Material:** Sichtbeton, Estrich, Trapezblech, Schaltafel-Holz, Kalksandstein (= sprengbar).
**Licht:** Umgebungslicht einmal vorberechnet (werkzeug/licht), nur die Sonne wirft Schatten in Echtzeit, und nur neu, wenn sich die Karte ändert.
**So nicht:** Raster-Linien, Plastik-Glanz, Dauerblitze, Nebel vor Gegnern, Unschärfe im Bild, Requisiten ohne Kollision im Laufweg.

## Effekte
- **Schuss:** 1 Bild Kern, 2 Bilder Zacken, dann Rauchfaden. Hülse fängt Licht. Knall, Druck, Mechanik, Raum.
- **Einschlag Beton:** Kegel aus Staub entlang der Wandnormale, Splitter fallen, Krater bleibt.
- **Schnellbeton:** quillt aus der Mitte, Blasen, Dampf, wird heller und hart.
- **Klopfprobe:** Bodenwelle läuft als heller Ring, Staub springt hoch, Umrisse glühen an den Kanten.
- **Abriss:** 1,5 s Piepen und Glimmen, weißer Kern, Feuerball, Steine fliegen, Staubwand bleibt 3 s stehen, Licht fällt durchs Loch.
