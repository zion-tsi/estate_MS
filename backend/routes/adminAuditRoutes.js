const express = require("express");
const { protect, requirePlatformAdmin } = require("../middleware/authMiddleware");
const { listAuditLogs } = require("../controllers/adminAuditController");

const router = express.Router();
router.use(protect, requirePlatformAdmin);
router.get("/", listAuditLogs);
module.exports = router;
