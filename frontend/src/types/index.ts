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
}

export interface Kurzbestand {
  bestand: number | null;
  verfuegbar: number | null;
  lagerAnzahl: number | null;
  fehler?: boolean;
}

export type Suchtreffer = Artikel & Kurzbestand;

export interface LagerBestand {
  lagerNr: string;
  lagerName: string | null;
  lagerplatz: string | null;
  bestand: number | null;
  reserviert: number | null;
  bestellt: number | null;
  verfuegbar: number | null;
  mindestbestand: number | null;
}

export interface ArtikelBestand {
  artikel: Artikel;
  lager: LagerBestand[];
  summe: { bestand: number | null; reserviert: number | null; bestellt: number | null; verfuegbar: number | null };
  eingeschraenkt: boolean;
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
