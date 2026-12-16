import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star, RefreshCw, ChevronRight, Trash2 } from 'lucide-react';
import { stockApi } from '../api';
import { Favorit, Kurzbestand } from '../types';
import { PageHeader, Card, EmptyState, Spinner, Button, AmpelBadge, AktionsPreis } from '../components/ui';
import { formatMenge } from '../utils';

type Eintrag = Favorit & Kurzbestand;

export default function MerklistePage() {
  const qc = useQueryClient();
  const { data = [], isLoading, isFetching, refetch } = useQuery<Eintrag[]>({
    queryKey: ['favoriten'],
    queryFn: () => stockApi.favoriten(),
    staleTime: 30_000,
  });

  const entfernen = useMutation({
    mutationFn: (nr: string) => stockApi.favoritEntfernen(nr),
    onSuccess: (liste: Favorit[], nr) => {
      qc.setQueryData<Eintrag[]>(['favoriten'], old => (old || []).filter(e => e.artikelnummer !== nr));
      qc.setQueryData(['favoriten-liste'], liste);
    },
  });

  return (
    <div>
      <PageHeader
        title="Merkliste"
        subtitle="Artikel, deren Bestand Sie häufig prüfen"
        actions={data.length > 0 && (
          <Button size="sm" variant="outline" onClick={() => refetch()} loading={isFetching}>
            {!isFetching && <RefreshCw className="w-4 h-4" />} Aktualisieren
          </Button>
        )}
      />
      <div className="p-4 md:p-6 max-w-4xl mx-auto">
        {isLoading ? (
          <Card><Spinner /></Card>
        ) : data.length === 0 ? (
          <Card>
            <EmptyState icon={Star} message="Noch keine Artikel gemerkt – in der Artikelansicht auf „Merken“ tippen" />
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <ul className="divide-y divide-slate-100">
              {data.map(e => (
                <li key={e.artikelnummer} className="flex items-center">
                  <Link
                    to={`/bestand/${encodeURIComponent(e.artikelnummer)}`}
                    className="flex-1 min-w-0 flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition-colors"
                  >
                    <Star className="w-4 h-4 text-amber-400 fill-amber-400 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-slate-900 truncate">{e.bezeichnung || e.artikelnummer}</div>
                      <div className="text-xs text-slate-500 font-mono">{e.artikelnummer}</div>
                      {e.aktion && <AktionsPreis streichpreis={e.aktion.streichpreis} preis={e.aktion.preis} groesse="sm" className="mt-1 !justify-start" />}
                    </div>
                    <div className="text-right flex-shrink-0">
                      {e.fehler ? (
                        <span className="text-xs text-slate-400">nicht abrufbar</span>
                      ) : (
                        <>
                          <AmpelBadge verfuegbar={e.verfuegbar} />
                          {e.bestand !== null && e.bestand !== e.verfuegbar && (
                            <div className="text-[11px] text-slate-400 mt-0.5">Bestand {formatMenge(e.bestand)}</div>
                          )}
                        </>
                      )}
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 flex-shrink-0" />
                  </Link>
                  <button
                    onClick={() => entfernen.mutate(e.artikelnummer)}
                    className="p-3 mr-1 text-slate-300 hover:text-red-500 transition-colors"
                    title="Von der Merkliste entfernen"
                    aria-label={`${e.bezeichnung || e.artikelnummer} von der Merkliste entfernen`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
