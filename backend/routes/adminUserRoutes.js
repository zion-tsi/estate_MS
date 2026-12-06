const express = require("express");
const { protect, requirePlatformAdmin } = require("../middleware/authMiddleware");
const { listUsers, getUserDetails, updateUserStatus } = require("../controllers/adminUserController");

const router = express.Router();
router.use(protect, requirePlatformAdmin);
router.get("/", listUsers);
router.get("/:userId", getUserDetails);
router.patch("/:userId/status", updateUserStatus);
module.exports = router;
