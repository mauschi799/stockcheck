export type Role = 'administrator' | 'mitarbeiter';

export interface Favorit {
  artikelnummer: string;
  bezeichnung: string;
}

export interface User {
  _id: string;
  name: string;
  username: string;
  role: Role;
  lager: string[];          // sichtbare SelectLine-Lager, leer = alle
  favoriten?: Favorit[];
  isActive: boolean;
  lastLogin?: string;
  createdAt: string;
}

export interface Artikel {
  artikelnummer: string;
  bezeichnung: string;
  zusatz: string | null;
  einheit: string;
  ean: string | null;
  gruppe: string | number | null;
  serienart?: 'seriennummer' | 'charge' | null;
  preis?: number | null;       // Brutto-VK aus SelectLine
  preisNetto?: number | null;
  mwst?: number | null;
}

// Preisaktion (nur in Stockcheck): Streichpreis + gültiger Aktionspreis, brutto
export interface AktionPreis {
  id: string;
  name: string;
  von: string;
  bis: string;
  streichpreis: number;
  preis: number;
  rabattProzent?: number;
  regel?: string;
}
export interface AktionInfo { id: string; name: string; von: string; bis: string }

export interface Kurzbestand {
  bestand: number | null;
  verfuegbar: number | null;
  lagerAnzahl: number | null;
  serien?: boolean;
  fehler?: boolean;
  preis?: number | null;
  aktion?: AktionPreis | null;
}

export type Suchtreffer = Artikel & Kurzbestand;

export interface BestandPosition {
  seriennummer: string | null;
  charge: string | null;
  bemerkung: string | null;
  lagerplatz: string | null;
  bestand: number | null;
  gepackt: number | null;
}

export interface LagerBestand {
  lagerNr: string;
  lagerName: string | null;
  lagerplatz: string | null;
  bestand: number | null;
  reserviert: number | null;
  bestellt: number | null;
  gepackt: number | null;
  verfuegbar: number | null;
  mindestbestand: number | null;
  positionen: BestandPosition[];   // je Seriennummer/Charge bzw. Lagerplatz
}

export interface ArtikelBestand {
  artikel: Artikel;
  lager: LagerBestand[];
  summe: { bestand: number | null; reserviert: number | null; bestellt: number | null; gepackt: number | null; verfuegbar: number | null };
  kennzahlen: { produktion?: number | null; gesperrt?: number | null };
  eingeschraenkt: boolean;
  aktion?: AktionPreis | null;
  abgerufenAm: string;
  demo: boolean;
  rohdaten?: { artikel: any; bestaende: any[] };
}

export interface AuditLog {
  _id: string;
  benutzer: User | string;
  benutzerName: string;
  aktion: string;
  details?: { beschreibung?: string };
  timestamp: string;
}

// ── Verkaufsschein ───────────────────────────────────────────────────────────
export type PositionArt = 'abholung' | 'lieferung' | 'mitgenommen';
// artikel = Ware; lieferung/aufbau = automatisch eingefügte Leistungspositionen
export type PositionTyp = 'artikel' | 'lieferung' | 'aufbau';

export interface VerkaufsPosition {
  artikelnummer: string;
  bezeichnung: string;
  seriennummer: string | null;
  lagerNr: string | null;
  lagerName: string | null;
  bemerkung: string | null;
  menge: number;
  einheit: string;
  typ?: PositionTyp;
  art: PositionArt | null;
  einzelpreis: number | null;      // brutto, vom Verkäufer überschreibbar
  preisSelectLine: number | null;  // Brutto-VK aus SelectLine bei Erfassung (bei Aktion: Aktionspreis)
  streichpreis?: number | null;    // Aktion: Normalpreis (durchgestrichen)
  aktion?: string | null;          // Aktion: Name
}

export interface Kunde {
  name: string;
  zusatz: string;
  strasse: string;
  plzOrt: string;
  telefon: string;
  email: string;
}

export interface Verkaufsschein {
  _id: string;
  nummer: string;
  datum: string;
  kunde: Kunde;
  positionen: VerkaufsPosition[];
  aufbau: boolean;
  karton: boolean;
  aussteller: boolean;
  maengel?: string;
  notiz: string;
  entfernungKm?: number | null;
  wunschtermin?: string | null;   // JJJJ-MM-TT
  terminHinweis?: string;
  storniert: boolean;
  erstelltVon: string;
  erstelltVonName: string;
  createdAt: string;
  updatedAt: string;
  doppelt?: BelegteSerie[];
  abgleich?: VerkaufsAbgleich | null;
}

export interface VerkaufsAbgleichSerie {
  seriennummer: string;
  artikelnummer: string;
  verkauft: boolean;
  gesehen?: boolean;
  beleg?: string | null;       // z. B. „R 482013“
  belegArt?: string | null;    // Rechnung / Lieferschein / Kassenbeleg
  belegDatum?: string | null;
}

export interface VerkaufsAbgleich {
  status: 'offen' | 'teilweise' | 'verkauft' | null;
  geprueftAm?: string | null;
  verkauftAm?: string | null;
  serien: VerkaufsAbgleichSerie[];
}

export interface AdressPruefung {
  status: 'ok' | 'strasse' | 'plz' | 'unbekannt' | 'ungeprueft';
  hinweis?: string | null;
  vorschlag?: string;
  quelle?: string;
}

export interface BelegteSerie {
  seriennummer: string;
  nummer: string;
  datum: string;
  kunde: string;
  id: string;
}

export interface LieferzoneArtikel {
  bisKm: number;
  artikelnummer: string;
  bezeichnung: string;
  preis: number | null;
}

export interface VerkaufsKonfig {
  aufbauPreis: number;
  aufbauBezeichnung: string;
  aufbauArtikelnummer: string;
  standort: string;
  zonen: LieferzoneArtikel[];
  weiter: LieferungWeiter;
}

// Lieferung über die letzte Zone hinaus (108199): kein vorgegebener Preis
export interface LieferungWeiter {
  abKm: number | null;
  artikelnummer: string;
  bezeichnung: string;
  preis: null;
}

export interface LieferzoneErgebnis {
  gefunden: boolean;
  km?: number;
  art?: 'strasse' | 'luftlinie';   // Straßenkilometer oder Luftlinie (Rückfall ohne Routenplaner)
  luftlinieKm?: number;
  hinweis?: string | null;
  ort?: string;
  zone?: LieferzoneArtikel | null;
  weiter?: LieferungWeiter | null;
}
