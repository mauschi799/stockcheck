import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Database, RefreshCw, CheckCircle, XCircle, AlertTriangle, Plug, Clock } from 'lucide-react';
import { stockApi } from '../api';
import { PageHeader, Card, Button, Spinner } from '../components/ui';
import { formatDateTime, cn } from '../utils';

interface IndexStatus {
  anzahl: number;
  intervallStunden: number;
  laeuft: { gestartetAm: string; geladen: number; ausgeloestVon: string } | null;
  letzter: {
    gestartetAm?: string; beendetAm?: string; erfolgreich?: boolean; anzahl?: number; abfragen?: number;
    dauerMs?: number; ausgeloestVon?: string; meldung?: string | null; warnungen: string[];
  } | null;
}

const dauer = (ms?: number) => {
  if (!ms && ms !== 0) return '–';
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
};

export default function SelectLinePage() {
  const qc = useQueryClient();

  const { data: verbindung, isFetching: testLaeuft, refetch: testen } = useQuery<any>({
    queryKey: ['sl-test'],
    queryFn: stockApi.test,
    retry: 0,
  });

  const { data: index, isLoading } = useQuery<IndexStatus>({
    queryKey: ['sl-index'],
    queryFn: stockApi.index,
    // während eines Abgleichs alle 2 s den Fortschritt holen
    refetchInterval: (q) => (q.state.data?.laeuft ? 2000 : false),
  });

  const sync = useMutation({
    mutationFn: stockApi.sync,
    onSettled: () => qc.invalidateQueries({ queryKey: ['sl-index'] }),
  });

  const letzter = index?.letzter;

  return (
    <div>
      <PageHeader title="SelectLine & Artikel" subtitle="Verbindung und Artikelindex für die Suche" />
      <div className="p-4 md:p-6 max-w-3xl mx-auto space-y-4">

        {/* Verbindung */}
        <Card className="p-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center flex-shrink-0">
              <Plug className="w-5 h-5 text-slate-500" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="font-semibold text-slate-900">Verbindung zu SelectLine</h2>
              {testLaeuft && !verbindung ? (
                <p className="text-sm text-slate-400 mt-1">Prüfe …</p>
              ) : verbindung?.connected ? (
                <p className="flex items-center gap-1.5 text-sm text-green-700 mt-1">
                  <CheckCircle className="w-4 h-4" />
                  {verbindung.demo ? 'Demo-Modus aktiv (Beispieldaten)' : `Verbunden mit ${verbindung.baseUrl}`}
                </p>
              ) : (
                <p className="flex items-start gap-1.5 text-sm text-red-600 mt-1">
                  <XCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  {verbindung?.message || 'Nicht verbunden'}
                </p>
              )}
            </div>
            <Button size="sm" variant="outline" onClick={() => testen()} loading={testLaeuft}>Erneut prüfen</Button>
          </div>
        </Card>

        {/* Artikelindex */}
        <Card className="p-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center flex-shrink-0">
              <Database className="w-5 h-5 text-orange-500" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="font-semibold text-slate-900">Artikelindex</h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Kopie der Artikelstammdaten für die Suche mit Tippfehler-Erkennung. Die Bestände kommen
                immer live aus SelectLine. Abgleich automatisch alle {index?.intervallStunden ?? '…'} Stunden.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => sync.mutate()}
              loading={sync.isPending || !!index?.laeuft}
              disabled={!!index?.laeuft}
            >
              {!index?.laeuft && !sync.isPending && <RefreshCw className="w-4 h-4" />}
              Jetzt abgleichen
            </Button>
          </div>

          {isLoading ? <Spinner /> : index && (
            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <Stat label="Artikel im Index" wert={index.anzahl.toLocaleString('de-DE')} />
                <Stat label="Letzter Abgleich" wert={letzter?.beendetAm ? formatDateTime(letzter.beendetAm) : '–'} />
                <Stat label="Dauer" wert={dauer(letzter?.dauerMs)} className="hidden sm:block" />
              </div>

              {index.laeuft && (
                <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-blue-50 border border-blue-200 text-sm text-blue-800">
                  <span className="w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  Abgleich läuft ({index.laeuft.ausgeloestVon}) – {index.laeuft.geladen.toLocaleString('de-DE')} Artikel geladen …
                </div>
              )}

              {letzter && !index.laeuft && letzter.beendetAm && (
                <div className={cn(
                  'flex items-start gap-2 px-4 py-3 rounded-xl border text-sm',
                  letzter.erfolgreich ? 'bg-green-50 border-green-200 text-green-800' : 'bg-red-50 border-red-200 text-red-700'
                )}>
                  {letzter.erfolgreich ? <CheckCircle className="w-4 h-4 mt-0.5 flex-shrink-0" /> : <XCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />}
                  <div>
                    {letzter.erfolgreich
                      ? `${(letzter.anzahl ?? 0).toLocaleString('de-DE')} Artikel abgeglichen mit ${letzter.abfragen} Abfragen (ausgelöst: ${letzter.ausgeloestVon}).`
                      : `Letzter Abgleich fehlgeschlagen: ${letzter.meldung}`}
                  </div>
                </div>
              )}

              {letzter?.warnungen?.map((w, i) => (
                <div key={i} className="flex items-start gap-2 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-800">
                  <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" /> {w}
                </div>
              ))}

              {index.anzahl === 0 && !index.laeuft && (
                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                  <Clock className="w-3.5 h-3.5" />
                  Solange der Index leer ist, sucht Stockcheck direkt in SelectLine – ohne Tippfehler-Erkennung.
                </p>
              )}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, wert, className }: { label: string; wert: string; className?: string }) {
  return (
    <div className={cn('rounded-xl bg-slate-50 px-4 py-3', className)}>
      <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{label}</div>
      <div className="text-lg font-bold text-slate-800 mt-0.5">{wert}</div>
    </div>
  );
}
