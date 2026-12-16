import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search, ClipboardList, Printer, Truck, CalendarDays, X } from 'lucide-react';
import { verkaufsscheinApi } from '../api';
import { Verkaufsschein } from '../types';
import { PageHeader, Card, Spinner, Button, EmptyState } from '../components/ui';
import { formatDate, formatEuro, formatTermin, cn, oeffneDruck } from '../utils';

const ANSICHTEN = [
  { id: 'alle', label: 'Alle' },
  { id: 'meine', label: 'Meine' },
  { id: 'heute', label: 'Heute' },
  { id: 'lieferungen', label: 'Lieferungen' },
  { id: 'offen', label: 'Noch nicht verkauft' },
  { id: 'verkauft', label: 'Verkauft' },
] as const;
type Ansicht = typeof ANSICHTEN[number]['id'];

const summe = (s: Verkaufsschein) =>
  s.positionen.reduce((n, p) => n + (p.einzelpreis ?? 0) * (p.menge ?? 1), 0);

export default function VerkaufsscheinListePage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const ansicht = (ANSICHTEN.some(a => a.id === params.get('ansicht')) ? params.get('ansicht') : 'alle') as Ansicht;
  const setzeParams = (neu: { q?: string; ansicht?: Ansicht }) => {
    const n = { q: neu.q ?? q, ansicht: neu.ansicht ?? ansicht };
    const p: Record<string, string> = {};
    if (n.q) p.q = n.q;
    if (n.ansicht !== 'alle') p.ansicht = n.ansicht;
    setParams(p, { replace: true });
  };
  const [eingabe, setEingabe] = useState(q);
  const [seite, setSeite] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      if (eingabe.trim() !== q) { setzeParams({ q: eingabe.trim() }); setSeite(1); }
    }, 350);
    return () => clearTimeout(t);
  }, [eingabe, q]); // eslint-disable-line react-hooks/exhaustive-deps

  const { data, isLoading } = useQuery<{ eintraege: Verkaufsschein[]; gesamt: number; seiten: number }>({
    queryKey: ['verkaufsscheine', q, seite, ansicht],
    queryFn: () => verkaufsscheinApi.liste(q, seite, ansicht),
  });

  return (
    <div>
      <PageHeader
        title="Verkaufsscheine"
        subtitle={data ? `${data.gesamt} Verkaufsschein${data.gesamt === 1 ? '' : 'e'}` : undefined}
        actions={<Button onClick={() => navigate('/verkaufsscheine/neu')}><Plus className="w-4 h-4" /><span className="sm:hidden">Neu</span><span className="hidden sm:inline">Neuer Verkaufsschein</span></Button>}
      />
      <div className="p-4 md:p-6 space-y-4 max-w-4xl mx-auto">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={eingabe}
            onChange={e => setEingabe(e.target.value)}
            placeholder="Nummer, Kunde, Telefon, E-Mail, Seriennummer oder Artikel suchen …"
            className="w-full pl-10 pr-11 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-400"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
          />
          {eingabe && (
            <button
              type="button"
              onClick={() => setEingabe('')}
              className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              aria-label="Suche leeren"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {ANSICHTEN.map(a => (
            <button
              key={a.id}
              type="button"
              onClick={() => { setzeParams({ ansicht: a.id }); setSeite(1); }}
              className={cn('min-h-[40px] px-4 rounded-full border text-sm font-medium transition-colors',
                ansicht === a.id ? 'bg-orange-500 border-orange-500 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-orange-300')}
            >
              {a.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16"><Spinner /></div>
        ) : !data?.eintraege.length ? (
          <Card><EmptyState icon={ClipboardList} message={
            q ? `Kein Verkaufsschein passt zu „${q}“`
              : ansicht === 'meine' ? 'Du hast noch keine Verkaufsscheine angelegt'
              : ansicht === 'heute' ? 'Heute wurde noch kein Verkaufsschein angelegt'
              : ansicht === 'lieferungen' ? 'Keine Verkaufsscheine mit Lieferung'
              : ansicht === 'offen' ? 'Keine offenen Verkaufsscheine mit Seriennummer'
              : ansicht === 'verkauft' ? 'Noch kein Verkaufsschein in SelectLine als verkauft erkannt'
              : 'Noch keine Verkaufsscheine angelegt'} /></Card>
        ) : (
          <Card className="divide-y divide-slate-100 overflow-hidden">
            {data.eintraege.map(s => {
              const lieferung = s.positionen.some(p => p.art === 'lieferung' || p.typ === 'lieferung');
              const sn = s.positionen.filter(p => p.seriennummer).map(p => p.seriennummer);
              return (
                <div
                  key={s._id}
                  onClick={() => navigate(`/verkaufsscheine/${s._id}`)}
                  className={cn('flex items-center gap-3 px-4 py-3 min-h-[64px] hover:bg-slate-50 active:bg-orange-50 cursor-pointer', s.storniert && 'opacity-60')}
                >
                  <div className="hidden sm:block font-mono text-xs text-slate-500 w-[4.5rem] flex-shrink-0">{s.nummer}</div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-slate-900 truncate">
                      <span className={cn(s.storniert && 'line-through')}>{s.kunde.name}</span>
                      {s.storniert && <span className="ml-2 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-red-600 border border-red-200">storniert</span>}
                      {!s.storniert && s.abgleich?.status === 'verkauft' && (
                        <span className="ml-2 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-green-50 text-green-700 border border-green-200"
                          title={s.abgleich.serien.filter(x => x.beleg).map(x => `${x.belegArt} ${x.beleg}`).join(', ') || 'In SelectLine abgebucht'}>verkauft</span>
                      )}
                      {!s.storniert && s.abgleich?.status === 'teilweise' && (
                        <span className="ml-2 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">teilweise verkauft</span>
                      )}
                    </div>
                    {lieferung && s.wunschtermin && (
                      <div className="sm:hidden inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded-md text-[11px] bg-sky-50 text-sky-700">
                        <Truck className="w-3 h-3" />{formatTermin(s.wunschtermin)}
                      </div>
                    )}
                    <div className="text-xs text-slate-500 truncate">
                      <span className="sm:hidden font-mono">{s.nummer} · </span>
                      {s.positionen.map(p => p.bezeichnung).join(', ')}
                      {sn.length > 0 && <span className="font-mono"> · SN {sn.join(', ')}</span>}
                    </div>
                  </div>
                  {lieferung && (
                    <span
                      title={s.wunschtermin ? `Lieferung, Wunschtermin ${formatTermin(s.wunschtermin)}` : 'Lieferung ohne Wunschtermin'}
                      className={cn('items-center gap-1 px-2 py-1 rounded-lg text-xs whitespace-nowrap flex-shrink-0', s.wunschtermin ? 'hidden sm:inline-flex' : 'inline-flex',
                        s.wunschtermin ? 'bg-sky-50 text-sky-700' : 'text-slate-400')}
                    >
                      <Truck className="w-3.5 h-3.5" />
                      {s.wunschtermin && <><CalendarDays className="w-3.5 h-3.5 hidden md:inline" />{formatTermin(s.wunschtermin)}</>}
                    </span>
                  )}
                  <div className="text-right whitespace-nowrap flex-shrink-0">
                    <div className={cn('text-sm font-semibold tabular-nums text-slate-800', s.storniert && 'line-through text-slate-400')}>{formatEuro(summe(s))}</div>
                    <div className="text-[11px] text-slate-400">{formatDate(s.datum)}<span className="hidden sm:inline"> · {s.erstelltVonName}</span></div>
                  </div>
                  <button
                    onClick={e => { e.stopPropagation(); oeffneDruck(s._id, navigate); }}
                    className="w-10 h-10 flex-shrink-0 flex items-center justify-center rounded-lg hover:bg-orange-50 text-slate-400 hover:text-orange-600"
                    title="Drucken"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </Card>
        )}

        {data && data.seiten > 1 && (
          <div className="flex items-center justify-center gap-3 text-sm">
            <Button variant="outline" size="sm" disabled={seite <= 1} onClick={() => setSeite(s => s - 1)}>Zurück</Button>
            <span className="text-slate-500">Seite {seite} von {data.seiten}</span>
            <Button variant="outline" size="sm" disabled={seite >= data.seiten} onClick={() => setSeite(s => s + 1)}>Weiter</Button>
          </div>
        )}
      </div>
    </div>
  );
}
