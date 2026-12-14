/**
 * Liefertage: frühestens heute + 7 Tage, nie am Wochenende oder an einem Feiertag in Rheinland-Pfalz.
 * Gleiche Regeln wie im Frontend (frontend/src/utils/liefertage.ts). Gerechnet wird in deutscher Zeit.
 */
const VORLAUF_TAGE = 7;

// Datum als reiner Kalendertag in UTC (keine Zeitzonen-Verschiebungen)
const tag = (j, m, d) => new Date(Date.UTC(j, m, d));
const iso = (d) => d.toISOString().slice(0, 10);
const plusTage = (d, n) => tag(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + n);
const ausIso = (t) => { const [j, m, d] = t.split('-').map(Number); return tag(j, m - 1, d); };

function ostern(j) {
  const a = j % 19, b = Math.floor(j / 100), c = j % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const monat = Math.floor((h + l - 7 * m + 114) / 31), t = ((h + l - 7 * m + 114) % 31) + 1;
  return tag(j, monat - 1, t);
}

function feiertageRlp(j) {
  const o = ostern(j);
  return new Map([
    [tag(j, 0, 1), 'Neujahr'], [plusTage(o, -2), 'Karfreitag'], [plusTage(o, 1), 'Ostermontag'],
    [tag(j, 4, 1), 'Tag der Arbeit'], [plusTage(o, 39), 'Christi Himmelfahrt'], [plusTage(o, 50), 'Pfingstmontag'],
    [plusTage(o, 60), 'Fronleichnam'], [tag(j, 9, 3), 'Tag der Deutschen Einheit'], [tag(j, 10, 1), 'Allerheiligen'],
    [tag(j, 11, 25), '1. Weihnachtstag'], [tag(j, 11, 26), '2. Weihnachtstag'],
  ].map(([d, n]) => [iso(d), n]));
}

function keinLiefertag(d) {
  const f = feiertageRlp(d.getUTCFullYear()).get(iso(d));
  if (f) return f;
  if (d.getUTCDay() === 6) return 'Samstag';
  if (d.getUTCDay() === 0) return 'Sonntag';
  return null;
}

// Heute in deutscher Zeit (der Server läuft in UTC)
const heuteDe = () => ausIso(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date()));

function fruehesterLiefertag(heute = heuteDe()) {
  let d = plusTage(heute, VORLAUF_TAGE);
  while (keinLiefertag(d)) d = plusTage(d, 1);
  return iso(d);
}

/** Fehlermeldung, wenn an dem Tag nicht geliefert werden kann, sonst null */
function pruefeLiefertag(t) {
  const frueh = fruehesterLiefertag();
  if (t < frueh) return `Liefertermin frühestens ${frueh.split('-').reverse().join('.')}`;
  const grund = keinLiefertag(ausIso(t));
  return grund ? `Am ${t.split('-').reverse().join('.')} wird nicht geliefert (${grund})` : null;
}

module.exports = { feiertageRlp, keinLiefertag, fruehesterLiefertag, pruefeLiefertag, VORLAUF_TAGE };
