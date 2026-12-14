require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');

// Legt Demo-Benutzer an. ACHTUNG: löscht vorhandene Benutzer und das Audit-Log.
const seed = async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/stockcheck');
  console.log('Verbunden mit MongoDB');

  await User.deleteMany({});
  await AuditLog.deleteMany({});

  const admin = await User.create({ name: 'Administrator', username: 'admin', pin: '1234', role: 'administrator' });
  await User.create({ name: 'Max Mustermann', username: 'mitarbeiter', pin: '2345', role: 'mitarbeiter', createdBy: admin._id });
  await User.create({ name: 'Klaus Weber', username: 'filiale', pin: '3456', role: 'mitarbeiter', lager: ['20'], createdBy: admin._id });

  console.log('✅ Seed erfolgreich!');
  console.log('');
  console.log('Zugangsdaten:');
  console.log('  admin       / PIN: 1234  (Administrator)');
  console.log('  mitarbeiter / PIN: 2345  (Mitarbeiter, alle Lager)');
  console.log('  filiale     / PIN: 3456  (Mitarbeiter, nur Lager 20 Trier)');

  await mongoose.disconnect();
};

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
