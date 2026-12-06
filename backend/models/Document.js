const mongoose = require("mongoose");

const documentSchema = new mongoose.Schema(
  {
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    agencyId: { type: mongoose.Schema.Types.ObjectId, ref: "Agency", default: null, index: true },
    entityType: {
      type: String,
      enum: ["user", "agency", "property", "listing", "inquiry", "deal", "contract"],
      required: true,
      index: true,
    },
    entityId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    category: {
      type: String,
      enum: ["property_photo", "floor_plan", "ownership_proof", "agency_license", "identity_document", "contract", "payment_receipt", "other"],
      required: true,
      index: true,
    },
    originalName: { type: String, required: true, trim: true, maxlength: 255 },
    storedFilename: { type: String, required: true, select: false },
    storagePath: { type: String, required: true, select: false },
    mimeType: { type: String, required: true, enum: ["image/jpeg", "image/png", "image/webp", "application/pdf"] },
    sizeBytes: { type: Number, required: true, min: 1 },
    caption: { type: String, trim: true, maxlength: 250, default: "" },
    isPublic: { type: Boolean, default: false, index: true },
    checksum: { type: String, trim: true, default: "" },
  },
  { timestamps: true, versionKey: false }
);

documentSchema.index({ entityType: 1, entityId: 1, category: 1, createdAt: -1 });
documentSchema.index({ uploadedBy: 1, createdAt: -1 });

documentSchema.set("toJSON", {
  transform(_doc, ret) {
    delete ret.storagePath;
    delete ret.storedFilename;
    return ret;
  },
});

documentSchema.set("toObject", {
  transform(_doc, ret) {
    delete ret.storagePath;
    delete ret.storedFilename;
    return ret;
  },
});

module.exports = mongoose.model("Document", documentSchema);
