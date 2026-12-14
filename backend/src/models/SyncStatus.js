const mongoose = require('mongoose');

// Ergebnis des letzten Artikelabgleichs (Singleton)
const syncStatusSchema = new mongoose.Schema({
  _singleton:   { type: Boolean, default: true, unique: true },
  gestartetAm:  Date,
  beendetAm:    Date,
  erfolgreich:  Boolean,
  anzahl:       Number,
  abfragen:     Number,
  dauerMs:      Number,
  ausgeloestVon: String,
  meldung:      String,
  warnungen:    [String],
}, { versionKey: false });

module.exports = mongoose.model('SyncStatus', syncStatusSchema);
