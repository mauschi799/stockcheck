import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { verkaufsscheinApi } from '../api';
import { Verkaufsschein } from '../types';
import { useBrandStore } from '../store/brandStore';
import { formatDate, formatTermin, LIEFERZEIT_STANDARD, ART_LABELS } from '../utils';

/**
 * A4-Ausdruck des Verkaufsscheins: schlichtes Geschäftsformular.
 * Unten stehen Abhak-Felder, die Kasse und Lager von Hand ausfüllen – welche, hängt von der Übergabe ab.
 */
const euro = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// A4 hoch: 210 × 297 mm, Ränder oben/unten je 12 mm → nutzbare Höhe 273 mm
const PX_JE_MM = 96 / 25.4;
const BLATT_BREITE_PX = 210 * PX_JE_MM;

export default function VerkaufsscheinDruckPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  // Als eigener Tab geöffnet → Tab schließen; im selben Fenster (Home-Bildschirm-App) → zurück zum Verkaufsschein
  const schliessen = () => { if (window.opener) window.close(); else navigate(`/verkaufsscheine/${id}`); };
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
    const einpassen = () => {
      let f = 1;
      el.style.zoom = '';
      for (let i = 0; i < 4; i++) { // Tabellen brechen beim Verkleinern neu um: mehrmals nachmessen
        const h = el.getBoundingClientRect().height;
        if (h <= nutz() + 0.5) break;
        f = Math.max(0.4, Math.floor(f * (nutz() / h) * 1000) / 1000);
        el.style.zoom = String(f);
      }
      return f;
    };
    const f = einpassen();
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

  if (error) return <p style={{ padding: 24 }}>Verkaufsschein nicht gefunden. <button onClick={() => navigate('/verkaufsscheine')}>Zur Liste</button></p>;
  if (!s) return <p style={{ padding: 24 }}>Wird geladen …</p>;

  // Adresse: nur ausgefüllte Zeilen
  const adresse = [s.kunde.zusatz, s.kunde.strasse, s.kunde.plzOrt].filter(z => z && z.trim());
  // Drucklogo aus Whitelabel, sonst das Maxgas-Logo
  const logo = settings.logos?.print || '/maxgas-logo.png';
  const gesamt = s.positionen.reduce((n, p) => n + (p.einzelpreis ?? 0) * p.menge, 0);
  const arten = new Set(s.positionen.filter(p => p.typ !== 'lieferung' && p.typ !== 'aufbau').map(p => p.art));
  const geliefert = arten.has('lieferung') || s.positionen.some(p => p.typ === 'lieferung');
  // Abhak-Felder je nach Übergabe: Lieferung → Geliefert; Abholung → Ware im Haus, Kunde informiert, Abgeholt; Mitnahme → Abgeholt
  const stationen = [
    'Bezahlt',
    ...(arten.has('abholung') ? ['Ware im Haus', 'Kunde informiert'] : []),
    ...(arten.has('abholung') || arten.has('mitgenommen') ? ['Abgeholt'] : []),
    ...(geliefert ? ['Geliefert'] : []),
  ];
  const aktionen = [...new Set(s.positionen.map(p => p.aktion).filter((x): x is string => !!x))];
  const erstellt = new Date(s.createdAt);
  const ja = (b: boolean) => (b ? 'ja' : 'nein');

  return (
    <div className="druck">
      <style>{DRUCK_CSS}</style>
      <div className="aktionen">
        <button onClick={() => window.print()}>Drucken</button>
        <button onClick={schliessen}>{window.opener ? 'Schließen' : 'Zurück'}</button>
      </div>

      <div className="blatt" style={{ '--bz': bildschirm } as React.CSSProperties}>
       <div className="inhalt" ref={inhalt} data-fit={fit}>
        <header>
          {logo ? <img src={logo} alt="" className="logo" /> : <div className="logo-text">{settings.appName}</div>}
          <div className="titel">
            <h1>Verkaufsschein</h1>
            <div className="nummer">Nr. <strong>{s.nummer}</strong> · {formatDate(s.datum)}</div>
            {s.storniert && <div className="storno">STORNIERT</div>}
          </div>
        </header>

        <section className="angaben">
          <div className="kunde">
            <h2>Kunde</h2>
            <div className="name">{s.kunde.name}</div>
            {adresse.map((z, i) => <div key={i}>{z}</div>)}
          </div>
          <div>
            <h2>Angaben</h2>
            <table className="infos"><tbody>
              <tr><td>Verkäufer</td><td>{s.erstelltVonName}</td></tr>
              <tr><td>Telefon</td><td>{s.kunde.telefon || '–'}</td></tr>
              <tr><td>E-Mail</td><td>{s.kunde.email || '–'}</td></tr>
              <tr><td>Aufbau</td><td>{ja(s.aufbau)}</td></tr>
              <tr><td>Karton</td><td>{ja(s.karton)}</td></tr>
            </tbody></table>
          </div>
        </section>

        <table className="liste">
          <colgroup><col style={{ width: '19%' }} /><col /><col style={{ width: '9%' }} /><col style={{ width: '14%' }} /><col style={{ width: '14%' }} /></colgroup>
          <thead>
            <tr><th>Artikel-Nr.</th><th>Bezeichnung</th><th className="r">Menge</th><th>Übergabe</th><th className="r">Preis €</th></tr>
          </thead>
          <tbody>
            {s.positionen.map((p, i) => (
              <tr key={i}>
                <td className="nr">{p.artikelnummer}</td>
                <td>
                  <div>{p.bezeichnung}</div>
                  {p.aktion && <div className="klein aktion">Aktion {p.aktion}</div>}
                  {(p.seriennummer || p.bemerkung) && (
                    <div className="klein">
                      {p.seriennummer && <>SN <strong>{p.seriennummer}</strong></>}
                      {p.seriennummer && p.bemerkung && ' · '}
                      {p.bemerkung}
                    </div>
                  )}
                  {p.typ === 'lieferung' && s.entfernungKm != null && (
                    <div className="klein">Entfernung ca. {s.entfernungKm.toLocaleString('de-DE', { maximumFractionDigits: 0 })} km</div>
                  )}
                </td>
                <td className="r">{p.menge.toLocaleString('de-DE')}{p.einheit && p.einheit !== 'Stk' ? ` ${p.einheit}` : ''}</td>
                <td>{p.typ === 'artikel' && p.art ? ART_LABELS[p.art] : ''}</td>
                <td className="r">
                  {p.einzelpreis !== null && p.einzelpreis !== undefined ? (
                    <>
                      {p.aktion && p.streichpreis != null && p.streichpreis > p.einzelpreis && (
                        <div className="streich">{euro(p.streichpreis * p.menge)}</div>
                      )}
                      <div className={p.aktion && p.streichpreis != null && p.streichpreis > p.einzelpreis ? 'aktionspreis' : undefined}>{euro(p.einzelpreis * p.menge)}</div>
                      {p.menge !== 1 && <div className="klein">à {euro(p.einzelpreis)}</div>}
                    </>
                  ) : ''}
                </td>
              </tr>
            ))}
            <tr className="summe">
              <td />
              <td colSpan={3}>Gesamtsumme inkl. MwSt.</td>
              <td className="r">{euro(gesamt)}</td>
            </tr>
          </tbody>
        </table>

        {geliefert && (
          <p className="hinweis grau">
            <strong>Lieferung:</strong>{' '}
            {s.wunschtermin ? <>Wunschtermin {formatTermin(s.wunschtermin)}</> : LIEFERZEIT_STANDARD}
            {s.terminHinweis && <> – {s.terminHinweis}</>}
          </p>
        )}
        {s.notiz && <p className="hinweis"><strong>Notiz:</strong> {s.notiz}</p>}
        {aktionen.length > 0 && (
          <p className="hinweis"><strong>Aktionspreis{aktionen.length > 1 ? 'e' : ''} {aktionen.join(', ')}:</strong> Kasse bitte die Preise laut Verkaufsschein übernehmen.</p>
        )}

        <section className="stationen">
          {stationen.map(t => (
            <div key={t} className="station">
              <div className="label"><span className="box" />{t}</div>
              <div className="linie" />
              <div className="unter">Datum, Kürzel</div>
            </div>
          ))}
        </section>

        <footer>
          <span>Erstellt am {erstellt.toLocaleDateString('de-DE')} um {erstellt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr{s.erstelltVonName ? ` von ${s.erstelltVonName}` : ''}</span>
          <span>Bitte an der Kasse vorlegen.</span>
        </footer>
       </div>
      </div>
    </div>
  );
}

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
  .blatt { width: 210mm; height: 297mm; overflow: hidden; margin: 0 auto 24px; background: #fff; padding: 12mm 12mm 12mm 16mm; box-sizing: border-box; box-shadow: 0 4px 24px rgba(0,0,0,.12); font-size: 10.5pt; }
  @media screen { .blatt { zoom: var(--bz, 1); } }
  table { border-collapse: collapse; width: 100%; }
  .r { text-align: right; white-space: nowrap; }
  .klein { font-size: 9pt; margin-top: .4mm; }

  header { display: flex; justify-content: space-between; align-items: flex-end; padding-bottom: 3mm; border-bottom: 1.5px solid #1d3c8f; }
  .logo { max-height: 14mm; max-width: 75mm; object-fit: contain; }
  .logo-text { font-size: 20pt; font-weight: 800; color: #1d3c8f; }
  .titel { text-align: right; }
  .titel h1 { margin: 0; font-size: 19pt; font-weight: 700; line-height: 1.1; }
  .nummer { font-size: 11pt; margin-top: 1mm; }
  .nummer strong { font-size: 13pt; }
  .storno { display: inline-block; margin-top: 1.5mm; color: #b91c1c; border: 2px solid #b91c1c; padding: 0 2mm; font-weight: 700; }

  .angaben { display: grid; grid-template-columns: 1.15fr 1fr; gap: 10mm; margin-top: 7mm; }
  .angaben h2 { font-size: 10pt; font-weight: 700; margin: 0 0 1.5mm; padding-bottom: .8mm; border-bottom: .75px solid #000; }
  .kunde { font-size: 11pt; line-height: 1.4; }
  .kunde .name { font-weight: 700; font-size: 12pt; }
  .infos td { padding: .5mm 0; font-size: 10.5pt; vertical-align: top; }
  .infos td:first-child { width: 24mm; color: #333; }

  .liste { margin-top: 8mm; table-layout: fixed; }
  .liste th { text-align: left; font-size: 10pt; font-weight: 700; padding: 0 1.5mm 1mm; border-bottom: 1px solid #000; }
  .liste th.r { text-align: right; }
  .liste td { padding: 1.8mm 1.5mm; vertical-align: top; border-bottom: .5px solid #999; font-size: 10.5pt; }
  .liste td.nr { word-break: break-all; font-size: 9.5pt; }
  .liste tr.summe td { border-bottom: none; border-top: 1px solid #000; padding-top: 2mm; font-weight: 700; font-size: 11.5pt; }

  .streich { font-size: 9pt; color: #b91c1c; text-decoration: line-through; }
  .aktionspreis { font-weight: 700; }
  .aktion { font-weight: 700; }
  .hinweis { margin: 5mm 0 0; font-size: 10.5pt; line-height: 1.4; }
  .hinweis.grau { background: #f1f5f9; border-radius: 2mm; padding: 3mm 4mm; -webkit-print-color-adjust: exact; print-color-adjust: exact; }

  .stationen { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4mm; margin-top: 9mm; }
  .station { border: 1px solid #94a3b8; border-radius: 2mm; padding: 2.5mm 3mm; min-height: 21mm; display: flex; flex-direction: column; justify-content: space-between; }
  .station .label { font-size: 10pt; font-weight: 700; display: flex; align-items: center; }
  .box { display: inline-block; width: 4.5mm; height: 4.5mm; border: 1.3px solid #000; border-radius: .8mm; margin-right: 2mm; flex-shrink: 0; }
  .station .linie { margin-top: 6mm; border-bottom: 1px solid #64748b; }
  .station .unter { font-size: 7.5pt; color: #64748b; text-align: right; padding-top: .5mm; }

  footer { margin-top: 12mm; padding-top: 1.5mm; border-top: .5px solid #999; font-size: 8pt; color: #444; display: flex; justify-content: space-between; }
  @media print {
    body { background: #fff; }
    .aktionen { display: none; }
    html, body { margin: 0; padding: 0; }
    .blatt { width: 210mm; height: 296.5mm; margin: 0; box-shadow: none; zoom: 1; break-after: avoid; page-break-after: avoid; }
  }
`;
