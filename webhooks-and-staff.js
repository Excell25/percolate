// ============================================================
// WEBHOOKS – WhatsApp Cloud API + PhonePe
// ============================================================
const express = require('express');
const router  = express.Router();
const crypto  = require('crypto');
const axios   = require('axios');
const { Order } = require('../models');

// ── Helpers ───────────────────────────────────────────────────
async function sendWhatsApp(to, message) {
  const url = `https://graph.facebook.com/v18.0/${process.env.WHATSAPP_PHONE_ID}/messages`;
  await axios.post(url, {
    messaging_product: 'whatsapp',
    to,
    type: 'text',
    text: { body: message },
  }, {
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` },
  });
}

async function sendWhatsAppTemplate(to, templateName, components = []) {
  const url = `https://graph.facebook.com/v18.0/${process.env.WHATSAPP_PHONE_ID}/messages`;
  await axios.post(url, {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: { name: templateName, language: { code: 'en' }, components },
  }, {
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` },
  });
}

// ── WhatsApp Webhook Verification (GET) ───────────────────────
router.get('/whatsapp', (req, res) => {
  const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = req.query;
  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) {
    console.log('✅ WhatsApp webhook verified');
    return res.status(200).send(challenge);
  }
  res.sendStatus(403);
});

// ── WhatsApp Webhook (POST) ───────────────────────────────────
router.post('/whatsapp', async (req, res) => {
  res.sendStatus(200); // Always ACK immediately

  const body = JSON.parse(req.body.toString());
  const entry = body?.entry?.[0]?.changes?.[0]?.value;
  if (!entry?.messages?.length) return;

  const msg    = entry.messages[0];
  const from   = msg.from;                  // customer's WhatsApp number
  const text   = msg.text?.body?.trim().toLowerCase();

  // Initial greeting → send menu link
  if (!text || ['hi', 'hello', 'hey', 'order', 'menu'].includes(text)) {
    await sendWhatsApp(from, 
      `☕ Welcome to The Percolate Cafe!\n\nFresh Brews & Tasty Bites at District Court Metro Station 🚇\n\n` +
      `Tap below to view our menu & place your order:\n` +
      `👉 ${process.env.CUSTOMER_APP_URL}?phone=${from}`
    );
  }
});

// ── PhonePe Webhook (POST) ────────────────────────────────────
router.post('/phonepe', async (req, res) => {
  try {
    const rawBody = req.body.toString();
    const { response } = JSON.parse(rawBody);

    // Verify checksum
    const decoded   = JSON.parse(Buffer.from(response, 'base64').toString());
    const checksum  = req.headers['x-verify'];
    const saltKey   = process.env.PHONEPE_SALT_KEY;
    const saltIndex = process.env.PHONEPE_SALT_INDEX;

    const expectedHash = crypto
      .createHash('sha256')
      .update(`${response}/pg/v1/status${saltKey}`)
      .digest('hex');
    const expectedChecksum = `${expectedHash}###${saltIndex}`;

    if (checksum !== expectedChecksum) {
      console.warn('⚠️  PhonePe checksum mismatch');
      return res.status(400).json({ success: false });
    }

    const { merchantTransactionId: orderId, state, transactionId } = decoded.data;

    const order = await Order.findOne({ orderId });
    if (!order) return res.status(404).json({ success: false });

    if (state === 'COMPLETED') {
      order.payment.status        = 'success';
      order.payment.transactionId = transactionId;
      order.payment.paidAt        = new Date();
      order.status                = 'paid';
      await order.save();

      // Notify staff dashboard via WebSocket
      global.broadcastToStaff({
        type:    'new_order',
        orderId: order.orderId,
        order:   order.toObject(),
      });

      // Notify customer
      await sendWhatsApp(order.customer.phone,
        `✅ Payment Received! Order #${order.orderId} confirmed.\n\n` +
        `We're preparing your order. We'll notify you when it's ready for pickup! ☕`
      );
    } else if (state === 'FAILED') {
      order.payment.status = 'failed';
      order.status         = 'cancelled';
      await order.save();

      await sendWhatsApp(order.customer.phone,
        `❌ Payment failed for Order #${order.orderId}.\n\nPlease try again:\n${process.env.CUSTOMER_APP_URL}`
      );
    }

    res.json({ success: true });
  } catch (err) {
    console.error('PhonePe webhook error:', err);
    res.status(500).json({ success: false });
  }
});

module.exports = router;

// ============================================================
// STAFF ROUTES – Order Lifecycle Management
// ============================================================
// (routes/staff.js)

const staffRouter   = express.Router();
const bcrypt        = require('bcrypt');
const jwt           = require('jsonwebtoken');
const { Staff, Order: OrderModel, DailySummary } = require('../models');

// Middleware: authenticate staff JWT
function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token' });
  try {
    req.staff = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

// POST /api/staff/login
staffRouter.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const staff = await Staff.findOne({ email, isActive: true });
  if (!staff || !await bcrypt.compare(password, staff.passwordHash))
    return res.status(401).json({ error: 'Invalid credentials' });

  staff.lastLogin = new Date();
  await staff.save();

  const token = jwt.sign(
    { id: staff._id, role: staff.role, name: staff.name },
    process.env.JWT_SECRET,
    { expiresIn: '12h' }
  );
  res.json({ token, staff: { name: staff.name, role: staff.role } });
});

// GET /api/staff/orders – active orders for dashboard
staffRouter.get('/orders', authMiddleware, async (req, res) => {
  const orders = await OrderModel.find({
    status: { $in: ['paid', 'under_preparation', 'ready'] }
  }).sort({ 'timeline.orderedAt': 1 });
  res.json(orders);
});

// PATCH /api/staff/orders/:orderId/status
staffRouter.patch('/orders/:orderId/status', authMiddleware, async (req, res) => {
  const { orderId } = req.params;
  const { action } = req.body;  // 'start_prep' | 'ready' | 'complete'

  const order = await OrderModel.findOne({ orderId });
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const now = new Date();

  if (action === 'start_prep' && order.status === 'paid') {
    order.status                  = 'under_preparation';
    order.timeline.prepStartAt    = now;
    order.handledBy               = req.staff.id;
    await order.save();

    // Notify customer
    const { sendWhatsApp } = require('./webhooks');  // re-export helper in production
    // In production use shared whatsapp helper module
    await sendCustomerWhatsApp(order.customer.phone,
      `☕ Your order #${order.orderId} is now being prepared!\n\nWe'll notify you once it's ready for pickup.`
    );

    global.broadcastToStaff({ type: 'order_updated', orderId, status: 'under_preparation' });

  } else if (action === 'ready' && order.status === 'under_preparation') {
    order.status            = 'ready';
    order.timeline.readyAt  = now;
    await order.save();

    await sendCustomerWhatsApp(order.customer.phone,
      `✅ Your order #${order.orderId} is READY!\n\nPlease collect from:\n📍 The Percolate Cafe\nDistrict Court Metro Station – Concourse Kiosk`
    );

    global.broadcastToStaff({ type: 'order_updated', orderId, status: 'ready' });

  } else if (action === 'complete' && order.status === 'ready') {
    order.status                  = 'completed';
    order.timeline.completedAt    = now;
    order.computeDurations();
    await order.save();

    // Update daily summary
    await updateDailySummary(order);
    global.broadcastToStaff({ type: 'order_updated', orderId, status: 'completed' });

  } else {
    return res.status(400).json({ error: 'Invalid action for current order status' });
  }

  res.json({ success: true, order });
});

async function updateDailySummary(order) {
  const date  = order.timeline.orderedAt.toISOString().slice(0, 10);
  const hour  = order.timeline.orderedAt.getHours();
  const query = { date };
  const inc   = {
    totalOrders: 1,
    completedOrders: 1,
    totalRevenue: order.totalAmount,
    [`hourlySales.${hour}`]: order.totalAmount,
  };
  order.items.forEach(item => {
    inc[`itemSales.${item.itemId}`] = item.quantity;
  });
  await DailySummary.findOneAndUpdate(query, { $inc: inc }, { upsert: true });
}

async function sendCustomerWhatsApp(to, message) {
  const axios = require('axios');
  await axios.post(
    `https://graph.facebook.com/v18.0/${process.env.WHATSAPP_PHONE_ID}/messages`,
    { messaging_product: 'whatsapp', to, type: 'text', text: { body: message } },
    { headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` } }
  );
}

module.exports = { router: staffRouter, authMiddleware };
