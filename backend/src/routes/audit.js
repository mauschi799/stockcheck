const express = require('express');
const AuditLog = require('../models/AuditLog');
const { auth, requireRole } = require('../middleware/auth');

const router = express.Router();

// GET /api/audit
router.get('/', auth, requireRole('administrator'), async (req, res) => {
  try {
    const { benutzer, aktion, page = 1, limit = 50 } = req.query;
    const filter = {};
    if (benutzer) filter.benutzer = benutzer;
    if (aktion) filter.aktion = aktion;

    const total = await AuditLog.countDocuments(filter);
    const logs = await AuditLog.find(filter)
      .populate('benutzer', 'name username role')
      .sort({ timestamp: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    res.json({ logs, pagination: { total, page: parseInt(page), pages: Math.ceil(total / limit) } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
