const express = require("express");
const { protect, requirePlatformAdmin } = require("../middleware/authMiddleware");
const {
  getMyDashboard,
  getAgencyDashboard,
  getAdminOverview,
  getDealReport,
  exportDealReportCsv,
} = require("../controllers/dashboardController");

const router = express.Router();
router.use(protect);
router.get("/me", getMyDashboard);
router.get("/agency/:agencyId", getAgencyDashboard);
router.get("/admin/overview", requirePlatformAdmin, getAdminOverview);
router.get("/reports/deals", getDealReport);
router.get("/reports/deals.csv", exportDealReportCsv);
module.exports = router;
