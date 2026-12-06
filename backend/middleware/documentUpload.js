const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const uploadRoot = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads"));
fs.mkdirSync(uploadRoot, { recursive: true });

const allowed = new Map([
  ["image/jpeg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["application/pdf", ".pdf"],
]);

const storage = multer.diskStorage({
  destination(_req, _file, callback) {
    callback(null, uploadRoot);
  },
  filename(_req, file, callback) {
    const extension = allowed.get(file.mimetype);
    callback(null, `${crypto.randomUUID()}${extension || ".bin"}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter(_req, file, callback) {
    if (!allowed.has(file.mimetype)) return callback(new Error("Only JPEG, PNG, WEBP, and PDF files are accepted"));
    callback(null, true);
  },
});

module.exports = { upload, uploadRoot };

function singleDocumentUpload(req, res, next) {
  upload.single("file")(req, res, (error) => {
    if (!error) return next();
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    return res.status(status).json({ success: false, message: error.message || "File upload failed" });
  });
}

module.exports.singleDocumentUpload = singleDocumentUpload;
