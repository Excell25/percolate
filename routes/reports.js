const express = require('express');
const router = express.Router();
const { Order, DailySummary, MenuItem } = require('../models');
const { authMiddleware } = require('./staff');

// GET /api/reports/daily?date=YYYY-MM-DD
router.get('/daily', authMiddleware, async (req, res) => {
  const date = req.query.date || new Date().toISOString().slice(0, 10);
  try {
    const summary = await DailySummary.findOne({ date }).lean().exec();
    const start = new Date(date);
    const end = new Date(date); end.setDate(end.getDate() + 1);
    const orders = await Order.find({ 'timeline.orderedAt': { $gte: start, $lt: end }, status: { $ne: 'pending_payment' } }).lean().exec();
    const completed = orders.filter(o => o.status === 'completed');
    const revenue = orders.filter(o => o.payment?.status === 'success').reduce((s,o) => s + (o.totalAmount||0), 0);
    // item breakdown
    const itemMap = {};
    orders.forEach(order => { (order.items||[]).forEach(item => { if (!itemMap[item.name]) itemMap[item.name] = { name: item.name, qty: 0, revenue: 0 }; itemMap[item.name].qty += item.quantity; itemMap[item.name].revenue += item.subtotal; }); });
    const itemSales = Object.values(itemMap).sort((a,b) => b.revenue - a.revenue);
    const prepTimes = completed.filter(o => o.durations?.prepTime).map(o => o.durations.prepTime);
    const avgPrep = prepTimes.length ? Math.round(prepTimes.reduce((s,t)=>s+t,0)/prepTimes.length) : 0;
    const hourlySales = new Array(24).fill(0);
    const hourlyOrders = new Array(24).fill(0);
    orders.filter(o => o.payment?.status === 'success').forEach(o => { const h = new Date(o.timeline.orderedAt).getHours(); hourlySales[h] += o.totalAmount; hourlyOrders[h] += 1; });
    return res.json({ date, summary: { totalOrders: orders.length, completedOrders: completed.length, cancelledOrders: orders.filter(o => o.status === 'cancelled').length, totalRevenue: revenue, avgPrepTimeSec: avgPrep }, itemSales, hourlySales, hourlyOrders });
  } catch (e) {
    console.error('reports:daily', e.message || e);
    return res.json({ date, summary: { totalOrders: 0, completedOrders: 0, cancelledOrders: 0, totalRevenue: 0, avgPrepTimeSec: 0 }, itemSales: [], hourlySales: new Array(24).fill(0), hourlyOrders: new Array(24).fill(0) });
  }
});

// Simple range and other routes can be added as needed; keep minimal for server startup
module.exports = router;
