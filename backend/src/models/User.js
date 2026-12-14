const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Name ist erforderlich'],
    trim: true,
    maxlength: 100
  },
  username: {
    type: String,
    required: [true, 'Benutzername ist erforderlich'],
    unique: true,
    trim: true,
    lowercase: true,
    maxlength: 50
  },
  pin: {
    type: String,
    required: [true, 'PIN ist erforderlich'],
    minlength: 4,
    select: false
  },
  role: {
    type: String,
    enum: ['administrator', 'mitarbeiter'],
    default: 'mitarbeiter'
  },
  // Sichtbare SelectLine-Lager (Lagernummern). Leer = alle Lager.
  lager: [{ type: String, trim: true }],
  // Persönliche Merkliste (Artikel, deren Bestand der Mitarbeiter oft prüft)
  favoriten: [{
    _id: false,
    artikelnummer: { type: String, required: true, trim: true },
    bezeichnung:   { type: String, default: '' },
  }],
  isActive: {
    type: Boolean,
    default: true
  },
  lastLogin: Date,
  lastActivity: Date,
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Hash PIN before save
userSchema.pre('save', async function(next) {
  if (!this.isModified('pin')) return next();
  this.pin = await bcrypt.hash(this.pin, 12);
  next();
});

userSchema.methods.comparePin = async function(candidatePin) {
  return bcrypt.compare(candidatePin, this.pin);
};

userSchema.methods.toJSON = function() {
  const obj = this.toObject();
  delete obj.pin;
  return obj;
};

// Role permissions
userSchema.statics.getRolePermissions = function(role) {
  const permissions = {
    administrator: ['bestand_lesen', 'alle_lager', 'rohdaten', 'manage_users', 'manage_settings'],
    mitarbeiter:   ['bestand_lesen'],
  };
  return permissions[role] || [];
};

module.exports = mongoose.model('User', userSchema);
