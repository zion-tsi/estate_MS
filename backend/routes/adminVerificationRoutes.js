const express = require("express");
const { protect, requirePlatformAdmin } = require("../middleware/authMiddleware");
const { getVerificationQueue, reviewVerificationRequest } = require("../controllers/adminVerificationController");

const router = express.Router();
router.use(protect, requirePlatformAdmin);
router.get("/", getVerificationQueue);
router.patch("/:verificationId/review", reviewVerificationRequest);
module.exports = router;
