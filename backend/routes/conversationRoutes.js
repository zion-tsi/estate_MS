const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
  createFromInquiry,
  createFromDeal,
  getMyConversations,
  getMessages,
  sendMessage,
  markConversationRead,
} = require("../controllers/conversationController");

const router = express.Router();
router.use(protect);

// Specific routes first.
router.post("/from-inquiry/:inquiryId", createFromInquiry);
router.post("/from-deal/:dealId", createFromDeal);
router.get("/mine", getMyConversations);
router.get("/:conversationId/messages", getMessages);
router.post("/:conversationId/messages", sendMessage);
router.patch("/:conversationId/read", markConversationRead);

module.exports = router;
