const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { addFavorite, getMyFavorites, removeFavorite, checkFavorite } = require("../controllers/favoriteController");

const router = express.Router();
router.use(protect);
router.get("/mine", getMyFavorites);
router.get("/check/:listingId", checkFavorite);
router.post("/:listingId", addFavorite);
router.delete("/:listingId", removeFavorite);
module.exports = router;
