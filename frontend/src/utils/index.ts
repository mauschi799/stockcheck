import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const ROLE_LABELS: Record<string, string> = {
  administrator: 'Administrator',
  mitarbeiter: 'Mitarbeiter',
};

export const formatDate = (date: string | Date) =>
  new Date(date).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

export const formatDateTime = (date: string | Date) =>
  new Date(date).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const formatTime = (date: string | Date) =>
  new Date(date).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

// Mengen: ganze Zahlen ohne, Bruchteile mit bis zu 3 Nachkommastellen
export const formatMenge = (n: number | null | undefined) =>
  n === null || n === undefined ? '–' : n.toLocaleString('de-DE', { maximumFractionDigits: 3 });

export const formatEuro = (n: number | null | undefined) =>
  n === null || n === undefined ? '–' : n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

// Eingabe wie "1.449,00", "1449,5" oder "1449.50" → Zahl (leer → null, ungültig → undefined)
export const parseEuro = (t: string): number | null | undefined => {
  const s = t.replace(/[€\s]/g, '');
  if (!s) return null;
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : undefined;
};

// Ampel für verfügbaren Bestand
export type Ampel = 'leer' | 'knapp' | 'ok' | 'unbekannt';
export const ampel = (verfuegbar: number | null | undefined, mindestbestand?: number | null): Ampel => {
  if (verfuegbar === null || verfuegbar === undefined) return 'unbekannt';
  if (verfuegbar <= 0) return 'leer';
  if (mindestbestand ? verfuegbar < mindestbestand : verfuegbar < 5) return 'knapp';
  return 'ok';
};

export const AMPEL_STYLES: Record<Ampel, { badge: string; dot: string; label: string }> = {
  ok:        { badge: 'bg-green-50 text-green-700 border-green-200', dot: 'bg-green-500', label: 'Verfügbar' },
  knapp:     { badge: 'bg-amber-50 text-amber-700 border-amber-200', dot: 'bg-amber-500', label: 'Knapp' },
  leer:      { badge: 'bg-red-50 text-red-700 border-red-200',       dot: 'bg-red-500',   label: 'Nicht verfügbar' },
  unbekannt: { badge: 'bg-slate-100 text-slate-500 border-slate-200', dot: 'bg-slate-400', label: 'Unbekannt' },
};

export const AKTION_LABELS: Record<string, string> = {
  login: 'Angemeldet',
  logout: 'Abgemeldet',
  benutzer_erstellt: 'Benutzer erstellt',
  benutzer_geaendert: 'Benutzer geändert',
  benutzer_geloescht: 'Benutzer gelöscht',
  verkaufsschein_erstellt: 'Verkaufsschein erstellt',
  verkaufsschein_geaendert: 'Verkaufsschein geändert',
  verkaufsschein_storniert: 'Verkaufsschein storniert',
  system_update: 'System-Update gestartet',
};

export const ART_LABELS: Record<string, string> = {
  abholung: 'Abholung',
  lieferung: 'Lieferung',
  mitgenommen: 'Mitnahme',
};

// Lieferhinweis für Verkaufsscheine ohne Wunschtermin
export const LIEFERZEIT_STANDARD = 'Lieferung voraussichtlich innerhalb der nächsten 4 Wochen';

// "2027-01-12" → "Di., 12.01.2027"
export const formatTermin = (t: string) => {
  const d = new Date(`${t}T12:00:00`);
  return isNaN(d.getTime()) ? t : d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
};

// Druckansicht öffnen: im Browser als neuer Tab. Als App vom Home-Bildschirm (iPhone/iPad)
// würde ein neuer Tab in Safari ohne Anmeldung landen – dort im selben Fenster öffnen.
export const istHomeBildschirmApp = () =>
  (navigator as any).standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches;
export const oeffneDruck = (id: string, navigate: (to: string) => void) => {
  const url = `/verkaufsscheine/${id}/druck`;
  if (istHomeBildschirmApp() || !window.open(url, '_blank')) navigate(url);
};
