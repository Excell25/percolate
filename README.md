# ☕ The Percolate Cafe — Complete Ordering System v2.0

**Production-ready WhatsApp food ordering system for District Court Metro Station Concourse Kiosk**

---

## 📁 Files Included

| File | Description |
|------|-------------|
| `customer-app.html` | ✅ **Customer PWA** — Full ordering experience |
| `staff-dashboard.html` | ✅ **Staff Dashboard** — Complete operations panel |
| `server.js` | Node.js + Express + WebSocket backend |
| `models.js` | MongoDB schemas |
| `webhooks-and-staff.js` | WhatsApp + PhonePe webhooks + Staff API |
| `reports.js` | Analytics API endpoints |
| `package.json` | Backend dependencies |
| `.env.example` | Environment variable template |
| `SETUP-GUIDE.md` | Step-by-step deployment guide |

---

## 🛍️ Customer App Features

### Menu & Browsing
- Animated splash screen with brand reveal
- Sticky header with category tabs
- Toggle-able live search (name + description)
- Veg 🟢 / Non-veg 🔴 dot indicators
- "HOT" badge for popular items, "NEW" badge for new items
- Strike-through original prices for discounted items

### Cart & Ordering
- Item detail modal with size options & add-ons
- Cart drawer with quantity controls
- Coupon codes: `METRO10` | `FIRST20` | `COFFEE15` | `FLAT50`
- Automatic 5% GST calculation
- Order savings summary

### Checkout
- Full name, phone, optional email
- Scheduled pickup slots (ASAP / 10 min / 20 min / 30 min)
- Special instructions textarea
- Payment method: PhonePe/UPI or Pay at Counter

### Payment & Tracking
- Dynamic PhonePe QR code generation
- 10-minute countdown timer
- Live payment polling (every 5s)
- 5-step order tracker with ETA
- Cash confirmation screen

### My Orders
- LocalStorage order history (last 30 orders)
- Status badges (Confirmed / Preparing / Ready / Completed / Cancelled)
- One-tap reorder from any past order
- Tap any order to view live tracker

---

## 🖥️ Staff Dashboard Features

### Authentication
- Split-panel login (hero + form)
- Demo: any `@percolate.cafe` email
- JWT token with 12h expiry
- Role-based access (Admin / Staff)

### Live Orders (Kanban)
- 3-column board: New → In Preparation → Ready
- Real-time WebSocket updates
- Urgent order pulse animation (>25 min)
- Elapsed time badge with colour coding
- Special instruction notes on cards
- One-tap status progression
- Cancel with confirmation
- Print order slip button
- Live stat cards (New / Prep / Ready / Revenue)

### Kitchen Display
- Dedicated kitchen view for prep staff
- Per-item quantity breakdown
- Time-coded urgency colours
- One-tap start/ready actions
- "Kitchen clear" celebration state

### Reports (5 tabs)
1. **Daily Overview** — Orders by hour, prep distribution, payment methods, status breakdown
2. **Hourly Breakdown** — Revenue trend line, order volume bars
3. **Item Performance** — Ranked list with bar charts + revenue share donut
4. **Category Split** — Revenue + orders by category
5. **Staff Performance** — Team comparison bars + ranked list

### Sales
- Weekly & monthly revenue stats
- 7-day trend (this week vs last week)
- 30-day daily revenue bars
- Full transaction table with export
- CSV export for all data

### Menu Management
- Category filter tabs
- Toggle item availability with live switch
- Visual availability indicator per item
- Add new items modal (name, category, price, emoji, description)

### Staff Management
- Staff cards with order count & avg prep time
- Role badges (Admin / Staff)
- Add staff member modal
- Performance stats per member

### Notifications / Alerts
- Real-time alert feed
- Colour-coded by type (info / warning / error)
- Timestamps
- Clear all button

### Order History
- Full today's order log table
- Prep time column
- Payment method & status
- CSV export

---

## 🚀 Quick Setup

```bash
# 1. Install backend dependencies
npm install

# 2. Configure environment
cp .env.example .env
# → Edit .env with your credentials

# 3. Start the server
npm start

# 4. Deploy frontend
# → Upload customer-app.html and staff-dashboard.html to Netlify
# → Update API_BASE constant in each HTML file
```

### Demo (no backend needed)
- Open any HTML file directly in browser
- Staff login: `admin@percolate.cafe` + any password
- Customer app is fully functional with mock data

---

## 🔑 Demo Credentials
| Field | Value |
|-------|-------|
| URL   | Open `staff-dashboard.html` in browser |
| Email | `admin@percolate.cafe` |
| Password | *(any)* |

---

## 💰 Cost Estimate (500 orders/month)
| Service | Cost |
|---------|------|
| MongoDB Atlas M0 | ₹0 |
| Render.com (free) | ₹0 |
| WhatsApp Cloud API (≤1K msgs) | ₹0 |
| PhonePe gateway (1.99%) | ~₹500–800 |
| **Total** | **~₹500–800/month** |

---

*Percolate Cafe · District Court Metro Station · WhatsApp: 8006006467*
