# Changelog

Jede ausgelieferte Version bekommt einen Eintrag. Die App liest diese Datei unter
**Einstellungen → Application** und zeigt dort, was ein verfügbares Update ändert.

Format: `## [Version] - Datum`, darunter optional `### Kategorie` und Stichpunkte mit `- `.

## [1.2.0] - 2026-12-14

### Neu
- Seriennummern: Bei Artikeln mit Seriennummer (z. B. Grills) zeigt die Bestandsansicht je Lager jede einzelne Seriennummer mit ihrer Bemerkung aus SelectLine. Chargen werden genauso angezeigt
- Bemerkungen wie „B-Ware“, „beschädigt“, „Kratzer“ oder „Ausstellung“ werden farbig hervorgehoben
- Suchfeld in der Bestandsansicht, um nach Seriennummer oder Bemerkung zu filtern (ab mehr als 5 Positionen)
- In der Trefferliste sind Seriennummern-Artikel mit „SN“ gekennzeichnet, in der Artikelansicht steht „mit Seriennummer“
- Zusätzliche Kennzahlen, sofern SelectLine sie liefert: Gepackt, In Produktion, Bestand Sperrlager

### Geändert
- Mehrere Bestandszeilen desselben Lagers (je Seriennummer, Charge oder Lagerplatz) werden zu einer Lagersumme zusammengefasst
- Einzelne Seriennummern-Stücke gelten in der Ampel als „verfügbar“ und nicht mehr als „knapp“
- Einkaufswerte werden Mitarbeitern nicht angezeigt

## [1.1.0] - 2026-12-14

### Neu
- Intelligente Suche: Artikel werden auch bei Tippfehlern, vertauschten Buchstaben oder ähnlich klingender Schreibweise gefunden (z. B. „drukregler“ → Druckregler, „kartushe“ → Kartusche). Größenangaben wie „11 kg“ werden dabei nie mit „33 kg“ verwechselt
- Gibt es keinen exakten Treffer, weist die Suche darauf hin und zeigt die ähnlichsten Artikel
- Neue Seite „SelectLine & Artikel“ für Administratoren: Verbindungstest, Stand des Artikelverzeichnisses und Button „Jetzt abgleichen“. Das Verzeichnis wird zusätzlich automatisch alle 6 Stunden aus SelectLine aktualisiert, die Bestände kommen weiterhin immer live

### Geändert
- Benutzerverwaltung ist in der Seitenleiste jetzt immer sichtbar (Bereich „Verwaltung“, nicht mehr zugeklappt)
- Auf Tablet und Handy zeigt die Benutzerverwaltung Karten mit gut erreichbaren Knöpfen „Bearbeiten“ und „Löschen“; am PC öffnet ein Klick auf die Zeile den Bearbeiten-Dialog

## [1.0.0] - 2026-12-14

### Neu
- Mitarbeiterportal zur Abfrage der Warenbestände aus SelectLine, im Stil und mit dem Gerüst des Orderdesk (PIN-Anmeldung, Whitelabel, Benutzerverwaltung, Audit-Log, Update unter Application)
- Bestandsabfrage: Suche nach Artikelnummer, Bezeichnung oder EAN; jeder Treffer zeigt sofort den verfügbaren Bestand mit Ampel (verfügbar / knapp / nicht verfügbar)
- Artikelansicht: Bestand, Reserviert, Bestellt und Verfügbar je Lager und als Summe, mit Uhrzeit der Abfrage und Button „Aktualisieren“ für den Live-Stand aus SelectLine
- Merkliste: Häufig geprüfte Artikel merken und ihre Bestände auf einen Blick sehen
- Benutzerverwaltung: Rollen Mitarbeiter und Administrator; Mitarbeitern lassen sich einzelne Lager freigeben (z. B. nur die eigene Filiale)
- Administratoren sehen in der Artikelansicht die SelectLine-Rohdaten; der API Tester ist auf lesende Abfragen beschränkt
- Demo-Modus mit Beispieldaten zum Ausprobieren ohne SelectLine-Server
