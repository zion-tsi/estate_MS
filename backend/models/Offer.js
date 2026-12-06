const mongoose = require("mongoose");

const negotiationEntrySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ["submitted", "countered", "accepted", "rejected", "withdrawn", "expired"],
      required: true,
    },
    amount: { type: Number, min: 0, default: null },
    message: { type: String, trim: true, maxlength: 1500, default: "" },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    actorSide: { type: String, enum: ["buyer", "seller", "system"], default: "system" },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const offerSchema = new mongoose.Schema(
  {
    offerNumber: { type: String, required: true, unique: true, trim: true, uppercase: true, index: true },
    listingId: { type: mongoose.Schema.Types.ObjectId, ref: "Listing", required: true, index: true },
    propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    inquiryId: { type: mongoose.Schema.Types.ObjectId, ref: "Inquiry", default: null, index: true },
    agencyId: { type: mongoose.Schema.Types.ObjectId, ref: "Agency", default: null, index: true },
    buyerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    // Direct listings have a specific recipient; unassigned agency listings are handled by agency endpoints.
    recipientUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    listingType: { type: String, enum: ["sale", "rent"], required: true },
    rentPeriod: { type: String, enum: ["month", "year"], default: null },
    amount: { type: Number, required: true, min: [0.01, "Offer amount must be greater than zero"] },
    currency: { type: String, enum: ["ETB"], default: "ETB", immutable: true },
    proposedMoveInDate: { type: Date, default: null },
    leaseDurationMonths: { type: Number, min: 1, max: 600, default: null },
    message: { type: String, trim: true, maxlength: 1500, default: "" },
    status: {
      type: String,
      enum: ["submitted", "countered", "accepted", "rejected", "withdrawn", "expired"],
      default: "submitted",
      index: true,
    },
    expiresAt: { type: Date, required: true, index: true },
    lastActionBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    lastActionSide: { type: String, enum: ["buyer", "seller"], required: true },
    respondedAt: { type: Date, default: null },
    negotiationHistory: { type: [negotiationEntrySchema], default: [] },
  },
  { timestamps: true, versionKey: false }
);

offerSchema.index({ listingId: 1, status: 1, createdAt: -1 });
offerSchema.index({ buyerId: 1, status: 1, createdAt: -1 });
offerSchema.index({ recipientUserId: 1, status: 1, createdAt: -1 });
offerSchema.index({ agencyId: 1, status: 1, createdAt: -1 });

offerSchema.pre("validate", function () {
  if (this.listingType === "sale") this.rentPeriod = null;
  if (this.listingType === "rent" && !this.rentPeriod) this.rentPeriod = "month";
});

module.exports = mongoose.model("Offer", offerSchema);
