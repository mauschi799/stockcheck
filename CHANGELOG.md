# Changelog

Jede ausgelieferte Version bekommt einen Eintrag. Die App liest diese Datei unter
**Einstellungen → Application** und zeigt dort, was ein verfügbares Update ändert.

Format: `## [Version] - Datum`, darunter optional `### Kategorie` und Stichpunkte mit `- `.

## [1.0.0] - 2026-12-14

### Neu
- Mitarbeiterportal zur Abfrage der Warenbestände aus SelectLine, im Stil und mit dem Gerüst des Orderdesk (PIN-Anmeldung, Whitelabel, Benutzerverwaltung, Audit-Log, Update unter Application)
- Bestandsabfrage: Suche nach Artikelnummer, Bezeichnung oder EAN; jeder Treffer zeigt sofort den verfügbaren Bestand mit Ampel (verfügbar / knapp / nicht verfügbar)
- Artikelansicht: Bestand, Reserviert, Bestellt und Verfügbar je Lager und als Summe, mit Uhrzeit der Abfrage und Button „Aktualisieren“ für den Live-Stand aus SelectLine
- Merkliste: Häufig geprüfte Artikel merken und ihre Bestände auf einen Blick sehen
- Benutzerverwaltung: Rollen Mitarbeiter und Administrator; Mitarbeitern lassen sich einzelne Lager freigeben (z. B. nur die eigene Filiale)
- Administratoren sehen in der Artikelansicht die SelectLine-Rohdaten; der API Tester ist auf lesende Abfragen beschränkt
- Demo-Modus mit Beispieldaten zum Ausprobieren ohne SelectLine-Server
