# Stockcheck – Bestandsabfrage aus SelectLine

> Mitarbeiterportal zur Abfrage der Warenbestände aus SelectLine. Gleiches Gerüst und gleicher
> Stil wie der [Orderdesk](https://github.com/mauschi799/orderdesk): MERN-Stack, PIN-Login,
> Whitelabel, Benutzerverwaltung, Audit-Log und Update per Button unter **Application**.

Stockcheck **liest nur** aus SelectLine und schreibt nie zurück.

---

## Funktionen

- **Bestandsabfrage**: Suche nach Artikelnummer, Bezeichnung oder EAN. Jeder Treffer zeigt gleich
  den verfügbaren Bestand mit Ampel.
- **Seriennummern & Chargen**: je Lager die einzelnen Seriennummern/Chargen mit Bemerkung aus SelectLine,
  B-Ware/Beschädigungen hervorgehoben, filterbar.
- **Verkaufsschein**: Auftragszettel für die Kasse (A4-Druck im Layout des Formulars „Grillverkauf“),
  direkt aus Artikel oder Seriennummer, mit Zubehör, Pflichtadresse bei Lieferung, Storno.
  Preise brutto aus SelectLine (Netto-VK × MwSt., Standard `MWST_SATZ=19`), vom Verkäufer überschreibbar.
  Aufbau als Pauschale (Artikel 109110, Preis aus SelectLine; `AUFBAU_PREIS` nur als Ersatz). Bei Lieferung wird der Umkreis (Luftlinie) vom Standort
  Bengel zum Kundenort ermittelt und die Lieferzone eingefügt (`LIEFERZONEN=10:108110,30:108130,50:108150`, darüber
  `LIEFERUNG_WEITER_ARTIKEL=108199` ohne Preis). Für die Ortsbestimmung geht nur „PLZ Ort“ an
  OpenStreetMap Nominatim (gedrosselt, Orte werden in MongoDB zwischengespeichert); der Server braucht dafür
  Internetzugang. Ohne Treffer wählt der Verkäufer die Zone von Hand. Optional rechnet Stockcheck mit
  Straßenkilometern, wenn `ORS_API_KEY` (openrouteservice) oder `OSRM_URL` gesetzt ist.
  Wird nur in Stockcheck gespeichert, nicht in SelectLine.
- **Intelligente Suche**: verzeiht Tippfehler, vertauschte Buchstaben und ähnlich klingende Schreibweisen
  (Damerau-Levenshtein + Kölner Phonetik), versteht Umlaute und „11kg“ = „11 kg“. Zahlen werden nie
  unscharf verglichen.
- **Artikelansicht**: Bestand, Reserviert, Bestellt und Verfügbar je Lager plus Summe, Zeitpunkt der
  Abfrage und „Aktualisieren“ (umgeht den 30-Sekunden-Cache).
- **Merkliste** je Benutzer für häufig geprüfte Artikel.
- **Lager-Freigabe**: Mitarbeitern können einzelne SelectLine-Lager zugewiesen werden. Sie sehen dann
  nur deren Bestände. Ohne Auswahl sehen sie alle Lager.
- **Admin-Werkzeuge**: SelectLine-Rohdaten in der Artikelansicht, API Tester (nur GET),
  Audit-Log, Whitelabel, Versions- und Update-Anzeige.
- **Demo-Modus** (`SELECTLINE_DEMO=true`) mit Beispielartikeln, ohne SelectLine-Server.

### Rollen

| Aktion                     | Administrator | Mitarbeiter |
|----------------------------|:-------------:|:-----------:|
| Bestände abfragen          | ✅ alle Lager | ✅ alle oder freigegebene Lager |
| Merkliste                  | ✅            | ✅          |
| SelectLine-Rohdaten / API Tester | ✅      | ❌          |
| Benutzer, Whitelabel, Updates, Audit-Log | ✅ | ❌     |

---

## SelectLine-Anbindung

Genutzt wird die SelectLine Mobile API (wie im Orderdesk), mit Login per `POST /login`:

| Zweck              | Endpoint |
|--------------------|----------|
| Artikelsuche       | `GET /Articles?filter=...` |
| Lagerbestände      | `GET /ArticleStocks?filter=Number EQ '<ArtNr>'` |

Weil die Mobile API je nach SelectLine-Version unterschiedliche Filter und Feldnamen kennt,
probiert Stockcheck mehrere Varianten durch und merkt sich die erste funktionierende. Das steht im Log
(`[SL] ✓ Teilsuche-Filter`, `[SL] ✓ Bestands-Filter`, `[SL] Bestandsfelder: ...`).

**Erstinbetriebnahme prüfen:** Als Administrator einen Artikel öffnen und unter
„SelectLine-Rohdaten anzeigen“ kontrollieren, ob Lager, Bestand, Reserviert usw. richtig zugeordnet
sind. Fehlt ein Feld, wird die Zuordnung in `mapStock` / `mapArticle` in
`backend/src/services/selectlineService.js` ergänzt.

### Artikelindex

Die Mobile API kann keine unscharfe Suche und liefert nur etwa 10 Treffer pro Abfrage. Stockcheck hält
deshalb eine lokale Kopie der **Artikelstammdaten** (Nummer, Bezeichnung, EAN, Einheit, Gruppe) in
MongoDB und sucht darin fehlertolerant. **Bestände werden nicht gespeichert**, sie kommen immer live aus
SelectLine.

- Abgleich beim Serverstart (falls älter als das Intervall), danach alle `ARTIKEL_SYNC_STUNDEN` (Standard 1)
  und per Button unter **Verwaltung → SelectLine & Artikel**.
- Beim Abgleich wird per `Number GT '<letzte Nummer>'` durch alle Artikel geblättert.
- Solange der Index leer ist oder ein Artikel darin fehlt, wird direkt in SelectLine gesucht.

Empfehlung: Für Stockcheck einen eigenen SelectLine-API-Benutzer mit reinen Leserechten anlegen.

---

## Schnellstart (Entwicklung)

```bash
cd backend
cp .env.example .env      # SELECTLINE_DEMO=true zum Ausprobieren ohne SelectLine
npm install
npm run seed              # Demo-Benutzer anlegen (löscht vorhandene Benutzer!)
npm run dev               # Port 5000

cd ../frontend
npm install
npm run dev               # http://localhost:3000
```

Demo-Zugänge nach `npm run seed` (nur für die lokale Entwicklung, nie auf dem Server ausführen):

| Benutzername | PIN  | Rolle |
|--------------|------|-------|
| admin        | 1234 | Administrator |
| mitarbeiter  | 2345 | Mitarbeiter (alle Lager) |
| filiale      | 3456 | Mitarbeiter (nur Lager 2) |

---

## Deployment (Docker)

```bash
git clone https://github.com/mauschi799/stockcheck.git
cd stockcheck
./install.sh              # fragt SelectLine-Zugang und ersten Admin ab, baut und startet
```

- Das Portal läuft standardmäßig auf **Port 3001**, damit es neben dem Orderdesk (3000) auf demselben
  Server laufen kann. Läuft Caddy (HTTPS) davor, `FRONTEND_BIND=127.0.0.1` in der `.env` setzen, damit
  der unverschlüsselte Port nicht im Netz offen ist. Das Backend hat keinen Port nach außen, nginx im Frontend-Container leitet `/api`
  intern weiter.
- Wie beim Orderdesk wird das externe Docker-Netz `proxy-net` erwartet
  (einmalig: `docker network create proxy-net`).
- Updates: `./update.sh` oder unter **Einstellungen → Application → Version aktualisieren**.

---

## API

```
POST   /api/auth/login              { username, pin }
GET    /api/stock/search?q=...      Artikelsuche inkl. Kurzbestand
GET    /api/stock/article/:nr       Bestand je Lager (?fresh=1 ohne Cache)
GET    /api/stock/favoriten         Merkliste inkl. Bestand
POST   /api/stock/favoriten         { artikelnummer, bezeichnung }
DELETE /api/stock/favoriten/:nr
GET    /api/stock/lager             bisher gesehene Lager (Admin)
GET    /api/stock/test              SelectLine-Verbindungstest (Admin)
GET    /api/stock/index             Stand des Artikelindex (Admin)
POST   /api/stock/index/sync        Artikel jetzt abgleichen (Admin)
GET    /api/verkaufsscheine         Liste (?q=, ?seite=)
POST   /api/verkaufsscheine         Verkaufsschein anlegen
PUT    /api/verkaufsscheine/:id     ändern (Ersteller/Admin)
POST   /api/verkaufsscheine/:id/storno  stornieren/wiederherstellen
GET    /api/verkaufsscheine/seriennummern?sn=  schon vergebene Seriennummern
GET    /api/verkaufsscheine/konfig  Aufbaupauschale, Lieferzonen mit Preisen
GET    /api/verkaufsscheine/lieferzone?plzOrt=  Entfernung und passende Lieferposition
GET    /api/users ...               Benutzerverwaltung (Admin)
GET    /api/version                 Version / Update-Prüfung
```

---

## Lizenz

Intern – alle Rechte vorbehalten.
