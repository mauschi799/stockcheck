import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, RefreshCw, Star, AlertTriangle, Info, Code, Warehouse, Search, Barcode, Tag, MapPin, ClipboardList } from 'lucide-react';
import { stockApi, verkaufsscheinApi } from '../api';
import { ArtikelBestand, Favorit, BestandPosition, BelegteSerie } from '../types';
import { PageHeader, Card, Spinner, Button, AmpelBadge, EmptyState, AktionsPreis } from '../components/ui';
import { useAuthStore } from '../store/authStore';
import { formatMenge, formatTime, formatEuro, formatDate, cn } from '../utils';
import { merkeZuletzt } from '../utils/zuletzt';

export default function ArtikelBestandPage() {
  const { nr = '' } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isAdmin = useAuthStore(s => s.hasRole('administrator'));
  const userId = useAuthStore(s => s.user?._id);
  const [zeigeRoh, setZeigeRoh] = useState(false);
  const [snFilter, setSnFilter] = useState('');

  const { data, isLoading, isFetching, error, refetch } = useQuery<ArtikelBestand>({
    queryKey: ['stock-article', nr],
    queryFn: () => stockApi.article(nr),
    retry: 0,
  });

  // Für „Zuletzt angesehen“ auf der Startseite merken
  useEffect(() => {
    if (data?.artikel?.artikelnummer) merkeZuletzt(userId, { artikelnummer: data.artikel.artikelnummer, bezeichnung: data.artikel.bezeichnung || '' });
  }, [data?.artikel?.artikelnummer, data?.artikel?.bezeichnung, userId]);

  // Seriennummern, die schon auf einem (nicht stornierten) Verkaufsschein stehen
  const alleSerien = [...new Set((data?.lager || []).flatMap(l => l.positionen.map(p => p.seriennummer)).filter((x): x is string => !!x))];
  const { data: belegt = [] } = useQuery<BelegteSerie[]>({
    queryKey: ['belegte-serien', alleSerien.join(',')],
    queryFn: () => verkaufsscheinApi.belegteSerien(alleSerien),
    enabled: alleSerien.length > 0,
    staleTime: 10_000,
  });
  const scheineJeSerie = new Map<string, BelegteSerie[]>();
  for (const b of belegt) scheineJeSerie.set(b.seriennummer, [...(scheineJeSerie.get(b.seriennummer) || []), b]);

  const { data: favoriten = [] } = useQuery<Favorit[]>({
    queryKey: ['favoriten-liste'],
    queryFn: () => stockApi.favoriten(false),
    staleTime: 60_000,
  });
  const istFavorit = favoriten.some(f => f.artikelnummer === nr);

  const favMutation = useMutation({
    mutationFn: () => istFavorit
      ? stockApi.favoritEntfernen(nr)
      : stockApi.favoritHinzu(nr, data?.artikel.bezeichnung || ''),
    onSuccess: (liste: Favorit[]) => {
      qc.setQueryData(['favoriten-liste'], liste);
      qc.invalidateQueries({ queryKey: ['favoriten'] });
    },
  });

  const aktualisieren = async () => {
    // fresh=1 umgeht den kurzen Server-Cache und fragt SelectLine direkt ab
    await qc.fetchQuery({ queryKey: ['stock-article', nr], queryFn: () => stockApi.article(nr, true), staleTime: 0 });
  };

  // Verkaufsschein starten – bei Seriennummern direkt mit der gewählten Seriennummer
  const verkauf = (sn?: string | null, lagerNr?: string) => {
    const p = new URLSearchParams({ artikel: nr });
    if (sn) p.set('sn', sn);
    if (sn && lagerNr) p.set('lager', lagerNr);
    navigate(`/verkaufsscheine/neu?${p}`);
  };

  const fehler = (error as any)?.response?.data?.message || (error ? 'Bestand konnte nicht abgerufen werden' : null);
  const einheit = data?.artikel.einheit || '';
  const hatReserviert = data?.lager.some(l => (l.reserviert ?? 0) !== 0);
  const hatBestellt = data?.lager.some(l => (l.bestellt ?? 0) !== 0);
  const hatLagerplatz = data?.lager.some(l => l.lagerplatz);
  const hatGepackt = data?.lager.some(l => (l.gepackt ?? 0) !== 0);
  const istSerie = data?.artikel.serienart === 'seriennummer';
  const gesamtPositionen = data?.lager.reduce((n, l) => n + l.positionen.length, 0) ?? 0;
  const spalten = 3 + [hatLagerplatz, hatReserviert, hatGepackt, hatBestellt].filter(Boolean).length;
  // Filter über Seriennummer / Charge / Lagerplatz / Bemerkung
  const f = snFilter.trim().toLowerCase();
  const sichtbareLager = !data ? [] : !f ? data.lager : data.lager
    .map(l => ({ ...l, positionen: l.positionen.filter(p =>
      [p.seriennummer, p.charge, p.lagerplatz, p.bemerkung].some(v => v && v.toLowerCase().includes(f))) }))
    .filter(l => l.positionen.length > 0);

  return (
    <div>
      <PageHeader
        title={data?.artikel.bezeichnung || `Artikel ${nr}`}
        subtitle={`Art.-Nr. ${nr}${data?.artikel.ean ? ` · EAN ${data.artikel.ean}` : ''}${data?.artikel.serienart === 'seriennummer' ? ' · mit Seriennummer' : data?.artikel.serienart === 'charge' ? ' · chargengeführt' : ''}`}
        actions={
          <>
            <Button variant="ghost" size="md" onClick={() => navigate(-1)} className="hidden sm:inline-flex">
              <ArrowLeft className="w-4 h-4" /> Zurück
            </Button>
            {data && (
              <Button
                variant="outline" size="md"
                onClick={() => favMutation.mutate()}
                loading={favMutation.isPending}
                title={istFavorit ? 'Von der Merkliste entfernen' : 'Auf die Merkliste setzen'}
              >
                <Star className={cn('w-4 h-4', istFavorit && 'fill-amber-400 text-amber-400')} />
                <span className="hidden sm:inline">{istFavorit ? 'Gemerkt' : 'Merken'}</span>
              </Button>
            )}
            {data && (
              <Button variant="outline" size="md" onClick={() => verkauf()} title="Verkaufsschein für diesen Artikel schreiben">
                <ClipboardList className="w-4 h-4" />
                <span className="hidden sm:inline">Verkaufsschein</span>
              </Button>
            )}
            <Button size="md" onClick={aktualisieren} loading={isFetching}>
              {!isFetching && <RefreshCw className="w-4 h-4" />}
              <span className="hidden sm:inline">Aktualisieren</span>
            </Button>
          </>
        }
      />

      <div className="p-4 md:p-6 max-w-4xl mx-auto space-y-4">
        <button onClick={() => navigate(-1)} className="sm:hidden flex items-center gap-1 min-h-[44px] text-sm text-slate-500">
          <ArrowLeft className="w-4 h-4" /> Zurück
        </button>

        {data?.demo && (
          <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800">
            <Info className="w-4 h-4 mt-0.5 flex-shrink-0" />
            Demo-Modus: Beispieldaten, nicht die echten SelectLine-Bestände.
          </div>
        )}

        {isLoading ? (
          <Card><Spinner /></Card>
        ) : fehler ? (
          <div className="flex items-start gap-2 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
            <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <div className="flex-1">{fehler}</div>
            <button onClick={() => refetch()} className="text-red-700 underline text-xs">Erneut versuchen</button>
          </div>
        ) : data && (
          <>
            {/* Verkaufspreis aus SelectLine (brutto, Barverkauf) */}
            {data.aktion ? (
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl bg-white border border-green-200 shadow-sm">
                <span className="text-sm text-slate-500">
                  <span className="inline-flex items-center gap-1 mr-1.5 px-1.5 py-0.5 rounded bg-orange-500 text-white text-[11px] font-bold uppercase tracking-wide">
                    <Tag className="w-3 h-3" />{data.aktion.name}
                  </span>
                  {data.aktion.rabattProzent ? `${data.aktion.rabattProzent} % auf den Kassenpreis` : 'Aktionspreis'} · bis {formatDate(data.aktion.bis)}
                  <span className="block text-xs text-slate-400">inkl. MwSt. – gilt nur in Stockcheck, Kasse bitte anpassen</span>
                </span>
                <AktionsPreis streichpreis={data.aktion.streichpreis} preis={data.aktion.preis} groesse="lg" />
              </div>
            ) : (
            <div className="flex items-baseline justify-between gap-3 px-4 py-3 rounded-xl bg-white border border-slate-200/80 shadow-sm">
              <span className="text-sm text-slate-500">Verkaufspreis <span className="text-xs text-slate-400">inkl. MwSt.</span></span>
              <span className="text-xl font-bold tabular-nums text-slate-900">
                {data.artikel.preis != null ? formatEuro(data.artikel.preis) : <span className="text-sm font-normal text-slate-400">kein Preis hinterlegt</span>}
              </span>
            </div>
            )}

            {/* Summen */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Kennzahl label="Verfügbar" wert={data.summe.verfuegbar} einheit={einheit} hervorheben />
              <Kennzahl label="Lagerbestand" wert={data.summe.bestand} einheit={einheit} />
              <Kennzahl label="Reserviert" wert={data.summe.reserviert} einheit={einheit} />
              <Kennzahl label="Bestellt" wert={data.summe.bestellt} einheit={einheit} />
            </div>
            {[
              ['Gepackt', data.summe.gepackt],
              ['In Produktion', data.kennzahlen?.produktion],
              ['Bestand Sperrlager', data.kennzahlen?.gesperrt],
            ].some(([, v]) => v) && (
              <div className="flex flex-wrap gap-x-5 gap-y-1 px-1 text-xs text-slate-500">
                {([
                  ['Gepackt', data.summe.gepackt],
                  ['In Produktion', data.kennzahlen?.produktion],
                  ['Bestand Sperrlager', data.kennzahlen?.gesperrt],
                ] as [string, number | null | undefined][]).filter(([, v]) => v).map(([label, v]) => (
                  <span key={label}>{label}: <strong className="text-slate-700 tabular-nums">{formatMenge(v)} {einheit}</strong></span>
                ))}
              </div>
            )}

            {/* Je Lager */}
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                <h2 className="font-semibold text-slate-800 text-sm">Bestand je Lager</h2>
                <span className="text-xs text-slate-400">Stand {formatTime(data.abgerufenAm)} Uhr</span>
              </div>
              {data.lager.length === 0 ? (
                <EmptyState icon={Warehouse} message={data.eingeschraenkt
                  ? 'In Ihren Lagern ist für diesen Artikel kein Bestand geführt'
                  : 'Für diesen Artikel ist in SelectLine kein Lagerbestand geführt'} />
              ) : (
                <div className="overflow-x-auto">
                  {gesamtPositionen > 5 && (
                    <div className="px-4 py-3 border-b border-slate-100">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                          value={snFilter}
                          onChange={e => setSnFilter(e.target.value)}
                          placeholder={istSerie ? 'Seriennummer oder Bemerkung suchen …' : 'Charge, Lagerplatz oder Bemerkung suchen …'}
                          className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
                        />
                      </div>
                    </div>
                  )}
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-slate-500 uppercase tracking-wider bg-slate-50">
                        <th className="px-4 py-2 font-semibold">Lager</th>
                        {hatLagerplatz && <th className="px-4 py-2 font-semibold hidden sm:table-cell">Lagerplatz</th>}
                        <th className="px-4 py-2 font-semibold text-right">Bestand</th>
                        {hatReserviert && <th className="px-4 py-2 font-semibold text-right hidden sm:table-cell">Reserviert</th>}
                        {hatGepackt && <th className="px-4 py-2 font-semibold text-right hidden sm:table-cell">Gepackt</th>}
                        {hatBestellt && <th className="px-4 py-2 font-semibold text-right hidden md:table-cell">Bestellt</th>}
                        <th className="px-4 py-2 font-semibold text-right">Verfügbar</th>
                      </tr>
                    </thead>
                    {sichtbareLager.map((l, i) => (
                      <tbody key={`${l.lagerNr}-${i}`} className="border-t border-slate-100">
                        <tr>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-800">{l.lagerName || `Lager ${l.lagerNr}`}</div>
                            <div className="text-xs text-slate-400 font-mono">Lager {l.lagerNr}</div>
                          </td>
                          {hatLagerplatz && <td className="px-4 py-3 text-slate-600 font-mono text-xs hidden sm:table-cell">{l.lagerplatz || '–'}</td>}
                          <td className="px-4 py-3 text-right tabular-nums text-slate-700">{formatMenge(l.bestand)}</td>
                          {hatReserviert && <td className="px-4 py-3 text-right tabular-nums text-slate-500 hidden sm:table-cell">{formatMenge(l.reserviert)}</td>}
                          {hatGepackt && <td className="px-4 py-3 text-right tabular-nums text-slate-500 hidden sm:table-cell">{formatMenge(l.gepackt)}</td>}
                          {hatBestellt && <td className="px-4 py-3 text-right tabular-nums text-slate-500 hidden md:table-cell">{formatMenge(l.bestellt)}</td>}
                          <td className="px-4 py-3 text-right">
                            {/* Seriennummern-Artikel (z. B. Grills): einzelne Stücke sind normal, kein "knapp" */}
                            <AmpelBadge verfuegbar={l.verfuegbar} mindestbestand={istSerie ? 1 : l.mindestbestand} />
                          </td>
                        </tr>
                        {l.positionen.length > 0 && (
                          <tr>
                            <td colSpan={spalten} className="px-4 pb-3 pt-0">
                              <Positionen positionen={l.positionen} einheit={einheit} filterAktiv={!!snFilter.trim()} onVerkauf={sn => verkauf(sn, l.lagerNr)} scheine={scheineJeSerie} />
                            </td>
                          </tr>
                        )}
                      </tbody>
                    ))}
                  </table>
                  {snFilter.trim() && sichtbareLager.length === 0 && (
                    <p className="px-4 py-6 text-center text-sm text-slate-400">Keine Position passt zu „{snFilter}“</p>
                  )}
                </div>
              )}
              {data.eingeschraenkt && (
                <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50 text-xs text-slate-500">
                  Es werden nur die für Sie freigegebenen Lager angezeigt.
                </div>
              )}
            </Card>

            {/* Rohdaten (nur Administratoren): zum Prüfen der Feldzuordnung */}
            {isAdmin && data.rohdaten && (
              <Card>
                <button
                  onClick={() => setZeigeRoh(v => !v)}
                  className="w-full flex items-center gap-2 px-4 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50 rounded-xl"
                >
                  <Code className="w-4 h-4" />
                  SelectLine-Rohdaten {zeigeRoh ? 'ausblenden' : 'anzeigen'}
                  <span className="ml-auto text-xs text-slate-400">nur für Administratoren</span>
                </button>
                {zeigeRoh && (
                  <pre className="px-4 pb-4 text-xs font-mono text-slate-700 overflow-auto max-h-96 whitespace-pre-wrap break-all">
                    {JSON.stringify(data.rohdaten, null, 2)}
                  </pre>
                )}
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Kennzahl({ label, wert, einheit, hervorheben }: { label: string; wert: number | null; einheit: string; hervorheben?: boolean }) {
  return (
    <Card className={cn('px-4 py-3', hervorheben && 'border-orange-200 bg-orange-50/40')}>
      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{label}</div>
      <div className={cn('text-2xl font-bold tabular-nums mt-1', hervorheben ? 'text-slate-900' : 'text-slate-700')}>
        {formatMenge(wert)} {wert !== null && <span className="text-sm font-medium text-slate-400">{einheit}</span>}
      </div>
    </Card>
  );
}

// Bemerkungen, die für Verkauf/Ausgabe wichtig sind, farbig hervorheben
const HINWEIS = /b-?ware|besch[aä]digt|defekt|kratzer|delle|mangel|reklam|ausstellung|vorf[uü]hr|reserviert f|gebraucht|retoure/i;
const MAX_ZEILEN = 8;

function Positionen({ positionen, einheit, filterAktiv, onVerkauf, scheine }: {
  positionen: BestandPosition[]; einheit: string; filterAktiv: boolean; onVerkauf: (sn: string) => void;
  scheine: Map<string, BelegteSerie[]>;
}) {
  const [alle, setAlle] = useState(false);
  const zeigen = alle || filterAktiv ? positionen : positionen.slice(0, MAX_ZEILEN);
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50/60 divide-y divide-slate-100">
      {zeigen.map((p, i) => {
        const hinweis = p.bemerkung && HINWEIS.test(p.bemerkung);
        const kennung = p.seriennummer || p.charge || p.lagerplatz;
        const Icon = p.seriennummer ? Barcode : p.charge ? Tag : MapPin;
        const vergeben = p.seriennummer ? scheine.get(p.seriennummer) || [] : [];
        return (
          <div key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
            <span className="flex items-center gap-1.5 font-mono text-xs text-slate-800 min-w-[9rem]">
              {kennung ? <><Icon className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />{kennung}</> : <span className="text-slate-400">–</span>}
            </span>
            {p.bemerkung && (
              <span className={cn(
                'text-xs flex-1 min-w-0',
                hinweis ? 'inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 flex-none' : 'text-slate-500'
              )}>
                {hinweis && <AlertTriangle className="w-3 h-3 flex-shrink-0" />}
                {p.bemerkung}
              </span>
            )}
            {/* Schon verkauft: auf welchem Verkaufsschein */}
            {vergeben.map(v => (
              <Link key={v.id} to={`/verkaufsscheine/${v.id}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs bg-red-50 text-red-700 border border-red-200 hover:bg-red-100"
                title={`Verkaufsschein ${v.nummer} öffnen`}>
                <ClipboardList className="w-3 h-3 flex-shrink-0" />
                Verkaufsschein {v.nummer}{v.kunde ? ` · ${v.kunde}` : ''}
              </Link>
            ))}
            {/* Menge nur anzeigen, wenn sie nicht die übliche 1 einer Seriennummer ist */}
            {!(p.seriennummer && p.bestand === 1) && (
              <span className="ml-auto text-xs tabular-nums text-slate-600 whitespace-nowrap">{formatMenge(p.bestand)} {einheit}</span>
            )}
            {(p.gepackt ?? 0) > 0 && (
              <span className="text-[11px] px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200">gepackt</span>
            )}
            {p.seriennummer && (
              <button
                onClick={() => onVerkauf(p.seriennummer!)}
                className={cn('flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium border',
                  vergeben.length ? 'text-slate-500 border-slate-200 hover:bg-slate-100' : 'text-orange-600 border-orange-200 hover:bg-orange-50',
                  p.bestand === 1 && 'ml-auto')}
                title={vergeben.length ? 'Steht schon auf einem Verkaufsschein – trotzdem einen neuen schreiben' : 'Verkaufsschein mit dieser Seriennummer schreiben'}
              >
                <ClipboardList className="w-3.5 h-3.5" /> Verkaufen
              </button>
            )}
          </div>
        );
      })}
      {!alle && !filterAktiv && positionen.length > MAX_ZEILEN && (
        <button onClick={() => setAlle(true)} className="w-full px-3 py-2 text-xs font-medium text-orange-600 hover:bg-orange-50 rounded-b-xl">
          Alle {positionen.length} Positionen anzeigen
        </button>
      )}
    </div>
  );
}
