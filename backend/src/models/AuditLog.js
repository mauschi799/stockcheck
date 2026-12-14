const mongoose = require('mongoose');

const auditSchema = new mongoose.Schema({
  benutzer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false },
  benutzerName: String, // denormalized for history
  aktion: {
    type: String,
    required: true,
    enum: [
      'login', 'logout',
      'benutzer_erstellt', 'benutzer_geaendert', 'benutzer_geloescht',
      'verkaufsschein_erstellt', 'verkaufsschein_geaendert', 'verkaufsschein_storniert',
      'system_update',
    ]
  },
  details: {
    beschreibung: String,
    aenderungen: mongoose.Schema.Types.Mixed
  },
  ip: String,
  userAgent: String,
  timestamp: { type: Date, default: Date.now, index: true }
}, {
  timestamps: false
});

auditSchema.index({ benutzer: 1, timestamp: -1 });
auditSchema.index({ aktion: 1 });

module.exports = mongoose.model('AuditLog', auditSchema);
