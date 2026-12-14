// Zuletzt angesehene Artikel, je Benutzer auf diesem Gerät (nur Nummer und Bezeichnung)
export type ZuletztArtikel = { artikelnummer: string; bezeichnung: string; zeit: number };

const MAX = 12;
const key = (userId?: string | null) => `stockcheck_zuletzt_${userId || 'anon'}`;

export const ladeZuletzt = (userId?: string | null): ZuletztArtikel[] => {
  try {
    const l = JSON.parse(localStorage.getItem(key(userId)) || '[]');
    return Array.isArray(l) ? l.filter(a => a && typeof a.artikelnummer === 'string').slice(0, MAX) : [];
  } catch { return []; }
};

export const merkeZuletzt = (userId: string | null | undefined, a: { artikelnummer: string; bezeichnung: string }) => {
  if (!a.artikelnummer) return;
  const rest = ladeZuletzt(userId).filter(x => x.artikelnummer !== a.artikelnummer);
  localStorage.setItem(key(userId), JSON.stringify([{ artikelnummer: a.artikelnummer, bezeichnung: a.bezeichnung, zeit: Date.now() }, ...rest].slice(0, MAX)));
};

export const leereZuletzt = (userId?: string | null) => localStorage.removeItem(key(userId));
