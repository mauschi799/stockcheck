import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, PackageSearch, ChevronRight, AlertTriangle, Info, X, Sparkles, History, Tag } from 'lucide-react';
import { stockApi } from '../api';
import { Suchtreffer } from '../types';
import { PageHeader, Card, EmptyState, Spinner, AmpelBadge, AktionsPreis } from '../components/ui';
import { formatMenge } from '../utils';
import { useAuthStore } from '../store/authStore';
import { ladeZuletzt, leereZuletzt, ZuletztArtikel } from '../utils/zuletzt';

const wannGesehen = (zeit: number) => {
  const min = Math.round((Date.now() - zeit) / 60000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min.`;
  const std = Math.round(min / 60);
  if (std < 24) return `vor ${std} Std.`;
  const tage = Math.round(std / 24);
  return tage === 1 ? 'gestern' : `vor ${tage} Tagen`;
};

export default function BestandSuchePage() {
  const [params, setParams] = useSearchParams();
  const urlQ = params.get('q') || '';
  const [eingabe, setEingabe] = useState(urlQ);
  const inputRef = useRef<HTMLInputElement>(null);
  const userId = useAuthStore(s => s.user?._id);
  const [zuletzt, setZuletzt] = useState<ZuletztArtikel[]>(() => ladeZuletzt(userId));

  // Suchbegriff mit kurzer Verzögerung in die URL übernehmen: so bleibt die
  // Trefferliste beim Zurück-Navigieren aus der Artikelansicht erhalten.
  useEffect(() => {
    const t = setTimeout(() => {
      const v = eingabe.trim();
      if (v !== urlQ) setParams(v ? { q: v } : {}, { replace: true });
    }, 450);
    return () => clearTimeout(t);
  }, [eingabe]); // eslint-disable-line react-hooks/exhaustive-deps

  const suche = urlQ.trim();
  const { data, isFetching, error } = useQuery<{ treffer: Suchtreffer[]; hinweis: string | null; unscharf: boolean; demo: boolean }>({
    queryKey: ['stock-search', suche],
    queryFn: () => stockApi.search(suche),
    enabled: suche.length >= 2,
    staleTime: 30_000,
    retry: 0,
  });

  const { data: aktionInfo } = useQuery<{ aktion: { name: string; bis: string } | null }>({
    queryKey: ['aktion-info'], queryFn: stockApi.aktionInfo, staleTime: 10 * 60_000,
  });
  const fehler = (error as any)?.response?.data?.message || (error ? 'Suche fehlgeschlagen' : null);
  const treffer = data?.treffer || [];

  return (
    <div>
      <PageHeader title="Bestandsabfrage" subtitle="Aktuelle Warenbestände aus SelectLine" />

      <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-4">
        {/* Suchfeld */}
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            inputMode="search"
            value={eingabe}
            onChange={e => setEingabe(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') setParams(eingabe.trim() ? { q: eingabe.trim() } : {}, { replace: true }); }}
            placeholder="Artikelnummer, Bezeichnung oder EAN – Tippfehler sind okay"
            className="w-full pl-12 pr-12 py-4 text-base bg-white border border-slate-200 rounded-2xl shadow-sm focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent"
            autoFocus
            autoComplete="off"
            enterKeyHint="search"
          />
          {eingabe && (
            <button
              onClick={() => { setEingabe(''); setParams({}, { replace: true }); inputRef.current?.focus(); }}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              aria-label="Suche leeren"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {aktionInfo?.aktion && suche.length < 2 && (
          <Link to="/aktion" className="flex items-center gap-3 px-4 py-3 rounded-xl bg-green-50 border border-green-200 text-green-800 hover:bg-green-100 active:bg-green-100">
            <Tag className="w-5 h-5 flex-shrink-0" />
            <span className="flex-1 text-sm"><strong>Aktion {aktionInfo.aktion.name}</strong> läuft – alle Artikel der Aktionsliste ansehen</span>
            <ChevronRight className="w-4 h-4 flex-shrink-0" />
          </Link>
        )}

        {data?.demo && (
          <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800">
            <Info className="w-4 h-4 mt-0.5 flex-shrink-0" />
            Demo-Modus: Es werden Beispieldaten angezeigt, nicht die echten SelectLine-Bestände.
          </div>
        )}

        {fehler && (
          <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            {fehler}
          </div>
        )}

        {suche.length < 2 && zuletzt.length > 0 ? (
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2 border-b border-slate-100">
              <span className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                <History className="w-4 h-4" /> Zuletzt angesehen
              </span>
              <button
                type="button"
                onClick={() => { leereZuletzt(userId); setZuletzt([]); }}
                className="min-h-[40px] px-2 text-xs text-slate-400 hover:text-slate-600"
              >
                Liste leeren
              </button>
            </div>
            <ul className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 divide-slate-100">
              {zuletzt.map(a => (
                <li key={a.artikelnummer} className="md:border-b md:odd:border-r border-slate-100">
                  <Link
                    to={`/bestand/${encodeURIComponent(a.artikelnummer)}`}
                    className="flex items-center gap-3 px-4 py-3 min-h-[56px] hover:bg-slate-50 active:bg-orange-50 transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-slate-900 truncate">{a.bezeichnung || a.artikelnummer}</div>
                      <div className="text-xs text-slate-500 truncate">
                        <span className="font-mono">{a.artikelnummer}</span> · {wannGesehen(a.zeit)}
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 flex-shrink-0" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ) : suche.length < 2 ? (
          <Card>
            <EmptyState icon={PackageSearch} message="Suchbegriff eingeben, um den Bestand eines Artikels abzufragen" />
          </Card>
        ) : isFetching && !data ? (
          <Card><Spinner /><p className="text-center text-sm text-slate-400 -mt-6 pb-8">Frage SelectLine ab …</p></Card>
        ) : !fehler && treffer.length === 0 ? (
          <Card><EmptyState icon={Search} message={`Keine Artikel zu „${suche}“ gefunden`} /></Card>
        ) : treffer.length > 0 && (
          <Card className="overflow-hidden">
            {data?.unscharf && (
              <div className="flex items-start gap-2 px-4 py-2.5 border-b border-amber-100 bg-amber-50 text-sm text-amber-800">
                <Sparkles className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span>Keine exakten Treffer für „{suche}“ – ähnliche Artikel (möglicher Tippfehler):</span>
              </div>
            )}
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100 text-xs text-slate-500">
              <span>{treffer.length} Treffer</span>
              {isFetching && <span className="animate-pulse">aktualisiere …</span>}
            </div>
            <ul className="divide-y divide-slate-100">
              {treffer.map(a => (
                <li key={a.artikelnummer}>
                  <Link
                    to={`/bestand/${encodeURIComponent(a.artikelnummer)}`}
                    className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-slate-900 truncate">
                        {a.bezeichnung || '(ohne Bezeichnung)'}
                        {a.serien && (
                          <span className="ml-2 align-middle text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500" title="Artikel mit Seriennummern">SN</span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 font-mono truncate">
                        {a.artikelnummer}{a.zusatz ? <span className="font-sans"> · {a.zusatz}</span> : null}
                      </div>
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
            {data?.hinweis && (
              <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50 text-xs text-slate-500">{data.hinweis}</div>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
