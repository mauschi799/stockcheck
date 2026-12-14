/**
 * Entfernung Standort → Kunde für den Lieferpreis.
 *
 * Gerechnet wird die Luftlinie (Umkreis) vom Standort zum Ort des Kunden.
 * Für die Ortsbestimmung geht nur „PLZ Ort“ an den Geocoder (OpenStreetMap Nominatim),
 * nie Name, Straße oder Telefon. Ergebnisse werden in MongoDB zwischengespeichert,
 * damit jeder Ort nur einmal abgefragt wird.
 */
const axios = require('axios');
const mongoose = require('mongoose');

const geoCacheSchema = new mongoose.Schema({
  _id: String,           // normalisierter Schlüssel, z. B. "54538 bengel"
  lat: Number,
  lon: Number,
  anzeige: String,       // Ortsname laut Geocoder
  gefunden: Boolean,
}, { timestamps: true });
const GeoCache = mongoose.models.GeoCache || mongoose.model('GeoCache', geoCacheSchema);

const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };

// Standort: Koblenzer Str. 31, 54538 Bengel
const standort = () => ({
  lat: num(process.env.STANDORT_LAT) ?? 50.0174,
  lon: num(process.env.STANDORT_LON) ?? 7.0686,
  name: process.env.STANDORT_NAME || 'Koblenzer Str. 31, 54538 Bengel',
});

// Lieferzonen „bisKm:Artikelnummer“, aufsteigend; z. B. "10:108110,30:108130,60:108160"
const lieferzonen = () => (process.env.LIEFERZONEN || '10:108110,30:108130,60:108160')
  .split(',')
  .map(t => { const [km, nr] = t.split(':').map(x => x.trim()); return { bisKm: num(km), artikelnummer: nr }; })
  .filter(z => z.bisKm > 0 && z.artikelnummer)
  .sort((a, b) => a.bisKm - b.bisKm);

// Artikel für weitere Entfernungen: ohne vorgegebenen Preis, den trägt der Verkäufer ein
const weiterArtikel = () => (process.env.LIEFERUNG_WEITER_ARTIKEL ?? '108199').trim();

const zoneFuer = (km) => lieferzonen().find(z => km <= z.bisKm) || null;

function luftlinieKm(a, b) {
  const r = (x) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat);
  const dLon = r(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

// „54538 Bengel“, „D-54538 Bengel“, „54538“, „Bengel“
function zerlegePlzOrt(t) {
  const s = String(t || '').trim().replace(/^D\s*-\s*/i, '').replace(/\s+/g, ' ');
  const m = s.match(/^(\d{5})\s*,?\s*(.*)$/);
  if (m) return { plz: m[1], ort: m[2].trim() };
  return { plz: null, ort: s };
}

// Nominatim erlaubt höchstens 1 Anfrage/Sekunde: Anfragen nacheinander mit Abstand
let _warteschlange = Promise.resolve();
let _letzteAnfrage = 0;
const gedrosselt = (fn) => {
  const lauf = _warteschlange.then(async () => {
    const warten = _letzteAnfrage + 1100 - Date.now();
    if (warten > 0) await new Promise(r => setTimeout(r, warten));
    try { return await fn(); } finally { _letzteAnfrage = Date.now(); }
  });
  _warteschlange = lauf.catch(() => {});
  return lauf;
};

async function nominatim(params) {
  const url = process.env.GEOCODER_URL || 'https://nominatim.openstreetmap.org/search';
  const { data } = await gedrosselt(() => axios.get(url, {
    params: { format: 'jsonv2', countrycodes: 'de', limit: 1, addressdetails: 0, ...params },
    headers: { 'User-Agent': process.env.GEOCODER_USER_AGENT || 'Stockcheck-Verkaufsschein/1.5', 'Accept-Language': 'de' },
    timeout: 8000,
  }));
  return Array.isArray(data) && data[0] ? data[0] : null;
}

/** Ort aus „PLZ Ort“ bestimmen. Liefert { lat, lon, anzeige } oder null (nicht gefunden). */
async function geocode(plzOrt) {
  const { plz, ort } = zerlegePlzOrt(plzOrt);
  if (!plz && ort.length < 2) return null;
  const schluessel = `${plz || ''} ${ort.toLowerCase()}`.trim();

  const hit = await GeoCache.findById(schluessel).lean();
  if (hit) return hit.gefunden ? { lat: hit.lat, lon: hit.lon, anzeige: hit.anzeige } : null;

  let r = null;
  if (plz) r = await nominatim(ort ? { postalcode: plz, city: ort } : { postalcode: plz });
  if (!r && plz && ort) r = await nominatim({ postalcode: plz });   // Ortsname anders geschrieben
  // Nur ohne PLZ frei nach dem Ortsnamen suchen: sonst lieber „nicht gefunden“ als ein falscher Ort
  if (!r && !plz && ort) r = await nominatim({ q: ort });
  const daten = r
    ? { lat: Number(r.lat), lon: Number(r.lon), anzeige: r.display_name, gefunden: true }
    : { gefunden: false };
  await GeoCache.updateOne({ _id: schluessel }, { $set: daten }, { upsert: true });
  return r ? { lat: daten.lat, lon: daten.lon, anzeige: daten.anzeige } : null;
}

/** Entfernung und Lieferzone zur Kundenadresse („PLZ Ort“). */
async function lieferzone(plzOrt) {
  const ziel = await geocode(plzOrt);
  if (!ziel) return { gefunden: false };
  const km = Math.round(luftlinieKm(standort(), ziel) * 10) / 10;
  return { gefunden: true, km, ort: ziel.anzeige, zone: zoneFuer(km) };
}

module.exports = { lieferzone, lieferzonen, weiterArtikel, zoneFuer, standort, luftlinieKm, zerlegePlzOrt };
