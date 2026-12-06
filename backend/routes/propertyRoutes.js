const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
  createProperty,
  getMyProperties,
  getProperty,
  updateProperty,
  archiveProperty,
} = require("../controllers/propertyController");
const { createListingForProperty } = require("../controllers/listingController");

const router = express.Router();
router.use(protect);

router.post("/", createProperty);
router.get("/mine", getMyProperties);
router.post("/:propertyId/listings", createListingForProperty);
router.get("/:propertyId", getProperty);
router.patch("/:propertyId", updateProperty);
router.post("/:propertyId/archive", archiveProperty);

module.exports = router;
