// ============================================================
// THE PERCOLATE CAFE – WhatsApp Ordering System
// Backend Server (Node.js + Express + MongoDB + WebSocket)
// ============================================================

require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const { WebSocketServer } = require('ws');
const jwt = require('jsonwebtoken');

const app = express();
const server = http.createServer(app);

// ── WebSocket Server (Real-time Staff Dashboard) ──────────────
const wss = new WebSocketServer({ server });
const staffClients = new Set();

wss.on('connection', (ws, req) => {
  const token = new URL(req.url, 'http://localhost').searchParams.get('token');
  try {
    jwt.verify(token, process.env.JWT_SECRET);
    staffClients.add(ws);
    ws.on('close', () => staffClients.delete(ws));
    ws.send(JSON.stringify({ type: 'connected', message: 'Staff dashboard connected' }));
  } catch {
    ws.close(1008, 'Unauthorized');
  }
});

// Broadcast new order/status updates to all staff dashboards
function broadcastToStaff(payload) {
  const msg = JSON.stringify(payload);
  staffClients.forEach(ws => {
    if (ws.readyState === 1) ws.send(msg);
  });
}

global.broadcastToStaff = broadcastToStaff;

// ── Middleware ────────────────────────────────────────────────
// app.use(cors({ origin: process.env.ALLOWED_ORIGINS?.split(',') || '*' }));
// app.use(express.json());
// app.use('/webhooks', express.raw({ type: 'application/json' })); // raw for webhook verification
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || [
  'https://serene-vacherin-9dd7cf.netlify.app'
];

// CORS middleware
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (allowedOrigins.includes(origin)) {
    res.header('Access-Control-Allow-Origin', origin);
  }
  res.header('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  res.header('Access-Control-Allow-Credentials', 'true');

  // preflight
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

// JSON middleware
app.use(express.json());

// Webhook raw parser
app.use('/webhooks', express.raw({ type: 'application/json' }));

// ── Database ─────────────────────────────────────────────────
mongoose.connect(process.env.MONGODB_URI, { dbName: 'percolate_cafe',
   })
  .then(() => console.log('✅ MongoDB connected'))
  .catch(err => { console.error('MongoDB error:', err); process.exit(1); });

// ── Routes ───────────────────────────────────────────────────
app.use('/api/menu',      require('./routes/menu'));
app.use('/api/orders',    require('./routes/orders'));
app.use('/api/staff',     require('./routes/staff'));
app.use('/api/reports',   require('./routes/reports'));
app.use('/webhooks',      require('./routes/webhooks'));

// Health check
app.get('/health', (_, res) => res.json({ status: 'ok', service: 'Percolate Cafe API' }));

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
