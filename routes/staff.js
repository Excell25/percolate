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

// GET /api/staff/orders - fetch all active orders
router.get('/orders', authMiddleware, async (req, res) => {
  try {
    const { Order } = require('../models');
    if (!Order) return res.json([]);
    
    // Get orders that are not completed or cancelled
    const orders = await Order.find({
      status: { $in: ['paid', 'under_preparation', 'ready'] }
    }).sort({ 'timeline.orderedAt': -1 }).lean().exec();
    
    return res.json(orders);
  } catch (err) {
    console.error('staff:orders error', err.message);
    return res.json([]);
  }
});

// PATCH /api/staff/orders/:orderId/status - update order status
router.patch('/orders/:orderId/status', authMiddleware, async (req, res) => {
  try {
    const { orderId } = req.params;
    const { action } = req.body;
    const { Order } = require('../models');
    
    if (!Order) return res.status(500).json({ error: 'Database not configured' });
    
    const statusMap = {
      'start_prep': 'under_preparation',
      'ready': 'ready',
      'complete': 'completed'
    };
    
    const newStatus = statusMap[action];
    if (!newStatus) return res.status(400).json({ error: 'Invalid action' });
    
    // Find and update order
    const order = await Order.findOneAndUpdate(
      { orderId },
      { 
        status: newStatus,
        'timeline.prepStartAt': action === 'start_prep' ? new Date() : undefined,
        'timeline.readyAt': action === 'ready' ? new Date() : undefined,
        'timeline.completedAt': action === 'complete' ? new Date() : undefined
      },
      { new: true }
    ).exec();
    
    if (!order) return res.status(404).json({ error: 'Order not found' });
    
    // Broadcast update to all connected staff dashboards
    if (global.broadcastToStaff) {
      global.broadcastToStaff({
        type: 'order_updated',
        orderId,
        status: newStatus,
        timestamp: new Date()
      });
    }
    
    return res.json({ success: true, order, message: `Order updated to ${newStatus}` });
  } catch (err) {
    console.error('staff:status error', err.message || err);
    return res.status(500).json({ error: err.message || 'Failed to update order' });
  }
});

// Attach middleware to exported router so other modules can use it
router.authMiddleware = authMiddleware;
module.exports = router;
