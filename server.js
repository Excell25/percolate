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
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '').split(',').map(o => o.trim()).filter(Boolean);

const wss = new WebSocketServer({
  server,
  verifyClient: (info, done) => {
    const origin = info.origin;
    // Allow cross-origin WebSocket connections from both apps
    if (!origin || allowedOrigins.includes(origin) || process.env.NODE_ENV === 'development') {
      done(true);
    } else {
      console.warn(`⚠️ WebSocket connection rejected from unauthorized origin: ${origin}`);
      done(false, 401, 'Unauthorized origin');
    }
  }
});

const staffClients = new Set();

wss.on('connection', (ws, req) => {
  const token = new URL(req.url, 'http://localhost').searchParams.get('token');
  try {
    jwt.verify(token, process.env.JWT_SECRET);
    staffClients.add(ws);
    ws.on('close', () => staffClients.delete(ws));
    ws.send(JSON.stringify({ type: 'connected', message: 'Staff dashboard connected' }));
  } catch (err) {
    console.error('WebSocket auth error:', err.message);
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
app.use(cors({ origin: process.env.ALLOWED_ORIGINS?.split(',') || '*' }));
app.use(express.json());
app.use('/webhooks', express.raw({ type: 'application/json' })); // raw for webhook verification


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
