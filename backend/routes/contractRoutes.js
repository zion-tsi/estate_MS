const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const {
  createContract,
  getDealContracts,
  getContract,
  updateDraftContract,
  sendForSignature,
  signContract,
  voidContract,
} = require("../controllers/contractController");

const router = express.Router();

// Put /deal/:dealId before /:contractId so it is not captured as an ID.
router.post("/deal/:dealId", protect, createContract);
router.get("/deal/:dealId", protect, getDealContracts);
router.get("/:contractId", protect, getContract);
router.patch("/:contractId", protect, updateDraftContract);
router.post("/:contractId/send-for-signature", protect, sendForSignature);
router.post("/:contractId/sign", protect, signContract);
router.post("/:contractId/void", protect, voidContract);

module.exports = router;
