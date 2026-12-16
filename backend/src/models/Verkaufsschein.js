const mongoose = require('mongoose');

// Fortlaufende Nummern je Jahr (atomar über findOneAndUpdate)
const zaehlerSchema = new mongoose.Schema({ _id: String, wert: { type: Number, default: 0 } });
const Zaehler = mongoose.models.Zaehler || mongoose.model('Zaehler', zaehlerSchema);

const ARTEN = ['abholung', 'lieferung', 'mitgenommen'];
// artikel = Ware; lieferung/aufbau = Leistungspositionen, die das Formular automatisch einfügt
const TYPEN = ['artikel', 'lieferung', 'aufbau'];

const positionSchema = new mongoose.Schema({
  artikelnummer: { type: String, trim: true, default: '' },
  bezeichnung:   { type: String, trim: true, required: true },
  seriennummer:  { type: String, trim: true, default: null },
  lagerNr:       { type: String, default: null },
  lagerName:     { type: String, default: null },
  bemerkung:     { type: String, trim: true, default: null },  // z. B. Bemerkung der Seriennummer (B-Ware)
  menge:         { type: Number, default: 1, min: 0.001 },
  einheit:       { type: String, default: 'Stk' },
  typ:           { type: String, enum: TYPEN, default: 'artikel' },
  art:           { type: String, enum: [...ARTEN, null], default: null },  // nur bei Ware: wie sie zum Kunden kommt
  einzelpreis:   { type: Number, default: null, min: 0 },   // brutto, vom Verkäufer überschreibbar
  preisSelectLine: { type: Number, default: null },          // Brutto-VK aus SelectLine zum Zeitpunkt der Erfassung (bei Aktion: Aktionspreis)
  streichpreis:  { type: Number, default: null },            // Aktion: durchgestrichener Normalpreis
  aktion:        { type: String, default: null },            // Aktion: Name, z. B. „XXL MEGASALE“
}, { _id: false });

const verkaufsscheinSchema = new mongoose.Schema({
  nummer: { type: String, unique: true, index: true },
  datum:  { type: Date, default: Date.now },
  kunde: {
    name:    { type: String, trim: true, required: true },
    zusatz:  { type: String, trim: true, default: '' },
    strasse: { type: String, trim: true, default: '' },
    plzOrt:  { type: String, trim: true, default: '' },
    telefon: { type: String, trim: true, default: '' },
    email:   { type: String, trim: true, default: '' },
  },
  positionen: { type: [positionSchema], validate: [v => v.length > 0, 'Mindestens eine Position angeben'] },
  aufbau:     { type: Boolean, default: false },
  // Luftlinie Standort → Kundenort zum Zeitpunkt der Erfassung (für die Lieferzone)
  entfernungKm: { type: Number, default: null },
  // Wunschtermin des Kunden für die Lieferung (JJJJ-MM-TT), leer = voraussichtlich innerhalb von 4 Wochen
  wunschtermin: { type: String, default: null },
  terminHinweis: { type: String, trim: true, default: '' },   // z. B. „vormittags“
  karton:     { type: Boolean, default: false },
  aussteller: { type: Boolean, default: false },   // Ausstellungsstück
  maengel:    { type: String, trim: true, default: '' },   // bekannte Mängel des Ausstellers
  notiz:      { type: String, trim: true, default: '' },
  storniert:  { type: Boolean, default: false },
  erstelltVon: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  erstelltVonName: String,
  // Stündlicher Abgleich mit SelectLine: sind die Seriennummern dort schon abgebucht (verkauft)?
  abgleich: {
    status: { type: String, enum: ['offen', 'teilweise', 'verkauft', null], default: null },
    geprueftAm: { type: Date, default: null },
    verkauftAm: { type: Date, default: null },
    serien: [{
      _id: false,
      seriennummer: String,
      artikelnummer: String,
      verkauft: Boolean,
      gesehen: Boolean,                               // war im SelectLine-Bestand
      beleg: { type: String, default: null },        // z. B. „R 482013“
      belegArt: { type: String, default: null },     // Rechnung / Lieferschein / Kassenbeleg
      belegDatum: { type: Date, default: null },
    }],
  },
}, { timestamps: true });

verkaufsscheinSchema.index({ 'positionen.seriennummer': 1 });
verkaufsscheinSchema.index({ createdAt: -1 });
verkaufsscheinSchema.index({ 'abgleich.status': 1 });

verkaufsscheinSchema.statics.naechsteNummer = async function (datum = new Date()) {
  const jahr = datum.getFullYear();
  const z = await Zaehler.findOneAndUpdate({ _id: `verkaufsschein-${jahr}` }, { $inc: { wert: 1 } }, { upsert: true, new: true });
  return `${jahr}-${String(z.wert).padStart(4, '0')}`;
};

verkaufsscheinSchema.statics.ARTEN = ARTEN;
verkaufsscheinSchema.statics.TYPEN = TYPEN;

module.exports = mongoose.model('Verkaufsschein', verkaufsscheinSchema);
