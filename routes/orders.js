const express = require('express');
const router = express.Router();
const { Order } = require('../models');

// POST /api/orders - create order (simple implementation)
router.post('/', async (req, res) => {
  const payload = req.body || {};
  if (!Order || !Order.create) {
    const genId = `PC-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-0001`;
    return res.json({ orderId: genId, phonePeQrUrl: null });
  }

  try {
    const items = payload.items || [];
    const orderData = {
      customer: payload.customer || { name: 'Guest', phone: payload.customer?.phone || '' },
      items: items.map(i => ({ itemId: i.itemId || i.id || 'x', name: i.name, category: i.category || 'misc', price: i.price || 0, quantity: i.quantity || i.qty || 1, subtotal: i.subtotal || (i.price || 0) * (i.quantity || i.qty || 1) })),
      totalAmount: payload.totalAmount || payload.total || 0,
      payment: { method: payload.paymentMethod || payload.paymentMethod || 'phonepe', status: 'pending' },
    };

    const created = await Order.create(orderData);
    return res.json({ orderId: created.orderId, phonePeQrUrl: created.phonePeQrUrl || null });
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
  } catch {}
  res.json({ status: 'pending_payment' });
});

module.exports = router;
