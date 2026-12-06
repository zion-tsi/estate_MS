const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
  getPublicListings,
  getPublicListingById,
  getMyListings,
  getManagedListingById,
  updateListing,
  submitListing,
  pauseListing,
  withdrawListing,
} = require("../controllers/listingController");

const router = express.Router();

// Public marketplace endpoints.
router.get("/", getPublicListings);
router.get("/mine", protect, getMyListings);
router.get("/manage/:listingId", protect, getManagedListingById);
router.get("/:listingId", getPublicListingById);

// Listing owner / agency member operations.
router.patch("/:listingId", protect, updateListing);
router.post("/:listingId/submit", protect, submitListing);
router.post("/:listingId/pause", protect, pauseListing);
router.post("/:listingId/withdraw", protect, withdrawListing);

module.exports = router;
