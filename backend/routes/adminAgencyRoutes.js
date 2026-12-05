const express = require("express");
const { protect, requirePlatformAdmin } = require("../middleware/authMiddleware");
const {
  listAgenciesForAdmin,
  reviewAgencyVerification,
  updateAgencyStatus,
} = require("../controllers/adminAgencyController");

const router = express.Router();

router.use(protect, requirePlatformAdmin);

router.get("/", listAgenciesForAdmin);
router.patch("/:agencyId/verification", reviewAgencyVerification);
router.patch("/:agencyId/status", updateAgencyStatus);

module.exports = router;
