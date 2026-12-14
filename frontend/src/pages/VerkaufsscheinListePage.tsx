import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, Search, ClipboardList, Printer, Truck } from 'lucide-react';
import { verkaufsscheinApi } from '../api';
import { Verkaufsschein } from '../types';
import { PageHeader, Card, Spinner, Button, EmptyState } from '../components/ui';
import { formatDate, cn } from '../utils';

export default function VerkaufsscheinListePage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const [eingabe, setEingabe] = useState(q);
  const [seite, setSeite] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      if (eingabe.trim() !== q) { setParams(eingabe.trim() ? { q: eingabe.trim() } : {}, { replace: true }); setSeite(1); }
    }, 350);
    return () => clearTimeout(t);
  }, [eingabe, q, setParams]);

  const { data, isLoading } = useQuery<{ eintraege: Verkaufsschein[]; gesamt: number; seiten: number }>({
    queryKey: ['verkaufsscheine', q, seite],
    queryFn: () => verkaufsscheinApi.liste(q, seite),
  });

  return (
    <div>
      <PageHeader
        title="Verkaufsscheine"
        subtitle={data ? `${data.gesamt} Verkaufsschein${data.gesamt === 1 ? '' : 'e'}` : undefined}
        actions={<Button onClick={() => navigate('/verkaufsscheine/neu')}><Plus className="w-4 h-4" />Neuer Verkaufsschein</Button>}
      />
      <div className="p-4 md:p-6 space-y-4 max-w-4xl">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={eingabe}
            onChange={e => setEingabe(e.target.value)}
            placeholder="Nummer, Kunde, Telefon, E-Mail, Seriennummer oder Artikel suchen …"
            className="w-full pl-10 pr-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-400"
          />
        </div>

        {isLoading ? (
          <div className="flex justify-center py-16"><Spinner /></div>
        ) : !data?.eintraege.length ? (
          <Card><EmptyState icon={ClipboardList} message={q ? `Kein Verkaufsschein passt zu „${q}“` : 'Noch keine Verkaufsscheine angelegt'} /></Card>
        ) : (
          <Card className="divide-y divide-slate-100 overflow-hidden">
            {data.eintraege.map(s => {
              const lieferung = s.positionen.some(p => p.art === 'lieferung' || p.typ === 'lieferung');
              const sn = s.positionen.filter(p => p.seriennummer).map(p => p.seriennummer);
              return (
                <div
                  key={s._id}
                  onClick={() => navigate(`/verkaufsscheine/${s._id}`)}
                  className={cn('flex items-center gap-3 px-4 py-3 hover:bg-slate-50 cursor-pointer', s.storniert && 'opacity-60')}
                >
                  <div className="font-mono text-xs text-slate-500 w-[4.5rem] flex-shrink-0">{s.nummer}</div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-slate-900 truncate">
                      <span className={cn(s.storniert && 'line-through')}>{s.kunde.name}</span>
                      {s.storniert && <span className="ml-2 text-[11px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-red-600 border border-red-200">storniert</span>}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {s.positionen.map(p => p.bezeichnung).join(', ')}
                      {sn.length > 0 && <span className="font-mono"> · SN {sn.join(', ')}</span>}
                    </div>
                  </div>
                  {lieferung && <span title="mit Lieferung"><Truck className="w-4 h-4 text-slate-400 flex-shrink-0" /></span>}
                  <div className="text-xs text-slate-400 whitespace-nowrap hidden sm:block">{formatDate(s.datum)}<br />{s.erstelltVonName}</div>
                  <button
                    onClick={e => { e.stopPropagation(); window.open(`/verkaufsscheine/${s._id}/druck`, '_blank'); }}
                    className="p-2 rounded-lg hover:bg-orange-50 text-slate-400 hover:text-orange-600"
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
