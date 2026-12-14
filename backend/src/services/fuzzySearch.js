/**
 * Fehlertolerante Artikelsuche (ohne externe Abhängigkeiten).
 *
 * Bewertet jeden Suchbegriff gegen die Wörter eines Artikels:
 *   exakt > Wortanfang > enthalten > Tippfehler (Damerau-Levenshtein) > gleicher Klang (Kölner Phonetik)
 * Zahlen werden nie unscharf verglichen: "11 kg" darf nicht "33 kg" finden.
 */

// ── Normalisierung ─────────────────────────────────────────────────────────────
const normalize = (s) => String(s ?? '')
  .toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')       // é → e
  .replace(/(\d),(\d)/g, '$1.$2')                         // 1,5 → 1.5
  .replace(/(\d)\.(\d)/g, '$1§$2')                        // Dezimalpunkt schützen
  .replace(/[^a-z0-9§]+/g, ' ')
  .replace(/(\d)([a-z])/g, '$1 $2').replace(/([a-z])(\d)/g, '$1 $2') // 11kg → 11 kg
  .replace(/§/g, '.')
  .trim();

const tokenize = (s) => normalize(s).split(' ').filter(Boolean);
const isNum = (t) => /^\d+(\.\d+)?$/.test(t);
// Artikelnummern/EAN ohne Trennzeichen vergleichen ("G-11KG" = "g11kg")
const compact = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// ── Damerau-Levenshtein (OSA) mit Abbruch ab maxDist ──────────────────────────
const editDistance = (a, b, maxDist) => {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > maxDist) return maxDist + 1;
  const prev2 = new Array(b.length + 1);
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= b.length; j++) prev2[j] = prev[j];
    prev = cur;
  }
  return prev[b.length];
};

// Erlaubte Tippfehler je Wortlänge
const allowedTypos = (len) => (len <= 3 ? 0 : len <= 5 ? 1 : len <= 9 ? 2 : 3);

// ── Kölner Phonetik (gleich klingende deutsche Schreibweisen) ─────────────────
const koelner = (word) => {
  const w = word.replace(/[^a-z]/g, '');
  if (!w) return '';
  let code = '';
  for (let i = 0; i < w.length; i++) {
    const c = w[i], p = w[i - 1] || '', n = w[i + 1] || '';
    let d = '';
    if ('aeijouy'.includes(c)) d = '0';
    else if (c === 'h') d = '';
    else if (c === 'b') d = '1';
    else if (c === 'p') d = n === 'h' ? '3' : '1';
    else if (c === 'd' || c === 't') d = 'csz'.includes(n) ? '8' : '2';
    else if ('fvw'.includes(c)) d = '3';
    else if ('gkq'.includes(c)) d = '4';
    else if (c === 'c') {
      if (i === 0) d = 'ahkloqrux'.includes(n) ? '4' : '8';
      else d = 'sz'.includes(p) ? '8' : ('ahkoqux'.includes(n) ? '4' : '8');
    }
    else if (c === 'x') d = 'ckq'.includes(p) ? '8' : '48';
    else if (c === 'l') d = '5';
    else if (c === 'm' || c === 'n') d = '6';
    else if (c === 'r') d = '7';
    else if (c === 's' || c === 'z') d = '8';
    code += d;
  }
  // Doppelte zusammenfassen, Nullen außer am Anfang entfernen
  let out = '';
  for (let i = 0; i < code.length; i++) if (code[i] !== code[i - 1]) out += code[i];
  return out[0] + out.slice(1).replace(/0/g, '');
};

// ── Index aufbauen ────────────────────────────────────────────────────────────
/** Bereitet Artikel für die Suche vor (einmal pro Abgleich). */
const buildIndex = (artikel) => artikel.map((a) => {
  const tokens = [...new Set(tokenize(`${a.bezeichnung || ''} ${a.zusatz || ''} ${a.gruppe ?? ''}`))];
  return {
    a,
    tokens,
    phon: tokens.map(t => (t.length >= 4 && !isNum(t) ? koelner(t) : null)),
    joined: tokens.join(''),
    name: normalize(a.bezeichnung),
    nr: compact(a.artikelnummer),
    ean: compact(a.ean),
  };
});

// Wie gut passt ein Suchwort auf ein Artikelwort? 0 … 1
const tokenScore = (q, qPhon, t, tPhon) => {
  if (t === q) return 1;
  const numQ = isNum(q);
  if (numQ || isNum(t)) {
    // Zahlen: nur exakt oder als Anfang (5 → 50), nie unscharf
    return numQ && isNum(t) && t.startsWith(q) ? 0.6 : 0;
  }
  if (q.length >= 2 && t.startsWith(q)) return 0.92 - Math.min(0.12, (t.length - q.length) * 0.01);
  if (q.length >= 3 && t.includes(q)) return 0.78;
  const max = allowedTypos(q.length);
  if (max > 0) {
    const dFull = editDistance(q, t, max);
    // Tippfehler beim Anfang eines längeren Wortes: "porpan" → "propangas"
    const dPref = t.length > q.length ? editDistance(q, t.slice(0, q.length), max) : max + 1;
    const d = Math.min(dFull, dPref);
    if (d <= max) return (dFull <= dPref ? 0.74 : 0.7) - d * 0.08;
  }
  if (qPhon && tPhon && qPhon === tPhon) return 0.58;
  return 0;
};

/**
 * Sucht im vorbereiteten Index.
 * @returns {{ treffer: Array<{artikel, score, unscharf}>, unscharf: boolean }}
 */
const search = (index, query, { limit = 25 } = {}) => {
  const raw = String(query || '').trim();
  if (!raw) return { treffer: [], unscharf: false };
  const qCompact = compact(raw);
  const qTokens = [...new Set(tokenize(raw))];
  const qPhon = qTokens.map(t => (t.length >= 4 && !isNum(t) ? koelner(t) : null));
  const qJoined = qTokens.join('');

  const results = [];
  for (const item of index) {
    let score = 0;
    let unscharf = false;

    // 1) Artikelnummer / EAN
    if (qCompact && (item.nr === qCompact || item.ean === qCompact)) score = 3;
    else if (qCompact.length >= 2 && item.nr.startsWith(qCompact)) score = 2 - Math.min(0.5, (item.nr.length - qCompact.length) * 0.05);
    else if (qCompact.length >= 4 && item.ean && item.ean.startsWith(qCompact)) score = 1.8;

    // 2) Bezeichnung
    if (score < 1.5 && qTokens.length) {
      let sum = 0, matched = 0, fuzzyUsed = false, numMissing = false;
      for (let i = 0; i < qTokens.length; i++) {
        const q = qTokens[i];
        let best = 0;
        for (let j = 0; j < item.tokens.length; j++) {
          const s = tokenScore(q, qPhon[i], item.tokens[j], item.phon[j]);
          if (s > best) { best = s; if (best === 1) break; }
        }
        // zusammengeschrieben gesucht: "propangas" ↔ "propan gas"
        if (best < 0.8 && q.length >= 5 && item.joined.includes(q)) best = 0.8;
        if (best > 0) matched++;
        else if (isNum(q)) numMissing = true;
        if (best > 0 && best < 0.75) fuzzyUsed = true;
        sum += best;
      }
      // auseinander gesucht, aber zusammengeschrieben im Artikel: "propan gas" ↔ "propangas"
      if (matched < qTokens.length && qJoined.length >= 6 && item.joined.includes(qJoined)) {
        sum = qTokens.length * 0.85; matched = qTokens.length; numMissing = false;
      }
      const coverage = matched / qTokens.length;
      // Eine gesuchte Zahl (Größe, Gewicht) muss vorkommen; sonst mind. die Hälfte der Wörter
      if (!numMissing && coverage >= (qTokens.length <= 2 ? 1 : 0.6)) {
        let s = sum / qTokens.length;
        if (item.name.startsWith(normalize(raw))) s += 0.15;            // Bezeichnung beginnt mit Suche
        s -= Math.min(0.1, Math.max(0, item.tokens.length - qTokens.length) * 0.01); // kürzere zuerst
        if (s > score) { score = s; unscharf = fuzzyUsed; }
      }
    }

    if (score >= 0.45) results.push({ artikel: item.a, score, unscharf });
  }

  results.sort((x, y) => y.score - x.score || String(x.artikel.bezeichnung).localeCompare(String(y.artikel.bezeichnung), 'de'));
  const treffer = results.slice(0, limit);
  // "unscharf" = es gab keinen sauberen Treffer, nur Tippfehler-Korrekturen
  return { treffer, unscharf: treffer.length > 0 && treffer.every(t => t.unscharf) };
};

module.exports = { buildIndex, search, normalize, tokenize, editDistance, koelner };
