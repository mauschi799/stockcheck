/**
 * Stündlicher Abgleich der Verkaufsscheine mit SelectLine (nur lesend).
 *
 * Eine Seriennummer gilt als verkauft, sobald sie in keinem Lager mehr im Bestand ist.
 * Dann wird zusätzlich der Beleg gesucht (Rechnung, Lieferschein, Kassenbeleg), mit dem sie
 * abgebucht wurde. Scheine ohne Seriennummer lassen sich nicht sicher zuordnen und werden übersprungen.
 */
const Verkaufsschein = require('../models/Verkaufsschein');
const sl = require('./selectlineService');

const STUNDEN = Math.max(0.25, parseFloat(process.env.SELECTLINE_ABGLEICH_STUNDEN || '1'));
const MAX_ALTER_TAGE = 180;

let _laeuft = false;
let _letzter = null; // { gestartetAm, beendetAm, geprueft, verkauft, fehler }
let _timer = null;

const snPositionen = (s) => s.positionen.filter(p => p.seriennummer && p.artikelnummer);

/** Prüft einen Verkaufsschein und speichert das Ergebnis. Gibt den neuen Status zurück. */
const pruefeSchein = async (schein, { fresh = true } = {}) => {
  const pos = snPositionen(schein);
  if (!pos.length || schein.storniert) return null;

  const alt = new Map((schein.abgleich?.serien || []).map(x => [x.seriennummer, x]));
  const bestaende = new Map();
  const serien = [];
  for (const p of pos) {
    const vorher = alt.get(p.seriennummer);
    if (vorher?.verkauft) { serien.push(vorher); continue; } // einmal verkauft bleibt verkauft
    if (!bestaende.has(p.artikelnummer)) bestaende.set(p.artikelnummer, await sl.getStock(p.artikelnummer, { fresh }));
    const { lager } = bestaende.get(p.artikelnummer);
    const sn = p.seriennummer.trim().toUpperCase();
    const imBestand = lager.some(l => l.positionen.some(x => String(x.seriennummer || '').trim().toUpperCase() === sn));
    let beleg = null;
    if (!imBestand) beleg = await sl.findeVerkaufsbeleg(p.artikelnummer, p.seriennummer, schein.datum).catch(() => null);
    // Nur als verkauft werten, wenn die Nummer nachweislich im Bestand war (beim Erfassen aus dem
    // Lager gewählt oder bei einem früheren Abgleich gesehen) – oder ein Beleg sie belegt.
    // So wird eine vertippte Seriennummer nicht fälschlich als verkauft angezeigt.
    const gesehen = imBestand || !!vorher?.gesehen || !!p.lagerNr;
    serien.push({
      seriennummer: p.seriennummer, artikelnummer: p.artikelnummer, gesehen,
      verkauft: !imBestand && (gesehen || !!beleg),
      beleg: beleg?.nummer || null, belegArt: beleg?.art || null, belegDatum: beleg?.datum ? new Date(beleg.datum) : null,
    });
  }
  const anzahl = serien.filter(x => x.verkauft).length;
  const status = anzahl === 0 ? 'offen' : anzahl === serien.length ? 'verkauft' : 'teilweise';
  const jetzt = new Date();
  const update = {
    'abgleich.status': status, 'abgleich.geprueftAm': jetzt, 'abgleich.serien': serien,
    'abgleich.verkauftAm': status === 'verkauft' ? (schein.abgleich?.verkauftAm || jetzt) : null,
  };
  await Verkaufsschein.updateOne({ _id: schein._id }, { $set: update });
  return { status, serien, geprueftAm: jetzt, verkauftAm: update['abgleich.verkauftAm'] };
};

/** Alle offenen Scheine mit Seriennummer der letzten Monate prüfen. */
const abgleichen = async (ausgeloestVon = 'automatisch') => {
  if (_laeuft) return { gestartet: false };
  _laeuft = true;
  const lauf = { gestartetAm: new Date(), ausgeloestVon, geprueft: 0, verkauft: 0, fehler: 0 };
  try {
    const seit = new Date(Date.now() - MAX_ALTER_TAGE * 86400_000);
    const scheine = await Verkaufsschein.find({
      storniert: { $ne: true },
      datum: { $gte: seit },
      'positionen.seriennummer': { $nin: [null, ''] },
      'abgleich.status': { $ne: 'verkauft' },
    }).lean();
    for (const s of scheine) {
      try {
        const r = await pruefeSchein(s);
        lauf.geprueft++;
        if (r?.status === 'verkauft' && s.abgleich?.status !== 'verkauft') lauf.verkauft++;
      } catch (err) {
        lauf.fehler++;
        console.warn(`[Abgleich] ${s.nummer}: ${err.message}`);
      }
    }
    console.log(`[Abgleich] ${lauf.geprueft} Verkaufsscheine geprüft, ${lauf.verkauft} neu verkauft${lauf.fehler ? `, ${lauf.fehler} Fehler` : ''}`);
  } finally {
    lauf.beendetAm = new Date();
    _letzter = lauf;
    _laeuft = false;
  }
  return { gestartet: true, ...lauf };
};

const status = () => ({ intervallStunden: STUNDEN, laeuft: _laeuft, letzter: _letzter });

const init = () => {
  if (_timer) clearInterval(_timer);
  setTimeout(() => abgleichen('Serverstart').catch(() => {}), 60_000).unref?.();
  _timer = setInterval(() => abgleichen().catch(() => {}), STUNDEN * 3600_000);
  _timer.unref?.();
  console.log(`[Abgleich] Verkaufsscheine werden alle ${STUNDEN} h mit SelectLine abgeglichen`);
};

module.exports = { init, abgleichen, pruefeSchein, status };
