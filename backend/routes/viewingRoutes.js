const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
  createViewing,
  getMyViewings,
  getAssignedViewings,
  getAgencyViewings,
  updateViewingStatus,
} = require("../controllers/viewingController");

const router = express.Router();

router.post("/", protect, createViewing);
router.get("/mine", protect, getMyViewings);
router.get("/assigned", protect, getAssignedViewings);
router.get("/agency/:agencyId", protect, getAgencyViewings);
router.patch("/:viewingId/status", protect, updateViewingStatus);

module.exports = router;
