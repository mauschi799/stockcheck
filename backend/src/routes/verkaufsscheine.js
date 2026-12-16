/**
 * /api/verkaufsscheine – Verkaufsscheine (Auftragszettel für die Kasse)
 * Werden nur in Stockcheck gespeichert, nichts wird nach SelectLine geschrieben.
 */
const express = require('express');
const Verkaufsschein = require('../models/Verkaufsschein');
const { auth } = require('../middleware/auth');
const { createAuditLog } = require('../services/auditService');
const selectline = require('../services/selectlineService');
const geo = require('../services/geoService');
const { pruefeLiefertag } = require('../utils/liefertage');
const abgleich = require('../services/verkaufsAbgleich');

const router = express.Router();
router.use(auth);

// Preis: leer → null, sonst auf Cent gerundet (Komma oder Punkt erlaubt)
const preis = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const t = String(v).trim();
  // "1.449,00" (deutsch) oder "1449.00"
  const n = typeof v === 'number' ? v : parseFloat(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  return Number.isFinite(n) && n >= 0 && n < 1e7 ? Math.round(n * 100) / 100 : null;
};
const text = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// Eingaben bereinigen und prüfen. Liefert { daten } oder { fehler }.
// vorherTermin: beim Ändern der bisher gespeicherte Wunschtermin (der bleibt gültig, auch wenn er inzwischen zu früh wäre)
function pruefe(body, vorherTermin = null) {
  const k = body.kunde || {};
  const kunde = {
    name: text(k.name, 120), zusatz: text(k.zusatz, 120), strasse: text(k.strasse, 120),
    plzOrt: text(k.plzOrt, 120), telefon: text(k.telefon, 60), email: text(k.email, 120),
  };
  const positionen = (Array.isArray(body.positionen) ? body.positionen : [])
    .map(p => ({
      artikelnummer: text(p.artikelnummer, 60),
      bezeichnung: text(p.bezeichnung, 200),
      seriennummer: text(p.seriennummer, 80) || null,
      lagerNr: p.lagerNr != null ? text(String(p.lagerNr), 20) || null : null,
      lagerName: text(p.lagerName, 80) || null,
      bemerkung: text(p.bemerkung, 200) || null,
      menge: Number(p.menge) > 0 ? Math.min(Number(p.menge), 99999) : 1,
      einheit: text(p.einheit, 20) || 'Stk',
      typ: Verkaufsschein.TYPEN.includes(p.typ) ? p.typ : 'artikel',
      art: Verkaufsschein.ARTEN.includes(p.art) ? p.art : null,
      einzelpreis: preis(p.einzelpreis),
      preisSelectLine: preis(p.preisSelectLine),
      streichpreis: preis(p.streichpreis),
      aktion: text(p.aktion, 60) || null,
    }))
    .filter(p => p.bezeichnung || p.artikelnummer)
    .map(p => ({ ...p, bezeichnung: p.bezeichnung || p.artikelnummer, art: p.typ === 'artikel' ? p.art : null }));

  const fehler = {};
  if (kunde.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(kunde.email)) fehler.email = 'E-Mail-Adresse prüfen';
  if (!kunde.name) fehler.name = 'Vor- und Nachname angeben';
  if (positionen.length === 0) fehler.positionen = 'Mindestens einen Artikel angeben';
  if (positionen.length > 50) fehler.positionen = 'Höchstens 50 Positionen';
  // Wie auf dem Papierformular: je Artikel ankreuzen, wie er zum Kunden kommt
  const ohneArt = positionen.find(p => p.typ === 'artikel' && !p.art);
  if (ohneArt) fehler.art = `Bei „${ohneArt.bezeichnung}“ Abholung, Lieferung oder Mitnahme wählen`;
  const geliefert = positionen.some(p => p.art === 'lieferung' || p.typ === 'lieferung');
  let wunschtermin = null;
  if (geliefert && body.wunschtermin) {
    const t = String(body.wunschtermin).slice(0, 10);
    const d = new Date(`${t}T12:00:00Z`);
    if (/^\d{4}-\d{2}-\d{2}$/.test(t) && !isNaN(d) && d.toISOString().slice(0, 10) === t) {
      // Frühestens heute + 1 Woche, kein Wochenende, kein Feiertag in RLP
      const grund = t === vorherTermin ? null : pruefeLiefertag(t);
      if (grund) fehler.wunschtermin = grund; else wunschtermin = t;
    } else fehler.wunschtermin = 'Wunschtermin ist kein gültiges Datum';
  }
  if (positionen.some(p => p.typ === 'lieferung' && p.einzelpreis === null)) fehler.lieferpreis = 'Bitte einen Lieferpreis eintragen';
  // Bei Lieferung wird die vollständige Adresse gebraucht
  if (positionen.some(p => p.art === 'lieferung' || p.typ === 'lieferung')) {
    if (!kunde.strasse) fehler.strasse = 'Für die Lieferung Straße und Hausnummer angeben';
    if (!kunde.plzOrt) fehler.plzOrt = 'Für die Lieferung PLZ und Ort angeben';
    // Für Rückfragen zur Lieferung: Telefon oder E-Mail (eins von beiden genügt)
    if (!kunde.telefon && !kunde.email) fehler.telefon = 'Für die Lieferung Telefon oder E-Mail angeben';
  }
  if (Object.keys(fehler).length) return { fehler };
  return {
    daten: {
      kunde, positionen,
      aufbau: !!body.aufbau || positionen.some(p => p.typ === 'aufbau'),
      karton: !!body.karton,
      aussteller: !!body.aussteller,
      maengel: body.aussteller ? text(body.maengel, 500) : '',
      notiz: text(body.notiz, 1000),
      wunschtermin,
      terminHinweis: geliefert ? text(body.terminHinweis, 80) : '',
      entfernungKm: Number.isFinite(Number(body.entfernungKm)) && body.entfernungKm !== null && body.entfernungKm !== ''
        ? Math.round(Number(body.entfernungKm) * 10) / 10 : null,
    },
  };
}

const darfAendern = (user, schein) =>
  user.role === 'administrator' || String(schein.erstelltVon) === String(user._id);

// Seriennummern, die schon auf einem (nicht stornierten) Verkaufsschein stehen
async function belegteSerien(seriennummern, ausserId = null) {
  const sn = seriennummern.filter(Boolean);
  if (!sn.length) return [];
  const q = { storniert: false, 'positionen.seriennummer': { $in: sn } };
  if (ausserId) q._id = { $ne: ausserId };
  const scheine = await Verkaufsschein.find(q).select('nummer datum kunde.name positionen.seriennummer').lean();
  const treffer = [];
  for (const s of scheine) for (const p of s.positionen) {
    if (p.seriennummer && sn.includes(p.seriennummer)) treffer.push({ seriennummer: p.seriennummer, nummer: s.nummer, datum: s.datum, kunde: s.kunde.name, id: s._id });
  }
  return treffer;
}

// Beginn des heutigen Tages in Deutschland (unabhängig von der Zeitzone des Servers)
const heuteBeginn = () => {
  const jetzt = new Date();
  const berlin = new Date(jetzt.toLocaleString('en-US', { timeZone: 'Europe/Berlin' }));
  const versatz = jetzt.getTime() - berlin.getTime();
  berlin.setHours(0, 0, 0, 0);
  return new Date(berlin.getTime() + versatz);
};

// GET /api/verkaufsscheine?q=&seite=&ansicht=alle|meine|lieferungen|heute
router.get('/', async (req, res) => {
  try {
    const q = text(req.query.q, 100);
    const filter = {};
    const ansicht = String(req.query.ansicht || 'alle');
    if (ansicht === 'meine') filter.erstelltVon = req.user._id;
    if (ansicht === 'heute') filter.datum = { $gte: heuteBeginn() };
    if (ansicht === 'offen') { filter.storniert = { $ne: true }; filter['abgleich.status'] = { $in: ['offen', 'teilweise'] }; }
    if (ansicht === 'verkauft') filter['abgleich.status'] = 'verkauft';
    if (ansicht === 'lieferungen') {
      filter.storniert = { $ne: true };
      filter.$and = [{ $or: [{ 'positionen.art': 'lieferung' }, { 'positionen.typ': 'lieferung' }] }];
    }
    if (q) {
      const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [
        { nummer: rx }, { 'kunde.name': rx }, { 'kunde.telefon': rx }, { 'kunde.email': rx }, { 'kunde.plzOrt': rx },
        { 'positionen.seriennummer': rx }, { 'positionen.artikelnummer': rx }, { 'positionen.bezeichnung': rx },
      ];
    }
    const seite = Math.max(1, parseInt(req.query.seite) || 1);
    const proSeite = 30;
    const [eintraege, gesamt] = await Promise.all([
      Verkaufsschein.find(filter).sort({ createdAt: -1 }).skip((seite - 1) * proSeite).limit(proSeite).lean(),
      Verkaufsschein.countDocuments(filter),
    ]);
    res.json({ eintraege, gesamt, seite, seiten: Math.max(1, Math.ceil(gesamt / proSeite)) });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// Zone an die SelectLine-Bezeichnung anhängen, falls sie dort nicht schon steht
// (in SelectLine heißen alle Lieferartikel z. B. „Lieferpauschale BBQ“)
const mitZone = (bez, zusatz) => (/\d+\s*km/i.test(bez) ? bez : `${bez} (${zusatz})`);

// Artikel einer Lieferzone mit Bezeichnung und Preis aus SelectLine
async function zonenArtikel(zone) {
  let a = null;
  try { a = await selectline.getArticle(zone.artikelnummer); } catch { /* SelectLine nicht erreichbar */ }
  return {
    bisKm: zone.bisKm,
    artikelnummer: zone.artikelnummer,
    bezeichnung: a?.bezeichnung ? mitZone(a.bezeichnung, `bis ${zone.bisKm} km`) : `Lieferung bis ${zone.bisKm} km`,
    preis: a?.preis ?? null,
  };
}

// Lieferung über die letzte Zone hinaus (108199): Bezeichnung aus SelectLine, Preis bewusst leer
async function weiterArtikel() {
  const nr = geo.weiterArtikel();
  const letzte = geo.lieferzonen().slice(-1)[0];
  const ab = letzte ? letzte.bisKm : null;
  let a = null;
  if (nr) { try { a = await selectline.getArticle(nr); } catch { /* SelectLine nicht erreichbar */ } }
  const bezeichnung = a?.bezeichnung
    ? (ab ? mitZone(a.bezeichnung, `über ${ab} km`) : a.bezeichnung)
    : (ab ? `Lieferung über ${ab} km` : 'Lieferung');
  return { abKm: ab, artikelnummer: nr, bezeichnung, preis: null };
}

const aufbauPreis = () => {
  const n = parseFloat(String(process.env.AUFBAU_PREIS ?? '80').replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : 80;
};

// GET /api/verkaufsscheine/konfig – Aufbaupauschale, Standort, Lieferzonen mit Preisen
// Aufbau: Preis und Bezeichnung aus SelectLine (Artikel 109110); AUFBAU_PREIS nur, falls SelectLine nichts liefert
router.get('/konfig', async (req, res) => {
  try {
    const aufbauNr = process.env.AUFBAU_ARTIKELNUMMER || '109110';
    let aufbau = null;
    try { aufbau = await selectline.getArticle(aufbauNr); } catch { /* SelectLine nicht erreichbar */ }
    res.json({
      aufbauPreis: aufbau?.preis ?? aufbauPreis(),
      aufbauBezeichnung: process.env.AUFBAU_BEZEICHNUNG || aufbau?.bezeichnung || 'Aufbau',
      aufbauArtikelnummer: aufbauNr,
      standort: geo.standort().name,
      zonen: await Promise.all(geo.lieferzonen().map(zonenArtikel)),
      weiter: await weiterArtikel(),
    });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// GET /api/verkaufsscheine/adresse?strasse=&plzOrt= – gibt es die Adresse? (nur Hinweis, Speichern bleibt möglich)
router.get('/adresse', async (req, res) => {
  try { res.json(await geo.pruefeAdresse(text(req.query.strasse, 120), text(req.query.plzOrt, 120))); }
  catch (err) { res.status(500).json({ message: err.message }); }
});

// GET /api/verkaufsscheine/lieferzone?plzOrt=54538 Bengel – Entfernung und passende Lieferposition
router.get('/lieferzone', async (req, res) => {
  const plzOrt = text(req.query.plzOrt, 120);
  if (!plzOrt) return res.status(400).json({ message: 'PLZ und Ort angeben' });
  try {
    const r = await geo.lieferzone(plzOrt);
    if (!r.gefunden) return res.json({ gefunden: false });
    res.json({
      gefunden: true, km: r.km, art: r.art, luftlinieKm: r.luftlinieKm, hinweis: r.hinweis, ort: r.ort,
      zone: r.zone ? await zonenArtikel(r.zone) : null,
      weiter: r.zone ? null : await weiterArtikel(),
    });
  } catch (err) {
    res.status(502).json({ message: 'Entfernung konnte nicht ermittelt werden (Ortsdienst nicht erreichbar)' });
  }
});

// GET /api/verkaufsscheine/seriennummern?sn=a,b – schon vergebene Seriennummern
router.get('/seriennummern', async (req, res) => {
  try {
    const sn = String(req.query.sn || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 200);
    res.json(await belegteSerien(sn, req.query.ausser || null));
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// GET /api/verkaufsscheine/abgleich – Stand des stündlichen SelectLine-Abgleichs
router.get('/abgleich', (req, res) => res.json(abgleich.status()));

router.get('/:id', async (req, res) => {
  try {
    const s = await Verkaufsschein.findById(req.params.id).lean();
    if (!s) return res.status(404).json({ message: 'Verkaufsschein nicht gefunden' });
    res.json(s);
  } catch { res.status(404).json({ message: 'Verkaufsschein nicht gefunden' }); }
});

router.post('/', async (req, res) => {
  try {
    const { daten, fehler } = pruefe(req.body);
    if (fehler) return res.status(400).json({ message: Object.values(fehler)[0], fehler });
    const schein = await Verkaufsschein.create({
      ...daten,
      nummer: await Verkaufsschein.naechsteNummer(),
      erstelltVon: req.user._id,
      erstelltVonName: req.user.name,
    });
    const doppelt = await belegteSerien(daten.positionen.map(p => p.seriennummer), schein._id);
    createAuditLog({
      benutzer: req.user._id, benutzerName: req.user.name, aktion: 'verkaufsschein_erstellt', req,
      details: { beschreibung: `Verkaufsschein ${schein.nummer} für ${daten.kunde.name} erstellt` },
    });
    res.status(201).json({ ...schein.toObject(), doppelt });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// POST /api/verkaufsscheine/:id/abgleich – einen Schein jetzt mit SelectLine abgleichen (nur lesend)
router.post('/:id/abgleich', async (req, res) => {
  try {
    const schein = await Verkaufsschein.findById(req.params.id).lean();
    if (!schein) return res.status(404).json({ message: 'Verkaufsschein nicht gefunden' });
    const r = await abgleich.pruefeSchein(schein);
    if (!r) return res.status(400).json({ message: 'Nur Verkaufsscheine mit Seriennummer lassen sich mit SelectLine abgleichen' });
    res.json(r);
  } catch (err) {
    console.warn('[Abgleich]', err.message);
    res.status(502).json({ message: 'SelectLine ist gerade nicht erreichbar' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const schein = await Verkaufsschein.findById(req.params.id);
    if (!schein) return res.status(404).json({ message: 'Verkaufsschein nicht gefunden' });
    if (!darfAendern(req.user, schein)) return res.status(403).json({ message: 'Nur der Ersteller oder ein Administrator kann den Verkaufsschein ändern' });
    if (schein.storniert) return res.status(409).json({ message: 'Stornierte Verkaufsscheine können nicht geändert werden' });
    const { daten, fehler } = pruefe(req.body, schein.wunschtermin || null);
    if (fehler) return res.status(400).json({ message: Object.values(fehler)[0], fehler });
    const serienVorher = schein.positionen.map(p => p.seriennummer).filter(Boolean).sort().join('|');
    Object.assign(schein, daten);
    // Andere Seriennummern → Abgleich mit SelectLine neu starten
    if (schein.positionen.map(p => p.seriennummer).filter(Boolean).sort().join('|') !== serienVorher) {
      schein.set('abgleich', { status: null, geprueftAm: null, verkauftAm: null, serien: [] });
    }
    await schein.save();
    const doppelt = await belegteSerien(daten.positionen.map(p => p.seriennummer), schein._id);
    createAuditLog({
      benutzer: req.user._id, benutzerName: req.user.name, aktion: 'verkaufsschein_geaendert', req,
      details: { beschreibung: `Verkaufsschein ${schein.nummer} geändert` },
    });
    res.json({ ...schein.toObject(), doppelt });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// Stornieren statt löschen: der Zettel kann schon an der Kasse liegen
router.post('/:id/storno', async (req, res) => {
  try {
    const schein = await Verkaufsschein.findById(req.params.id);
    if (!schein) return res.status(404).json({ message: 'Verkaufsschein nicht gefunden' });
    if (!darfAendern(req.user, schein)) return res.status(403).json({ message: 'Nur der Ersteller oder ein Administrator kann stornieren' });
    schein.storniert = req.body?.rueckgaengig ? false : true;
    await schein.save();
    createAuditLog({
      benutzer: req.user._id, benutzerName: req.user.name, aktion: 'verkaufsschein_storniert', req,
      details: { beschreibung: `Verkaufsschein ${schein.nummer} ${schein.storniert ? 'storniert' : 'wiederhergestellt'}` },
    });
    res.json(schein);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;
