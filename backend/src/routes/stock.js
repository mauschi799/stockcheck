/**
 * /api/stock – Bestandsabfrage aus SelectLine (nur lesend)
 */
const express = require('express');
const User = require('../models/User');
const { auth, requireRole } = require('../middleware/auth');
const sl = require('../services/selectlineService');
const artikelIndex = require('../services/artikelIndex');
const aktionen = require('../services/aktionen');
const fuzzy = require('../services/fuzzySearch');

// Stammdaten für Aktionsrabatte: Artikelgruppe und Hersteller bevorzugt live aus SelectLine,
// sonst aus dem Artikelindex
const stammFuer = (nr, artikel) => {
  const st = artikelIndex.stamm(nr) || {};
  return {
    ...st, artikelnummer: nr,
    gruppeNr: artikel?.gruppeNr ?? st.gruppeNr ?? null,
    hersteller: artikel?.hersteller ?? st.hersteller ?? null,
  };
};

const router = express.Router();
router.use(auth);

// Lager, die bei Abfragen aufgetaucht sind: Auswahlliste in der Benutzerverwaltung
const bekannteLager = new Map(); // lagerNr -> lagerName
const merkeLager = (lager) => lager.forEach(l => {
  if (l.lagerNr && (!bekannteLager.has(l.lagerNr) || l.lagerName)) bekannteLager.set(l.lagerNr, l.lagerName || bekannteLager.get(l.lagerNr) || null);
});

// Mitarbeiter mit Lager-Einschränkung sehen nur ihre Lager; Administratoren alles
const sichtbar = (user, lager) => {
  if (user.role === 'administrator' || !user.lager?.length) return lager;
  const erlaubt = new Set(user.lager.map(String));
  return lager.filter(l => erlaubt.has(String(l.lagerNr)));
};

const summe = (lager, feld) => {
  const werte = lager.map(l => l[feld]).filter(v => v !== null && v !== undefined);
  return werte.length ? werte.reduce((a, b) => a + b, 0) : null;
};

const fehler = (res, err) => {
  console.warn('[stock]', err.message);
  const offline = /ECONNREFUSED|ETIMEDOUT|ENOTFOUND|timeout|nicht konfiguriert/i.test(err.message);
  res.status(offline ? 503 : 502).json({
    message: offline
      ? 'SelectLine ist gerade nicht erreichbar. Bitte später erneut versuchen.'
      : `Abfrage bei SelectLine fehlgeschlagen: ${err.message}`,
  });
};

// Führt fn für alle Elemente mit begrenzter Parallelität aus (SelectLine nicht überlasten)
const mapLimit = async (items, limit, fn) => {
  const out = new Array(items.length);
  let i = 0;
  const worker = async () => { while (i < items.length) { const idx = i++; out[idx] = await fn(items[idx]); } };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
};

const kurzbestand = async (user, nr) => {
  try {
    const { lager, artikel } = await sl.getStock(nr);
    merkeLager(lager);
    const s = sichtbar(user, lager);
    const serien = s.some(l => l.positionen?.some(p => p.seriennummer));
    const preis = artikel?.preis ?? null;
    return { bestand: summe(s, 'bestand'), verfuegbar: summe(s, 'verfuegbar'), lagerAnzahl: s.length, serien,
      preis, aktion: aktionen.preisFuer(nr, preis, stammFuer(nr, artikel)) };
  } catch {
    return { bestand: null, verfuegbar: null, lagerAnzahl: null, fehler: true, aktion: aktionen.preisFuer(nr, null, stammFuer(nr, null)) };
  }
};

// GET /api/stock/search?q=...
router.get('/search', async (req, res) => {
  const term = String(req.query.q || '').trim();
  if (term.length < 2) return res.status(400).json({ message: 'Bitte mindestens 2 Zeichen eingeben' });
  try {
    const { treffer, hinweis, unscharf, quelle } = await artikelIndex.suche(term);
    const begrenzt = treffer.slice(0, 25);
    const bestaende = await mapLimit(begrenzt, 5, a => kurzbestand(req.user, a.artikelnummer));
    res.json({
      treffer: begrenzt.map((a, i) => ({ ...a, ...bestaende[i] })),
      hinweis,
      unscharf,   // true = nur ähnliche Treffer (Tippfehler korrigiert)
      quelle,
      demo: sl.isDemo(),
    });
  } catch (err) { fehler(res, err); }
});

// GET /api/stock/article/:nr?fresh=1
router.get('/article/:nr', async (req, res) => {
  try {
    const data = await sl.getStock(req.params.nr, { fresh: req.query.fresh === '1' });
    if (!data.artikel && data.lager.length === 0) {
      return res.status(404).json({ message: `Artikel ${req.params.nr} wurde in SelectLine nicht gefunden` });
    }
    merkeLager(data.lager);
    const lager = sichtbar(req.user, data.lager)
      .sort((a, b) => String(a.lagerNr).localeCompare(String(b.lagerNr), 'de', { numeric: true }));
    const { _raw, ...artikel } = data.artikel || { artikelnummer: req.params.nr, bezeichnung: '' };
    const istAdmin = req.user.role === 'administrator';
    const eingeschraenkt = !istAdmin && (req.user.lager?.length || 0) > 0;
    const kz = artikel.kennzahlen || {};
    res.json({
      artikel,
      lager,
      summe: {
        bestand:    summe(lager, 'bestand'),
        // Reserviert/Bestellt führt SelectLine oft nur am Artikel, nicht je Lager.
        // Bei eingeschränkten Mitarbeitern nur Lagerwerte zeigen (Artikelwerte gelten für alle Lager).
        reserviert: summe(lager, 'reserviert') ?? (eingeschraenkt ? null : kz.reserviert ?? null),
        bestellt:   summe(lager, 'bestellt') ?? (eingeschraenkt ? null : kz.bestellt ?? null),
        gepackt:    summe(lager, 'gepackt') ?? (eingeschraenkt ? null : kz.gepackt ?? null),
        verfuegbar: summe(lager, 'reserviert') === null && !eingeschraenkt && kz.reserviert != null && summe(lager, 'bestand') !== null
          ? summe(lager, 'bestand') - kz.reserviert
          : summe(lager, 'verfuegbar'),
      },
      // Weitere Kennzahlen vom Artikel (gelten über alle Lager)
      kennzahlen: eingeschraenkt ? {} : { produktion: kz.produktion ?? null, gesperrt: kz.gesperrt ?? null },
      eingeschraenkt,
      // Aktionspreis (nur in Stockcheck), solange eine Aktion läuft
      aktion: aktionen.preisFuer(artikel.artikelnummer || req.params.nr, artikel.preis ?? null, stammFuer(artikel.artikelnummer || req.params.nr, artikel)),
      abgerufenAm: data.abgerufenAm,
      demo: sl.isDemo(),
      // Rohdaten nur für Administratoren: zum Prüfen der Feldzuordnung
      ...(istAdmin && { rohdaten: { artikel: _raw || null, bestaende: data.raw } }),
    });
  } catch (err) { fehler(res, err); }
});

// GET /api/stock/aktion/info – läuft gerade eine Aktion?
router.get('/aktion/info', (req, res) => {
  res.json({ aktion: aktionen.info(aktionen.aktiv()) });
});

// GET /api/stock/aktion?q=... – nur die Artikel aus der Aktionsliste (mit Bestand und Preis).
// Pauschal reduziertes Zubehör gehört nicht dazu, es zeigt den Aktionspreis nur am Artikel.
router.get('/aktion', async (req, res) => {
  const a = aktionen.aktiv();
  if (!a) return res.json({ aktion: null, treffer: [], gesamt: 0 });
  const term = String(req.query.q || '').trim();
  try {
    let liste = a.artikel.map(x => {
      const st = artikelIndex.stamm(x.artikelnummer);
      return { artikelnummer: x.artikelnummer, bezeichnung: st?.bezeichnung || x.bezeichnung, zusatz: st?.zusatz || null,
        einheit: st?.einheit || 'Stk', ean: st?.ean || null, marke: x.hersteller || null };
    });
    const gesamt = liste.length;
    if (term) {
      // Suche nur unter den Aktionsartikeln (fehlertolerant wie die normale Suche; Marke mit durchsuchen)
      const idx = fuzzy.buildIndex(liste.map(x => ({ ...x, zusatz: [x.zusatz, x.marke].filter(Boolean).join(' ') || null })));
      const nrn = new Set(fuzzy.search(idx, term, { limit: 200 }).treffer.map(t => t.artikel.artikelnummer));
      liste = liste.filter(x => nrn.has(x.artikelnummer));
    }
    liste.sort((x, y) => String(x.marke).localeCompare(String(y.marke), 'de') || x.bezeichnung.localeCompare(y.bezeichnung, 'de'));
    const bestaende = await mapLimit(liste, 6, x => kurzbestand(req.user, x.artikelnummer));
    res.json({ aktion: aktionen.info(a), treffer: liste.map((x, i) => ({ ...x, ...bestaende[i] })), gesamt, demo: sl.isDemo() });
  } catch (err) { fehler(res, err); }
});

// GET /api/stock/lager – bisher gesehene Lager (für die Benutzerverwaltung)
router.get('/lager', requireRole('administrator'), (req, res) => {
  res.json([...bekannteLager.entries()]
    .map(([lagerNr, lagerName]) => ({ lagerNr, lagerName }))
    .sort((a, b) => a.lagerNr.localeCompare(b.lagerNr, 'de', { numeric: true })));
});

// GET /api/stock/test – Verbindung zu SelectLine prüfen
router.get('/test', requireRole('administrator'), async (req, res) => {
  try { res.json(await sl.testConnection()); }
  catch (err) { res.json({ connected: false, message: err.message }); }
});

// GET /api/stock/index – Stand des Artikelindex (Admin)
router.get('/index', requireRole('administrator'), async (req, res) => {
  res.json(await artikelIndex.status());
});

// POST /api/stock/index/sync – Artikel jetzt abgleichen (Admin)
router.post('/index/sync', requireRole('administrator'), async (req, res) => {
  const r = await artikelIndex.sync(req.user.name);
  res.status(r.gestartet ? 202 : 409).json(r);
});

// ── Merkliste ────────────────────────────────────────────────────────────────
// GET /api/stock/favoriten – Merkliste inkl. aktuellem Bestand
router.get('/favoriten', async (req, res) => {
  const user = await User.findById(req.user._id);
  const favs = user.favoriten || [];
  if (req.query.ohneBestand === '1') return res.json(favs);
  const bestaende = await mapLimit(favs, 5, f => kurzbestand(req.user, f.artikelnummer));
  res.json(favs.map((f, i) => ({ ...f.toObject?.() ?? f, ...bestaende[i] })));
});

// POST /api/stock/favoriten { artikelnummer, bezeichnung }
router.post('/favoriten', async (req, res) => {
  const artikelnummer = String(req.body.artikelnummer || '').trim();
  if (!artikelnummer) return res.status(400).json({ message: 'Artikelnummer fehlt' });
  const user = await User.findById(req.user._id);
  if (!user.favoriten.some(f => f.artikelnummer === artikelnummer)) {
    if (user.favoriten.length >= 100) return res.status(400).json({ message: 'Die Merkliste ist voll (max. 100 Artikel)' });
    user.favoriten.push({ artikelnummer, bezeichnung: String(req.body.bezeichnung || '').slice(0, 200) });
    await user.save();
  }
  res.json(user.favoriten);
});

// DELETE /api/stock/favoriten/:nr
router.delete('/favoriten/:nr', async (req, res) => {
  const user = await User.findById(req.user._id);
  user.favoriten = user.favoriten.filter(f => f.artikelnummer !== req.params.nr);
  await user.save();
  res.json(user.favoriten);
});

module.exports = router;
