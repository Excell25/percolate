const express = require('express');
const router = express.Router();
const { Order } = require('../models');

// Simple orderId generator
function generateOrderId() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const random = Math.floor(1000 + Math.random() * 9000); // 4-digit random number
  return `PC-${date}-${random}`;
}

// POST /api/orders - create order
router.post('/', async (req, res) => {
  const payload = req.body || {};

  try {
    const items = payload.items || [];

    const orderData = {
      orderId: generateOrderId(),  // ✅ add orderId here
      customer: payload.customer || { name: 'Guest', phone: payload.customer?.phone || '' },
      items: items.map(i => ({
        itemId: i.itemId || i.id || 'x',
        name: i.name,
        category: i.category || 'misc',
        price: i.price || 0,
        quantity: i.quantity || i.qty || 1,
        subtotal: i.subtotal || (i.price || 0) * (i.quantity || i.qty || 1)
      })),
      totalAmount: payload.totalAmount || payload.total || 0,
      payment: { method: payload.paymentMethod || 'phonepe', status: 'pending' },
    };

    const created = await Order.create(orderData);
// 🔔 Send real-time order to dashboard
console.log("ORDER CREATED:", created.orderId);

// 🔔 broadcast
if (global.broadcastToStaff) {
  console.log("Sending WS event to staff...");
   global.broadcastToStaff({
    type: "new_order",
    order: {
      orderId: created.orderId,

      customer: {
        name: created.customer?.name,
        phone: created.customer?.phone
      },

      items: created.items,

      totalAmount: created.totalAmount,

      status: created.status || "paid",

      timeline: {
        orderedAt: created.timeline?.orderedAt || new Date()
      },

      payment: {
        method: created.payment?.method || "phonepe"
      },

      note: created.note || ""
    }
  });
}
    return res.json({ 
      orderId: created.orderId, 
      phonePeQrUrl: created.phonePeQrUrl || null 
    });

  } catch (err) {
    console.error('orders:create error', err && err.stack ? err.stack : err);
    return res.status(500).json({ error: 'Failed to create order', details: err.message || String(err) });
  }
});

// GET /api/orders/:orderId/status - simple status endpoint
router.get('/:orderId/status', async (req, res) => {
  const { orderId } = req.params;

  try {
    if (Order && Order.findOne) {
      const o = await Order.findOne({ orderId }).lean().exec();
      if (o) return res.json({ status: o.status || 'pending_payment' });
    }
  } catch (err) {
    console.error('orders:status error', err && err.stack ? err.stack : err);
  }

  res.json({ status: 'pending_payment' });
});

module.exports = router;