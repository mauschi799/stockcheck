/**
 * Preisaktionen (nur in Stockcheck, SelectLine bleibt unverändert).
 * Liefert zu einem Artikel den Streich- und Aktionspreis, solange eine Aktion läuft.
 */
const KONFIG = require('../config/aktionen');

// Kalendertag in deutscher Zeit als 'JJJJ-MM-TT'
const heute = (d = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(d);
const rund = (v) => Math.round(v * 100) / 100;

// Demo-Modus (lokaler Test): eine Aktion mit den Demo-Artikeln, immer aktiv
const DEMO = {
  id: 'demo', name: 'XXL MEGASALE (Demo)', von: '2000-01-01', bis: '2099-12-31',
  artikel: [
    { artikelnummer: 'RPS425RSIBPSS-2', hersteller: 'Napoleon', bezeichnung: 'Rogue PRO-S 425 Edelstahl', streichpreis: 1649, aktionspreis: 1199 },
    { artikelnummer: 'RXT525SIBPSS-1', hersteller: 'Napoleon', bezeichnung: 'Rogue XT 525 Edelstahl', streichpreis: 1299, aktionspreis: 899 },
    { artikelnummer: 'PRO665RSIBPSS-3', hersteller: 'Napoleon', bezeichnung: 'Prestige PRO 665', streichpreis: 4499, aktionspreis: 3250 },
  ],
  rabatte: [{ name: "All'Grill Grillzubehör", prozent: 20, gruppen: ['402'], hersteller: ['71610'] }],
};
const alle = () => (require('./selectlineService').isDemo() ? [DEMO] : KONFIG);

/** Die heute laufende Aktion (oder null). */
const aktiv = (d = new Date()) => {
  const t = heute(d);
  return alle().find(a => a.von <= t && t <= a.bis) || null;
};

const info = (a) => a && { id: a.id, name: a.name, von: a.von, bis: a.bis };

const passtRabatt = (r, st) => {
  if (!st) return false;
  if (r.ausnahmen?.includes(String(st.artikelnummer ?? ''))) return false;
  // Ohne Hersteller-Angabe greift keine Regel (nie pauschal auf ganze Artikelgruppen)
  if (!r.hersteller?.length || !r.hersteller.includes(String(st.hersteller ?? ''))) return false;
  if (r.zusaetzlich?.includes(String(st.artikelnummer ?? ''))) return true;
  if (r.gruppen?.length && !r.gruppen.includes(String(st.gruppeNr ?? ''))) return false;
  if (r.ohneGruppen?.includes(String(st.gruppeNr ?? ''))) return false;
  return true;
};

/**
 * Aktionspreis zu einem Artikel.
 * @param {string} nr          Artikelnummer
 * @param {number|null} preis  normaler Kassenpreis (brutto) aus SelectLine
 * @param {object} stamm       Stammdaten aus dem Index { gruppeNr, hersteller, bezeichnung, zusatz }
 * @returns {null | { id, name, bis, streichpreis, preis, rabattProzent? }}
 */
const preisFuer = (nr, preis, stamm, d = new Date()) => {
  const a = aktiv(d);
  if (!a || !nr) return null;
  const fest = a.artikel.find(x => x.artikelnummer === nr);
  if (fest) return { ...info(a), streichpreis: fest.streichpreis, preis: fest.aktionspreis };
  if (preis == null || preis <= 0) return null;
  const r = (a.rabatte || []).find(x => passtRabatt(x, stamm && { ...stamm, artikelnummer: nr }));
  if (!r) return null;
  return { ...info(a), streichpreis: preis, preis: rund(preis * (1 - r.prozent / 100)), rabattProzent: r.prozent, regel: r.name };
};

module.exports = { aktiv, info, preisFuer, heute };
