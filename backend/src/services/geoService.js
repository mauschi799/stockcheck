/**
 * Entfernung Standort → Kunde für den Lieferpreis.
 *
 * Standard: Umkreis (Luftlinie) vom Standort zum Ort des Kunden.
 * Optional Straßenkilometer, wenn ein Routenplaner eingerichtet ist:
 *  - openrouteservice über ORS_API_KEY
 *  - oder ein eigener OSRM-Server über OSRM_URL
 * Antwortet der Routenplaner nicht, wird die Luftlinie genommen und darauf hingewiesen.
 *
 * Für die Ortsbestimmung geht nur „PLZ Ort“ an den Geocoder (OpenStreetMap Nominatim),
 * an den Routenplaner nur die Koordinaten des Orts – nie Name, Straße oder Telefon.
 * Orte und Strecken werden in MongoDB zwischengespeichert, jeder Ort wird nur einmal abgefragt.
 */
const axios = require('axios');
const mongoose = require('mongoose');

const geoCacheSchema = new mongoose.Schema({
  _id: String,           // normalisierter Schlüssel, z. B. "54538 bengel"
  lat: Number,
  lon: Number,
  anzeige: String,       // Ortsname laut Geocoder
  gefunden: Boolean,
  strasseKm: Number,     // Straßenkilometer ab Standort
  strasseVon: String,    // Standort „lat,lon“, für den strasseKm gilt
  pruefung: mongoose.Schema.Types.Mixed, // Ergebnis der Adressprüfung (Schlüssel „adr|…“)
}, { timestamps: true });
const GeoCache = mongoose.models.GeoCache || mongoose.model('GeoCache', geoCacheSchema);

const num = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };

// Standort: Koblenzer Str. 31, 54538 Bengel
const standort = () => ({
  lat: num(process.env.STANDORT_LAT) ?? 50.0174,
  lon: num(process.env.STANDORT_LON) ?? 7.0686,
  name: process.env.STANDORT_NAME || 'Koblenzer Str. 31, 54538 Bengel',
});

// Lieferzonen „bisKm:Artikelnummer“, aufsteigend; z. B. "10:108110,30:108130,50:108150"
const lieferzonen = () => (process.env.LIEFERZONEN || '10:108110,30:108130,50:108150')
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

async function nominatim(params, alle = false) {
  const url = process.env.GEOCODER_URL || 'https://nominatim.openstreetmap.org/search';
  const { data } = await gedrosselt(() => axios.get(url, {
    params: { format: 'jsonv2', countrycodes: 'de', limit: 1, addressdetails: 0, ...params },
    headers: { 'User-Agent': process.env.GEOCODER_USER_AGENT || 'Stockcheck-Verkaufsschein/1.5', 'Accept-Language': 'de' },
    timeout: 8000,
  }));
  if (alle) return Array.isArray(data) ? data : [];
  return Array.isArray(data) && data[0] ? data[0] : null;
}

// ── Routenplaner ─────────────────────────────────────────────────────────────
const routenAnbieter = () =>
  process.env.ORS_API_KEY ? 'openrouteservice' : process.env.OSRM_URL ? 'osrm' : null;

async function strassenKm(von, nach) {
  const anbieter = routenAnbieter();
  if (anbieter === 'openrouteservice') {
    const url = process.env.ORS_URL || 'https://api.heigit.org/openrouteservice/v2/directions/driving-car';
    const { data } = await axios.post(url, { coordinates: [[von.lon, von.lat], [nach.lon, nach.lat]] }, {
      headers: { Authorization: process.env.ORS_API_KEY, 'Content-Type': 'application/json' },
      timeout: 10000,
    });
    const m = data?.routes?.[0]?.summary?.distance;
    return Number.isFinite(m) ? m / 1000 : null;
  }
  if (anbieter === 'osrm') {
    const basis = process.env.OSRM_URL.replace(/\/+$/, '');
    const { data } = await axios.get(`${basis}/route/v1/driving/${von.lon},${von.lat};${nach.lon},${nach.lat}`, {
      params: { overview: 'false' }, timeout: 10000,
    });
    const m = data?.routes?.[0]?.distance;
    return Number.isFinite(m) ? m / 1000 : null;
  }
  return null;
}

/** Ort aus „PLZ Ort“ bestimmen. Liefert { lat, lon, anzeige } oder null (nicht gefunden). */
async function geocode(plzOrt) {
  const { plz, ort } = zerlegePlzOrt(plzOrt);
  if (!plz && ort.length < 2) return null;
  const schluessel = `${plz || ''} ${ort.toLowerCase()}`.trim();

  const hit = await GeoCache.findById(schluessel).lean();
  if (hit) return hit.gefunden ? { schluessel, lat: hit.lat, lon: hit.lon, anzeige: hit.anzeige, strasseKm: hit.strasseKm, strasseVon: hit.strasseVon } : null;

  let r = null;
  if (plz) r = await nominatim(ort ? { postalcode: plz, city: ort } : { postalcode: plz });
  if (!r && plz && ort) r = await nominatim({ postalcode: plz });   // Ortsname anders geschrieben
  // Nur ohne PLZ frei nach dem Ortsnamen suchen: sonst lieber „nicht gefunden“ als ein falscher Ort
  if (!r && !plz && ort) r = await nominatim({ q: ort });
  const daten = r
    ? { lat: Number(r.lat), lon: Number(r.lon), anzeige: r.display_name, gefunden: true }
    : { gefunden: false };
  await GeoCache.updateOne({ _id: schluessel }, { $set: daten }, { upsert: true });
  return r ? { schluessel, lat: daten.lat, lon: daten.lon, anzeige: daten.anzeige } : null;
}

/** Entfernung und Lieferzone zur Kundenadresse („PLZ Ort“). */
async function lieferzone(plzOrt) {
  const ziel = await geocode(plzOrt);
  if (!ziel) return { gefunden: false };
  const start = standort();
  const rund = (x) => Math.round(x * 10) / 10;
  const luftlinie = rund(luftlinieKm(start, ziel));

  // Straßenkilometer: aus dem Zwischenspeicher oder vom Routenplaner
  const von = `${start.lat},${start.lon}`;
  // Gespeicherte Straßenkilometer nur nutzen, solange ein Routenplaner eingerichtet ist
  let strasse = routenAnbieter() && ziel.strasseVon === von && Number.isFinite(ziel.strasseKm) ? ziel.strasseKm : null;
  let hinweis = null;
  if (strasse === null && routenAnbieter()) {
    try {
      const km = await strassenKm(start, ziel);
      if (km !== null) {
        strasse = rund(km);
        await GeoCache.updateOne({ _id: ziel.schluessel }, { $set: { strasseKm: strasse, strasseVon: von } });
      }
    } catch (err) {
      const st = err.response?.status;
      hinweis = st === 401 || st === 403
        ? 'Routenplaner-Schlüssel ungültig, Luftlinie verwendet'
        : 'Routenplaner nicht erreichbar, Luftlinie verwendet';
      console.warn('[Lieferzone] Routenplaner:', err.response?.status || err.code || err.message);
    }
  }

  const km = strasse ?? luftlinie;
  return {
    gefunden: true, km, art: strasse !== null ? 'strasse' : 'luftlinie', luftlinieKm: luftlinie, hinweis,
    ort: ziel.anzeige, zone: zoneFuer(km),
  };
}

// ── Adressprüfung ────────────────────────────────────────────────────────────
// Gibt es die Adresse? Mit GOOGLE_MAPS_API_KEY über Google, sonst über OpenStreetMap (Nominatim).
// Ergebnis: { status, hinweis, vorschlag }
//   ok          – Straße mit Hausnummer gefunden
//   strasse     – Straße im Ort gefunden, Hausnummer ist in den Kartendaten nicht verzeichnet (keine Warnung)
//   plz         – Straße gibt es, aber unter einer anderen PLZ
//   unbekannt   – Straße in diesem Ort nicht gefunden
//   ungeprueft  – Kartendienst nicht erreichbar (keine Warnung, Speichern nicht aufhalten)
const normal = (t) => String(t || '').toLowerCase()
  .replace(/ß/g, 'ss').replace(/str\.?(?=\s|$)/g, 'strasse').replace(/[^a-z0-9äöü]/g, '');

function zerlegeStrasse(t) {
  const s = String(t || '').trim().replace(/\s+/g, ' ');
  const m = s.match(/^(.*?)[\s,]+(\d+\s*[a-zA-Z]?(?:\s*[-/]\s*\d+\s*[a-zA-Z]?)?)$/);
  return m ? { name: m[1].trim(), nr: m[2].replace(/\s+/g, '') } : { name: s, nr: null };
}

async function pruefeOsm(strasse, plz, ort) {
  const { name, nr } = zerlegeStrasse(strasse);
  const ortParam = ort ? { city: ort } : {};
  const mitNr = nr
    ? await nominatim({ street: `${nr} ${name}`, ...(plz && { postalcode: plz }), ...ortParam, addressdetails: 1 })
    : null;
  // Treffer mit anderer PLZ: Nominatim nimmt es mit der PLZ in der Suche nicht genau
  const plzFalsch = (r) => plz && r?.address?.postcode && r.address.postcode !== plz
    ? { status: 'plz', vorschlag: `${r.address.postcode} ${r.address.city || r.address.town || r.address.village || ort}` } : null;
  if (mitNr?.address?.house_number) return plzFalsch(mitNr) || { status: 'ok' };
  const nurStrasse = mitNr?.address?.road ? mitNr
    : await nominatim({ street: name, ...(plz && { postalcode: plz }), ...ortParam, addressdetails: 1 });
  if (nurStrasse) return plzFalsch(nurStrasse) || { status: nr ? 'strasse' : 'ok' };
  // Ohne PLZ suchen: gibt es die Straße im Ort, aber mit anderer PLZ?
  if (plz && ort) {
    const ohnePlz = await nominatim({ street: name, city: ort, addressdetails: 1 });
    const andere = ohnePlz?.address?.postcode;
    if (ohnePlz && andere && andere !== plz) return { status: 'plz', vorschlag: `${andere} ${ort}` };
    if (ohnePlz) return { status: nr ? 'strasse' : 'ok' };
  }
  return { status: 'unbekannt' };
}

async function pruefeGoogle(strasse, plz, ort) {
  const { data } = await axios.get('https://maps.googleapis.com/maps/api/geocode/json', {
    params: { address: `${strasse}, ${plz || ''} ${ort || ''}`.trim(), components: 'country:DE', language: 'de', key: process.env.GOOGLE_MAPS_API_KEY },
    timeout: 8000,
  });
  if (data.status === 'ZERO_RESULTS') return { status: 'unbekannt' };
  if (data.status !== 'OK') throw new Error(`Google: ${data.status}`);
  const r = data.results[0];
  const teil = (typ) => r.address_components.find(c => c.types.includes(typ))?.long_name || null;
  const plzG = teil('postal_code');
  const strasseG = teil('route');
  if (!strasseG || normal(strasseG).slice(0, 6) !== normal(zerlegeStrasse(strasse).name).slice(0, 6)) return { status: 'unbekannt' };
  if (plz && plzG && plzG !== plz) return { status: 'plz', vorschlag: `${plzG} ${teil('locality') || ort}` };
  return { status: teil('street_number') && !r.partial_match ? 'ok' : 'strasse' };
}

const HINWEISE = {
  unbekannt: 'Diese Straße wurde im angegebenen Ort nicht gefunden.',
  plz: 'Die Straße gibt es im Ort, aber unter einer anderen PLZ.',
};

async function pruefeAdresse(strasse, plzOrt) {
  const { plz, ort } = zerlegePlzOrt(plzOrt);
  if (!String(strasse || '').trim() || (!plz && !ort)) return { status: 'ungeprueft' };
  const anbieter = process.env.GOOGLE_MAPS_API_KEY ? 'google' : 'osm';
  const schluessel = `adr|${anbieter}|${normal(strasse)}|${plz || ''}|${normal(ort)}`;
  const hit = await GeoCache.findById(schluessel).lean();
  // Gefundene Adressen 90 Tage merken, nicht gefundene nur 1 Tag (Kartendaten werden ergänzt)
  const gueltig = hit && (Date.now() - new Date(hit.updatedAt).getTime()) < (hit.pruefung?.status === 'unbekannt' ? 1 : 90) * 864e5;
  let erg = gueltig ? hit.pruefung : null;
  if (!erg) {
    try {
      erg = anbieter === 'google' ? await pruefeGoogle(strasse, plz, ort) : await pruefeOsm(strasse, plz, ort);
      await GeoCache.updateOne({ _id: schluessel }, { $set: { pruefung: erg } }, { upsert: true });
    } catch (err) {
      console.warn('[Geo] Adressprüfung nicht möglich:', err.message);
      return { status: 'ungeprueft' };
    }
  }
  return { ...erg, quelle: anbieter === 'google' ? 'Google Maps' : 'OpenStreetMap', hinweis: HINWEISE[erg.status] || null };
}

module.exports = { pruefeAdresse, routenAnbieter, lieferzone, lieferzonen, weiterArtikel, zoneFuer, standort, luftlinieKm, zerlegePlzOrt };
