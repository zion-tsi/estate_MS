const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { optionalAuth } = require("../middleware/optionalAuthMiddleware");
const {
  createInquiry,
  getMyInquiries,
  getAssignedInquiries,
  getAgencyInquiries,
  getInquiry,
  assignInquiry,
  updateInquiryStatus,
  addInquiryNote,
} = require("../controllers/inquiryController");

const router = express.Router();

// Public listing inquiries may be submitted by guests. A supplied Bearer token
// is validated and associated with the requester's account.
router.post("/", optionalAuth, createInquiry);

router.get("/mine", protect, getMyInquiries);
router.get("/assigned", protect, getAssignedInquiries);
router.get("/agency/:agencyId", protect, getAgencyInquiries);
router.get("/:inquiryId", protect, getInquiry);
router.patch("/:inquiryId/assign", protect, assignInquiry);
router.patch("/:inquiryId/status", protect, updateInquiryStatus);
router.post("/:inquiryId/notes", protect, addInquiryNote);

module.exports = router;
