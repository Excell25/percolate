// ============================================================
// REPORTING & ANALYTICS – routes/reports.js
// ============================================================
const express = require('express');
const router  = express.Router();
const { Order, DailySummary, MenuItem } = require('../models');
const { authMiddleware } = require('./staff');

// GET /api/reports/daily?date=YYYY-MM-DD
router.get('/daily', authMiddleware, async (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  const summary = await DailySummary.findOne({ date });

  const start = new Date(date);
  const end   = new Date(date); end.setDate(end.getDate() + 1);

  // Live calculation if no summary (same-day or on-demand)
  const orders = await Order.find({
    'timeline.orderedAt': { $gte: start, $lt: end },
    status: { $ne: 'pending_payment' },
  });

  const completed = orders.filter(o => o.status === 'completed');
  const revenue   = orders
    .filter(o => o.payment.status === 'success')
    .reduce((sum, o) => sum + o.totalAmount, 0);

  // Item breakdown
  const itemMap = {};
  orders.forEach(order => {
    order.items.forEach(item => {
      if (!itemMap[item.name]) itemMap[item.name] = { name: item.name, qty: 0, revenue: 0 };
      itemMap[item.name].qty     += item.quantity;
      itemMap[item.name].revenue += item.subtotal;
    });
  });
  const itemSales = Object.values(itemMap).sort((a, b) => b.revenue - a.revenue);

  // Prep time stats
  const prepTimes = completed
    .filter(o => o.durations?.prepTime)
    .map(o => o.durations.prepTime);
  const avgPrep = prepTimes.length
    ? Math.round(prepTimes.reduce((s, t) => s + t, 0) / prepTimes.length)
    : 0;

  // Hourly breakdown
  const hourlySales = new Array(24).fill(0);
  const hourlyOrders = new Array(24).fill(0);
  orders.filter(o => o.payment.status === 'success').forEach(o => {
    const h = new Date(o.timeline.orderedAt).getHours();
    hourlySales[h]  += o.totalAmount;
    hourlyOrders[h] += 1;
  });

  res.json({
    date,
    summary: {
      totalOrders:      orders.length,
      completedOrders:  completed.length,
      cancelledOrders:  orders.filter(o => o.status === 'cancelled').length,
      totalRevenue:     revenue,
      avgPrepTimeSec:   avgPrep,
      fastestOrderSec:  prepTimes.length ? Math.min(...prepTimes) : 0,
      slowestOrderSec:  prepTimes.length ? Math.max(...prepTimes) : 0,
    },
    itemSales,
    hourlySales,
    hourlyOrders,
  });
});

// GET /api/reports/range?from=YYYY-MM-DD&to=YYYY-MM-DD
router.get('/range', authMiddleware, async (req, res) => {
  const from = new Date(req.query.from || new Date());
  const to   = new Date(req.query.to   || new Date()); to.setDate(to.getDate() + 1);

  const summaries = await DailySummary.find({
    date: { $gte: from.toISOString().slice(0, 10), $lte: to.toISOString().slice(0, 10) }
  }).sort({ date: 1 });

  const totalRevenue = summaries.reduce((s, d) => s + d.totalRevenue, 0);
  const totalOrders  = summaries.reduce((s, d) => s + d.totalOrders, 0);

  res.json({ from: req.query.from, to: req.query.to, totalRevenue, totalOrders, dailyBreakdown: summaries });
});

// GET /api/reports/peak-hours
router.get('/peak-hours', authMiddleware, async (req, res) => {
  const result = await Order.aggregate([
    { $match: { 'payment.status': 'success' } },
    { $group: {
        _id:      { $hour: '$timeline.orderedAt' },
        orders:   { $sum: 1 },
        revenue:  { $sum: '$totalAmount' },
    }},
    { $sort: { orders: -1 } },
  ]);
  res.json(result);
});

// GET /api/reports/staff-performance
router.get('/staff-performance', authMiddleware, async (req, res) => {
  if (req.staff.role !== 'admin') return res.status(403).json({ error: 'Admin only' });

  const result = await Order.aggregate([
    { $match: { status: 'completed', handledBy: { $exists: true } } },
    { $group: {
        _id:          '$handledBy',
        ordersHandled:{ $sum: 1 },
        avgPrepTime:  { $avg: '$durations.prepTime' },
        totalRevenue: { $sum: '$totalAmount' },
    }},
    { $lookup: { from: 'staffs', localField: '_id', foreignField: '_id', as: 'staff' } },
    { $unwind: '$staff' },
    { $project: { name: '$staff.name', ordersHandled: 1, avgPrepTime: 1, totalRevenue: 1 } },
    { $sort: { ordersHandled: -1 } },
  ]);
  res.json(result);
});

// GET /api/reports/category-sales
router.get('/category-sales', authMiddleware, async (req, res) => {
  const result = await Order.aggregate([
    { $match: { 'payment.status': 'success' } },
    { $unwind: '$items' },
    { $group: {
        _id:      '$items.category',
        qty:      { $sum: '$items.quantity' },
        revenue:  { $sum: '$items.subtotal' },
    }},
    { $sort: { revenue: -1 } },
  ]);
  res.json(result);
});

module.exports = router;
