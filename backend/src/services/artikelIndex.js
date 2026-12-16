/**
 * Lokaler Artikelindex für die fehlertolerante Suche.
 *
 * - Stammdaten (Nummer, Bezeichnung, EAN …) werden regelmäßig aus SelectLine abgeglichen
 *   und in MongoDB gespeichert, damit nach einem Neustart sofort gesucht werden kann.
 * - Die Suche läuft im Speicher (fuzzySearch), Bestände kommen weiterhin live aus SelectLine.
 * - Solange noch kein Index existiert, wird direkt in SelectLine gesucht (ohne Tippfehler-Toleranz).
 */
const Artikel = require('../models/Artikel');
const SyncStatus = require('../models/SyncStatus');
const sl = require('./selectlineService');
const fuzzy = require('./fuzzySearch');

const SYNC_HOURS = Math.max(1, parseFloat(process.env.ARTIKEL_SYNC_STUNDEN || '1'));

let _index = [];        // vorbereiteter Suchindex
let _stamm = new Map(); // Artikelnummer → Stammdaten (für Aktionspreise)
let _count = 0;
let _laeuft = null;     // laufender Abgleich { gestartetAm, geladen }
let _timer = null;

const loadFromDb = async () => {
  const docs = await Artikel.find({ inaktiv: { $ne: true } }).lean();
  _index = fuzzy.buildIndex(docs);
  _stamm = new Map(docs.map(d => [d.artikelnummer, d]));
  _count = docs.length;
  return _count;
};

/** Gleicht alle Artikel mit SelectLine ab. Läuft immer nur einmal gleichzeitig. */
const sync = async (ausgeloestVon = 'automatisch') => {
  if (_laeuft) return { gestartet: false, message: 'Abgleich läuft bereits' };
  const gestartetAm = new Date();
  _laeuft = { gestartetAm, geladen: 0, ausgeloestVon };
  await SyncStatus.updateOne({ _singleton: true }, { $set: { gestartetAm, ausgeloestVon } }, { upsert: true });

  const run = async () => {
    try {
      const { artikel, abfragen, warnungen } = await sl.fetchAllArticles(n => { _laeuft.geladen = n; });
      if (artikel.length === 0) throw new Error('SelectLine hat keine Artikel geliefert');

      const jetzt = new Date();
      // Upsert in Blöcken, danach nicht mehr gelieferte Artikel entfernen
      for (let i = 0; i < artikel.length; i += 500) {
        await Artikel.bulkWrite(artikel.slice(i, i + 500).map(a => ({
          updateOne: {
            filter: { artikelnummer: a.artikelnummer },
            update: { $set: {
              bezeichnung: a.bezeichnung || '', zusatz: a.zusatz || null, einheit: a.einheit || 'Stk',
              ean: a.ean || null, gruppe: a.gruppe != null ? String(a.gruppe) : null,
              gruppeNr: a.gruppeNr != null ? String(a.gruppeNr) : null, hersteller: a.hersteller ? String(a.hersteller) : null,
              inaktiv: !!a.inaktiv, abgeglichenAm: jetzt,
            } },
            upsert: true,
          },
        })), { ordered: false });
      }
      // Nur aufräumen, wenn der Abgleich vollständig war
      if (warnungen.length === 0) await Artikel.deleteMany({ abgeglichenAm: { $lt: jetzt } });

      await loadFromDb();
      const beendetAm = new Date();
      await SyncStatus.updateOne({ _singleton: true }, { $set: {
        beendetAm, erfolgreich: true, anzahl: artikel.length, abfragen,
        dauerMs: beendetAm - gestartetAm, meldung: null, warnungen,
      } }, { upsert: true });
      console.log(`[Index] ✓ ${artikel.length} Artikel abgeglichen (${abfragen} Abfragen, ${Math.round((beendetAm - gestartetAm) / 1000)} s)`);
    } catch (err) {
      const beendetAm = new Date();
      console.warn('[Index] Abgleich fehlgeschlagen:', err.message);
      await SyncStatus.updateOne({ _singleton: true }, { $set: {
        beendetAm, erfolgreich: false, dauerMs: beendetAm - gestartetAm, meldung: err.message, warnungen: [],
      } }, { upsert: true }).catch(() => {});
    } finally {
      _laeuft = null;
    }
  };

  run(); // im Hintergrund – kann bei vielen Artikeln einige Minuten dauern
  return { gestartet: true, message: 'Abgleich gestartet' };
};

const status = async () => {
  const s = await SyncStatus.findOne({ _singleton: true }).lean();
  return {
    anzahl: _count,
    intervallStunden: SYNC_HOURS,
    laeuft: _laeuft ? { gestartetAm: _laeuft.gestartetAm, geladen: _laeuft.geladen, ausgeloestVon: _laeuft.ausgeloestVon } : null,
    letzter: s ? {
      gestartetAm: s.gestartetAm, beendetAm: s.beendetAm, erfolgreich: s.erfolgreich, anzahl: s.anzahl,
      abfragen: s.abfragen, dauerMs: s.dauerMs, ausgeloestVon: s.ausgeloestVon, meldung: s.meldung, warnungen: s.warnungen || [],
    } : null,
  };
};

/**
 * Artikelsuche: lokal fehlertolerant, sonst live in SelectLine.
 * @returns {{ treffer: object[], hinweis: string|null, unscharf: boolean, quelle: 'index'|'selectline' }}
 */
const suche = async (term) => {
  if (_count > 0) {
    const { treffer, unscharf } = fuzzy.search(_index, term, { limit: 25 });
    if (treffer.length > 0) {
      return { treffer: treffer.map(t => t.artikel), unscharf, hinweis: null, quelle: 'index' };
    }
    // Nichts im Index: vielleicht ein ganz neuer Artikel → direkt in SelectLine nachsehen
    const live = await sl.searchArticles(term).catch(() => ({ treffer: [] }));
    return { treffer: live.treffer, unscharf: false, hinweis: null, quelle: 'selectline' };
  }
  const live = await sl.searchArticles(term);
  return {
    ...live,
    unscharf: false,
    quelle: 'selectline',
    hinweis: live.hinweis || 'Der Artikelindex wird noch aufgebaut – bis dahin nur exakte Suche ohne Tippfehler-Erkennung.',
  };
};

/** Beim Serverstart: Index laden, ggf. ersten Abgleich starten, Intervall einrichten. */
const init = async () => {
  const n = await loadFromDb();
  console.log(`[Index] ${n} Artikel aus der Datenbank geladen, Abgleich alle ${SYNC_HOURS} h`);
  const s = await SyncStatus.findOne({ _singleton: true }).lean();
  const alt = !s?.beendetAm || Date.now() - new Date(s.beendetAm).getTime() > SYNC_HOURS * 3600_000;
  // Neue Felder (Artikelgruppe/Hersteller für Aktionsrabatte) noch nicht im Index → sofort abgleichen
  const ohneGruppe = n > 0 && (await Artikel.countDocuments({ gruppeNr: { $exists: false } })) > 0;
  if (n === 0 || alt || ohneGruppe) setTimeout(() => sync('Serverstart'), 3000);
  if (_timer) clearInterval(_timer);
  _timer = setInterval(() => sync('automatisch'), SYNC_HOURS * 3600_000);
  _timer.unref?.();
};

/** Stammdaten eines Artikels aus dem Index (oder null) */
const stamm = (nr) => _stamm.get(nr) || null;

module.exports = { init, sync, status, suche, stamm };
