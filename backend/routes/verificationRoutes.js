const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { submitVerificationRequest, getMyVerificationRequests } = require("../controllers/verificationController");

const router = express.Router();
router.use(protect);
router.post("/", submitVerificationRequest);
router.get("/mine", getMyVerificationRequests);
module.exports = router;
