const mongoose = require('mongoose');

// Lokale Kopie der SelectLine-Artikelstammdaten für die fehlertolerante Suche.
// Bestände werden NICHT gespeichert – die kommen immer live aus SelectLine.
const artikelSchema = new mongoose.Schema({
  artikelnummer: { type: String, required: true, unique: true, trim: true },
  bezeichnung:   { type: String, default: '' },
  zusatz:        { type: String, default: null },
  einheit:       { type: String, default: 'Stk' },
  ean:           { type: String, default: null },
  gruppe:        { type: String, default: null },
  inaktiv:       { type: Boolean, default: false },
  abgeglichenAm: { type: Date, default: Date.now },
}, { timestamps: false, versionKey: false });

module.exports = mongoose.model('Artikel', artikelSchema);
