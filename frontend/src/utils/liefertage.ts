/**
 * Liefertage: frühestens heute + 7 Tage, nie am Wochenende oder an einem Feiertag in Rheinland-Pfalz.
 * Gleiche Regeln wie im Backend (backend/src/utils/liefertage.js).
 */
export const VORLAUF_TAGE = 7;

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const ausIso = (t: string) => { const [j, m, d] = t.split('-').map(Number); return new Date(j, m - 1, d); };
export const plusTage = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// Ostersonntag (Gauß/Meeus)
function ostern(j: number) {
  const a = j % 19, b = Math.floor(j / 100), c = j % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31), tag = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(j, monat - 1, tag);
}

const _cache = new Map<number, Map<string, string>>();
/** Gesetzliche Feiertage in Rheinland-Pfalz: Datum (JJJJ-MM-TT) → Name */
export function feiertageRlp(j: number): Map<string, string> {
  const hit = _cache.get(j);
  if (hit) return hit;
  const o = ostern(j);
  const liste: [Date, string][] = [
    [new Date(j, 0, 1), 'Neujahr'],
    [plusTage(o, -2), 'Karfreitag'],
    [plusTage(o, 1), 'Ostermontag'],
    [new Date(j, 4, 1), 'Tag der Arbeit'],
    [plusTage(o, 39), 'Christi Himmelfahrt'],
    [plusTage(o, 50), 'Pfingstmontag'],
    [plusTage(o, 60), 'Fronleichnam'],
    [new Date(j, 9, 3), 'Tag der Deutschen Einheit'],
    [new Date(j, 10, 1), 'Allerheiligen'],
    [new Date(j, 11, 25), '1. Weihnachtstag'],
    [new Date(j, 11, 26), '2. Weihnachtstag'],
  ];
  const map = new Map(liste.map(([d, n]) => [iso(d), n]));
  _cache.set(j, map);
  return map;
}

/** Grund, warum an dem Tag nicht geliefert wird (Wochenende/Feiertag), sonst null */
export function keinLiefertag(d: Date): string | null {
  const f = feiertageRlp(d.getFullYear()).get(iso(d));
  if (f) return f;
  if (d.getDay() === 6) return 'Samstag';
  if (d.getDay() === 0) return 'Sonntag';
  return null;
}

export const heuteIso = () => iso(new Date());
/** Frühester möglicher Liefertag: heute + 7 Tage, sonst der nächste Werktag danach */
export function fruehesterLiefertag(heute = new Date()): string {
  let d = plusTage(heute, VORLAUF_TAGE);
  while (keinLiefertag(d)) d = plusTage(d, 1);
  return iso(d);
}
export const istLiefertag = (t: string) => t >= fruehesterLiefertag() && !keinLiefertag(ausIso(t));
export { iso as alsIso };
