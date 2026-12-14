# Changelog

Jede ausgelieferte Version bekommt einen Eintrag. Die App liest diese Datei unter
**Einstellungen → Application** und zeigt dort, was ein verfügbares Update ändert.

Format: `## [Version] - Datum`, darunter optional `### Kategorie` und Stichpunkte mit `- `.

## [1.7.2] - 2026-12-14

### Behoben
- Verkaufsscheine ließen sich auf manchen Geräten nicht stornieren, weil die Sicherheitsabfrage des Browsers dort nicht erscheint. Die Rückfrage „Wirklich stornieren?“ steht jetzt direkt auf der Seite

## [1.7.1] - 2026-12-14

### Geändert
- Die Lieferzone richtet sich nach dem Umkreis (Luftlinie) ab Bengel. Straßenkilometer gibt es nur noch, wenn ein Routenplaner eingerichtet ist
- Lieferzonen: 108110 bis 10 km, 108130 bis 30 km, 108150 bis 50 km, darüber 108199 ohne Preis
- Der Aufbau wird mit der Artikelnummer 109110 eingefügt

## [1.7.0] - 2026-12-14

### Geändert
- Die Lieferzone richtet sich jetzt nach den Straßenkilometern ab Bengel statt nach der Luftlinie (z. B. Traben-Trarbach 13 km statt 8 km, Koblenz 95 km statt 53 km)
- Ist kein Routenplaner eingerichtet oder nicht erreichbar, wird wie bisher die Luftlinie genommen und im Formular darauf hingewiesen, die Zone zu prüfen

## [1.6.0] - 2026-12-14

### Neu
- Wunschtermin für Lieferungen: Bei einer Lieferung kann ein Wunschtermin und ein kurzer Hinweis (z. B. „vormittags“) eingetragen werden
- Ohne Wunschtermin steht auf dem Verkaufsschein „Lieferung voraussichtlich innerhalb der nächsten 4 Wochen“

## [1.5.1] - 2026-12-14

### Geändert
- Verkaufsschein in einer einheitlichen, gut lesbaren Schrift (Carlito, sieht aus wie Calibri), auf Tablet, Smartphone, PC und im Ausdruck gleich. Artikel- und Seriennummern stehen nicht mehr in Schreibmaschinenschrift
- Der Druckdialog öffnet sich erst, wenn die Schrift geladen ist

## [1.5.0] - 2026-12-14

### Neu
- Lieferung auf dem Verkaufsschein: Sobald ein Artikel geliefert wird, ermittelt Stockcheck aus PLZ und Ort die Entfernung (Luftlinie ab Bengel) und fügt die passende Lieferpauschale als eigene Position ein: 108110 bis 10 km, 108130 bis 30 km, 108160 bis 60 km, Preis aus SelectLine
- Weiter als 60 km: Es wird 108199 ohne Preis eingefügt. Der Verkäufer trägt den Lieferpreis selbst ein und sieht dabei die Preise der drei Lieferzonen zur Orientierung
- Die Lieferzone lässt sich von Hand wählen, z. B. wenn ein Ort nicht gefunden wird
- Aufbau als eigene Position mit Pauschale 80,00 € (Haken „Aufbau“ oder „Aufbau hinzufügen“)
- Liefer- und Aufbaupreis sind wie alle Preise vom Verkäufer änderbar und stehen auf dem Ausdruck, die Lieferung mit der ungefähren Entfernung

### Geändert
- Ein Verkaufsschein mit Lieferposition lässt sich erst speichern, wenn ein Lieferpreis eingetragen ist

## [1.4.0] - 2026-12-14

### Neu
- Verkaufsschein mit Preisen: Der Verkaufspreis wird aus SelectLine übernommen (brutto inkl. MwSt.; führt SelectLine nur den Nettopreis, wird mit dem Steuersatz des Artikels hochgerechnet)
- Der Verkäufer kann jeden Preis überschreiben. Ein geänderter Preis ist markiert, der SelectLine-Preis steht daneben und lässt sich mit „zurücksetzen“ wiederherstellen
- Freie Positionen können einen eigenen Preis bekommen
- Gesamtsumme im Formular und auf dem Ausdruck; auf dem Ausdruck neue Spalte „Preis €“ (bei mehreren Stück mit Einzelpreis)

## [1.3.2] - 2026-12-14

### Geändert
- Verkaufsschein: Auf dem Ausdruck steht oben rechts das Maxgas-Logo. Unter Whitelabel → Drucklogo kann es weiterhin durch ein anderes ersetzt werden

## [1.3.1] - 2026-12-14

### Geändert
- Verkaufsschein: Im Feld Seriennummer und auf dem Ausdruck steht nur noch die Seriennummer selbst, ohne Lager und Bemerkung. Die Auswahlliste ist nach Lagern gruppiert

## [1.3.0] - 2026-12-14

### Neu
- Verkaufsschein: neuer Menüpunkt „Verkaufsschein“, um einen Auftragszettel für die Kasse zu schreiben und auszudrucken. Der Ausdruck ist aufgebaut wie das bisherige Formular „Grillverkauf“ (Adresse, Telefon, Artikel, bitte ankreuzen: Abholung / Lieferung / mitgenommen / bezahlt, im Haus, Kunde informiert, Abgeholt/Geliefert, Aufbau, Karton)
- Direkt aus der Bestandsansicht: Knopf „Verkaufsschein“ am Artikel und „Verkaufen“ an jeder einzelnen Seriennummer – Artikel, Seriennummer, Lager und Bemerkung sind dann schon eingetragen
- Weitere Artikel (z. B. Grillzubehör) per Suche hinzufügen, auch mit Tippfehlern, oder als freie Position ohne SelectLine-Artikel; mit Menge
- Bei Seriennummern-Artikeln Auswahl aus den Seriennummern, die gerade im Bestand sind
- Warnung, wenn eine Seriennummer schon auf einem anderen Verkaufsschein steht
- Pflichtfelder: Vor- und Nachname immer; Straße, PLZ/Ort und Telefon nur, wenn ein Artikel geliefert wird. Je Artikel muss Abholung, Lieferung oder mitgenommen gewählt werden
- Liste aller Verkaufsscheine mit Suche nach Nummer, Kunde, Telefon, Seriennummer oder Artikel; fortlaufende Nummern je Jahr (z. B. 2026-0001)
- Verkaufsscheine können geändert und storniert werden (vom Ersteller oder einem Administrator); alles steht im Audit-Log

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
