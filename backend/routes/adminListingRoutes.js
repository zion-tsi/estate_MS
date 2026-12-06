const express = require("express");
const { protect, requirePlatformAdmin } = require("../middleware/authMiddleware");
const {
  getListingsForReview,
  reviewListing,
} = require("../controllers/adminListingController");

const router = express.Router();
router.use(protect, requirePlatformAdmin);

router.get("/", getListingsForReview);
router.patch("/:listingId/review", reviewListing);

module.exports = router;
