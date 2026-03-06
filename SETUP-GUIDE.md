# ============================================================
# THE PERCOLATE CAFE – Complete Setup & Deployment Guide
# ============================================================

## 1. PACKAGE.JSON
```json
{
  "name": "percolate-cafe-backend",
  "version": "1.0.0",
  "main": "server.js",
  "scripts": {
    "start": "node server.js",
    "dev": "nodemon server.js"
  },
  "dependencies": {
    "express": "^4.18.2",
    "mongoose": "^8.0.0",
    "ws": "^8.16.0",
    "jsonwebtoken": "^9.0.2",
    "bcrypt": "^5.1.1",
    "axios": "^1.6.0",
    "dotenv": "^16.3.1",
    "cors": "^2.8.5",
    "crypto": "^1.0.1"
  }
}
```

## 2. ENVIRONMENT VARIABLES (.env)
```env
# Server
PORT=4000
NODE_ENV=production
ALLOWED_ORIGINS=https://your-frontend.netlify.app,https://your-customer-app.netlify.app

# Database
MONGODB_URI=mongodb+srv://user:password@cluster.mongodb.net/

# JWT
JWT_SECRET=your_super_secret_jwt_key_minimum_32_chars_long

# WhatsApp Cloud API (Meta Business)
WHATSAPP_PHONE_ID=your_phone_number_id
WHATSAPP_TOKEN=EAAxxxxxxx...  (permanent system user token)
WHATSAPP_VERIFY_TOKEN=your_custom_verify_token_string

# PhonePe Payment
PHONEPE_MERCHANT_ID=MERCHANTUAT
PHONEPE_SALT_KEY=your_phonepe_salt_key
PHONEPE_SALT_INDEX=1
PHONEPE_BASE_URL=https://api.phonepe.com/apis/hermes  # or sandbox URL

# App URLs
CUSTOMER_APP_URL=https://your-customer-app.netlify.app
STAFF_DASHBOARD_URL=https://your-staff-dashboard.netlify.app
BACKEND_URL=https://your-backend.onrender.com
```

## 3. FOLDER STRUCTURE
```
percolate-cafe/
├── server.js              # Main entry point
├── models.js              # MongoDB schemas
├── routes/
│   ├── menu.js            # GET /api/menu
│   ├── orders.js          # POST /api/orders, GET /api/orders/:id/status
│   ├── staff.js           # Staff login, order management
│   ├── reports.js         # Analytics endpoints
│   └── webhooks.js        # WhatsApp + PhonePe webhooks
├── middleware/
│   └── auth.js            # JWT middleware
├── utils/
│   └── whatsapp.js        # Shared WhatsApp sender
├── customer-app.html      # Customer ordering PWA
├── staff-dashboard.html   # Staff dashboard SPA
├── .env
└── package.json
```

## 4. DATABASE INDEXES (Run once)
```javascript
// In MongoDB shell or setup script
db.orders.createIndex({ orderId: 1 }, { unique: true });
db.orders.createIndex({ "timeline.orderedAt": -1 });
db.orders.createIndex({ status: 1 });
db.orders.createIndex({ "customer.phone": 1 });
db.menuItems.createIndex({ category: 1, sortOrder: 1 });
db.dailySummaries.createIndex({ date: 1 }, { unique: true });
```

## 5. FIRST-TIME SETUP
```bash
# Install dependencies
npm install

# Create first admin user (run once)
node -e "
const bcrypt = require('bcrypt');
const mongoose = require('mongoose');
require('dotenv').config();
const { Staff } = require('./models');
mongoose.connect(process.env.MONGODB_URI).then(async () => {
  await Staff.create({
    name: 'Admin',
    phone: '8006006467',
    email: 'admin@percolate.cafe',
    passwordHash: await bcrypt.hash('Admin@123', 10),
    role: 'admin'
  });
  console.log('Admin created');
  process.exit(0);
});
"

# Seed menu items
node -e "
require('dotenv').config();
const mongoose = require('mongoose');
const { MenuItem } = require('./models');
mongoose.connect(process.env.MONGODB_URI).then(async () => {
  await MenuItem.insertMany([
    { itemId:'hc1', name:'Espresso',       category:'hot_coffee',  price:60 },
    { itemId:'hc2', name:'Cappuccino',     category:'hot_coffee',  price:80 },
    { itemId:'hc3', name:'Cafe Latte',     category:'hot_coffee',  price:90 },
    { itemId:'cc1', name:'Cold Brew',      category:'cold_coffee', price:120 },
    { itemId:'cc2', name:'Iced Latte',     category:'cold_coffee', price:110 },
    { itemId:'t1',  name:'Masala Chai',    category:'tea',         price:30 },
    { itemId:'b1',  name:'Veg Burger',     category:'burger',      price:90 },
    { itemId:'w1',  name:'Paneer Wrap',    category:'wrap',        price:100 },
    { itemId:'s1',  name:'Veg Sandwich',   category:'sandwich',    price:70 },
  ]);
  console.log('Menu seeded');
  process.exit(0);
});
"
```

## 6. DEPLOYMENT (Render.com – Free Tier)
```
1. Push code to GitHub repo
2. Go to render.com → New → Web Service
3. Connect GitHub repo
4. Build Command: npm install
5. Start Command: node server.js
6. Add all .env variables in Render dashboard
7. Enable "Auto Deploy" from main branch

For WebSocket support: Render free tier supports WebSockets ✅
```

## 7. WHATSAPP SETUP (Meta Business)
```
1. Go to developers.facebook.com
2. Create App → Business → Add WhatsApp product
3. Get Phone Number ID and Permanent Token
4. Set Webhook URL: https://your-backend.onrender.com/webhooks/whatsapp
5. Subscribe to: messages
6. Verify with your WHATSAPP_VERIFY_TOKEN
```

## 8. PHONEPE SETUP
```
1. Register at phonepe.com/business
2. Get Merchant ID, Salt Key, Salt Index
3. Set Webhook URL: https://your-backend.onrender.com/webhooks/phonepe
4. Use sandbox for testing: https://api-preprod.phonepe.com/apis/pg-sandbox
```

## 9. COST ESTIMATION (Monthly)
```
MongoDB Atlas (M0 Free):          ₹0
Render.com (Free):                 ₹0
WhatsApp Cloud API (1K msgs/mo):  ₹0 (free tier)
WhatsApp (>1K msgs):              ~₹0.70/conversation
PhonePe Payment Gateway:          1.99% per transaction
Netlify (frontend hosting):        ₹0

Total for 500 orders/month:       ~₹500-800 in gateway fees only
```

## 10. SCALING FOR METRO RUSH HOURS
```
Peak hours: 8-10 AM, 12-2 PM, 5-8 PM

Strategies:
- MongoDB Atlas M10+ cluster for production (₹6,000/mo)
- Render paid plan for zero cold starts
- Redis for order queue during peaks
- Pre-generate PhonePe QR codes in batches
- WhatsApp message queue with retry logic
- Daily summary pre-computation via cron job
```
