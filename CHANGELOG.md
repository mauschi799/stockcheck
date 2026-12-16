# Changelog

Jede ausgelieferte Version bekommt einen Eintrag. Die App liest diese Datei unter
**Einstellungen → Application** und zeigt dort, was ein verfügbares Update ändert.

Format: `## [Version] - Datum`, darunter optional `### Kategorie` und Stichpunkte mit `- `.

## [1.7.4] - 2026-12-16

### Neu
- Bebilderte Kurzanleitung für Mitarbeiter: im Menü unter „Anleitung“. Erklärt Suche, Artikelseite, Seriennummern, Aktionspreise, Verkaufsschein, Ausdruck und Stornieren – fürs Handy gemacht.

## [1.7.3] - 2026-12-16

### Geändert
- Verkaufsschein-Ausdruck: Bei Seriennummern wird nur noch die Nummer gedruckt, ohne Zusätze aus SelectLine wie „BE - B-WARE“. In Stockcheck selbst bleiben die Zusätze beim Erfassen sichtbar.
- Verkaufsschein: Neuer Bereich „Zustand der Ware“ mit Karton, Aufbau und Aussteller. Karton ist bei neuen Verkaufsscheinen vorausgewählt; wer Aufbau oder Aussteller ankreuzt, nimmt den Karton-Haken automatisch weg.
- Ausdruck: Statt „Aufbau ja/nein“ und „Karton ja/nein“ steht dort jetzt „Zustand“ mit einer Markierung. Aufbau und Aussteller sind dunkel hervorgehoben.
- Ausdruck bei Ausstellern: Hinweis „Ausstellungsstück – gekauft wie gesehen“ (bekannte Gebrauchsspuren sind im Preis berücksichtigt und später nicht reklamierbar), ein eigenes Unterschriftsfeld für den Kunden und die bekannten Mängel.
- Verkaufsschein: Bei Ausstellern lassen sich die bekannten Mängel schon beim Anlegen eintragen. Bleibt das Feld leer, stehen auf dem Ausdruck zwei Leerzeilen zum Ausfüllen von Hand.

### Behoben
- Stornieren: Die Rückfrage erscheint jetzt als Fenster in der Bildschirmmitte statt ganz unten auf der Seite, wo man sie leicht übersehen hat.

## [1.7.2] - 2026-12-16

### Geändert
- Aktion XXL MEGASALE: Die Napoleon-Modelle, die in der Aktionsliste als Aussteller markiert sind, zeigen keinen Aktionspreis mehr. Reduziert sind dort nur die Ausstellungsstücke, die von Hand ausgezeichnet werden.

## [1.7.1] - 2026-12-16

### Behoben
- Die 20 % auf Grillzubehör von Camp Chef und All'Grill werden sofort angezeigt, auch während der Artikelabgleich noch läuft.

## [1.7.0] - 2026-12-16

### Neu
- Preisaktion XXL MEGASALE (16.12.–20.12.2026): Für die Aktionsgrills gelten in Stockcheck die Aktionspreise aus der Aktionsliste. Der Normalpreis steht rot hinterlegt und durchgestrichen daneben, der Aktionspreis grün hervorgehoben.
- 20 % nur auf Grillzubehör der Lieferanten Camp Chef (The Old Com) und All'Grill (BMS Burger). Zubehör anderer Lieferanten und Grills sind nicht reduziert. Der Kassenpreis erscheint als Streichpreis, der reduzierte Preis grün als gültiger Preis.
- Neuer Menüpunkt „AKTION“ (nur während der Aktion): zeigt alle Artikel aus der Aktionsliste mit Aktionspreis und Bestand. Die Suche dort sucht nur unter diesen Artikeln. Das pauschal reduzierte Zubehör erscheint dort nicht, zeigt seinen Aktionspreis aber überall sonst.
- Hinweis auf die laufende Aktion in der Bestandsabfrage.
- Verkaufsschein: Aktionsartikel bekommen automatisch den Aktionspreis. Auf dem Ausdruck stehen Streichpreis, Aktionspreis und ein Hinweis für die Kasse, die Preise laut Verkaufsschein zu übernehmen.

### Geändert
- Die Aktionspreise gelten nur in Stockcheck; in SelectLine bleiben die normalen Preise unverändert.

## [1.6.1] - 2026-12-16

### Behoben
- Handy: In der Verkaufsschein-Liste stehen Kundenname und Liefertermin jetzt untereinander – der Name ist bei Lieferungen nicht mehr verdeckt.
- Handy: Abholung / Lieferung / Mitnahme passen in die Artikelzeile, die Artikelbezeichnung bekommt eine eigene, volle Zeile.
- iPhone/iPad als App vom Home-Bildschirm: „Drucken“ öffnet den Verkaufsschein im selben Fenster statt in Safari (dort war man nicht angemeldet). „Zurück“ führt wieder zum Verkaufsschein.
- „Lieferpreis bitte festlegen“ erscheint nur noch, wenn wirklich kein Preis eingetragen ist.

### Geändert
- Seitenkopf auf dem Handy kompakter, lange Artikelnamen brechen sauber um.
- Hinweistexte (z. B. „Suchbegriff eingeben …“) sind auf schmalen Bildschirmen mittig und stoßen nicht mehr an den Rand.
- „Neuer Verkaufsschein“ heißt auf dem Handy kurz „Neu“.
- PIN ändern: „Antippen zum Eingeben“ statt „Klicken“.
- Das Menü lässt sich mit der Esc-Taste schließen (iPad-Tastatur, Rechner).

## [Version] - Datum`, darunter optional `### Kategorie` und Stichpunkte mit `- `.

## [1.6.0] - 2026-12-15

### Neu
- Bestandsabfrage: Auf der Artikelseite steht jetzt der Verkaufspreis inkl. MwSt. aus SelectLine.

### Behoben
- Handy: Das Verkaufsschein-Formular war etwas breiter als der Bildschirm und ließ sich seitlich verschieben.
- Handy: Die Speichern-Leiste bleibt einzeilig – „Speichern“ springt beim Prüfen der Adresse nicht mehr nach unten weg und liegt nicht mehr unter der Home-Leiste des iPhones.
- iPhone/Safari: Beim Antippen eines Eingabefelds wird nicht mehr hineingezoomt.
- Hinweisfenster (z. B. „Adresse bitte prüfen“) passen auf kleine Bildschirme, die Buttons bleiben erreichbar.

## [1.5.1] - 2026-12-14

### Geändert
- Ausdruck: Der Liefertermin ist grau hinterlegt und fällt dadurch besser auf.
- Ausdruck: Die Felder zum Abhaken (Bezahlt, Ware im Haus, Kunde informiert, Abgeholt, Geliefert) stehen wieder in eigenen Kacheln.

## [1.5.0] - 2026-12-14

### Neu
- Stockcheck erkennt, wenn die Seriennummer eines Verkaufsscheins in SelectLine abgebucht wurde, und zeigt den Schein als „verkauft“ an – mit Rechnung bzw. Lieferschein, falls gefunden. Im Verkaufsschein lässt sich das mit „Jetzt prüfen“ sofort abfragen.
- Neue Filter in der Liste: „Noch nicht verkauft“ und „Verkauft“.

### Geändert
- Abgleich mit SelectLine jetzt jede Stunde: neue und geänderte Artikel sowie verkaufte Seriennummern. Bestände werden wie bisher bei jedem Öffnen live abgefragt.
- Neuer, aufgeräumter Ausdruck des Verkaufsscheins: Kunde und Angaben nebeneinander, schlichte Artikelliste mit Spalte „Übergabe“, Gesamtsumme darunter.
- Unten auf dem Ausdruck stehen nur noch die passenden Felder zum Abhaken: bei Lieferung „Bezahlt“ und „Geliefert“, bei Abholung „Bezahlt“, „Ware im Haus“, „Kunde informiert“ und „Abgeholt“, bei Mitnahme „Bezahlt“ und „Abgeholt“.
- Die Spalte „bezahlt“ pro Artikel entfällt – bezahlt wird immer der ganze Auftrag.
- „mitgenommen“ heißt jetzt „Mitnahme“.

## [1.4.1] - 2026-12-14

### Geändert
- Node.js wurde von Version 20 (seit April 2026 ohne Sicherheits-Updates) auf die aktuelle Langzeitversion 26 umgestellt (Backend, Oberfläche, Updater). Patch-Updates der Basis-Images werden künftig wöchentlich automatisch eingespielt

## [1.4.0] - 2026-12-14

### Neu
- Anmeldung: Die zuletzt auf dem Gerät angemeldeten Kollegen erscheinen als Kacheln – antippen, PIN eingeben, fertig. Über das × lässt sich jemand vom Gerät entfernen.
- Bestandsabfrage: Die zuletzt angesehenen Artikel stehen auf der Startseite und sind mit einem Antippen wieder offen.
- Verkaufsscheine: Filter „Meine“, „Heute“ und „Lieferungen“; in der Liste stehen jetzt Gesamtbetrag und Wunschtermin.

### Geändert
- Neue Artikel auf dem Verkaufsschein sind auf „Abholung“ vorbelegt; wer „Lieferung“ oder „mitgenommen“ wählt, bekommt das für die weiteren Artikel gleich mit.
- Der Aufbau wird nur noch unter „Sonstiges“ angehakt (der doppelte Link ist entfallen).
- Name, Straße und Ort beginnen auf dem iPad automatisch bei jedem Wort groß.
- Größere Tippflächen für Knöpfe, Häkchen, Löschen und Suchtreffer.

## [1.3.1] - 2026-12-14

### Geändert
- Die Anmeldeseite zeigt keine Demo-Zugangsdaten mehr an (auch die Einstellung dafür ist entfallen).
- Nach 10 falschen PIN-Eingaben wird nur noch der betroffene Benutzer für 15 Minuten gesperrt, nicht mehr alle Geräte gleichzeitig.
- Das Protokoll zeigt jetzt die tatsächliche Geräte-Adresse statt der des Servers.

### Behoben
- Zusätzlicher Schutz der Web-Oberfläche gegen Einbetten in fremde Seiten und eingeschleuste Skripte.
- Fehlermeldungen geben keine internen Details des Servers mehr preis.

## [1.3.0] - 2026-12-14

### Neu
- Adressprüfung beim Speichern: Gibt es die Straße im angegebenen Ort nicht (oder passt die PLZ nicht), erscheint ein Hinweis, die Adresse mit dem Kunden zu prüfen
  - „Ändern“ springt direkt ins Adressfeld, „Adresse korrekt“ speichert trotzdem
  - Bei falscher PLZ wird die richtige vorgeschlagen und kann mit einem Antippen übernommen werden
- Stockcheck lässt sich auf dem iPad über „Teilen → Zum Home-Bildschirm“ wie eine App starten
- Der Liefertermin-Kalender nennt die Feiertage des Monats

### Geändert
- Für iPad 10 und iPad Air optimiert: größere Eingabefelder und Tippflächen, kein automatisches Hineinzoomen beim Antippen von Feldern, kein Doppeltipp-Zoom
- Im Verkaufsschein bleibt die Leiste mit „Speichern“ und der Gesamtsumme immer unten sichtbar

## [1.2.0] - 2026-12-14

### Neu
- Liefertermin über einen eigenen Kalender: frühestens eine Woche nach heute, vorausgewählt ist der früheste mögliche Tag
- Wochenenden und Feiertage in Rheinland-Pfalz sind im Kalender rot markiert und nicht wählbar
- In der Bestandsansicht steht neben jeder Seriennummer, ob sie schon auf einem Verkaufsschein steht (mit Nummer und Kunde, per Klick zu öffnen)

### Geändert
- Der Verkaufsschein wird immer auf genau eine DIN-A4-Seite im Hochformat gedruckt; bei vielen Positionen wird er verkleinert statt auf zwei Seiten verteilt
- Die Druckansicht passt sich auf Smartphone und Tablet der Bildschirmbreite an

## [1.1.1] - 2026-12-14

### Geändert
- Der Aufbau-Preis kommt jetzt aus SelectLine (Artikel 109110) statt aus einer festen Pauschale

## [1.1.0] - 2026-12-14

### Neu
- Verkaufsschein: neues Feld „E-Mail“ bei den Kundendaten, auch auf dem Ausdruck
- Bei einer Lieferung reicht jetzt Telefon **oder** E-Mail, beides ist nicht mehr Pflicht
- Seriennummern zeigen wieder ihre Bemerkung aus SelectLine (z. B. „BE - Ausstellung“)

### Behoben
- Lagerbestand und Seriennummern wurden bei echten SelectLine-Daten nicht angezeigt („kein Lagerbestand geführt“)
- Verkaufspreise kommen jetzt aus SelectLine (Barverkaufs-Preis, brutto), auch für die Lieferpauschalen 108110, 108130 und 108150
- Warengruppe und EAN werden korrekt aus SelectLine übernommen

## [1.0.1] - 2026-12-14

### Geändert
- Lieferpositionen tragen die Zone im Namen, z. B. „Lieferpauschale BBQ (bis 30 km)“ oder „(über 50 km)“, im Formular und auf dem Ausdruck

## [1.0.0] - 2026-12-14

Erste Version von Stockcheck.

### Neu
- Mitarbeiterportal zur Abfrage der Warenbestände aus SelectLine, im Stil und mit dem Gerüst des Orderdesk (PIN-Anmeldung, Whitelabel, Benutzerverwaltung, Audit-Log, Update unter Application)
- Bestandsabfrage: Suche nach Artikelnummer, Bezeichnung oder EAN; jeder Treffer zeigt sofort den verfügbaren Bestand mit Ampel (verfügbar / knapp / nicht verfügbar)
- Intelligente Suche: Artikel werden auch bei Tippfehlern, vertauschten Buchstaben oder ähnlich klingender Schreibweise gefunden (z. B. „drukregler“ → Druckregler); ohne exakten Treffer zeigt sie die ähnlichsten Artikel
- Artikelansicht: Bestand, Reserviert, Bestellt und Verfügbar je Lager und als Summe, mit Uhrzeit der Abfrage und Button „Aktualisieren“ für den Live-Stand aus SelectLine
- Seriennummern und Chargen: Bei Artikeln wie Grills zeigt die Bestandsansicht je Lager jede einzelne Seriennummer mit ihrer Bemerkung aus SelectLine; „B-Ware“, „beschädigt“, „Ausstellung“ usw. sind farbig hervorgehoben und filterbar
- Merkliste: häufig geprüfte Artikel merken und ihre Bestände auf einen Blick sehen
- Benutzerverwaltung: Rollen Mitarbeiter und Administrator; Mitarbeitern lassen sich einzelne Lager freigeben (z. B. nur die eigene Filiale); Einkaufswerte sehen Mitarbeiter nicht
- Seite „SelectLine & Artikel“ für Administratoren: Verbindungstest, Stand des Artikelverzeichnisses, „Jetzt abgleichen“; automatischer Abgleich alle 6 Stunden
- Verkaufsschein: Auftragszettel für die Kasse, aufgebaut wie das Formular „Grillverkauf“ mit Maxgas-Logo, direkt aus dem Artikel oder einer bestimmten Seriennummer oder über den Menüpunkt „Verkaufsschein“
- Verkaufsschein: weitere Artikel wie Grillzubehör per Suche oder als freie Position; Warnung, wenn eine Seriennummer schon auf einem anderen Verkaufsschein steht
- Verkaufsschein: Pflichtfelder Vor- und Nachname, bei Lieferung zusätzlich Straße, PLZ/Ort und Telefon; je Artikel Abholung, Lieferung oder mitgenommen
- Preise brutto aus SelectLine, vom Verkäufer überschreibbar, mit Gesamtsumme im Formular und auf dem Ausdruck
- Aufbau als eigene Position (Artikel 109110, Pauschale 80,00 €)
- Lieferung: Lieferpauschale nach Umkreis ab Bengel automatisch eingefügt (108110 bis 10 km, 108130 bis 30 km, 108150 bis 50 km); darüber 108199, den Preis trägt der Verkäufer ein und sieht dabei die Zonenpreise zur Orientierung
- Lieferung mit optionalem Wunschtermin und Hinweis; ohne Termin steht „Lieferung voraussichtlich innerhalb der nächsten 4 Wochen“ auf dem Schein
- Verkaufsscheine mit fortlaufender Nummer je Jahr, Suche, Bearbeiten, Stornieren und Wiederherstellen; alles steht im Audit-Log
- Einheitliche, gut lesbare Schrift auf dem Verkaufsschein auf Tablet, Smartphone, PC und im Ausdruck
- Demo-Modus mit Beispieldaten zum Ausprobieren ohne SelectLine-Server
