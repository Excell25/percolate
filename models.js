// ============================================================
// DATABASE MODELS – MongoDB Schemas
// ============================================================
const mongoose = require('mongoose');

// ── Order Model ───────────────────────────────────────────────
const orderItemSchema = new mongoose.Schema({
  itemId:    { type: String, required: true },
  name:      { type: String, required: true },
  category:  { type: String, required: true },
  price:     { type: Number, required: true },
  quantity:  { type: Number, required: true, min: 1 },
  subtotal:  { type: Number, required: true },
});

const orderSchema = new mongoose.Schema({
  orderId:      { type: String, unique: true, required: true }, // e.g. PC-20240603-0042
  customer: {
    name:       { type: String, required: true },
    phone:      { type: String, required: true },  // WhatsApp number
  },
  items:        [orderItemSchema],
  totalAmount:  { type: Number, required: true },
  status: {
    type: String,
    enum: ['pending_payment', 'paid', 'under_preparation', 'ready', 'completed', 'cancelled'],
    default: 'pending_payment',
  },
  payment: {
    method:         { type: String, default: 'phonepe' },
    transactionId:  { type: String },
    paidAt:         { type: Date },
    status:         { type: String, enum: ['pending', 'success', 'failed'], default: 'pending' },
  },
  timeline: {
    orderedAt:    { type: Date, default: Date.now },
    prepStartAt:  { type: Date },
    readyAt:      { type: Date },
    completedAt:  { type: Date },
  },
  // Derived durations (in seconds) – filled on completion
  durations: {
    prepTime:     Number,  // prepStartAt → readyAt
    pickupTime:   Number,  // readyAt → completedAt
    totalTime:    Number,  // orderedAt → completedAt
  },
  handledBy:  { type: mongoose.Schema.Types.ObjectId, ref: 'Staff' },
}, { timestamps: true });

// Auto-generate orderId
orderSchema.pre('save', async function (next) {
  if (!this.orderId) {
    const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const count  = await mongoose.model('Order').countDocuments() + 1;
    this.orderId = `PC-${today}-${String(count).padStart(4, '0')}`;
  }
  next();
});

// Compute durations on completion
orderSchema.methods.computeDurations = function () {
  const t = this.timeline;
  if (t.prepStartAt && t.readyAt)
    this.durations.prepTime    = Math.round((t.readyAt - t.prepStartAt) / 1000);
  if (t.readyAt && t.completedAt)
    this.durations.pickupTime  = Math.round((t.completedAt - t.readyAt) / 1000);
  if (t.orderedAt && t.completedAt)
    this.durations.totalTime   = Math.round((t.completedAt - t.orderedAt) / 1000);
};

// ── Menu Item Model ───────────────────────────────────────────
const menuItemSchema = new mongoose.Schema({
  itemId:     { type: String, unique: true, required: true },
  name:       { type: String, required: true },
  category: {
    type: String,
    enum: ['hot_coffee', 'cold_coffee', 'tea', 'burger', 'wrap', 'sandwich'],
    required: true,
  },
  price:      { type: Number, required: true },
  description:{ type: String },
  image:      { type: String },   // URL
  isAvailable:{ type: Boolean, default: true },
  sortOrder:  { type: Number, default: 0 },
}, { timestamps: true });

// ── Staff Model ───────────────────────────────────────────────
const staffSchema = new mongoose.Schema({
  name:       { type: String, required: true },
  phone:      { type: String, required: true },
  email:      { type: String, required: true, unique: true },
  passwordHash:{ type: String, required: true },
  role:       { type: String, enum: ['admin', 'staff'], default: 'staff' },
  isActive:   { type: Boolean, default: true },
  lastLogin:  { type: Date },
}, { timestamps: true });

// ── Daily Summary Model (for fast reporting) ──────────────────
const dailySummarySchema = new mongoose.Schema({
  date:           { type: String, unique: true },  // YYYY-MM-DD
  totalOrders:    { type: Number, default: 0 },
  completedOrders:{ type: Number, default: 0 },
  cancelledOrders:{ type: Number, default: 0 },
  totalRevenue:   { type: Number, default: 0 },
  avgPrepTime:    { type: Number, default: 0 },    // seconds
  itemSales:      { type: Map, of: Number },        // itemId → qty sold
  hourlySales:    { type: [Number], default: () => new Array(24).fill(0) },
}, { timestamps: true });

module.exports = {
  Order:        mongoose.model('Order',        orderSchema),
  MenuItem:     mongoose.model('MenuItem',     menuItemSchema),
  Staff:        mongoose.model('Staff',        staffSchema),
  DailySummary: mongoose.model('DailySummary', dailySummarySchema),
};
