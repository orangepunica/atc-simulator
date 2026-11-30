# ATC-Simulator

Ein browserbasiertes Fluglotsen-Spiel mit Highscores und Ranking. Du lotst anfliegende Flugzeuge auf zwei parallele Landebahnen, ohne dass sie sich zu nahe kommen.

## Spielen

1. Flugzeug antippen oder mit `Tab` auswählen.
2. Irgendwo aufs Radar tippen: Das Flugzeug dreht in diese Richtung. Höhe und Geschwindigkeit stellst du in der Leiste rechts ein.
3. Bring es auf etwa 3000 bis 5000 ft und lass es in einem Winkel unter 45° auf die gestrichelte Pistenachse zufliegen.
4. Gib die Landefreigabe **ILS 27L** oder **ILS 27R**. Das Flugzeug fängt den Leitstrahl selbst ein und landet.

Mindestabstand: 3 NM seitlich oder 1000 ft in der Höhe. Wird er unterschritten, ist das Spiel vorbei. Flugzeuge, die auf verschiedenen Bahnen im Endanflug sind, dürfen sich näher kommen.

| Ereignis | Punkte |
| --- | --- |
| Landung | +100 |
| Durchstarten | −25 |
| Luftraum verlassen | −50 |

Tasten: `←`/`→` Kurs (mit Shift in 30°-Schritten), `↑`/`↓` Höhe, `+`/`−` Geschwindigkeit, `L`/`R` Landefreigabe, `Tab` nächstes Flugzeug, Leertaste Pause.

## Entwicklung

Benötigt Node.js 20.19 oder neuer.

```sh
npm install
npm run dev      # Entwicklungsserver
npm test         # Unit-Tests
npm run build    # Typprüfung und Produktions-Build nach dist/
```

Aufbau:

- `src/sim/` Spiellogik ohne Browserabhängigkeiten (Flugphysik, Anflug, Staffelung, Punkte). Hier liegen auch die Regeln, die später serverseitig zur Prüfung von Highscores dienen können.
- `src/ui/` Radar-Darstellung auf dem Canvas.
- `src/main.ts` Bedienung, Spielschleife, Anzeige.
- `tests/` Vitest-Tests für die Spiellogik.
