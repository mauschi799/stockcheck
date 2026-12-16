/**
 * SelectLine REST API Client (Mobile API) – nur lesend.
 *
 * Auth flow:   POST /login  →  AccessToken  →  "<TokenType> <token>" auf allen Requests
 * Read-only:   Stockcheck schreibt NIE nach SelectLine.
 *
 * Endpoints:
 *   POST /login
 *   GET  /Articles?filter=...        Artikelsuche / Stammdaten
 *   GET  /ArticleStocks?filter=...   Lagerbestände je Artikel und Lager
 *
 * Die Mobile API ist nicht vollständig dokumentiert und unterscheidet sich je nach
 * SelectLine-Version. Darum probiert der Client bei Filtern und Feldnamen mehrere
 * gängige Varianten durch und merkt sich die erste, die funktioniert (wie im Orderdesk).
 */

const axios = require('axios');
const https = require('https');

// ── HTTPS agent (self-signed cert on local servers) ───────────────────────────
const _httpsAgent = new https.Agent({ rejectUnauthorized: false });
const _getHttpsAgent = () =>
  process.env.SELECTLINE_IGNORE_SSL === 'true' ? _httpsAgent : undefined;

const isDemo = () => process.env.SELECTLINE_DEMO === 'true';

// ── Token cache ────────────────────────────────────────────────────────────────
let _tokenCache = { token: null, tokenType: 'LoginId', expiresAt: null, baseUrl: null };
const TOKEN_MARGIN_MS = 60_000; // renew 60s before expiry

const getBaseUrl = () =>
  process.env.SELECTLINE_API_URL ? process.env.SELECTLINE_API_URL.replace(/\/$/, '') : null;

const ensureToken = async () => {
  const baseUrl = getBaseUrl();
  if (!baseUrl) throw new Error('SELECTLINE_API_URL nicht konfiguriert');

  if (
    _tokenCache.token &&
    _tokenCache.baseUrl === baseUrl &&
    _tokenCache.expiresAt &&
    Date.now() < _tokenCache.expiresAt - TOKEN_MARGIN_MS
  ) {
    return { token: _tokenCache.token, tokenType: _tokenCache.tokenType, baseUrl };
  }

  const username = process.env.SELECTLINE_USERNAME;
  const password = process.env.SELECTLINE_PASSWORD;
  const appKey   = process.env.SELECTLINE_APP_KEY || '';
  const mandant  = process.env.SELECTLINE_MANDANT || '';
  if (!username || !password) {
    throw new Error('SELECTLINE_USERNAME / SELECTLINE_PASSWORD nicht konfiguriert');
  }

  const res = await axios.post(`${baseUrl}/login`, {
    username,
    password,
    ...(appKey  && { AppKey: appKey }),
    ...(mandant && { mandant }),
  }, {
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    httpsAgent: _getHttpsAgent(),
    timeout: 15_000,
  });

  const data = res.data;
  const token     = data.AccessToken || data.access_token || data.Token;
  const tokenType = data.TokenType   || data.token_type   || 'LoginId';
  if (!token) throw new Error('SelectLine Login: kein AccessToken in der Antwort');

  const expiresIn = data.ExpiresIn || data.expires_in || 3600;
  _tokenCache = { token, tokenType, baseUrl, expiresAt: Date.now() + expiresIn * 1000 };
  return { token, tokenType, baseUrl };
};

const invalidateToken = () => { _tokenCache = { token: null, tokenType: 'LoginId', expiresAt: null, baseUrl: null }; };

/** Authenticated GET helper with auto-retry on 401 */
const slGet = async (path, params = {}, attempt = 1) => {
  const { token, tokenType, baseUrl } = await ensureToken();
  try {
    const res = await axios.get(`${baseUrl}${path}`, {
      headers: { Authorization: `${tokenType} ${token}`, Accept: 'application/json' },
      params,
      httpsAgent: _getHttpsAgent(),
      timeout: 30_000,
    });
    return res.data;
  } catch (err) {
    if (err.response?.status === 401 && attempt === 1) {
      invalidateToken();
      return slGet(path, params, 2);
    }
    if (err.response) {
      const msg = err.response.data?.Message || err.response.data?.message || JSON.stringify(err.response.data);
      const e = new Error(`HTTP ${err.response.status} ${path}: ${msg}`);
      e.status = err.response.status;
      throw e;
    }
    throw err;
  }
};

const extractList = (data) =>
  Array.isArray(data) ? data : (data?.value || data?.Data || data?.Items || []);

const isProbeMiss = (err) => err.status === 400 || err.status === 404;

// Escaping für Filter-Strings: einfache Anführungszeichen verdoppeln
const q = (v) => String(v).replace(/'/g, "''");

// ── Verbindungstest ───────────────────────────────────────────────────────────
const testConnection = async () => {
  if (isDemo()) return { connected: true, demo: true, baseUrl: '(Demo-Modus)', tokenOk: true };
  const { token, tokenType, baseUrl } = await ensureToken();
  return { connected: true, baseUrl, tokenType, tokenOk: !!token };
};

// ── Feld-Mapping ──────────────────────────────────────────────────────────────
const pick = (obj, keys) => {
  for (const k of keys) {
    const v = obj?.[k];
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return null;
};
const num = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

const mapArticle = (a) => ({
  artikelnummer: String(pick(a, ['Number', 'ArticleNumber', 'Code', 'Artikelnummer']) ?? ''),
  bezeichnung:   pick(a, ['Name', 'Description', 'Bezeichnung', 'DisplayName']) || '',
  zusatz:        pick(a, ['AdditionalDescription', 'Name2', 'Zusatz', 'Description2']) || null,
  einheit:       pick(a, ['QuantityUnit', 'Unit', 'BaseUnit', 'Einheit']) || 'Stk',
  ean:           pick(a, ['EuropeanArticleNumber', 'EAN', 'Ean', 'EanCode', 'Barcode', 'GTIN']) || null,
  gruppe:        pick(a, ['ArticleGroupLabel', 'ArticleGroupName', 'ArticleGroup', 'ArticleGroupNumber', 'Warengruppe']) ?? null,
  gruppeNr:      pick(a, ['ArticleGroupNumber']) ?? null,
  hersteller:    pick(a, ['ManufacturerSupplierNumber']) ?? null,
  // Manche API-Versionen liefern den Gesamtbestand direkt am Artikel mit
  bestandArtikel: num(pick(a, ['Stock', 'StockAmount', 'StockQuantity', 'Bestand', 'TotalStock'])),
  inaktiv:       a?.Inactive === true || a?.IsInactive === true || a?.Inaktiv === true,
  ...mapPreis(a),
  serienart:     serienart(pick(a, ['SerialOrChargeNumberFlag', 'SerialNumberType', 'SerialChargeType', 'SerialBatchType', 'SerialNumberHandling', 'SerialType', 'BatchType', 'SerieCharge', 'SerienChargen'])),
  // Kennzahlen, die SelectLine am Artikel führt (Kopf der Lagermaske)
  kennzahlen: {
    bestellt:   num(pick(a, ['OrderedQuantity', 'Ordered', 'OrderedStock', 'Bestellt'])),
    reserviert: num(pick(a, ['ReservedQuantity', 'Reserved', 'ReservedStock', 'Reserviert'])),
    produktion: num(pick(a, ['ProductionQuantity', 'Production', 'InProduction', 'Produktion'])),
    gepackt:    num(pick(a, ['PackedQuantity', 'Packed', 'Gepackt'])),
    gesperrt:   num(pick(a, ['LockedStock', 'BlockedStock', 'StockLocked', 'Sperrlagerbestand', 'BestandSperrlager'])),
  },
});

// Verkaufspreis. SelectLine führt den VK meist netto (z. B. 1.217,6471 € = 1.449 € brutto bei 19 %).
// Für den Verkaufsschein an Endkunden wird der Bruttopreis gebraucht.
const STANDARD_MWST = () => num(process.env.MWST_SATZ) ?? 19;
const rund = (v) => (v === null ? null : Math.round(v * 100) / 100);
function mapPreis(a) {
  // Preislisten als Array (z. B. Prices: [{ Price, IsGross, PriceGroup }])
  const liste = pick(a, ['Prices', 'SalesPrices', 'PriceList', 'Preise']);
  const erster = Array.isArray(liste) && liste.length ? liste[0] : null;
  let brutto = num(pick(a, ['SalesPriceGross', 'GrossSalesPrice', 'PriceGross', 'GrossPrice', 'RetailPrice', 'VKBrutto', 'Bruttopreis']));
  let netto = num(pick(a, ['SalesPrice', 'SalesPriceNet', 'SalesPrice1', 'NetSalesPrice', 'Price', 'Price1', 'NetPrice', 'VK1', 'VKNetto', 'Verkaufspreis', 'ListPrice']));
  if (brutto === null && netto === null && erster) {
    const p = num(pick(erster, ['Price', 'Value', 'Amount', 'Preis']));
    const istBrutto = erster.IsGross === true || erster.Gross === true || erster.Brutto === true;
    if (istBrutto) brutto = p; else netto = p;
  }
  let mwst = num(pick(a, ['TaxRate', 'VatRate', 'SalesTaxRate', 'TaxPercent', 'MwSt', 'Steuersatz']));
  if (mwst !== null && mwst > 0 && mwst < 1) mwst = mwst * 100; // 0.19 → 19
  const satz = mwst ?? STANDARD_MWST();
  if (brutto === null && netto !== null) brutto = netto * (1 + satz / 100);
  if (netto === null && brutto !== null) netto = brutto / (1 + satz / 100);
  return { preis: rund(brutto), preisNetto: netto === null ? null : Math.round(netto * 10000) / 10000, mwst: brutto === null ? null : satz };
}

// "Serie/Charge" am Artikel: Seriennummer, Charge oder keine.
// SelectLine liefert das je nach Version als Text oder Zahl (0 = keine, 1 = Seriennummer, 2 = Charge).
function serienart(v) {
  if (v === null || v === undefined || v === '') return null;
  const t = String(v).toLowerCase();
  if (t === '0' || t === 'none' || t === 'keine' || t === 'false') return null;
  if (t === '2' || t.includes('charge') || t.includes('batch') || t === 'c') return 'charge';
  if (t === '1' || t.includes('serie') || t.includes('serial') || t === 's' || t === 'true') return 'seriennummer';
  return null;
}

// Lagerbestand je Lager. Typische Felder der Mobile API zuerst, dann Fallbacks.
const mapStock = (s) => {
  const lagerRaw = pick(s, ['StorageNumber', 'WarehouseNumber', 'StockNumber', 'Storage', 'Warehouse', 'Lager', 'LagerNummer', 'StorageId', 'WarehouseId']);
  const lagerNr  = lagerRaw && typeof lagerRaw === 'object' ? (lagerRaw.Number ?? lagerRaw.Id ?? '') : lagerRaw;
  const lagerObjName = lagerRaw && typeof lagerRaw === 'object' ? (lagerRaw.Name || lagerRaw.Description) : null;
  const bestand    = num(pick(s, ['Stock', 'StockAmount', 'Quantity', 'Amount', 'ActualStock', 'Bestand', 'Menge', 'StockQuantity']));
  const reserviert = num(pick(s, ['ReservedStock', 'Reserved', 'ReservedQuantity', 'ReservedAmount', 'Reserviert']));
  const bestellt   = num(pick(s, ['OrderedStock', 'Ordered', 'OrderedQuantity', 'OrderedAmount', 'Bestellt', 'IncomingQuantity']));
  let verfuegbar   = num(pick(s, ['Available', 'AvailableQuantity', 'AvailableStock', 'AvailableAmount', 'Verfuegbar', 'Disposable']));
  if (verfuegbar === null && bestand !== null) verfuegbar = bestand - (reserviert || 0);
  return {
    seriennummer: pick(s, ['SerialNumber', 'SerialNo', 'Serial', 'Seriennummer', 'SerialNumberText']) || null,
    charge:       pick(s, ['BatchNumber', 'Batch', 'ChargeNumber', 'Charge', 'Charg', 'LotNumber']) || null,
    bemerkung:    pick(s, ['Remark', 'Note', 'Notes', 'Comment', 'Bemerkung', 'Memo', 'Text']) || null,
    gepackt:      num(pick(s, ['PackedStock', 'Packed', 'PackedQuantity', 'PackedAmount', 'Gepackt'])),
    lagerNr:    lagerNr !== null && lagerNr !== undefined ? String(lagerNr) : '',
    lagerName:  pick(s, ['StorageName', 'WarehouseName', 'StockName', 'StorageDescription', 'LagerName', 'Description']) || lagerObjName || null,
    lagerplatz: pick(s, ['StorageLocation', 'StorageBin', 'BinLocation', 'Lagerplatz', 'Location']) || null,
    bestand,
    reserviert,
    bestellt,
    verfuegbar,
    mindestbestand: num(pick(s, ['MinimumStock', 'MinStock', 'Mindestbestand', 'ReorderLevel'])),
  };
};

/**
 * Fasst Bestandszeilen je Lager zusammen. SelectLine liefert bei Seriennummern-/Chargenartikeln
 * eine Zeile je Seriennummer bzw. Charge (mit eigener Bemerkung) – die bleiben als Positionen erhalten.
 */
const sumOrNull = (vals) => {
  const v = vals.filter(x => x !== null && x !== undefined);
  return v.length ? v.reduce((a, b) => a + b, 0) : null;
};
const gruppiereLager = (zeilen) => {
  const map = new Map();
  for (const z of zeilen) {
    const key = z.lagerNr || '';
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(z);
  }
  return [...map.entries()].map(([lagerNr, rows]) => {
    const bestand = sumOrNull(rows.map(r => r.bestand));
    const reserviert = sumOrNull(rows.map(r => r.reserviert));
    const verfuegbar = sumOrNull(rows.map(r => r.verfuegbar));
    const plaetze = [...new Set(rows.map(r => r.lagerplatz).filter(Boolean))];
    // Einzelpositionen nur, wenn sie zusätzliche Information tragen
    const detail = rows.length > 1 || rows.some(r => r.seriennummer || r.charge || r.bemerkung);
    return {
      lagerNr,
      lagerName: rows.find(r => r.lagerName)?.lagerName || null,
      lagerplatz: plaetze.length === 1 ? plaetze[0] : (plaetze.length > 1 ? `${plaetze.length} Plätze` : null),
      bestand,
      reserviert,
      bestellt: sumOrNull(rows.map(r => r.bestellt)),
      gepackt: sumOrNull(rows.map(r => r.gepackt)),
      verfuegbar,
      mindestbestand: rows.find(r => r.mindestbestand !== null)?.mindestbestand ?? null,
      positionen: detail ? rows
        // leere Seriennummern-Zeilen (Bestand 0) nicht anzeigen
        .filter(r => !(r.seriennummer && (r.bestand ?? 0) === 0))
        .map(r => ({
          seriennummer: r.seriennummer, charge: r.charge, bemerkung: r.bemerkung,
          lagerplatz: r.lagerplatz, bestand: r.bestand, gepackt: r.gepackt,
        })) : [],
    };
  });
};

// ── Artikelsuche ──────────────────────────────────────────────────────────────
// Die Mobile API liefert pro Abfrage nur ~10 Treffer. Für die Bestandsabfrage reicht das:
// lieber genauer suchen als durch Hunderte Treffer blättern.
let _containsStyle = null; // welche "enthält"-Schreibweise die API versteht
const CONTAINS_STYLES = [
  (field, v) => `${field} LIKE '%${q(v)}%'`,
  (field, v) => `${field} LIKE '*${q(v)}*'`,
  (field, v) => `${field} CT '${q(v)}'`,
  (field, v) => `contains(${field},'${q(v)}')`,
];

const EXACT_FIELDS = ['Number', 'EAN', 'EanCode'];
const _unsupportedExact = new Set();

const tryArticleFilter = async (filter) => {
  try {
    return extractList(await slGet('/Articles', { filter, take: 25 }));
  } catch (err) {
    if (isProbeMiss(err)) return null; // Filter oder Feld nicht unterstützt
    throw err;
  }
};

const searchArticles = async (term) => {
  const t = String(term || '').trim();
  if (!t) return { treffer: [], hinweis: null };
  if (isDemo()) return demo.search(t);

  const seen = new Map();
  const add = (list) => list.forEach(a => {
    const m = mapArticle(a);
    if (m.artikelnummer && !seen.has(m.artikelnummer)) seen.set(m.artikelnummer, m);
  });

  // 1) Exakte Artikelnummer bzw. EAN (Scanner / Abschreiben vom Etikett).
  // Felder, die die API ablehnt, werden gemerkt und nicht bei jeder Suche erneut probiert.
  for (const field of EXACT_FIELDS) {
    if (_unsupportedExact.has(field)) continue;
    const r = await tryArticleFilter(`${field} EQ '${q(t)}'`);
    if (r === null) { _unsupportedExact.add(field); continue; }
    if (r.length) { add(r); break; }
  }

  // 2) Teiltreffer in Bezeichnung und Artikelnummer
  const styles = _containsStyle !== null ? [_containsStyle] : CONTAINS_STYLES.map((_, i) => i);
  let containsOk = false;
  for (const i of styles) {
    const byName = await tryArticleFilter(CONTAINS_STYLES[i]('Name', t));
    if (byName === null) continue;
    containsOk = true;
    if (_containsStyle === null) {
      _containsStyle = i;
      console.log(`[SL] ✓ Teilsuche-Filter: ${CONTAINS_STYLES[i]('Name', '…')}`);
    }
    add(byName);
    const byNr = await tryArticleFilter(CONTAINS_STYLES[i]('Number', t));
    if (byNr) add(byNr);
    break;
  }

  // 3) Notfalls: Präfixsuche über Größer/Kleiner-Vergleich auf der Bezeichnung
  if (!containsOk && seen.size === 0) {
    const r = await tryArticleFilter(`Name GE '${q(t)}' AND Name LT '${q(t)}￿'`);
    if (r) add(r);
  }

  const treffer = [...seen.values()].filter(a => !a.inaktiv);
  const hinweis = !containsOk
    ? 'Die SelectLine-API unterstützt keine Teilsuche – bitte Artikelnummer oder Anfang der Bezeichnung eingeben.'
    : (treffer.length >= 10 ? 'Möglicherweise gibt es weitere Treffer – Suchbegriff genauer fassen.' : null);
  return { treffer, hinweis };
};

// ── Artikel + Bestände ────────────────────────────────────────────────────────
const _articleCache = new Map(); // Stammdaten ändern sich selten: 10 Min.
const ARTICLE_TTL = 10 * 60 * 1000;

// Verkaufspreis: GET /Articles/{nr}/Sales/Prices/{Kundennummer}. SelectLine ermittelt den Preis immer
// für einen Kunden; genommen wird der Barverkaufs-Kunde (SELECTLINE_PREISKUNDE, Standard 10000).
// Netto abfragen und mit dem Steuersatz hochrechnen – so ist das Ergebnis immer brutto.
const preisKunde = () => (process.env.SELECTLINE_PREISKUNDE || '10000').trim();
const fuerMenge1 = (liste) => {
  const passend = (Array.isArray(liste) ? liste : []).filter(p => (num(p.Quantity) ?? 0) <= 1 && num(p.FinalPrice ?? p.UnitPrice) !== null);
  if (!passend.length) return null;
  // mehrere gültige Preise (z. B. Aktionspreis): der günstigste gilt
  return passend.reduce((a, b) => (num(b.FinalPrice ?? b.UnitPrice) < num(a.FinalPrice ?? a.UnitPrice) ? b : a));
};
const getVerkaufspreis = async (artikelnummer) => {
  const kunde = preisKunde();
  if (!kunde) return null;
  const pfad = `/Articles/${encodeURIComponent(artikelnummer)}/Sales/Prices/${encodeURIComponent(kunde)}`;
  try {
    const [netto, standard] = await Promise.all([slGet(pfad, { 'pricesFilter.netPrice': true }), slGet(pfad)]);
    const n = fuerMenge1(netto);
    if (!n) return null;
    const satz = num(fuerMenge1(standard)?.TaxRate) ?? STANDARD_MWST();
    const preisNetto = num(n.FinalPrice ?? n.UnitPrice);
    return { preis: rund(preisNetto * (1 + satz / 100)), preisNetto: Math.round(preisNetto * 10000) / 10000, mwst: satz };
  } catch (err) {
    if (!isProbeMiss(err)) console.warn(`[SL] Preis ${artikelnummer}:`, err.message);
    return null;
  }
};

const getArticle = async (artikelnummer) => {
  if (isDemo()) return demo.article(artikelnummer);
  const hit = _articleCache.get(artikelnummer);
  if (hit && Date.now() - hit.at < ARTICLE_TTL) return hit.data;

  let raw = null;
  for (const f of [`Number EQ '${q(artikelnummer)}'`, `ArticleNumber EQ '${q(artikelnummer)}'`]) {
    const r = await tryArticleFilter(f);
    if (r?.length) { raw = r[0]; break; }
  }
  let data = raw ? { ...mapArticle(raw), _raw: raw } : null;
  if (data && data.preis === null) {
    const p = await getVerkaufspreis(data.artikelnummer || artikelnummer);
    if (p) data = { ...data, ...p };
  }
  _articleCache.set(artikelnummer, { at: Date.now(), data });
  return data;
};

let _stockFilterField = null; // 'Number' | 'ArticleNumber'
let _stockFieldsLogged = false;

// SelectLine Mobile API (aktuelle Versionen): GET /Articles/{nr}/Stocks
//  → je Lager bzw. je Seriennummer/Charge eine Zeile: Number = Lagernummer, WarehouseName, Quantity,
//    AvailableStock, ReservedStock, OrderedStock, PackedStock, SerialKind (S/C), SerialNumber, SerialId.
// Die Bemerkung der Seriennummer steht nicht darin, sondern unter GET /SerialNumbers/{SerialId} → Description.
const SEITE = 100;
let _articleStocksPath = null; // true = /Articles/{nr}/Stocks verfügbar, false = alte /ArticleStocks
const getStocksNeu = async (artikelnummer) => {
  const alle = [];
  for (let seite = 0; seite < 50; seite++) {
    const list = extractList(await slGet(`/Articles/${encodeURIComponent(artikelnummer)}/Stocks`,
      { 'listFilter.items': SEITE, 'listFilter.page': seite }));
    alle.push(...list);
    if (list.length < SEITE) break;
  }
  // Auf das Format der Zuordnung bringen: Number ist hier die Lagernummer, SerialKind trennt Seriennummer/Charge
  return alle.map(z => {
    const charge = String(z.SerialKind || '').toUpperCase() === 'C';
    return {
      ...z,
      WarehouseNumber: z.Number,
      SerialNumber: charge ? null : z.SerialNumber,
      BatchNumber: charge ? z.SerialNumber : null,
      _serialId: z.SerialId ?? null,
    };
  });
};

// Bemerkung (Description) je Seriennummer/Charge, 10 Min. zwischengespeichert
const _serienBemerkung = new Map();
const bemerkungFuer = async (serialId) => {
  const hit = _serienBemerkung.get(serialId);
  if (hit && Date.now() - hit.at < ARTICLE_TTL) return hit.text;
  let text = null;
  try { text = (await slGet(`/SerialNumbers/${serialId}`))?.Description || null; } catch { /* ohne Bemerkung weiter */ }
  _serienBemerkung.set(serialId, { at: Date.now(), text });
  return text;
};
const mitBemerkungen = async (zeilen) => {
  const offen = zeilen.filter(z => z._serialId);
  for (let i = 0; i < offen.length; i += 8) { // höchstens 8 Abfragen gleichzeitig
    await Promise.all(offen.slice(i, i + 8).map(async z => { z.Remark = await bemerkungFuer(z._serialId); }));
  }
  return zeilen;
};

const getArticleStocksRaw = async (artikelnummer) => {
  if (_articleStocksPath !== false) {
    try {
      const zeilen = await mitBemerkungen(await getStocksNeu(artikelnummer));
      if (_articleStocksPath === null) { _articleStocksPath = true; console.log('[SL] ✓ Bestände über /Articles/{nr}/Stocks'); }
      return zeilen;
    } catch (err) {
      // Nur wenn es den Endpunkt nicht gibt (nicht z. B. bei unbekannter Artikelnummer) auf den alten wechseln
      const endpunktFehlt = isProbeMiss(err) && /No HTTP resource|DOCTYPE/i.test(err.message);
      if (isProbeMiss(err) && !endpunktFehlt) return []; // Artikel ohne Bestand / unbekannt
      if (!(endpunktFehlt && _articleStocksPath === null)) throw err;
      _articleStocksPath = false;
      console.log('[SL] /Articles/{nr}/Stocks nicht verfügbar, nutze /ArticleStocks');
    }
  }
  return getArticleStocksAlt(artikelnummer);
};

const getArticleStocksAlt = async (artikelnummer) => {
  const fields = _stockFilterField ? [_stockFilterField] : ['Number', 'ArticleNumber'];
  for (const field of fields) {
    try {
      const list = extractList(await slGet('/ArticleStocks', { filter: `${field} EQ '${q(artikelnummer)}'`, take: 100 }));
      // Wird der Filter ignoriert, kommen Bestände fremder Artikel: dann nächstes Feld probieren
      const foreign = list.some(s => {
        const nr = pick(s, ['ArticleNumber', 'Number']);
        return nr !== null && String(nr) !== String(artikelnummer);
      });
      if (foreign && !_stockFilterField) continue;
      if (!_stockFilterField && list.length) {
        _stockFilterField = field;
        console.log(`[SL] ✓ Bestands-Filter: ${field}`);
      }
      if (!_stockFieldsLogged && list.length) {
        console.log('[SL] Bestandsfelder:', Object.keys(list[0]).join(', '));
        _stockFieldsLogged = true;
      }
      return list;
    } catch (err) {
      if (isProbeMiss(err)) continue;
      throw err;
    }
  }
  return [];
};

const _stockCache = new Map(); // kurzer Cache gegen Doppelklicks / viele Mitarbeiter gleichzeitig
const STOCK_TTL = 30 * 1000;

/**
 * Bestand eines Artikels über alle Lager.
 * @param {string} artikelnummer
 * @param {{ fresh?: boolean }} opts  fresh = Cache umgehen ("Aktualisieren"-Button)
 */
const getStock = async (artikelnummer, { fresh = false } = {}) => {
  if (isDemo()) return demo.stock(artikelnummer);
  const hit = _stockCache.get(artikelnummer);
  if (!fresh && hit && Date.now() - hit.at < STOCK_TTL) return hit.data;

  const [artikel, raw] = await Promise.all([getArticle(artikelnummer), getArticleStocksRaw(artikelnummer)]);
  const zeilen = raw.map(mapStock);
  const lager = gruppiereLager(zeilen);
  // Serienart auch aus den Bestandszeilen ableiten, falls der Artikel sie nicht mitliefert
  if (artikel && !artikel.serienart) {
    if (zeilen.some(z => z.seriennummer)) artikel.serienart = 'seriennummer';
    else if (zeilen.some(z => z.charge)) artikel.serienart = 'charge';
  }
  const data = { artikel, lager, raw, abgerufenAm: new Date().toISOString() };
  _stockCache.set(artikelnummer, { at: Date.now(), data });
  return data;
};

// ── Alle Artikel laden (für den lokalen Suchindex) ─────────────────────────────
// Die Mobile API liefert pro Abfrage nur wenige Datensätze (~10) und ignoriert skip.
// Darum wird wie im Orderdesk per Schlüssel geblättert: `Number GT '<letzte Nummer>'`.
let _articleGtStyle = null; // 'quoted' | 'plain'
const MAX_ARTICLE_PAGES = 5000;

const articleNr = (a) => String(pick(a, ['Number', 'ArticleNumber', 'Code']) ?? '');
// Größte Nummer der Seite: numerisch wenn alle numerisch, sonst Textvergleich
const maxArticleNr = (page) => {
  const nums = page.map(articleNr).filter(Boolean);
  if (!nums.length) return null;
  if (nums.every(n => /^\d+$/.test(n))) return nums.reduce((a, b) => (BigInt(b) > BigInt(a) ? b : a));
  return nums.reduce((a, b) => (b.toUpperCase() > a.toUpperCase() ? b : a));
};

/**
 * Lädt alle Artikel aus SelectLine.
 * @param {(n:number)=>void} onProgress  wird nach jeder Seite mit der bisherigen Anzahl aufgerufen
 * @returns {{ artikel: object[], abfragen: number, warnungen: string[] }}
 */
const fetchAllArticles = async (onProgress = () => {}) => {
  if (isDemo()) return { artikel: demo.all(), abfragen: 1, warnungen: [] };

  const seen = new Map();
  const warnungen = [];
  let abfragen = 0;
  const addPage = (page) => {
    let neu = 0;
    for (const raw of page) {
      const m = mapArticle(raw);
      if (m.artikelnummer && !seen.has(m.artikelnummer)) { seen.set(m.artikelnummer, m); neu++; }
    }
    return neu;
  };

  // Erste Seite: ohne Filter
  let page = extractList(await slGet('/Articles', { take: 500 }));
  abfragen++;
  addPage(page);
  onProgress(seen.size);

  while (page.length > 0 && abfragen < MAX_ARTICLE_PAGES) {
    const last = maxArticleNr(page);
    if (!last) break;
    const styles = _articleGtStyle ? [_articleGtStyle] : ['quoted', 'plain'];
    let next = null;
    for (const style of styles) {
      const value = style === 'quoted' ? `'${q(last)}'` : last;
      try {
        const p = extractList(await slGet('/Articles', { filter: `Number GT ${value}`, take: 500 }));
        abfragen++;
        if (p.length === 0 || p.some(a => !seen.has(articleNr(a)))) {
          if (!_articleGtStyle && p.length) { _articleGtStyle = style; console.log(`[SL] ✓ Artikel-Blättern mit Number GT (${style})`); }
          next = p;
          break;
        }
      } catch (err) {
        abfragen++;
        if (!isProbeMiss(err)) throw err;
      }
    }
    if (next === null) {
      warnungen.push(`Weiterblättern nach Artikel ${last} nicht möglich – Index evtl. unvollständig (${seen.size} Artikel geladen).`);
      break;
    }
    if (next.length === 0) break;
    const neu = addPage(next);
    page = next;
    onProgress(seen.size);
    if (neu === 0) {
      warnungen.push(`Abgleich bei Artikel ${last} hängen geblieben – Index evtl. unvollständig.`);
      break;
    }
  }
  if (abfragen >= MAX_ARTICLE_PAGES) warnungen.push(`Abbruch nach ${MAX_ARTICLE_PAGES} Abfragen.`);
  return { artikel: [...seen.values()], abfragen, warnungen };
};

// ── Demo-Daten (SELECTLINE_DEMO=true) ─────────────────────────────────────────
const demo = (() => {
  const LAGER = [
    { lagerNr: '10', lagerName: 'Bengel - Hauptlager' },
    { lagerNr: '20', lagerName: 'Trier - Filiale' },
    { lagerNr: '30', lagerName: 'Frei - Außenlager' },
  ];
  // Seriennummern-Artikel (Grills): je Seriennummer eine Bestandszeile mit Bemerkung
  const SERIEN = {
    'RPS425RSIBPSS-2': [
      ['10', '02-CE-5747176', 'BE - Hauptlager / 21.08.'],
      ['10', '05-CE-5808691', 'BE - Hauptlager / 21.08.'],
      ['10', '04-CE-5808692', 'BE - Hauptlager / 21.08.'],
      ['10', '03-CE-5808693', 'BE - Hauptlager / 21.08.'],
      ['10', 'CE-5780095', 'BE - B-WARE - beschädigt'],
      ['20', '01-CE-5811020', 'TR - Ausstellung'],
    ],
    'RXT525SIBPSS-1': [
      ['10', 'CE-5902211', 'BE - Hauptlager / 02.09.'],
      ['30', 'CE-5902215', 'FR - Kratzer Deckel, B-Ware'],
    ],
    'PRO665RSIBPSS-3': [],
  };
  const DEMO_BRUTTO = {
    '10011': 24.90, '10033': 64.90, '10005': 16.90, '20011': 39.00, '20033': 79.00, '30100': 19.95, '30110': 9.95,
    '40001': 4.49, '50010': 34.50, '60001': 14.99, '10111': 26.90, '10211': 29.90, '30101': 19.95, '30120': 14.95,
    '30130': 1.95, '30140': 24.90, '40002': 3.99, '40010': 29.95, '50002': 12.90, '50020': 45.00, '50030': 52.00,
    '50040': 58.00, '60010': 9.99, '60020': 3.49, '70001': 199.00,
    'RPS425RSIBPSS-2': 1449.00, 'RXT525SIBPSS-1': 1199.00, 'PRO665RSIBPSS-3': 2399.00,
    '9885': 19.95, '109110': 80.00, '108110': 29.00, '108130': 49.00, '108150': 79.00,
  };
  const ARTIKEL = [
    ['10011', 'Propangas 11 kg Füllung', 'Stk', '4006381333931'],
    ['10033', 'Propangas 33 kg Füllung', 'Stk', '4006381333948'],
    ['10005', 'Propangas 5 kg Füllung', 'Stk', '4006381333955'],
    ['20011', 'Pfandflasche 11 kg grau', 'Stk', null],
    ['20033', 'Pfandflasche 33 kg grau', 'Stk', null],
    ['30100', 'Druckregler 50 mbar', 'Stk', '4012345678901'],
    ['30110', 'Gasschlauch 1,5 m', 'Stk', '4012345678918'],
    ['40001', 'Campinggas-Kartusche CV 300', 'Stk', '3138520053005'],
    ['50010', 'Kohlensäure 10 kg Füllung', 'Stk', null],
    ['60001', 'Grillkohle 10 kg Sack', 'Sack', '4001234000017'],
    ['10111', 'Butangas 11 kg Füllung', 'Stk', null],
    ['10211', 'Propangas 11 kg Staplerflasche Füllung', 'Stk', null],
    ['30101', 'Druckregler 30 mbar', 'Stk', '4012345678925'],
    ['30120', 'Gasschlauch 3 m', 'Stk', '4012345678932'],
    ['30130', 'Schlauchschelle 8-16 mm', 'Stk', null],
    ['30140', 'Gasdruckmanometer', 'Stk', null],
    ['40002', 'Campinggas-Kartusche CP 250', 'Stk', '3138520053012'],
    ['40010', 'Gaskocher 1-flammig', 'Stk', null],
    ['50002', 'Kohlensäure 2 kg Füllung', 'Stk', null],
    ['50020', 'Sauerstoff 10 l Füllung', 'Stk', null],
    ['50030', 'Acetylen 10 l Füllung', 'Stk', null],
    ['50040', 'Argon 20 l Füllung', 'Stk', null],
    ['60010', 'Grillbriketts 5 kg', 'Sack', null],
    ['60020', 'Anzündwürfel 32 Stück', 'Pck', null],
    ['70001', 'Heizstrahler Terrasse', 'Stk', null],
    ['RPS425RSIBPSS-2', 'Rogue PRO-S 425 RSIB Edelstahl', 'Stk', null],
    ['RXT525SIBPSS-1', 'Rogue XT 525 SIB Edelstahl', 'Stk', null],
    ['PRO665RSIBPSS-3', 'Prestige PRO 665 RSIB Edelstahl', 'Stk', null],
    ['9885', 'Allgrill Grillschaufel, 41,5 cm', 'Stk', null],
    ['109110', 'Aufbaupauschale', 'Stk', null],
    ['108110', 'Lieferpauschale BBQ', 'Stk', null],
    ['108130', 'Lieferpauschale BBQ', 'Stk', null],
    ['108150', 'Lieferpauschale BBQ', 'Stk', null],
    ['108199', 'Lieferpauschale BBQ', 'Stk', null],
  ].map(([artikelnummer, bezeichnung, einheit, ean]) => ({
    artikelnummer, bezeichnung, zusatz: null, einheit, ean, gruppe: null, bestandArtikel: null, inaktiv: false,
    gruppeNr: artikelnummer === '9885' ? '402' : null, hersteller: artikelnummer === '9885' ? '71610' : null,
    // Netto-VK wie in SelectLine, brutto = netto × 1,19
    ...mapPreis({ SalesPrice: DEMO_BRUTTO[artikelnummer] != null ? DEMO_BRUTTO[artikelnummer] / 1.19 : null }),
  }));
  // deterministische "Zufalls"-Bestände je Artikel/Lager
  const seed = (s) => { let x = 2166136261; for (const c of s) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619) >>> 0; } return x % 9973; };
  const stockFor = (a) => {
    const serien = SERIEN[a.artikelnummer];
    if (serien) {
      return serien.map(([lagerNr, sn, bem]) => ({
        ...LAGER.find(l => l.lagerNr === lagerNr), lagerplatz: null, seriennummer: sn, charge: null, bemerkung: bem,
        bestand: 1, reserviert: 0, bestellt: null, gepackt: 0, verfuegbar: 1, mindestbestand: null,
      }));
    }
    return LAGER.map((l, i) => {
      const n = seed(a.artikelnummer + l.lagerNr);
      const bestand = i === 2 && n % 4 === 0 ? 0 : n % 120;
      const reserviert = Math.min(bestand, n % 9);
      return { ...l, lagerplatz: `R${(n % 12) + 1}-${(n % 5) + 1}`, seriennummer: null, charge: null, bemerkung: null,
        bestand, reserviert, bestellt: n % 3 === 0 ? 20 : 0, gepackt: 0, verfuegbar: bestand - reserviert, mindestbestand: 10 };
    });
  };
  return {
    search: (t) => {
      const s = t.toLowerCase();
      const treffer = ARTIKEL.filter(a => a.artikelnummer.includes(s) || a.bezeichnung.toLowerCase().includes(s) || a.ean === t);
      return { treffer, hinweis: null };
    },
    article: (nr) => ARTIKEL.find(a => a.artikelnummer === nr) || null,
    all: () => ARTIKEL.map(a => ({ ...a })),
    stock: (nr) => {
      const a = ARTIKEL.find(x => x.artikelnummer === nr) || null;
      const artikel = a ? { ...a, serienart: SERIEN[nr] ? 'seriennummer' : null, kennzahlen: {} } : null;
      const zeilen = a ? stockFor(a) : [];
      return { artikel, lager: gruppiereLager(zeilen), raw: zeilen, abgerufenAm: new Date().toISOString() };
    },
  };
})();

// ── Verkaufsbeleg zu einer Seriennummer finden (nur lesend) ───────────────────
// Sucht Rechnungen, Lieferscheine und Kassenbelege ab einem Datum, deren Lagerabgang
// die Seriennummer enthält. Liefert { art, nummer, datum } oder null.
const BELEG_ARTEN = { K: 'Kassenbeleg', R: 'Rechnung', L: 'Lieferschein' };
const findeVerkaufsbeleg = async (artikelnummer, seriennummer, seit) => {
  if (isDemo() || !artikelnummer || !seriennummer) return null;
  const ab = new Date(seit || Date.now());
  ab.setDate(ab.getDate() - 1);
  const filter = `ArticleNumber EQ '${q(artikelnummer)}' AND SerialOrChargeFlag EQ 'S' AND `
    + `(${Object.keys(BELEG_ARTEN).map(k => `DocumentKind EQ '${k}'`).join(' OR ')}) AND Date GE '${ab.toISOString().slice(0, 10)}'`;
  const pos = extractList(await slGet('/DocumentPositions', {
    'documentPositionListFilter.items': 25,
    'documentPositionListFilter.filter': filter,
    'documentPositionListFilter.orderBy': 'Date',
  }));
  const sn = String(seriennummer).trim().toUpperCase();
  for (const p of pos) {
    if (!p?.DocumentKind || !p?.DocumentNumber || !p?.Identifier) continue;
    let lager = [];
    try {
      lager = extractList(await slGet(`/Documents/${encodeURIComponent(p.DocumentKind + p.DocumentNumber)}/Positions/${encodeURIComponent(p.Identifier)}/StoreInformation`));
    } catch { continue; }
    if (lager.some(l => String(l.SerialNumber || '').trim().toUpperCase() === sn && l.StorageFlag !== 'Z')) {
      return { art: BELEG_ARTEN[p.DocumentKind] || p.DocumentKind, nummer: `${p.DocumentKind} ${p.DocumentNumber}`, datum: p.Date || null };
    }
  }
  return null;
};

module.exports = {
  findeVerkaufsbeleg,
  ensureToken,
  invalidateToken,
  testConnection,
  searchArticles,
  getArticle,
  getStock,
  fetchAllArticles,
  isDemo,
  // für Tests
  mapArticle,
  mapStock,
  gruppiereLager,
};
