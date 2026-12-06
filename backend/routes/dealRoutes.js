const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
  createDealFromAcceptedOffer,
  getMyDeals,
  getAgencyDeals,
  getDeal,
  updateDealStatus,
} = require("../controllers/dealController");

const router = express.Router();

// Specific routes must appear before /:dealId.
router.post("/from-offer/:offerId", protect, createDealFromAcceptedOffer);
router.get("/mine", protect, getMyDeals);
router.get("/agency/:agencyId", protect, getAgencyDeals);
router.get("/:dealId", protect, getDeal);
router.patch("/:dealId/status", protect, updateDealStatus);

module.exports = router;
