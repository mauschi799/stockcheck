import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn, formatTermin } from '../utils';
import { alsIso, ausIso, feiertageRlp, fruehesterLiefertag, keinLiefertag } from '../utils/liefertage';

const WOCHENTAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/**
 * Kalender für den Wunschtermin der Lieferung.
 * Wählbar ist jeder Werktag ab heute + 1 Woche; Wochenenden und Feiertage in RLP sind rot und gesperrt.
 * `gespeichert`: bisher gespeicherter Termin – bleibt angezeigt, auch wenn er nach den Regeln nicht mehr wählbar wäre.
 */
export default function LieferterminWahl({ value, onChange, disabled, gespeichert }: {
  value: string; onChange: (t: string) => void; disabled?: boolean; gespeichert?: string | null;
}) {
  const [offen, setOffen] = useState(false);
  const frueh = fruehesterLiefertag();
  const start = ausIso(value || frueh);
  const [monat, setMonat] = useState(() => new Date(start.getFullYear(), start.getMonth(), 1));
  const box = useRef<HTMLDivElement>(null);

  // Beim Öffnen zum gewählten (oder frühesten) Termin springen; Klick daneben schließt
  useEffect(() => {
    if (!offen) return;
    const s = ausIso(value || frueh);
    setMonat(new Date(s.getFullYear(), s.getMonth(), 1));
    const zu = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOffen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOffen(false); };
    document.addEventListener('mousedown', zu);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', zu); document.removeEventListener('keydown', esc); };
  }, [offen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Raster: Montag als erster Wochentag
  const versatz = (monat.getDay() + 6) % 7;
  const tageImMonat = new Date(monat.getFullYear(), monat.getMonth() + 1, 0).getDate();
  const zellen: (Date | null)[] = [
    ...Array(versatz).fill(null),
    ...Array.from({ length: tageImMonat }, (_, i) => new Date(monat.getFullYear(), monat.getMonth(), i + 1)),
  ];
  while (zellen.length % 7) zellen.push(null);
  const erstesErlaubt = ausIso(frueh);
  // Feiertage des angezeigten Monats (auf dem iPad gibt es keinen Maus-Hinweis)
  const praefix = `${monat.getFullYear()}-${String(monat.getMonth() + 1).padStart(2, '0')}`;
  const feiertage = [...feiertageRlp(monat.getFullYear())].filter(([t]) => t.startsWith(praefix));
  const zurueckMoeglich = monat > new Date(erstesErlaubt.getFullYear(), erstesErlaubt.getMonth(), 1);

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOffen(o => !o)}
        aria-label="Wunschtermin"
        aria-expanded={offen}
        className={cn(
          'w-full flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-left text-sm',
          'focus:outline-none focus:ring-2 focus:ring-orange-400 disabled:bg-slate-100 disabled:text-slate-500',
        )}
      >
        <CalendarDays className="w-4 h-4 text-slate-500 shrink-0" />
        <span className={cn('flex-1', !value && 'text-slate-400')}>{value ? formatTermin(value) : 'Kein Wunschtermin'}</span>
      </button>

      {offen && (
        <div className="absolute z-30 mt-1 w-[19rem] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
          <div className="flex items-center justify-between mb-2">
            <button type="button" disabled={!zurueckMoeglich} onClick={() => setMonat(m => new Date(m.getFullYear(), m.getMonth() - 1, 1))}
              className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30" aria-label="Vorheriger Monat">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-sm font-semibold">{MONATE[monat.getMonth()]} {monat.getFullYear()}</span>
            <button type="button" onClick={() => setMonat(m => new Date(m.getFullYear(), m.getMonth() + 1, 1))}
              className="p-1.5 rounded-lg hover:bg-slate-100" aria-label="Nächster Monat">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {WOCHENTAGE.map((w, i) => (
              <span key={w} className={cn('text-[11px] font-medium py-1', i >= 5 ? 'text-red-400' : 'text-slate-500')}>{w}</span>
            ))}
            {zellen.map((d, i) => {
              if (!d) return <span key={i} />;
              const t = alsIso(d);
              const grund = keinLiefertag(d);
              const zuFrueh = t < frueh;
              const gewaehlt = t === value;
              const gesperrt = !!grund || zuFrueh;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={gesperrt && !(gewaehlt && t === gespeichert)}
                  title={grund || (zuFrueh ? 'Zu früh: frühestens eine Woche nach heute' : undefined)}
                  onClick={() => { onChange(t); setOffen(false); }}
                  className={cn(
                    'h-10 rounded-lg text-sm tabular-nums',
                    gewaehlt ? 'bg-orange-500 text-white font-semibold'
                      : grund ? 'bg-red-50 text-red-300 cursor-not-allowed'
                      : zuFrueh ? 'text-slate-300 cursor-not-allowed'
                      : 'text-slate-800 hover:bg-orange-50',
                    t === frueh && !gewaehlt && 'ring-1 ring-orange-300',
                  )}
                >
                  {d.getDate()}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
            <span className="flex items-center gap-1"><i className="inline-block w-3 h-3 rounded bg-red-50 border border-red-100" /> Wochenende/Feiertag</span>
            <span>Frühestens {formatTermin(frueh)}</span>
          </div>
          {feiertage.length > 0 && (
            <ul className="mt-1.5 text-[11px] text-red-500 space-y-0.5">
              {feiertage.map(([t, n]) => <li key={t}>{t.slice(8, 10)}.{t.slice(5, 7)}. {n}</li>)}
            </ul>
          )}
          {value && (
            <button type="button" onClick={() => { onChange(''); setOffen(false); }}
              className="mt-2 flex items-center gap-1 text-xs text-slate-500 hover:text-red-600">
              <X className="w-3.5 h-3.5" /> Ohne Wunschtermin (Lieferung innerhalb von 4 Wochen)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
