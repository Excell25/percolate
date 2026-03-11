const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const axios = require('axios');
const { Staff, Order } = require('../models');

// ── WhatsApp Notification Helper ──────────────────────────────
// async function sendWhatsAppNotification(to, message) {
//   try {
//     const url = `https://graph.facebook.com/v18.0/${process.env.WHATSAPP_PHONE_ID}/messages`;
//     await axios.post(url, {
//       messaging_product: 'whatsapp',
//       to,
//       type: 'text',
//       text: { body: message },
//     }, {
//       headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` },
//     });
//     console.log(`✅ WhatsApp notification sent to ${to}`);
//   } catch (err) {
//     console.error('❌ Failed to send WhatsApp notification:', err.message);
//   }
// }
async function sendWhatsAppNotification(to, message) {
  try {

    let phone = to.replace(/\D/g, '');

    if (phone.length === 10) {
      phone = "91" + phone;
    }

    const url = `https://graph.facebook.com/v18.0/${process.env.WHATSAPP_PHONE_ID}/messages`;

    await axios.post(
      url,
      {
        messaging_product: "whatsapp",
        to: phone,
        type: "text",
        text: { body: message }
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          "Content-Type": "application/json"
        }
      }
    );

    console.log(`✅ WhatsApp notification sent to ${phone}`);

  } catch (err) {
    console.error("❌ WhatsApp error:", err.response?.data || err.message);
  }
}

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

// PATCH /api/staff/orders/:orderId/status - update order status + send WhatsApp
router.patch('/orders/:orderId/status', authMiddleware, async (req, res) => {
  try {
    const { orderId } = req.params;
    const { action } = req.body;
    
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
    
    // 🔔 Send WhatsApp notification to customer
    const customerPhone = order.customer?.phone;
    if (customerPhone) {
      let notificationMessage = '';
      
      if (action === 'start_prep') {
        notificationMessage = 
          `🔄 Order #${orderId.split('-').pop()} is now being prepared!\n\n` +
          `We're starting work on your order. You'll get another update when it's ready.\n\n` +
          `☕ The Percolate Cafe`;
      } else if (action === 'ready') {
        notificationMessage = 
          `✅ Order #${orderId.split('-').pop()} is ready for pickup!\n\n` +
          `Your delicious order is waiting for you at the counter.\n\n` +
          `📍 District Court Metro Station, Concourse Level\n` +
          `☕ The Percolate Cafe`;
      } else if (action === 'complete') {
        notificationMessage = 
          `🎉 Thank you for your order #${orderId.split('-').pop()}!\n\n` +
          `We hope you enjoyed The Percolate Cafe ☕\n` +
          `See you soon!`;
      }
      
      if (notificationMessage) {
        await sendWhatsAppNotification(customerPhone, notificationMessage);
      }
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
