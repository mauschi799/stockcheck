import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { verkaufsscheinApi } from '../api';
import { Verkaufsschein, PositionArt } from '../types';
import { useBrandStore } from '../store/brandStore';
import { formatDate, formatTermin, LIEFERZEIT_STANDARD } from '../utils';

/**
 * A4-Ausdruck des Verkaufsscheins, aufgebaut wie das bisherige Papierformular „Grillverkauf“.
 * Die Spalte „bezahlt“ und die Zeilen unten bleiben leer: die füllen Kasse und Lager von Hand aus.
 */
const MIN_ZEILEN = 8;
const euro = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ADRESS_ZEILEN = 5;
// A4 hoch: 210 × 297 mm, Ränder oben/unten je 12 mm → nutzbare Höhe 273 mm
const PX_JE_MM = 96 / 25.4;
const BLATT_BREITE_PX = 210 * PX_JE_MM;

export default function VerkaufsscheinDruckPage() {
  const { id = '' } = useParams();
  const settings = useBrandStore(s => s.settings);
  const [params] = useSearchParams();
  const vorschau = params.get('vorschau') === '1';
  const { data: s, error } = useQuery<Verkaufsschein>({
    queryKey: ['verkaufsschein', id],
    queryFn: () => verkaufsscheinApi.get(id),
  });

  // Inhalt immer auf genau eine A4-Seite (hoch) bringen: ist er zu lang (viele Positionen, lange Notiz),
  // wird er verkleinert statt auf eine zweite Seite umzubrechen.
  const inhalt = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  const passeAn = useCallback(() => {
    const el = inhalt.current;
    const blatt = el?.parentElement;
    if (!el || !blatt) return;
    // Im Verhältnis zum Blatt messen, so stört die Bildschirm-Verkleinerung nicht
    const nutz = () => blatt.getBoundingClientRect().height * (273 / 297);
    let f = 1;
    el.style.zoom = '';
    for (let i = 0; i < 4; i++) { // Tabellen brechen beim Verkleinern neu um: mehrmals nachmessen
      const h = el.getBoundingClientRect().height;
      if (h <= nutz() + 0.5) break;
      f = Math.max(0.4, Math.floor(f * (nutz() / h) * 1000) / 1000);
      el.style.zoom = String(f);
    }
    // direkt am Element lassen (React setzt den Stil nicht neu, wenn sich der Wert nicht ändert)
    el.style.zoom = f < 1 ? String(f) : '';
    setFit(f);
  }, []);
  useLayoutEffect(() => { if (s) passeAn(); }, [s, passeAn]);

  // Bildschirm: Blatt auf schmalen Geräten (Smartphone, Tablet hochkant) ganz einpassen
  const [bildschirm, setBildschirm] = useState(1);
  useEffect(() => {
    const neu = () => setBildschirm(Math.min(1, (window.innerWidth - 16) / BLATT_BREITE_PX));
    neu();
    window.addEventListener('resize', neu);
    return () => window.removeEventListener('resize', neu);
  }, []);

  useEffect(() => {
    if (!s) return;
    document.title = `Verkaufsschein ${s.nummer}`;
    // Logo und Schrift erst laden lassen, dann neu einpassen und ggf. den Druckdialog öffnen
    let aktiv = true;
    const bilder = [...document.images].filter(b => !b.complete).map(b => new Promise(r => { b.onload = b.onerror = r; }));
    const t = setTimeout(() => {
      Promise.race([Promise.all([document.fonts?.ready, ...bilder]), new Promise(r => setTimeout(r, 2500))]).then(() => {
        if (!aktiv) return;
        passeAn();
        if (!vorschau) requestAnimationFrame(() => { if (aktiv) window.print(); });
      });
    }, 400);
    return () => { aktiv = false; clearTimeout(t); };
  }, [s, vorschau, passeAn]);

  if (error) return <p style={{ padding: 24 }}>Verkaufsschein nicht gefunden.</p>;
  if (!s) return <p style={{ padding: 24 }}>Wird geladen …</p>;

  // Adresse: Zusatz leer → alles rückt eine Zeile nach oben
  const adresse = [s.kunde.name, s.kunde.zusatz, s.kunde.strasse, s.kunde.plzOrt].filter(z => z && z.trim());
  while (adresse.length < ADRESS_ZEILEN) adresse.push('');
  const leerZeilen = Math.max(0, MIN_ZEILEN - s.positionen.length);
  // Drucklogo aus Whitelabel, sonst das Maxgas-Logo
  const logo = settings.logos?.print || '/maxgas-logo.png';
  const hatPreise = s.positionen.some(p => p.einzelpreis !== null && p.einzelpreis !== undefined);
  const gesamt = s.positionen.reduce((n, p) => n + (p.einzelpreis ?? 0) * p.menge, 0);
  const geliefert = s.positionen.some(p => p.art === 'lieferung' || p.typ === 'lieferung');
  const kreuz = (art: PositionArt | null, soll: PositionArt) => (art === soll ? '✕' : '');

  return (
    <div className="druck">
      <style>{DRUCK_CSS}</style>
      <div className="aktionen">
        <button onClick={() => window.print()}>Drucken</button>
        <button onClick={() => window.close()}>Schließen</button>
      </div>

      <div className="blatt" style={{ '--bz': bildschirm } as React.CSSProperties}>
       <div className="inhalt" ref={inhalt} data-fit={fit}>
        <header>
          <div className="nummer">
            Nr. <strong>{s.nummer}</strong>
            {s.storniert && <span className="storno">STORNIERT</span>}
          </div>
          {logo ? <img src={logo} alt="" className="logo" /> : <div className="logo-text">{settings.appName}</div>}
        </header>
        <h1>Verkaufsschein</h1>

        <table className="adresse">
          <colgroup><col style={{ width: '24%' }} /><col /></colgroup>
          <tbody>
            <tr>
              <th className="kopf">Adresse:</th>
              <td className="ohne-rahmen datum">Datum: <strong>{formatDate(s.datum)}</strong></td>
            </tr>
            {adresse.map((z, i) => (
              <tr key={i}><td colSpan={2} className={i === 0 ? 'name' : ''}>{z}</td></tr>
            ))}
            <tr>
              <th className="kopf">Telefon-Nr.</th>
              <td>{s.kunde.telefon}</td>
            </tr>
            <tr>
              <th className="kopf">E-Mail</th>
              <td>{s.kunde.email}</td>
            </tr>
          </tbody>
        </table>

        <table className="artikel">
          <colgroup>
            <col style={{ width: '15%' }} /><col style={{ width: '29%' }} /><col style={{ width: '7.4%' }} /><col style={{ width: '11.6%' }} />
            <col style={{ width: '9.25%' }} /><col style={{ width: '9.25%' }} /><col style={{ width: '9.25%' }} /><col style={{ width: '9.25%' }} />
          </colgroup>
          <thead>
            <tr>
              <th colSpan={5} className="ohne-rahmen" />
              <th colSpan={3} className="ankreuzen">bitte ankreuzen!!!!</th>
            </tr>
            <tr>
              <th className="nr">Artikel-Nr.</th>
              <th className="bez">Bezeichnung</th>
              <th className="menge">Menge</th>
              <th className="preis">Preis €</th>
              <th className="klein">Abholung</th>
              <th className="klein">Lieferung</th>
              <th className="klein">mit&shy;genommen</th>
              <th className="klein">bezahlt</th>
            </tr>
          </thead>
          <tbody>
            {s.positionen.map((p, i) => (
              <tr key={i}>
                <td className="nr mono">{p.artikelnummer}</td>
                <td className="bez">
                  <div>{p.bezeichnung}</div>
                  {p.seriennummer && (
                    <div className="sn">SN <strong className="mono">{p.seriennummer}</strong></div>
                  )}
                  {p.typ === 'lieferung' && s.entfernungKm != null && (
                    <div className="sn">Entfernung ca. {s.entfernungKm.toLocaleString('de-DE', { maximumFractionDigits: 0 })} km</div>
                  )}
                </td>
                <td className="menge">{p.menge.toLocaleString('de-DE')} {p.einheit}</td>
                <td className="preis">
                  {p.einzelpreis !== null && p.einzelpreis !== undefined ? (
                    <>
                      <div>{euro(p.einzelpreis * p.menge)}</div>
                      {p.menge !== 1 && <div className="einzel">à {euro(p.einzelpreis)}</div>}
                    </>
                  ) : ''}
                </td>
                <td className="x">{kreuz(p.art, 'abholung')}</td>
                <td className="x">{kreuz(p.art, 'lieferung')}</td>
                <td className="x">{kreuz(p.art, 'mitgenommen')}</td>
                <td className="x" />
              </tr>
            ))}
            {Array.from({ length: leerZeilen }).map((_, i) => (
              <tr key={`leer-${i}`}><td /><td /><td /><td /><td /><td /><td /><td /></tr>
            ))}
            {hatPreise && (
              <tr className="summe">
                <td colSpan={3} className="summe-text">Gesamtsumme inkl. MwSt.</td>
                <td className="preis summe-wert">{euro(gesamt)}</td>
                <td colSpan={4} className="ohne-rahmen" />
              </tr>
            )}
          </tbody>
        </table>

        {geliefert && (
          <div className="termin">
            <strong>Liefertermin:</strong>{' '}
            {s.wunschtermin ? <>Wunschtermin <strong>{formatTermin(s.wunschtermin)}</strong></> : LIEFERZEIT_STANDARD}
            {s.terminHinweis && <> · {s.terminHinweis}</>}
          </div>
        )}
        {s.notiz && <div className="notiz"><strong>Notiz:</strong> {s.notiz}</div>}

        <div className="fuss">
          <div className="linien">
            <div><span>im Haus:</span><i /></div>
            <div><span>Kunde informiert:</span><i /></div>
            <div><span>Abgeholt/Geliefert:</span><i /></div>
          </div>
          <table className="boxen">
            <tbody>
              <tr><th>Aufbau:</th><td className="x">{s.aufbau ? '✕' : ''}</td></tr>
              <tr><th>Karton:</th><td className="x">{s.karton ? '✕' : ''}</td></tr>
            </tbody>
          </table>
        </div>

        <footer>Erstellt von {s.erstelltVonName} · {new Date(s.createdAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })} Uhr</footer>
       </div>
      </div>
    </div>
  );
}

// Einheitliche Schrift auf allen Geräten: Carlito (frei, gleiche Form und Maße wie Calibri)
const DRUCK_CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Carlito:ital,wght@0,400;0,700;1,400;1,700&display=swap');
  /* Immer DIN A4 hochkant, eine Seite. Ränder stecken im Blatt selbst, damit jeder Browser gleich druckt. */
  @page { size: A4 portrait; margin: 0; }
  body { background: #e2e8f0; }
  .druck { font-family: Carlito, Calibri, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #000; font-variant-numeric: tabular-nums; -webkit-text-size-adjust: 100%; }
  .druck button { font-family: inherit; }
  .aktionen { display: flex; gap: 8px; justify-content: center; padding: 12px; }
  .aktionen button { padding: 8px 18px; border-radius: 10px; border: 1px solid #cbd5e1; background: #fff; font-size: 14px; cursor: pointer; }
  .aktionen button:first-child { background: #f97316; color: #fff; border-color: #f97316; }
  .blatt { width: 210mm; height: 297mm; overflow: hidden; margin: 0 auto 24px; background: #fff; padding: 12mm 12mm 12mm 14mm; box-sizing: border-box; box-shadow: 0 4px 24px rgba(0,0,0,.12); }
  @media screen { .blatt { zoom: var(--bz, 1); } }
  header { display: flex; justify-content: space-between; align-items: flex-start; min-height: 16mm; }
  .nummer { font-size: 11pt; padding-top: 2mm; }
  .nummer strong { font-size: 14pt; letter-spacing: .5px; }
  .storno { margin-left: 10px; color: #b91c1c; border: 2px solid #b91c1c; padding: 1px 6px; font-weight: 700; }
  .logo { max-height: 16mm; max-width: 70mm; object-fit: contain; }
  .logo-text { font-size: 20pt; font-weight: 800; color: #1d4ed8; }
  h1 { text-align: center; font-size: 22pt; font-style: italic; font-weight: 700; margin: 4mm 0 7mm; }
  table { border-collapse: collapse; width: 100%; }
  td, th { border: 1px solid #000; padding: 0 2mm; text-align: left; vertical-align: middle; }
  .ohne-rahmen { border: none !important; background: none !important; }
  .adresse { width: 85%; table-layout: fixed; }
  .adresse th.kopf { font-size: 13pt; height: 9mm; }
  .adresse td { height: 9mm; font-size: 12pt; }
  .adresse td.name { font-weight: 700; }
  .adresse td.datum { text-align: right; font-size: 10pt; vertical-align: bottom; padding-right: 0; }
  .artikel { margin-top: 9mm; table-layout: fixed; }
  .artikel th { font-size: 10pt; font-weight: 400; vertical-align: bottom; padding-bottom: 1mm; height: 15mm; }
  .artikel th.nr, .artikel th.bez { font-size: 13pt; font-weight: 700; }
  .artikel th.nr { text-align: center; }
  .artikel th.ankreuzen { background: #00b050; text-align: center; font-size: 13pt; font-weight: 700; height: 8mm; vertical-align: middle; }
  .artikel th.klein { text-align: center; hyphens: manual; font-size: 9pt; padding: 0 0.8mm 1mm; overflow-wrap: anywhere; }
  .artikel .menge { text-align: right; font-size: 10pt; white-space: nowrap; }
  .artikel th.menge { text-align: center; }
  .artikel td { height: 12.5mm; font-size: 11pt; }
  .artikel td.nr { font-size: 9pt; word-break: break-all; }
  .artikel .preis { text-align: right; font-size: 10.5pt; white-space: nowrap; }
  .artikel th.preis { text-align: center; }
  .artikel .einzel { font-size: 8.5pt; color: #333; }
  .artikel tr.summe td { height: 10mm; }
  .artikel .summe-text { text-align: right; font-weight: 700; font-size: 11pt; border-left: none; border-bottom: none; }
  .artikel .summe-wert { font-weight: 700; font-size: 12pt; border: 2px solid #000; }
  .x { text-align: center !important; font-size: 15pt !important; font-weight: 700; }
  .mono { letter-spacing: .2px; }
  .sn { font-size: 9.5pt; margin-top: .5mm; }
  .termin { margin-top: 4mm; font-size: 11pt; border: 1.5px solid #000; padding: 2mm 2.5mm; }
  .notiz { margin-top: 4mm; font-size: 10.5pt; border: 1px solid #000; padding: 2mm; }
  .fuss { display: flex; justify-content: space-between; align-items: flex-start; margin-top: 9mm; }
  .linien { width: 55%; }
  .linien div { display: flex; align-items: flex-end; height: 9mm; font-size: 11pt; }
  .linien span { width: 38%; text-align: right; padding-right: 1mm; }
  .linien i { flex: 1; border-bottom: 1px solid #000; height: 6mm; }
  .boxen { width: 18.4%; }
  .boxen th { font-weight: 400; font-size: 11pt; height: 9mm; vertical-align: bottom; width: 50%; }
  footer { margin-top: 10mm; font-size: 8.5pt; color: #555; }
  @media print {
    body { background: #fff; }
    .aktionen { display: none; }
    html, body { margin: 0; padding: 0; }
    .blatt { width: 210mm; height: 296.5mm; margin: 0; box-shadow: none; zoom: 1; break-after: avoid; page-break-after: avoid; }
    .artikel th.ankreuzen { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
`;
