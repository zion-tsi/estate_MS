const express = require("express");
const { protect, requirePlatformAdmin } = require("../middleware/authMiddleware");
const { getAllDeals, resolveDisputedDeal } = require("../controllers/adminDealController");

const router = express.Router();
router.use(protect, requirePlatformAdmin);
router.get("/", getAllDeals);
router.patch("/:dealId/resolve", resolveDisputedDeal);

module.exports = router;
