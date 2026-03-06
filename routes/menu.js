const express = require('express');
const router = express.Router();
const { MenuItem } = require('../models');

// GET /api/menu - return menu items (from DB if available, otherwise empty array)
router.get('/', async (req, res) => {
  try {
    if (MenuItem && MenuItem.find) {
      const items = await MenuItem.find().sort({ sortOrder: 1 }).lean().exec();
      return res.json(items);
    }
  } catch (e) {
    // fallthrough to demo
  }
  // Demo fallback
  res.json([
    { itemId: 'demo-1', name: 'Demo Coffee', category: 'hot_coffee', price: 60, isAvailable: true }
  ]);
});

module.exports = router;
