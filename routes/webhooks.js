const express = require('express');
const router = express.Router();
const axios = require('axios');
const crypto = require('crypto');
const { Order } = require('../models');

// GET verification for WhatsApp webhook
router.get('/whatsapp', (req, res) => {
  const { 'hub.mode': mode, 'hub.verify_token': token, 'hub.challenge': challenge } = req.query;
  if (mode === 'subscribe' && token === process.env.WHATSAPP_VERIFY_TOKEN) return res.status(200).send(challenge);
  res.sendStatus(403);
});

// POST WhatsApp webhook - ack and ignore (demo)
router.post('/whatsapp', express.raw({ type: 'application/json' }), (req, res) => {
  res.sendStatus(200);
  // In production parse payload and respond via WhatsApp API
});

// POST PhonePe webhook - minimal ack
router.post('/phonepe', express.raw({ type: 'application/json' }), async (req, res) => {
  // For demo, simply ack. Proper verification requires PHONEPE_SALT_KEY and checksum logic.
  try { res.json({ success: true }); } catch (e) { res.status(500).json({ success: false }); }
});

module.exports = router;
