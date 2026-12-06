const mongoose = require("mongoose");

const contractPartySchema = new mongoose.Schema(
  {
    role: { type: String, enum: ["buyer", "seller"], required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254, default: "" },
    required: { type: Boolean, default: true },
    signedAt: { type: Date, default: null },
    signedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    signedByName: { type: String, trim: true, maxlength: 120, default: "" },
    signingNote: { type: String, trim: true, maxlength: 1000, default: "" },
  },
  { _id: false }
);

const contractHistorySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ["created", "updated", "sent_for_signature", "signed", "voided"],
      required: true,
    },
    note: { type: String, trim: true, maxlength: 1500, default: "" },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const contractSchema = new mongoose.Schema(
  {
    contractNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    dealId: { type: mongoose.Schema.Types.ObjectId, ref: "Deal", required: true, index: true },
    contractType: { type: String, enum: ["sale_agreement", "rental_agreement"], required: true },
    title: { type: String, required: true, trim: true, minlength: 5, maxlength: 180 },
    version: { type: Number, min: 1, default: 1 },
    termsSummary: { type: String, required: true, trim: true, minlength: 20, maxlength: 10000 },
    documentUrl: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
      validate: {
        validator(value) {
          if (!value) return true;
          try {
            const parsed = new URL(value);
            return ["http:", "https:"].includes(parsed.protocol);
          } catch (_error) {
            return false;
          }
        },
        message: "documentUrl must be a valid HTTP or HTTPS URL",
      },
    },
    effectiveDate: { type: Date, default: null },
    expiryDate: { type: Date, default: null },
    parties: {
      type: [contractPartySchema],
      validate: {
        validator(value) {
          return Array.isArray(value) && value.some((party) => party.role === "buyer") && value.some((party) => party.role === "seller");
        },
        message: "A contract must include buyer and seller parties",
      },
    },
    status: {
      type: String,
      enum: ["draft", "awaiting_signatures", "partially_signed", "signed", "voided"],
      default: "draft",
      index: true,
    },
    isActive: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    sentForSignatureAt: { type: Date, default: null },
    signedAt: { type: Date, default: null },
    voidedAt: { type: Date, default: null },
    voidReason: { type: String, trim: true, maxlength: 1500, default: "" },
    history: { type: [contractHistorySchema], default: [] },
  },
  { timestamps: true, versionKey: false }
);

// A deal may have only one active contract at a time. Voiding one allows a replacement.
contractSchema.index(
  { dealId: 1 },
  { unique: true, partialFilterExpression: { isActive: true }, name: "uniq_active_contract_per_deal" }
);
contractSchema.index({ dealId: 1, createdAt: -1 });

module.exports = mongoose.model("Contract", contractSchema);
