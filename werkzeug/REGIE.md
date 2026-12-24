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

# Regie-Blatt: Hush (v0.7)

**Der eine Moment:** Die Stimmgabel klingt, eine Welle aus Schall läuft durch den Rohbau, dann ist alles dumpf und still. Die Gegner stehen noch, hören aber nichts mehr.

- **Farbe:** Mint `#3fe0c8` statt Orange, in HUD, Heldenkarte, Geräten und am Gewehr. Rot bleibt den Gegnern.
- **Stillezone:** Luft wird weggezogen, weicher Schlag. Kuppel aus dünnen Schall-Linien, die zu Boden sinken. Drinnen bleibt von jedem Schuss nur die Mechanik.
- **Echo-Köder:** klappt auf, bei jedem falschen Schuss zuckt das Gerät und ein kleiner Ring läuft los. Gegner schießen auf ihn, bis er Funken sprüht.
- **Echolot:** drei weiche Pings, Ringe bis 30 m, wer Lärm macht, glüht in Mint. Wer steht, bleibt unsichtbar.
- **Totenstille:** Ausholen, Schlag, Kugelwelle bis 25 m, dann 8 s gedämpfter Klang und dunkler Bildrand. Visiere betroffener Gegner glimmen nur noch.
- **So nicht:** Kuppel, die Gegner verdeckt; Blitzlicht; mehr als eine Ladung Mint im Bild.

## Modus Kern
- **Gefühl:** Baustelle unter Zeitdruck. Das Gerät ist ein schweres, gelb-schwarzes Werkzeug, kein Spielzeug.
- **Farbe:** Warngelb gehört nur dem Auftrag (Kern, Platzmarken, Fortschritt). Heldenfarbe bleibt für Fähigkeiten, Rot für Gegner.
- **Zeit:** Ansage 2,5 s, danach frei. Pieps wird mit der Restzeit schneller, die letzten 10 s hört man im ganzen Bau.
- **Ende:** Druckwelle in Gelb, ein einziger heller Moment (bei „Gedämpft“ ohne Blitz), dann Rundenstand.
- **Lesbarkeit:** Platzmarken durch Wände, werden nah und beim Zielen blass. Nie über Munition oder Leben.

## Karte Kesselhaus
- **Der eine Moment:** Morgensonne fällt durch ein langes Oberlicht auf grüne Kessel und Schachbrettboden. Das Gegenstück zum Rohbau: alt statt neu, Klinker statt Beton, Morgen statt Abend.
- **Farben:** Klinkerrot matt und braun, Flaschengrün für Stahl, Elfenbein für Fliesen, Gelb nur an Geländern und Warnstellen. Kräftiges Rot bleibt den Gegnern.
- **Material:** Klinker im Blockverband, glasierte Wandfliesen, Bodenplatten, Riffelblech, Messing an Uhren und Ventilen.
- **Ebenen:** Boden, zwei Aschegruben, Stege auf 3,2 m. Lange Gerade im Süden für das Scharfschützengewehr, enge Gänge hinter den Kesseln für die Pistole.

## Pistole Dorn, Scharfschützengewehr Senkblei
- **Dorn:** trocken und hell, kurzer Schlag, sofort zur Hand. Sieht hinten aus wie der kleine Bruder vom Hauer.
- **Senkblei:** ein Schuss, ein Ereignis. Harter Schlag, langer Nachhall, dann die Kammer von Hand. Der Griffknauf ist ein Lot aus Messing.
- **Fernrohr:** runder Durchblick, außen schwarz, feiner Punkt. Kein Verwackeln, das man nicht selbst macht.

# Regie-Blatt: Gegnertypen und Ansturm (v0.10)
- **Der eine Moment:** Der Boden bebt, bevor man ihn sieht. Dann kommt der Koloss um die Ecke und das MG läuft an.
- **Umriss zuerst:** Jeder Typ ist auf 25 m am Umriss zu erkennen. Ramme breit und geduckt, Schott hinter der Platte, Nadel schmal mit Umhang, Koloss einen Kopf größer.
- **Ansage vor Schaden:** Ramme legt hörbar an, Schott klappt den Schild weg, Nadel zieht einen roten Strahl, Koloss läuft an. Danach kommt immer ein Fenster für den Spieler.
- **Farbe:** alle rot. Schwarz und Weiß nur als Kennung, kein Gelb, keine Heldenfarbe.
- **Schildtreffer:** Funken und dumpfer Schlag statt Trefferton, damit man sofort umdenkt. Beim Bruch fällt die Platte wirklich zu Boden.
- **Wellen:** kurz ansagen, dann freie Sicht. Zwischen den Wellen Ruhe, die Welt steht, drei Karten in Heldenfarbe.

# Regie-Blatt: Glare (v0.11)
- **Der eine Moment:** Das Brennglas klappt hoch, dahinter leuchten Umrisse auf, und der erste Schuss geht durch die Wand.
- **Farbe:** Violett, sonst nirgends im Spiel. Gegner bleiben rot, der Auftrag gelb.
- **Blendlaterne:** kurz laden, dann ein Schein an der Laterne selbst. Nie ein weißer Bildschirm, auch nicht bei „Voll“. Getroffene taumeln mit dunklem Visier.
- **Trugbild:** sofort als Licht zu erkennen, Zeilen laufen nach oben. Bei Treffern reißt das Bild, am Ende zerfällt es in Funken.
- **Lichtschranke:** dünner Strahl, der beim Auslösen einmal aufleuchtet. Dreitonsignal, das man auch im Gefecht hört.
- **Brennglas:** nur der Rand färbt sich, die Mitte bleibt frei zum Zielen. Schüsse ziehen einen violetten Strich.
