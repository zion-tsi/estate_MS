const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
  createSavedSearch,
  getMySavedSearches,
  getSavedSearch,
  updateSavedSearch,
  deleteSavedSearch,
  getSavedSearchMatches,
} = require("../controllers/savedSearchController");

const router = express.Router();
router.use(protect);
router.post("/", createSavedSearch);
router.get("/mine", getMySavedSearches);
router.get("/:searchId/matches", getSavedSearchMatches);
router.get("/:searchId", getSavedSearch);
router.patch("/:searchId", updateSavedSearch);
router.delete("/:searchId", deleteSavedSearch);
module.exports = router;
