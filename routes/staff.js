const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { Staff } = require('../models');

// Simple auth middleware attached to router as property
function authMiddleware(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET || 'devsecret');
    req.staff = payload; next();
  } catch (e) { return res.status(401).json({ error: 'Invalid token' }); }
}

// POST /api/staff/login - demo-friendly login
router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  // Demo: accept any @percolate.cafe email or the literal 'demo'
  if (email && (email.endsWith('@percolate.cafe') || email === 'demo')) {
    const name = (email === 'demo') ? 'Demo User' : email.split('@')[0].replace(/\b\w/g, c => c.toUpperCase());
    const role = email && email.startsWith('admin') ? 'admin' : 'staff';
    const token = jwt.sign({ id: 'demo', role, name }, process.env.JWT_SECRET || 'devsecret', { expiresIn: '12h' });
    return res.json({ token, staff: { name, role } });
  }

  // Try to validate against DB if Staff model exists
  try {
    if (Staff && Staff.findOne) {
      const staff = await Staff.findOne({ email, isActive: true }).exec();
      if (!staff) return res.status(401).json({ error: 'Invalid credentials' });
      // In absence of bcrypt check in demo, accept any password for now
      const token = jwt.sign({ id: staff._id, role: staff.role, name: staff.name }, process.env.JWT_SECRET || 'devsecret', { expiresIn: '12h' });
      return res.json({ token, staff: { name: staff.name, role: staff.role } });
    }
  } catch (e) {
    console.error('staff:login error', e.message || e);
  }

  res.status(401).json({ error: 'Invalid credentials' });
});

// GET /api/staff/orders - placeholder for staff dashboard
router.get('/orders', authMiddleware, async (req, res) => {
  res.json([]);
});

// Attach middleware to exported router so other modules can use it
router.authMiddleware = authMiddleware;
module.exports = router;
