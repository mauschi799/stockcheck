import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, ChevronRight, AlertTriangle, Info, X, Tag } from 'lucide-react';
import { stockApi } from '../api';
import { AktionInfo, Suchtreffer } from '../types';
import { PageHeader, Card, EmptyState, Spinner, AmpelBadge, AktionsPreis } from '../components/ui';
import { formatDate, formatMenge } from '../utils';

type Antwort = { aktion: AktionInfo | null; treffer: (Suchtreffer & { marke?: string | null })[]; gesamt: number; demo: boolean };

/**
 * AKTION: nur die Artikel aus der Aktionsliste (feste Aktionspreise).
 * Pauschal reduziertes Zubehör erscheint hier nicht. Die Suche sucht nur unter den Listenartikeln.
 */
export default function AktionPage() {
  const [params, setParams] = useSearchParams();
  const urlQ = params.get('q') || '';
  const [eingabe, setEingabe] = useState(urlQ);
  const inputRef = useRef<HTMLInputElement>(null);

  const setze = (werte: { q?: string }) => {
    const q = (werte.q ?? urlQ).trim();
    setParams(q ? { q } : {}, { replace: true });
  };

  // Suchbegriff verzögert in die URL: Liste bleibt beim Zurück aus der Artikelansicht erhalten
  useEffect(() => {
    const t = setTimeout(() => { if (eingabe.trim() !== urlQ) setze({ q: eingabe }); }, 350);
    return () => clearTimeout(t);
  }, [eingabe]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data, isFetching, error } = useQuery<Antwort>({
    queryKey: ['aktion', urlQ.trim()],
    queryFn: () => stockApi.aktion(urlQ.trim()),
    staleTime: 30_000,
    placeholderData: prev => prev,
    retry: 0,
  });

  const fehler = (error as any)?.response?.data?.message || (error ? 'Aktionsartikel konnten nicht geladen werden' : null);
  const treffer = data?.treffer || [];
  const aktion = data?.aktion;

  return (
    <div>
      <PageHeader
        title={aktion ? `Aktion: ${aktion.name}` : 'Aktion'}
        subtitle={aktion ? `Aktionspreise vom ${formatDate(aktion.von)} bis ${formatDate(aktion.bis)}` : 'Zurzeit läuft keine Aktion'}
      />

      <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-4">
        {/* Suche nur unter den Aktionsartikeln */}
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            inputMode="search"
            value={eingabe}
            onChange={e => setEingabe(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') setze({ q: eingabe }); }}
            placeholder="In den Aktionsartikeln suchen, z. B. Rogue, Weber, Spirit"
            className="w-full pl-12 pr-12 py-4 text-base bg-white border border-slate-200 rounded-2xl shadow-sm focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent"
            autoComplete="off"
            enterKeyHint="search"
          />
          {eingabe && (
            <button
              onClick={() => { setEingabe(''); setze({ q: '' }); inputRef.current?.focus(); }}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              aria-label="Suche leeren"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {data?.demo && (
          <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800">
            <Info className="w-4 h-4 mt-0.5 flex-shrink-0" />
            Demo-Modus: Beispieldaten, nicht die echten SelectLine-Bestände.
          </div>
        )}

        {aktion && (
          <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-green-50 border border-green-200 text-sm text-green-800">
            <Tag className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span>
              Alle Artikel aus der Aktionsliste mit ihren Aktionspreisen. Die Preise gelten nur hier in Stockcheck und auf dem Verkaufsschein – in SelectLine stehen weiter die normalen Preise.
            </span>
          </div>
        )}

        {fehler && (
          <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            {fehler}
          </div>
        )}

        {!data && isFetching ? (
          <Card><Spinner /><p className="text-center text-sm text-slate-400 -mt-6 pb-8">Lade Aktionsartikel und Bestände …</p></Card>
        ) : data && !aktion ? (
          <Card><EmptyState icon={Tag} message="Zurzeit läuft keine Preisaktion" /></Card>
        ) : data && treffer.length === 0 ? (
          <Card><EmptyState icon={Search} message={urlQ ? `Kein Aktionsartikel passt zu „${urlQ}“` : 'Keine Artikel in dieser Aktion'} /></Card>
        ) : treffer.length > 0 && (
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100 text-xs text-slate-500">
              <span>{treffer.length}{urlQ && data ? ` von ${data.gesamt}` : ''} Artikel</span>
              {isFetching && <span className="animate-pulse">aktualisiere …</span>}
            </div>
            <ul className="divide-y divide-slate-100">
              {treffer.map(a => (
                <li key={a.artikelnummer}>
                  <Link
                    to={`/bestand/${encodeURIComponent(a.artikelnummer)}`}
                    className="flex items-center gap-3 px-4 py-3 min-h-[64px] hover:bg-slate-50 active:bg-orange-50 transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-slate-900 line-clamp-2 leading-snug">
                        {a.marke && <span className="text-slate-500 font-normal">{a.marke} · </span>}
                        {a.bezeichnung || a.artikelnummer}
                      </div>
                      <div className="text-xs text-slate-500 font-mono truncate">{a.artikelnummer}</div>
                      {a.aktion && <AktionsPreis streichpreis={a.aktion.streichpreis} preis={a.aktion.preis} groesse="sm" className="mt-1 !justify-start" />}
                    </div>
                    <div className="text-right flex-shrink-0">
                      {a.fehler ? (
                        <span className="text-xs text-slate-400">Bestand nicht abrufbar</span>
                      ) : (
                        <>
                          <AmpelBadge verfuegbar={a.verfuegbar} einheit={a.einheit} mindestbestand={a.serien ? 1 : undefined} />
                          {a.bestand !== null && a.bestand !== a.verfuegbar && (
                            <div className="text-[11px] text-slate-400 mt-0.5">Bestand {formatMenge(a.bestand)}</div>
                          )}
                        </>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 flex-shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
