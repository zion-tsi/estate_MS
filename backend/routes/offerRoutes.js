const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
  createOffer,
  getMyOffers,
  getReceivedOffers,
  getAgencyOffers,
  getOffer,
  counterOffer,
  respondToOffer,
  withdrawOffer,
} = require("../controllers/offerController");

const router = express.Router();

router.post("/", protect, createOffer);
router.get("/mine", protect, getMyOffers);
router.get("/received", protect, getReceivedOffers);
router.get("/agency/:agencyId", protect, getAgencyOffers);
router.get("/:offerId", protect, getOffer);
router.post("/:offerId/counter", protect, counterOffer);
router.patch("/:offerId/decision", protect, respondToOffer);
router.post("/:offerId/withdraw", protect, withdrawOffer);

module.exports = router;
