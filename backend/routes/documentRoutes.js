const express = require("express");
const { protect } = require("../middleware/authMiddleware");
const { optionalAuth } = require("../middleware/optionalAuthMiddleware");
const { singleDocumentUpload } = require("../middleware/documentUpload");
const {
  uploadDocument,
  getMyDocuments,
  getDocumentMetadata,
  getDocumentContent,
  deleteDocument,
} = require("../controllers/documentController");

const router = express.Router();
router.post("/upload", protect, singleDocumentUpload, (req, res, next) => {
        console.log("\n========== MULTER DEBUG ==========");

        console.log("BODY:", req.body);

        console.log("ENTITY TYPE:", req.body?.entityType);

        console.log("ENTITY ID:", req.body?.entityId);

        console.log("FILE:", req.file?.originalname);

        console.log("==================================\n");

        next();
    },
    uploadDocument
  );
router.get("/mine", protect, getMyDocuments);
router.get("/:documentId/content", optionalAuth, getDocumentContent);
router.get("/:documentId", protect, getDocumentMetadata);
router.delete("/:documentId", protect, deleteDocument);
module.exports = router;
