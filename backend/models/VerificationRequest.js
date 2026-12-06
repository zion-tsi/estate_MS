const mongoose = require("mongoose");

const verificationRequestSchema = new mongoose.Schema(
  {
    targetType: { type: String, enum: ["user", "agency"], required: true, index: true },
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    note: { type: String, trim: true, maxlength: 2000, default: "" },
    documentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Document" }],
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, trim: true, maxlength: 2000, default: "" },
  },
  { timestamps: true, versionKey: false }
);

verificationRequestSchema.index(
  { targetType: 1, targetId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: "pending" }, name: "uniq_pending_verification_target" }
);
verificationRequestSchema.index({ status: 1, createdAt: 1 });
verificationRequestSchema.index({ submittedBy: 1, createdAt: -1 });

module.exports = mongoose.model("VerificationRequest", verificationRequestSchema);
