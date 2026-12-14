require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');

const authRoutes    = require('./routes/auth');
const userRoutes    = require('./routes/users');
const auditRoutes   = require('./routes/audit');
const stockRoutes   = require('./routes/stock');
const brandRoutes   = require('./routes/brand');
const debugRoutes   = require('./routes/debug');
const versionRoutes = require('./routes/version');
const verkaufsscheinRoutes = require('./routes/verkaufsscheine');
const artikelIndex  = require('./services/artikelIndex');
const verkaufsAbgleich = require('./services/verkaufsAbgleich');

const app = express();

// Läuft hinter Caddy → nginx (beide im Docker-Netz). Nur Proxys aus privaten Docker-Netzen
// (172.16.0.0/12) und localhost vertrauen: so liefert req.ip die echte Geräte-IP
// (Rate-Limit, Audit-Log), lässt sich aber von außen nicht per X-Forwarded-For fälschen.
app.set('trust proxy', process.env.TRUST_PROXY || 'loopback, 172.16.0.0/12');

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3000', credentials: true }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 1000 }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('combined'));
// Logos/Favicon (Base64) brauchen mehr Platz – alle anderen Anfragen bleiben klein
app.use('/api/brand', express.json({ limit: '3mb' }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.use('/api/auth',    authRoutes);
app.use('/api/users',   userRoutes);
app.use('/api/audit',   auditRoutes);
app.use('/api/stock',   stockRoutes);
app.use('/api/brand',   brandRoutes);
app.use('/api/debug',   debugRoutes);
app.use('/api/version', versionRoutes);
app.use('/api/verkaufsscheine', verkaufsscheinRoutes);

app.get('/api/health', (_, res) => res.json({ status: 'ok', timestamp: new Date().toISOString(), commit: process.env.GIT_COMMIT || null }));
app.use((req, res) => res.status(404).json({ message: 'Route nicht gefunden' }));
app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err.stack);
  // Interne Fehlerdetails nicht an den Browser geben
  res.status(status).json({ message: status >= 500 ? 'Interner Serverfehler' : (err.expose ? err.message : 'Ungültige Anfrage') });
});

const PORT = process.env.PORT || 5000;
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/stockcheck')
  .then(() => {
    console.log('✅ MongoDB verbunden');
    if (process.env.SELECTLINE_DEMO === 'true') console.log('⚠️  SelectLine-Demo-Modus aktiv (SELECTLINE_DEMO=true) – es werden Beispieldaten angezeigt');
    app.listen(PORT, () => console.log(`🚀 Stockcheck läuft auf Port ${PORT}`));
    artikelIndex.init().catch(err => console.warn('[Index] Start fehlgeschlagen:', err.message));
    verkaufsAbgleich.init();
  })
  .catch(err => { console.error('❌ MongoDB:', err.message); process.exit(1); });

module.exports = app;
