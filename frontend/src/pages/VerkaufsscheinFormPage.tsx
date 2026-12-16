import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft, Plus, Trash2, Printer, Search, AlertTriangle, CheckCircle2, Barcode, Ban, RotateCcw, PenLine, Truck, Wrench, MapPin, MapPinOff,
} from 'lucide-react';
import { stockApi, verkaufsscheinApi } from '../api';
import {
  AdressPruefung, AktionPreis, ArtikelBestand, BelegteSerie, Kunde, LieferungWeiter, LieferzoneArtikel, LieferzoneErgebnis, PositionArt, Suchtreffer, Verkaufsschein,
  VerkaufsKonfig, VerkaufsPosition,
} from '../types';
import { PageHeader, Card, Spinner, Button, Input, Modal, AktionsPreis } from '../components/ui';
import { useAuthStore } from '../store/authStore';
import LieferterminWahl from '../components/LieferterminWahl';
import { fruehesterLiefertag, istLiefertag } from '../utils/liefertage';
import { cn, formatDate, formatEuro, formatTermin, parseEuro, ART_LABELS, LIEFERZEIT_STANDARD, oeffneDruck } from '../utils';

const LEERER_KUNDE: Kunde = { name: '', zusatz: '', strasse: '', plzOrt: '', telefon: '', email: '' };
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ARTEN: PositionArt[] = ['abholung', 'lieferung', 'mitgenommen'];

// sl: Position stammt aus SelectLine (dann Bestand/Seriennummern laden)
type Pos = Omit<VerkaufsPosition, 'typ'> & { typ: NonNullable<VerkaufsPosition['typ']>; key: string; sl?: boolean };
let keyZaehler = 0;
const neueKey = () => `p${++keyZaehler}`;

// Läuft eine Preisaktion für den Artikel, gilt der Aktionspreis (Normalpreis als Streichpreis)
const ausArtikel = (a: { artikelnummer: string; bezeichnung: string; einheit?: string | null; preis?: number | null }, aktion?: AktionPreis | null): Pos => {
  const preis = aktion ? aktion.preis : a.preis ?? null;
  return {
    key: neueKey(), sl: !!a.artikelnummer, artikelnummer: a.artikelnummer, bezeichnung: a.bezeichnung, einheit: a.einheit || 'Stk',
    seriennummer: null, lagerNr: null, lagerName: null, bemerkung: null, menge: 1, typ: 'artikel', art: null,
    einzelpreis: preis, preisSelectLine: preis,
    streichpreis: aktion?.streichpreis ?? null, aktion: aktion?.name ?? null,
  };
};

// Lieferposition aus einer Lieferzone (Artikel 108110 / 108130 / 108150)
const lieferPos = (z: LieferzoneArtikel, key = neueKey()): Pos => ({
  key, sl: false, typ: 'lieferung', artikelnummer: z.artikelnummer, bezeichnung: z.bezeichnung, einheit: 'Stk',
  seriennummer: null, lagerNr: null, lagerName: null, bemerkung: null, menge: 1, art: null,
  einzelpreis: z.preis, preisSelectLine: z.preis,
});
// Lieferung über die letzte Zone hinaus (108199): ohne Preis, den legt der Verkäufer fest
const lieferPosWeiter = (w: LieferungWeiter | null | undefined, key = neueKey()): Pos => ({
  key, sl: false, typ: 'lieferung', artikelnummer: w?.artikelnummer || '', bezeichnung: w?.bezeichnung || 'Lieferung', einheit: 'Stk',
  seriennummer: null, lagerNr: null, lagerName: null, bemerkung: null, menge: 1, art: null,
  einzelpreis: null, preisSelectLine: null,
});
const aufbauPos = (k: VerkaufsKonfig): Pos => ({
  key: neueKey(), sl: false, typ: 'aufbau', artikelnummer: k.aufbauArtikelnummer, bezeichnung: k.aufbauBezeichnung, einheit: 'Stk',
  seriennummer: null, lagerNr: null, lagerName: null, bemerkung: null, menge: 1, art: null,
  einzelpreis: k.aufbauPreis, preisSelectLine: k.aufbauPreis,
});

// Ware zuerst, dann Aufbau, dann Lieferung
const RANG = { artikel: 0, aufbau: 1, lieferung: 2 } as const;
const ordne = (ps: Pos[]) => ps.map((p, i) => [p, i] as const).sort((a, b) => RANG[a[0].typ] - RANG[b[0].typ] || a[1] - b[1]).map(x => x[0]);
const heute = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const formatKm = (km: number) => km.toLocaleString('de-DE', { maximumFractionDigits: 1 });

export default function VerkaufsscheinFormPage() {
  const { id } = useParams();
  const istNeu = !id;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const user = useAuthStore(s => s.user);
  const isAdmin = useAuthStore(s => s.hasRole('administrator'));

  const [kunde, setKunde] = useState<Kunde>(LEERER_KUNDE);
  const [positionen, setPositionen] = useState<Pos[]>([]);
  // Abholung/Lieferung/Mitnahme für neue Artikel: Abholung, danach die zuletzt gewählte Art
  const [standardArt, setStandardArt] = useState<PositionArt>('abholung');
  const mitArt = (p: Pos): Pos => (p.typ === 'artikel' && !p.art ? { ...p, art: standardArt } : p);
  const [aufbau, setAufbau] = useState(false);
  // Standard: Ware im Karton. Aufbau oder Aussteller nimmt der Verkäufer bei Bedarf dazu.
  const [karton, setKarton] = useState(true);
  const [aussteller, setAussteller] = useState(false);
  const [maengel, setMaengel] = useState('');
  const [notiz, setNotiz] = useState('');
  const [entfernungKm, setEntfernungKm] = useState<number | null>(null);
  const [wunschtermin, setWunschtermin] = useState('');
  const [terminHinweis, setTerminHinweis] = useState('');
  // Verkäufer hat „ohne Wunschtermin“ gewählt: nicht wieder vorbelegen
  const [terminGeleert, setTerminGeleert] = useState(false);
  // Verkäufer hat die Lieferposition entfernt: nicht wieder automatisch einfügen
  const [lieferEntfernt, setLieferEntfernt] = useState(false);
  // PLZ/Ort, für den die Lieferzone zuletzt übernommen wurde
  const zoneFuer = useRef<string | null>(null);
  const [fehler, setFehler] = useState<Record<string, string>>({});
  const [versucht, setVersucht] = useState(false);
  const [gespeichert, setGespeichert] = useState(params.get('gespeichert') === '1');

  // Bestehenden Verkaufsschein laden
  const { data: schein, isLoading } = useQuery<Verkaufsschein>({
    queryKey: ['verkaufsschein', id],
    queryFn: () => verkaufsscheinApi.get(id!),
    enabled: !istNeu,
  });
  useEffect(() => {
    if (!schein) return;
    setKunde({ ...LEERER_KUNDE, ...schein.kunde });
    const ps: Pos[] = schein.positionen.map(p => {
      const typ = p.typ || 'artikel';
      return { ...p, typ, key: neueKey(), sl: typ === 'artikel' && !!p.artikelnummer };
    });
    setPositionen(ps);
    setAufbau(schein.aufbau); setKarton(schein.karton); setAussteller(!!schein.aussteller); setMaengel(schein.maengel || ''); setNotiz(schein.notiz || '');
    setEntfernungKm(schein.entfernungKm ?? null);
    setWunschtermin(schein.wunschtermin || '');
    setTerminHinweis(schein.terminHinweis || '');
    // Gespeicherte Lieferposition nicht beim Öffnen überschreiben; ältere Scheine ohne Lieferposition nicht ergänzen
    const hatLieferpos = ps.some(p => p.typ === 'lieferung');
    zoneFuer.current = hatLieferpos ? schein.kunde.plzOrt.trim() : null;
    setLieferEntfernt(!hatLieferpos);
  }, [schein]);

  // Vorbelegung aus der Artikelansicht: ?artikel=…&sn=…&lager=…
  const vorbelegt = useRef(false);
  useEffect(() => {
    const nr = params.get('artikel');
    if (!istNeu || !nr || vorbelegt.current) return;
    vorbelegt.current = true;
    const sn = params.get('sn');
    const lager = params.get('lager');
    qc.fetchQuery<ArtikelBestand>({ queryKey: ['stock-article', nr], queryFn: () => stockApi.article(nr) })
      .then(d => {
        const p = ausArtikel(d.artikel, d.aktion);
        if (sn) {
          const l = d.lager.find(x => x.positionen.some(q => q.seriennummer === sn) && (!lager || x.lagerNr === lager));
          const q = l?.positionen.find(x => x.seriennummer === sn);
          Object.assign(p, { seriennummer: sn, lagerNr: l?.lagerNr ?? lager, lagerName: l?.lagerName ?? null, bemerkung: q?.bemerkung ?? null });
        }
        setPositionen([{ ...p, art: 'abholung' }]);
      })
      .catch(() => setPositionen([{ ...ausArtikel({ artikelnummer: nr, bezeichnung: nr }), seriennummer: sn, art: 'abholung' }]));
  }, [istNeu, params, qc]);

  const { data: konfig } = useQuery<VerkaufsKonfig>({
    queryKey: ['verkaufsschein-konfig'],
    queryFn: verkaufsscheinApi.konfig,
    staleTime: 5 * 60_000,
  });

  const wareGeliefert = positionen.some(p => p.typ === 'artikel' && p.art === 'lieferung');
  const lieferPosition = positionen.find(p => p.typ === 'lieferung');
  const lieferung = wareGeliefert || !!lieferPosition;
  const gesamt = positionen.reduce((s, p) => s + (p.einzelpreis ?? 0) * p.menge, 0);
  const ohnePreis = positionen.filter(p => p.einzelpreis === null).length;
  const darfAendern = istNeu || isAdmin || schein?.erstelltVon === user?._id;
  const gesperrt = !darfAendern || !!schein?.storniert;

  // Neuer Verkaufsschein mit Lieferung: frühester Liefertermin (heute + 1 Woche, nächster Werktag) ist vorausgewählt
  useEffect(() => {
    if (istNeu && lieferung && !wunschtermin && !terminGeleert) setWunschtermin(fruehesterLiefertag());
  }, [istNeu, lieferung, wunschtermin, terminGeleert]);
  const waehleTermin = (t: string) => { setWunschtermin(t); setTerminGeleert(!t); };

  // ── Lieferung: Entfernung zum Kundenort → passende Lieferposition ──
  const [plzOrtVerzoegert, setPlzOrtVerzoegert] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setPlzOrtVerzoegert(kunde.plzOrt.trim()), 600);
    return () => clearTimeout(t);
  }, [kunde.plzOrt]);
  const ortVollstaendig = /\d{5}/.test(plzOrtVerzoegert) || plzOrtVerzoegert.length >= 3;
  const zoneAbfrage = useQuery<LieferzoneErgebnis>({
    queryKey: ['lieferzone', plzOrtVerzoegert],
    queryFn: () => verkaufsscheinApi.lieferzone(plzOrtVerzoegert),
    enabled: wareGeliefert && ortVollstaendig && !gesperrt,
    staleTime: 60 * 60_000,
    retry: 0,
  });
  const ergebnis = zoneAbfrage.data;

  // Keine Ware mehr zur Lieferung: Lieferposition wieder entfernen
  // (nur wenn wirklich eine da ist – beim Laden eines Scheins sind die Positionen kurz leer)
  const hatLieferpos = !!lieferPosition;
  useEffect(() => {
    if (gesperrt || wareGeliefert || !hatLieferpos) return;
    setPositionen(ps => ps.filter(p => p.typ !== 'lieferung'));
    setLieferEntfernt(false);
    zoneFuer.current = null;
  }, [wareGeliefert, hatLieferpos, gesperrt]);

  // Neue Entfernung: Lieferposition einfügen bzw. an die Zone anpassen
  useEffect(() => {
    if (gesperrt || !wareGeliefert || !ergebnis || zoneAbfrage.isFetching) return;
    if (!ergebnis.gefunden || ergebnis.km == null) return;
    const km = ergebnis.km;
    setEntfernungKm(km);
    if (zoneFuer.current === plzOrtVerzoegert) return;
    setPositionen(ps => {
      const alt = ps.find(p => p.typ === 'lieferung');
      if (!alt && lieferEntfernt) return ps;
      const neu = ergebnis.zone ? lieferPos(ergebnis.zone, alt?.key) : lieferPosWeiter(ergebnis.weiter ?? konfig?.weiter, alt?.key);
      return alt ? ps.map(p => (p.key === alt.key ? neu : p)) : [...ps, neu];
    });
    zoneFuer.current = plzOrtVerzoegert;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ergebnis, zoneAbfrage.isFetching, plzOrtVerzoegert, wareGeliefert, gesperrt, lieferEntfernt]);

  // Lieferzone von Hand wählen (z. B. wenn der Ort nicht gefunden wurde)
  const waehleZone = (z: LieferzoneArtikel | 'weiter') => {
    setLieferEntfernt(false);
    zoneFuer.current = plzOrtVerzoegert;
    const baue = (key?: string) => (z === 'weiter' ? lieferPosWeiter(konfig?.weiter, key) : lieferPos(z, key));
    setPositionen(ps => {
      const alt = ps.find(p => p.typ === 'lieferung');
      return alt ? ps.map(p => (p.key === alt.key ? baue(alt.key) : p)) : [...ps, baue()];
    });
  };

  // Aufbau: Haken setzt/entfernt die Pauschale als eigene Position
  const setzeAufbau = (an: boolean) => {
    setAufbau(an);
    setPositionen(ps => {
      const ohne = ps.filter(p => p.typ !== 'aufbau');
      return an && konfig ? [...ohne, aufbauPos(konfig)] : ohne;
    });
  };

  // Clientseitige Prüfung (der Server prüft dasselbe noch einmal)
  const pruefung = useMemo(() => {
    const f: Record<string, string> = {};
    if (!kunde.name.trim()) f.name = 'Vor- und Nachname angeben';
    if (lieferung) {
      if (!kunde.strasse.trim()) f.strasse = 'Für die Lieferung Pflicht';
      if (!kunde.plzOrt.trim()) f.plzOrt = 'Für die Lieferung Pflicht';
      if (!kunde.telefon.trim() && !kunde.email.trim()) {
        f.telefon = 'Telefon oder E-Mail angeben';
        f.email = 'Telefon oder E-Mail angeben';
      }
    }
    if (kunde.email.trim() && !EMAIL_RX.test(kunde.email.trim())) f.email = 'E-Mail-Adresse prüfen';
    if (!positionen.some(p => p.bezeichnung.trim() || p.artikelnummer.trim())) f.positionen = 'Mindestens einen Artikel hinzufügen';
    positionen.forEach(p => {
      if (p.typ === 'artikel' && !p.art) f[`art-${p.key}`] = 'Bitte ankreuzen';
      if (p.typ === 'lieferung' && p.einzelpreis === null) f.lieferpreis = 'Bitte einen Lieferpreis eintragen';
    });
    // Ein bereits gespeicherter Termin bleibt gültig; neu gewählte Termine müssen Liefertage sein
    if (lieferung && wunschtermin && wunschtermin !== (schein?.wunschtermin || '') && !istLiefertag(wunschtermin)) {
      f.wunschtermin = `An diesem Tag wird nicht geliefert, frühestens ${formatTermin(fruehesterLiefertag())}`;
    }
    return f;
  }, [kunde, positionen, lieferung, wunschtermin, schein]);
  const zeigeFehler = { ...(versucht ? pruefung : {}), ...fehler };

  // Seriennummern doppelt? (in diesem Formular oder auf anderen Verkaufsscheinen)
  const serien = positionen.map(p => p.seriennummer).filter((s): s is string => !!s);
  const { data: belegt = [] } = useQuery<BelegteSerie[]>({
    queryKey: ['belegte-serien', serien.join(','), id],
    queryFn: () => verkaufsscheinApi.belegteSerien(serien, id),
    enabled: serien.length > 0,
    staleTime: 10_000,
  });
  const doppeltImFormular = serien.filter((s, i) => serien.indexOf(s) !== i);

  const speichern = useMutation({
    mutationFn: () => {
      const daten = {
        kunde, aufbau, karton, aussteller, maengel, notiz,
        entfernungKm: lieferung ? entfernungKm : null,
        wunschtermin: lieferung && wunschtermin ? wunschtermin : null,
        terminHinweis: lieferung ? terminHinweis : '',
        positionen: ordne(positionen).map(({ key, sl, ...p }) => p),
      };
      return istNeu ? verkaufsscheinApi.erstellen(daten) : verkaufsscheinApi.aendern(id!, daten);
    },
    onSuccess: (s: Verkaufsschein) => {
      qc.invalidateQueries({ queryKey: ['verkaufsscheine'] });
      qc.setQueryData(['verkaufsschein', s._id], s);
      setFehler({});
      if (istNeu) navigate(`/verkaufsscheine/${s._id}?gespeichert=1`, { replace: true });
      else setGespeichert(true);
      window.scrollTo({ top: 0 });
      document.querySelector('main')?.scrollTo({ top: 0 });
    },
    onError: (err: any) => {
      const d = err?.response?.data;
      setFehler(d?.fehler || { allgemein: d?.message || 'Speichern fehlgeschlagen' });
    },
  });

  // Rückfrage in der Seite statt confirm(): Browser-Dialoge werden in manchen Apps/Webviews unterdrückt
  const [stornoFrage, setStornoFrage] = useState(false);
  const storno = useMutation({
    mutationFn: (rueckgaengig: boolean) => verkaufsscheinApi.storno(id!, rueckgaengig),
    onSuccess: (s: Verkaufsschein) => {
      qc.setQueryData(['verkaufsschein', id], s);
      qc.invalidateQueries({ queryKey: ['verkaufsscheine'] });
      setStornoFrage(false);
      setGespeichert(false);
      window.scrollTo({ top: 0 });
      document.querySelector('main')?.scrollTo({ top: 0 });
    },
  });
  const stornoFehler = (storno.error as any)?.response?.data?.message || (storno.error ? 'Stornieren fehlgeschlagen' : null);

  // Adressprüfung vor dem Speichern: gibt es die Adresse nicht, mit dem Kunden prüfen lassen
  const strasseFeld = useRef<HTMLInputElement>(null);
  const [adressFrage, setAdressFrage] = useState<AdressPruefung | null>(null);
  const [adressePruefen, setAdressePruefen] = useState(false);
  const bestaetigteAdresse = useRef<string | null>(null);
  const adressSchluessel = `${kunde.strasse.trim()}|${kunde.plzOrt.trim()}`.toLowerCase();
  const gespeicherteAdresse = schein ? `${schein.kunde.strasse.trim()}|${schein.kunde.plzOrt.trim()}`.toLowerCase() : null;

  const absenden = async () => {
    setVersucht(true);
    setGespeichert(false);
    if (params.get('gespeichert')) setParams({}, { replace: true });
    if (Object.keys(pruefung).length) return;
    const pruefen = kunde.strasse.trim() && kunde.plzOrt.trim()
      && adressSchluessel !== bestaetigteAdresse.current && adressSchluessel !== gespeicherteAdresse;
    if (pruefen) {
      setAdressePruefen(true);
      try {
        const r: AdressPruefung = await verkaufsscheinApi.adresse(kunde.strasse.trim(), kunde.plzOrt.trim());
        if (r.status === 'unbekannt' || r.status === 'plz') { setAdressFrage(r); return; }
      } catch { /* Kartendienst nicht erreichbar: nicht am Speichern hindern */ }
      finally { setAdressePruefen(false); }
    }
    speichern.mutate();
  };
  const adresseAendern = (plzOrt?: string) => {
    setAdressFrage(null);
    if (plzOrt) setKunde(v => ({ ...v, plzOrt }));
    requestAnimationFrame(() => {
      strasseFeld.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      strasseFeld.current?.focus({ preventScroll: true });
    });
  };
  const adresseKorrekt = () => {
    bestaetigteAdresse.current = adressSchluessel;
    setAdressFrage(null);
    speichern.mutate();
  };

  const drucken = () => { if (id) oeffneDruck(id, navigate); };

  const setzeKunde = (k: keyof Kunde) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setKunde(v => ({ ...v, [k]: e.target.value }));
    setFehler(f => {
      const { [k]: _, ...rest } = f;
      if (k === 'telefon' || k === 'email') { delete rest.telefon; delete rest.email; }
      return rest;
    });
  };
  const aendere = (key: string, teil: Partial<Pos>) => setPositionen(ps => ps.map(p => p.key === key ? { ...p, ...teil } : p));
  const entferne = (key: string) => {
    const p = positionen.find(x => x.key === key);
    if (p?.typ === 'aufbau') setAufbau(false);
    if (p?.typ === 'lieferung') setLieferEntfernt(true);
    setPositionen(ps => ps.filter(x => x.key !== key));
  };
  const sortiert = ordne(positionen);

  if (!istNeu && isLoading) return <div className="flex justify-center py-24"><Spinner /></div>;

  return (
    <div>
      <Modal isOpen={!!adressFrage} onClose={() => adresseAendern()} title="Adresse bitte prüfen" size="md">
        {adressFrage && (
          <div className="p-5 space-y-4">
            <div className="flex gap-3">
              <MapPinOff className="w-6 h-6 text-amber-500 flex-shrink-0 mt-0.5" />
              <div className="space-y-1 text-sm">
                <p className="font-medium text-slate-900">{adressFrage.hinweis}</p>
                <p className="text-slate-700">{kunde.strasse}<br />{kunde.plzOrt}</p>
                {adressFrage.vorschlag && (
                  <p className="text-slate-600">Laut Karte: <strong>{adressFrage.vorschlag}</strong></p>
                )}
                <p className="text-slate-600 pt-1">Bitte die Adresse noch einmal mit dem Kunden prüfen.</p>
                {adressFrage.quelle && <p className="text-xs text-slate-400">Geprüft mit {adressFrage.quelle}</p>}
              </div>
            </div>
            {adressFrage.vorschlag && (
              <Button variant="outline" size="lg" className="w-full justify-center" onClick={() => adresseAendern(adressFrage.vorschlag)}>
                <MapPin className="w-4 h-4" /> „{adressFrage.vorschlag}“ übernehmen
              </Button>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Button variant="outline" size="lg" className="justify-center" onClick={() => adresseAendern()}>
                <PenLine className="w-4 h-4" /> Ändern
              </Button>
              <Button size="lg" className="justify-center" onClick={adresseKorrekt}>
                <CheckCircle2 className="w-4 h-4" /> Adresse korrekt
              </Button>
            </div>
          </div>
        )}
      </Modal>
      <PageHeader
        title={istNeu ? 'Neuer Verkaufsschein' : `Verkaufsschein ${schein?.nummer ?? ''}`}
        subtitle={istNeu ? 'Auftragszettel für die Kasse' : schein ? `${formatDate(schein.datum)} · erstellt von ${schein.erstelltVonName}` : undefined}
        actions={!istNeu && schein && (
          <Button onClick={drucken} disabled={schein.storniert}><Printer className="w-4 h-4" />Drucken</Button>
        )}
      />
      <div className="px-4 pt-4 md:px-6 md:pt-6 space-y-4 max-w-4xl">
        <button onClick={() => navigate('/verkaufsscheine')} className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800">
          <ArrowLeft className="w-4 h-4" /> Alle Verkaufsscheine
        </button>

        {gespeichert && schein && !schein.storniert && (
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 rounded-xl bg-green-50 border border-green-200 text-green-800 text-sm">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
            <span className="flex-1">Verkaufsschein <strong>{schein.nummer}</strong> gespeichert. Ausdrucken und dem Kunden für die Kasse mitgeben.</span>
            <Button size="sm" onClick={drucken}><Printer className="w-4 h-4" />Jetzt drucken</Button>
          </div>
        )}
        {schein?.storniert && (
          <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            <Ban className="w-5 h-5" /><span className="flex-1">Dieser Verkaufsschein ist storniert.</span>
            {darfAendern && <Button size="sm" variant="outline" onClick={() => storno.mutate(true)} loading={storno.isPending}><RotateCcw className="w-4 h-4" />Wiederherstellen</Button>}
          </div>
        )}
        {schein?.storniert && stornoFehler && <p className="text-sm text-red-600">{stornoFehler}</p>}
        {schein && !schein.storniert && schein.positionen.some(p => p.seriennummer) && (
          <AbgleichHinweis schein={schein} onNeu={() => qc.invalidateQueries({ queryKey: ['verkaufsschein', id] })} />
        )}
        {!darfAendern && (
          <div className="px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-sm">
            Nur {schein?.erstelltVonName} oder ein Administrator kann diesen Verkaufsschein ändern.
          </div>
        )}

        <fieldset disabled={gesperrt} className="space-y-4 min-w-0">
          {/* Kunde */}
          <Card className="p-4 space-y-3">
            <h2 className="font-semibold text-slate-800 text-sm">Kunde</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Feld label="Vor- und Nachname" pflicht fehler={zeigeFehler.name} className="sm:col-span-2">
                <Input value={kunde.name} onChange={setzeKunde('name')} placeholder="z. B. Max Mustermann" autoComplete="off" autoCapitalize="words" autoCorrect="off" enterKeyHint="next" />
              </Feld>
              <Feld label="Zusatz" hinweis="optional, z. B. Firma oder c/o" className="sm:col-span-2">
                <Input value={kunde.zusatz} onChange={setzeKunde('zusatz')} autoComplete="off" autoCapitalize="words" enterKeyHint="next" />
              </Feld>
              <Feld label="Straße und Hausnummer" pflicht={lieferung} fehler={zeigeFehler.strasse}>
                <Input ref={strasseFeld} value={kunde.strasse} onChange={setzeKunde('strasse')} autoComplete="off" autoCapitalize="words" autoCorrect="off" enterKeyHint="next" />
              </Feld>
              <Feld label="PLZ und Ort" pflicht={lieferung} fehler={zeigeFehler.plzOrt}>
                <Input value={kunde.plzOrt} onChange={setzeKunde('plzOrt')} placeholder="z. B. 54538 Bengel" autoComplete="off" autoCapitalize="words" autoCorrect="off" enterKeyHint="next" />
              </Feld>
              <Feld label="Telefon" hinweis={lieferung ? 'oder E-Mail' : undefined} pflicht={lieferung && !kunde.email.trim()} fehler={zeigeFehler.telefon}>
                <Input value={kunde.telefon} onChange={setzeKunde('telefon')} type="tel" autoComplete="off" enterKeyHint="next" />
              </Feld>
              <Feld label="E-Mail" hinweis={lieferung ? 'oder Telefon' : 'optional'} pflicht={lieferung && !kunde.telefon.trim()} fehler={zeigeFehler.email}>
                <Input value={kunde.email} onChange={setzeKunde('email')} type="email" inputMode="email" autoComplete="off" autoCapitalize="none" autoCorrect="off" placeholder="name@beispiel.de" />
              </Feld>
            </div>
            {lieferung && (
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <Truck className="w-3.5 h-3.5" /> Mindestens ein Artikel wird geliefert: Adresse und Telefon oder E-Mail sind Pflicht.
              </p>
            )}
            {lieferung && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <Feld label="Wunschtermin Lieferung" hinweis="Mo–Fr, ohne Feiertage">
                    <LieferterminWahl value={wunschtermin} onChange={waehleTermin} disabled={gesperrt} gespeichert={schein?.wunschtermin} />
                  </Feld>
                  <Feld label="Hinweis zum Termin" hinweis="optional">
                    <Input value={terminHinweis} onChange={e => setTerminHinweis(e.target.value)} maxLength={80} placeholder="z. B. vormittags, vorher anrufen" aria-label="Hinweis zum Termin" />
                  </Feld>
                </div>
                <p className="text-xs text-slate-600">
                  Auf dem Verkaufsschein: <strong>{wunschtermin ? `Wunschtermin ${formatTermin(wunschtermin)}` : LIEFERZEIT_STANDARD}</strong>
                  {terminHinweis.trim() && <> · {terminHinweis.trim()}</>}
                </p>
                {wunschtermin && wunschtermin < heute() && (
                  <p className="text-xs text-amber-700">Der Wunschtermin liegt in der Vergangenheit.</p>
                )}
                {zeigeFehler.wunschtermin && <p className="text-xs text-red-600">{zeigeFehler.wunschtermin}</p>}
              </div>
            )}
          </Card>

          {/* Artikel */}
          <Card className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-slate-800 text-sm">Artikel</h2>
              <span className="text-xs text-slate-400">{positionen.length} Position{positionen.length === 1 ? '' : 'en'}</span>
            </div>

            {sortiert.map((p, i) => (
              <PositionZeile
                key={p.key}
                nr={i + 1}
                pos={p}
                belegt={belegt.filter(b => b.seriennummer === p.seriennummer)}
                doppeltImFormular={!!p.seriennummer && doppeltImFormular.includes(p.seriennummer)}
                artFehler={zeigeFehler[`art-${p.key}`]}
                onChange={teil => { if (teil.art) setStandardArt(teil.art); aendere(p.key, teil); }}
                onRemove={() => entferne(p.key)}
                gesperrt={gesperrt}
              />
            ))}
            {positionen.length > 0 && (
              <div className="flex items-baseline justify-end gap-3 px-1 pt-1">
                <span className="text-sm text-slate-500">Gesamtsumme{ohnePreis > 0 && ` (${ohnePreis} Position${ohnePreis === 1 ? '' : 'en'} ohne Preis)`}</span>
                <span className="text-lg font-bold text-slate-900 tabular-nums">{formatEuro(gesamt)}</span>
              </div>
            )}
            {wareGeliefert && !gesperrt && (
              <LieferHinweis
                plzOrt={kunde.plzOrt.trim()}
                laedt={zoneAbfrage.isFetching || (kunde.plzOrt.trim() !== plzOrtVerzoegert && kunde.plzOrt.trim().length > 0)}
                ergebnis={ergebnis}
                fehler={zoneAbfrage.isError}
                konfig={konfig}
                aktiv={lieferPosition?.artikelnummer}
                ohnePreis={!!lieferPosition && lieferPosition.einzelpreis === null}
                hatPosition={!!lieferPosition}
                onZone={waehleZone}
              />
            )}
            {zeigeFehler.positionen && <p className="text-xs text-red-600">{zeigeFehler.positionen}</p>}
            {zeigeFehler.art && <p className="text-xs text-red-600">{zeigeFehler.art}</p>}
            {zeigeFehler.lieferpreis && <p className="text-xs text-red-600">{zeigeFehler.lieferpreis}</p>}

            {!gesperrt && (
              <ArtikelHinzufuegen
                onAdd={p => setPositionen(ps => [...ps, mitArt(p)])}
                leer={positionen.length === 0}
              />
            )}
          </Card>

          {/* Sonstiges */}
          <Card className="p-4 space-y-3">
            <h2 className="font-semibold text-slate-800 text-sm">Zustand der Ware</h2>
            <div className="flex flex-wrap gap-4">
              <Haken label="Karton" checked={karton} onChange={setKarton} />
              <Haken
                label={`Aufbau${konfig ? ` (Pauschale ${formatEuro(konfig.aufbauPreis)})` : ''}`}
                checked={aufbau}
                onChange={an => { setzeAufbau(an); if (an) setKarton(false); }}
              />
              <Haken label="Aussteller" checked={aussteller} onChange={an => { setAussteller(an); if (an) setKarton(false); }} />
            </div>
            {aussteller && (
              <Feld label="Bekannte Mängel / Gebrauchsspuren" hinweis="optional – leer lassen, dann zwei Leerzeilen zum Ausfüllen von Hand">
                <textarea
                  value={maengel}
                  onChange={e => setMaengel(e.target.value)}
                  rows={2}
                  maxLength={500}
                  placeholder="z. B. Kratzer am Deckel links, kleine Delle an der Seitenablage"
                  className="w-full px-3 py-2.5 text-base sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-400"
                />
              </Feld>
            )}
            <Feld label="Notiz" hinweis="erscheint auf dem Ausdruck">
              <textarea
                value={notiz}
                onChange={e => setNotiz(e.target.value)}
                rows={2}
                maxLength={1000}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 disabled:bg-slate-50"
              />
            </Feld>
          </Card>
        </fieldset>

        {zeigeFehler.allgemein && <p className="text-sm text-red-600">{zeigeFehler.allgemein}</p>}
        {versucht && Object.keys(pruefung).length > 0 && (
          <p className="text-sm text-red-600">Bitte die markierten Felder ausfüllen.</p>
        )}

        {!gesperrt && (
          // Speichern-Leiste bleibt am unteren Rand sichtbar (Tablet: nicht erst ans Ende scrollen)
          <div className="sticky bottom-0 z-20 -mx-4 md:-mx-6 px-4 md:px-6 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-white/95 backdrop-blur border-t border-slate-200 flex items-center gap-2">
            <span className="min-w-0 mr-auto">
              <span className="block text-[11px] text-slate-500 leading-tight">{adressePruefen ? 'Adresse wird geprüft …' : 'Gesamtsumme'}</span>
              <span className="text-lg font-bold tabular-nums whitespace-nowrap">{formatEuro(gesamt)}</span>
            </span>
            {!istNeu && (
              <Button variant="outline" size="lg" onClick={() => { storno.reset(); setStornoFrage(true); }} aria-label="Stornieren" title="Stornieren">
                <Ban className="w-4 h-4" /><span className="hidden sm:inline">Stornieren</span>
              </Button>
            )}
            <Button size="lg" className="flex-shrink-0" onClick={absenden} loading={speichern.isPending || adressePruefen}>
              {istNeu ? <><Printer className="w-4 h-4" />Speichern</> : <><PenLine className="w-4 h-4" /><span className="sm:hidden">Speichern</span><span className="hidden sm:inline">Änderungen speichern</span></>}
            </Button>
          </div>
        )}
        {/* Rückfrage als Popup in der Bildschirmmitte – sichtbar, egal wie weit gescrollt ist */}
        <Modal
          isOpen={!gesperrt && !istNeu && stornoFrage}
          onClose={() => { if (!storno.isPending) setStornoFrage(false); }}
          title="Verkaufsschein stornieren?"
          size="sm"
        >
          <div className="p-6 space-y-4">
            <div className="flex items-start gap-3 text-sm text-slate-700">
              <span className="w-10 h-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center flex-shrink-0"><Ban className="w-5 h-5" /></span>
              <p>
                Verkaufsschein <strong>{schein?.nummer}</strong> wirklich stornieren?
                Er bleibt in der Liste und kann wiederhergestellt werden.
              </p>
            </div>
            {stornoFehler && <p className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{stornoFehler}</p>}
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <Button size="lg" variant="outline" onClick={() => setStornoFrage(false)} disabled={storno.isPending}>Abbrechen</Button>
              <Button size="lg" variant="danger" onClick={() => storno.mutate(false)} loading={storno.isPending}>
                <Ban className="w-4 h-4" />Ja, stornieren
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </div>
  );
}

// ── Bausteine ────────────────────────────────────────────────────────────────

function Feld({ label, pflicht, hinweis, fehler, className, children }: {
  label: string; pflicht?: boolean; hinweis?: string; fehler?: string; className?: string; children: React.ReactNode;
}) {
  return (
    <label className={cn('block', className)}>
      <span className="block text-xs font-medium text-slate-600 mb-1">
        {label}{pflicht && <span className="text-orange-600"> *</span>}
        {hinweis && <span className="font-normal text-slate-400"> – {hinweis}</span>}
      </span>
      <div className={cn(fehler && '[&_input]:border-red-400 [&_input]:bg-red-50/40')}>{children}</div>
      {fehler && <span className="block text-xs text-red-600 mt-1">{fehler}</span>}
    </label>
  );
}

function Haken({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className={cn('flex items-center gap-2.5 min-h-[44px] px-3 rounded-xl border text-sm cursor-pointer select-none transition-colors',
      checked ? 'border-orange-300 bg-orange-50 text-slate-800' : 'border-slate-200 bg-white text-slate-700')}>
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} className="w-5 h-5 accent-orange-500" />
      {label}
    </label>
  );
}

function PositionZeile({ nr, pos, belegt, doppeltImFormular, artFehler, onChange, onRemove, gesperrt }: {
  nr: number; pos: Pos; belegt: BelegteSerie[]; doppeltImFormular: boolean; artFehler?: string;
  onChange: (teil: Partial<Pos>) => void; onRemove: () => void; gesperrt: boolean;
}) {
  // Bestand inkl. Seriennummern laden (nutzt denselben Cache wie die Artikelansicht)
  const { data } = useQuery<ArtikelBestand>({
    queryKey: ['stock-article', pos.artikelnummer],
    queryFn: () => stockApi.article(pos.artikelnummer),
    enabled: !!pos.sl && !!pos.artikelnummer,
    retry: 0,
    staleTime: 60_000,
  });
  const istWare = pos.typ === 'artikel';
  const istSerie = istWare && (data?.artikel.serienart === 'seriennummer' || !!pos.seriennummer);
  const verfuegbareSerien = (data?.lager || []).flatMap(l =>
    l.positionen.filter(p => p.seriennummer).map(p => ({ ...p, lagerNr: l.lagerNr, lagerName: l.lagerName })));
  const [manuell, setManuell] = useState(false);

  // Preis aus SelectLine übernehmen, sobald der Artikel geladen ist (nur wenn noch keiner bekannt ist)
  const slPreis = data?.aktion?.preis ?? data?.artikel.preis ?? null;
  useEffect(() => {
    if (!pos.sl || slPreis === null || pos.preisSelectLine !== null) return;
    onChange({
      preisSelectLine: slPreis, ...(pos.einzelpreis === null && { einzelpreis: slPreis }),
      ...(data?.aktion && { streichpreis: data.aktion.streichpreis, aktion: data.aktion.name }),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slPreis, pos.sl, pos.preisSelectLine]);
  const snUnbekannt = !!pos.seriennummer && !!data && !verfuegbareSerien.some(s => s.seriennummer === pos.seriennummer);

  const waehleSerie = (sn: string) => {
    if (sn === '__manuell') { setManuell(true); return; }
    const s = verfuegbareSerien.find(x => x.seriennummer === sn);
    onChange(s
      ? { seriennummer: s.seriennummer, lagerNr: s.lagerNr, lagerName: s.lagerName, bemerkung: s.bemerkung, menge: 1 }
      : { seriennummer: null, lagerNr: null, lagerName: null, bemerkung: null });
  };

  return (
    <div className="rounded-xl border border-slate-200 p-3 space-y-3">
      <div className="flex items-start gap-2 sm:gap-3">
        <span className="hidden sm:flex w-6 h-6 rounded-full bg-slate-100 text-slate-500 text-xs font-semibold items-center justify-center flex-shrink-0 mt-1.5">{nr}</span>
        <div className="flex-1 min-w-0 grid grid-cols-[1fr_6.5rem] sm:grid-cols-[9rem_1fr_5rem] gap-2">
          <Input value={pos.artikelnummer} onChange={e => onChange({ artikelnummer: e.target.value })} placeholder="Artikel-Nr." readOnly={pos.sl || pos.typ === 'lieferung'} className={cn('font-mono text-xs', (pos.sl || pos.typ === 'lieferung') && 'bg-slate-50 text-slate-500')} />
          <div className="col-span-2 order-3 sm:col-span-1 sm:order-none"><Input value={pos.bezeichnung} onChange={e => onChange({ bezeichnung: e.target.value })} placeholder="Bezeichnung" title={pos.bezeichnung} /></div>
          <div className="flex items-center gap-1 order-2 sm:order-none">
            <Input
              type="number" inputMode="decimal" min={1} step="any" value={pos.menge}
              onChange={e => onChange({ menge: Number(e.target.value) || 1 })}
              disabled={!!pos.seriennummer} className="text-right" aria-label="Menge"
            />
            <span className="text-xs text-slate-400">{pos.einheit}</span>
          </div>
        </div>
        {!gesperrt && (
          <button type="button" onClick={onRemove} className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 flex-shrink-0" title="Position entfernen">
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {istSerie && (
        <div className="sm:ml-9 space-y-1.5">
          <div className="flex items-center gap-2">
            <Barcode className="w-4 h-4 text-slate-400 flex-shrink-0" />
            {manuell || snUnbekannt || !data ? (
              <Input
                value={pos.seriennummer || ''}
                onChange={e => onChange({ seriennummer: e.target.value || null })}
                placeholder="Seriennummer"
                className="font-mono text-xs"
              />
            ) : (
              <select
                value={pos.seriennummer || ''}
                onChange={e => waehleSerie(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-400"
              >
                <option value="">Seriennummer wählen … ({verfuegbareSerien.length} verfügbar)</option>
                {/* Nur die Seriennummer anzeigen, nach Lager gruppiert */}
                {(data?.lager || []).filter(l => l.positionen.some(p => p.seriennummer)).map(l => (
                  <optgroup key={l.lagerNr} label={l.lagerName || `Lager ${l.lagerNr}`}>
                    {l.positionen.filter(p => p.seriennummer).map(p => (
                      <option key={`${l.lagerNr}-${p.seriennummer}`} value={p.seriennummer!}>{p.seriennummer}</option>
                    ))}
                  </optgroup>
                ))}
                <option value="__manuell">Andere Seriennummer eingeben …</option>
              </select>
            )}
          </div>
          {pos.seriennummer && (pos.lagerName || pos.bemerkung) && (
            <p className="text-xs text-slate-500 ml-6">
              {pos.lagerName || (pos.lagerNr && `Lager ${pos.lagerNr}`)}{pos.bemerkung && <> · <span className={cn(/b-?ware|besch[aä]digt|kratzer|defekt/i.test(pos.bemerkung) && 'text-amber-700 font-medium')}>{pos.bemerkung}</span></>}
            </p>
          )}
          {snUnbekannt && (
            <p className="text-xs text-amber-700 ml-6">Diese Seriennummer ist in SelectLine für Ihre Lager nicht (mehr) im Bestand.</p>
          )}
          {doppeltImFormular && <p className="text-xs text-red-600 ml-6">Diese Seriennummer steht mehrfach auf diesem Verkaufsschein.</p>}
          {belegt.map(b => (
            <p key={b.id} className="flex items-center gap-1 text-xs text-red-600 ml-6">
              <AlertTriangle className="w-3.5 h-3.5" />
              Steht bereits auf Verkaufsschein {b.nummer} ({b.kunde}, {formatDate(b.datum)})
            </p>
          ))}
        </div>
      )}

      {/* Abholung / Lieferung / Mitnahme – wie "bitte ankreuzen" auf dem Formular */}
      <div className="sm:ml-9 flex flex-wrap items-start justify-between gap-3">
      {!istWare ? (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-xs font-medium text-slate-600">
          {pos.typ === 'lieferung' ? <><Truck className="w-3.5 h-3.5" />Lieferpauschale</> : <><Wrench className="w-3.5 h-3.5" />Aufbaupauschale</>}
        </span>
      ) : (
      <div className="w-full sm:w-auto">
        <div className={cn('flex sm:inline-flex rounded-xl border p-0.5 bg-slate-50', artFehler ? 'border-red-400' : 'border-slate-200')}>
          {ARTEN.map(a => (
            <button
              key={a}
              type="button"
              onClick={() => onChange({ art: a })}
              className={cn(
                'flex-1 sm:flex-none min-h-[44px] sm:min-h-[40px] px-2 sm:px-4 text-sm font-medium rounded-lg transition-colors',
                pos.art === a ? 'bg-orange-500 text-white shadow-sm' : 'text-slate-600 hover:bg-white'
              )}
            >
              {ART_LABELS[a]}
            </button>
          ))}
        </div>
        {artFehler && <span className="ml-2 text-xs text-red-600">{artFehler}</span>}
      </div>
      )}
      <PreisFeld pos={pos} onChange={onChange} gesperrt={gesperrt} />
      </div>
    </div>
  );
}

// Einzelpreis (brutto): aus SelectLine vorbelegt, vom Verkäufer überschreibbar
function PreisFeld({ pos, onChange, gesperrt }: { pos: Pos; onChange: (teil: Partial<Pos>) => void; gesperrt: boolean }) {
  const formatiert = (n: number | null | undefined) => (n == null ? '' : n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const [text, setText] = useState(formatiert(pos.einzelpreis));
  const [fokus, setFokus] = useState(false);
  // Von außen geänderten Preis übernehmen (z. B. wenn der SelectLine-Preis nachgeladen wurde)
  useEffect(() => { if (!fokus) setText(formatiert(pos.einzelpreis)); }, [pos.einzelpreis, fokus]);
  const wert = parseEuro(text);
  const ungueltig = wert === undefined;
  const geaendert = pos.preisSelectLine !== null && pos.einzelpreis !== null && Math.abs(pos.einzelpreis - pos.preisSelectLine) >= 0.005;
  const quelle = pos.aktion ? `Aktionspreis ${pos.aktion}` : 'SelectLine';

  return (
    <div className="text-right">
      <div className="flex items-center justify-end gap-2">
        <span className="text-xs text-slate-500">Einzelpreis</span>
        <div className="relative w-32">
          <input
            value={text}
            inputMode="decimal"
            disabled={gesperrt}
            onFocus={() => setFokus(true)}
            onChange={e => {
              setText(e.target.value);
              const v = parseEuro(e.target.value);
              if (v !== undefined) onChange({ einzelpreis: v });
            }}
            onBlur={() => { setFokus(false); if (!ungueltig) setText(formatiert(pos.einzelpreis)); }}
            placeholder="0,00"
            className={cn(
              'w-full pl-3 pr-7 py-2 border rounded-xl text-sm text-right tabular-nums focus:outline-none focus:ring-2 focus:ring-orange-400',
              ungueltig ? 'border-red-400 bg-red-50/40' : geaendert ? 'border-amber-300 bg-amber-50/50' : 'border-slate-200'
            )}
            aria-label="Einzelpreis brutto"
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">€</span>
        </div>
      </div>
      {ungueltig && <p className="text-xs text-red-600 mt-1">Ungültiger Preis</p>}
      {pos.menge !== 1 && pos.einzelpreis !== null && (
        <p className="text-xs text-slate-600 mt-1">{pos.menge.toLocaleString('de-DE')} × = <strong className="tabular-nums">{formatEuro(pos.einzelpreis * pos.menge)}</strong></p>
      )}
      {geaendert ? (
        <p className="text-xs text-amber-700 mt-1">
          {quelle}: {formatEuro(pos.preisSelectLine)}
          {!gesperrt && (
            <button type="button" onClick={() => { onChange({ einzelpreis: pos.preisSelectLine }); setText(formatiert(pos.preisSelectLine)); }}
              className="ml-2 underline hover:text-amber-900">zurücksetzen</button>
          )}
        </p>
      ) : pos.aktion && pos.streichpreis != null && pos.preisSelectLine !== null ? (
        <div className="mt-1 flex flex-col items-end gap-0.5">
          <AktionsPreis streichpreis={pos.streichpreis} preis={pos.preisSelectLine} groesse="sm" />
          <p className="text-[11px] text-green-700">Aktionspreis {pos.aktion}, inkl. MwSt.</p>
        </div>
      ) : pos.preisSelectLine !== null ? (
        <p className="text-[11px] text-slate-400 mt-1">{pos.typ === 'aufbau' ? 'Aufbaupauschale' : 'Preis aus SelectLine'}, inkl. MwSt.</p>
      ) : pos.typ === 'lieferung' ? (
        !pos.einzelpreis ? <p className="text-[11px] text-amber-700 mt-1">Lieferpreis bitte festlegen</p> : null
      ) : pos.sl ? (
        <p className="text-[11px] text-slate-400 mt-1">kein Preis in SelectLine</p>
      ) : null}
    </div>
  );
}

function ArtikelHinzufuegen({ onAdd, leer }: { onAdd: (p: Pos) => void; leer: boolean }) {
  const [eingabe, setEingabe] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => { const t = setTimeout(() => setQ(eingabe.trim()), 350); return () => clearTimeout(t); }, [eingabe]);

  const { data, isFetching } = useQuery<{ treffer: Suchtreffer[]; unscharf?: boolean }>({
    queryKey: ['stock-search', q],
    queryFn: () => stockApi.search(q),
    enabled: q.length >= 2,
    staleTime: 30_000,
  });

  const hinzu = (t: Suchtreffer) => { onAdd(ausArtikel(t, t.aktion)); setEingabe(''); setQ(''); };

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          value={eingabe}
          onChange={e => setEingabe(e.target.value)}
          placeholder={leer ? 'Artikel suchen und hinzufügen …' : 'Weiteren Artikel hinzufügen, z. B. Grillzubehör …'}
          className="w-full pl-9 pr-9 py-2.5 border border-dashed border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-400 focus:border-transparent"
        />
        {isFetching && <span className="absolute right-3 top-1/2 -translate-y-1/2"><Spinner className="w-4 h-4" /></span>}
      </div>
      {q.length >= 2 && data && (
        <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 max-h-72 overflow-y-auto">
          {data.unscharf && data.treffer.length > 0 && (
            <div className="px-3 py-1.5 text-[11px] text-amber-700 bg-amber-50">Ähnliche Artikel (möglicher Tippfehler)</div>
          )}
          {data.treffer.length === 0 && <div className="px-3 py-3 text-sm text-slate-400">Kein Artikel gefunden</div>}
          {data.treffer.map(t => (
            <button key={t.artikelnummer} type="button" onClick={() => hinzu(t)} className="w-full flex items-center gap-3 px-3 py-3 text-left hover:bg-orange-50 active:bg-orange-100">
              <Plus className="w-4 h-4 text-orange-500 flex-shrink-0" />
              <span className="flex-1 min-w-0">
                <span className="block text-sm text-slate-800 truncate">
                  {t.bezeichnung}
                  {t.serien && <span className="ml-2 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">SN</span>}
                </span>
                <span className="block text-xs text-slate-400 font-mono">{t.artikelnummer}</span>
              </span>
              <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">{t.verfuegbar ?? '–'} {t.einheit}</span>
            </button>
          ))}
        </div>
      )}
      <button
        type="button"
        onClick={() => onAdd(ausArtikel({ artikelnummer: '', bezeichnung: '' }))}
        className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-600 hover:border-orange-300 hover:text-orange-600 active:scale-[0.98]"
      >
        <Plus className="w-4 h-4" /> Freie Position (ohne SelectLine-Artikel)
      </button>
    </div>
  );
}

// Hinweis zur Lieferung: ermittelte Entfernung, Zone, Auswahl von Hand
function LieferHinweis({ plzOrt, laedt, ergebnis, fehler, konfig, aktiv, ohnePreis, hatPosition, onZone }: {
  plzOrt: string; laedt: boolean; ergebnis?: LieferzoneErgebnis; fehler: boolean; konfig?: VerkaufsKonfig;
  aktiv?: string; ohnePreis: boolean; hatPosition: boolean; onZone: (z: LieferzoneArtikel | 'weiter') => void;
}) {
  const weiter = konfig?.weiter;
  const weiterAktiv = !!weiter?.artikelnummer && aktiv === weiter.artikelnummer;
  const standort = konfig?.standort.split(',').pop()?.trim().replace(/^\d{5}\s*/, '') || 'Standort';
  let text: React.ReactNode;
  let warnung = false;
  if (!plzOrt) text = 'Lieferpreis wird nach Eingabe von PLZ und Ort automatisch ermittelt.';
  else if (laedt) text = 'Entfernung wird ermittelt …';
  else if (fehler) { text = 'Entfernung konnte nicht ermittelt werden. Bitte Lieferzone wählen.'; warnung = true; }
  else if (ergebnis && !ergebnis.gefunden) { text = `„${plzOrt}“ wurde nicht gefunden. PLZ prüfen oder Lieferzone wählen.`; warnung = true; }
  else if (ergebnis?.km != null) {
    text = <>
      Entfernung ab {standort}: <strong>ca. {formatKm(ergebnis.km)} km</strong>{' '}
      {ergebnis.art === 'strasse' ? '(Straße)' : '(Umkreis)'}
      {ergebnis.zone
        ? <> → {ergebnis.zone.bezeichnung}</>
        : <> → {ergebnis.weiter?.bezeichnung || 'außerhalb der Lieferzonen'}</>}
      {ergebnis.hinweis && <span className="block text-amber-700 mt-0.5">{ergebnis.hinweis}. Zone bitte prüfen.</span>}
    </>;
  }
  if (weiterAktiv && ohnePreis) warnung = true;
  return (
    <div className={cn('rounded-xl border px-3 py-2.5 text-xs space-y-2', warnung ? 'border-amber-200 bg-amber-50 text-amber-800' : 'border-slate-200 bg-slate-50 text-slate-600')}>
      <div className="flex items-start gap-1.5">
        {laedt ? <Spinner className="w-3.5 h-3.5 mt-0.5" /> : <MapPin className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />}
        <span>{text}</span>
      </div>
      {!!konfig?.zonen.length && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-slate-500">{hatPosition ? 'Lieferzone ändern:' : 'Lieferposition hinzufügen:'}</span>
          {konfig.zonen.map(z => (
            <button
              key={z.artikelnummer}
              type="button"
              onClick={() => onZone(z)}
              className={cn(
                'px-2 py-1 rounded-lg border font-medium transition-colors',
                aktiv === z.artikelnummer ? 'bg-orange-500 border-orange-500 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-orange-300'
              )}
            >
              bis {z.bisKm} km{z.preis !== null && ` · ${formatEuro(z.preis)}`}
            </button>
          ))}
          {weiter?.artikelnummer && weiter.abKm != null && (
            <button
              type="button"
              onClick={() => onZone('weiter')}
              className={cn(
                'px-2 py-1 rounded-lg border font-medium transition-colors',
                weiterAktiv ? 'bg-orange-500 border-orange-500 text-white' : 'bg-white border-slate-200 text-slate-600 hover:border-orange-300'
              )}
            >
              über {weiter.abKm} km · Preis frei
            </button>
          )}
        </div>
      )}
      {/* Weite Lieferung: kein Preis vorgegeben, Zonenpreise als Orientierung */}
      {weiterAktiv && !!konfig?.zonen.length && (
        <div className={cn('rounded-lg border px-2.5 py-2', ohnePreis ? 'border-amber-300 bg-white text-amber-900' : 'border-slate-200 bg-white text-slate-600')}>
          <p className="font-semibold mb-1">Lieferpreis bitte selbst eintragen. Zur Orientierung:</p>
          <ul className="space-y-0.5">
            {konfig.zonen.map(z => (
              <li key={z.artikelnummer} className="flex justify-between gap-6 max-w-xs">
                <span>{z.bezeichnung} <span className="text-slate-400 font-mono">({z.artikelnummer})</span></span>
                <span className="tabular-nums font-medium">{z.preis !== null ? formatEuro(z.preis) : '–'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// Stand des SelectLine-Abgleichs: sind die Seriennummern dort schon abgebucht?
function AbgleichHinweis({ schein, onNeu }: { schein: Verkaufsschein; onNeu: () => void }) {
  const [fehler, setFehler] = useState('');
  const pruefen = useMutation({
    mutationFn: () => verkaufsscheinApi.abgleichen(schein._id),
    onSuccess: () => { setFehler(''); onNeu(); },
    onError: (e: any) => setFehler(e.response?.data?.message || 'Abgleich fehlgeschlagen'),
  });
  const a = schein.abgleich;
  const verkauft = a?.status === 'verkauft';
  const belege = [...new Set((a?.serien || []).filter(x => x.verkauft && x.beleg).map(x => `${x.belegArt || 'Beleg'} ${x.beleg}`))];
  const zeit = (t?: string | null) => (t ? new Date(t).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }) : '');
  return (
    <div className={cn('flex flex-wrap items-center gap-3 px-4 py-3 rounded-xl border text-sm',
      verkauft ? 'bg-green-50 border-green-200 text-green-800'
        : a?.status === 'teilweise' ? 'bg-amber-50 border-amber-200 text-amber-800'
          : 'bg-slate-50 border-slate-200 text-slate-600')}>
      {verkauft ? <CheckCircle2 className="w-5 h-5 flex-shrink-0" /> : <RotateCcw className="w-5 h-5 flex-shrink-0" />}
      <span className="flex-1 min-w-[12rem]">
        {verkauft ? <>In SelectLine verkauft{belege.length ? <> ({belege.join(', ')})</> : <> – Seriennummer ist aus dem Bestand abgebucht</>}.</>
          : a?.status === 'teilweise' ? <>Teilweise verkauft: {a.serien.filter(x => x.verkauft).map(x => x.seriennummer).join(', ')} abgebucht, der Rest noch im Bestand.</>
            : a?.status === 'offen' ? <>Noch nicht verkauft – die Seriennummer ist in SelectLine noch im Bestand.</>
              : <>Noch nicht mit SelectLine abgeglichen.</>}
        {a?.geprueftAm && <span className="block text-xs opacity-75">Zuletzt geprüft {zeit(a.geprueftAm)} · automatisch jede Stunde</span>}
        {fehler && <span className="block text-xs text-red-600">{fehler}</span>}
      </span>
      {!verkauft && (
        <Button size="sm" variant="outline" onClick={() => pruefen.mutate()} loading={pruefen.isPending}>Jetzt prüfen</Button>
      )}
    </div>
  );
}
