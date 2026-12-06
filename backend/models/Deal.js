const mongoose = require("mongoose");

const dealHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: [
        "initiated",
        "documentation",
        "under_review",
        "awaiting_signature",
        "contract_signed",
        "completed",
        "cancelled",
        "disputed",
      ],
      required: true,
    },
    note: { type: String, trim: true, maxlength: 1500, default: "" },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const dealSchema = new mongoose.Schema(
  {
    dealNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    offerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Offer",
      required: true,
      unique: true,
      index: true,
    },
    listingId: { type: mongoose.Schema.Types.ObjectId, ref: "Listing", required: true, index: true },
    propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    agencyId: { type: mongoose.Schema.Types.ObjectId, ref: "Agency", default: null, index: true },
    buyerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    // The seller-side account/contact responsible for progressing this transaction.
    // For agency listings this may be the assigned agent or the staff member who registered the property.
    sellerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    assignedAgentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    listingType: { type: String, enum: ["sale", "rent"], required: true, immutable: true },
    rentPeriod: { type: String, enum: ["month", "year"], default: null, immutable: true },
    agreedAmount: { type: Number, required: true, min: 0.01 },
    currency: { type: String, enum: ["ETB"], default: "ETB", immutable: true },
    proposedMoveInDate: { type: Date, default: null },
    leaseDurationMonths: { type: Number, min: 1, max: 600, default: null },
    status: {
      type: String,
      enum: [
        "initiated",
        "documentation",
        "under_review",
        "awaiting_signature",
        "contract_signed",
        "completed",
        "cancelled",
        "disputed",
      ],
      default: "initiated",
      index: true,
    },
    statusHistory: { type: [dealHistorySchema], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    completedAt: { type: Date, default: null },
    completionNote: { type: String, trim: true, maxlength: 1500, default: "" },
    cancelledAt: { type: Date, default: null },
    cancellationReason: { type: String, trim: true, maxlength: 1500, default: "" },
    disputedAt: { type: Date, default: null },
    disputeReason: { type: String, trim: true, maxlength: 1500, default: "" },
    resolutionNote: { type: String, trim: true, maxlength: 1500, default: "" },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true, versionKey: false }
);

dealSchema.index({ buyerId: 1, status: 1, createdAt: -1 });
dealSchema.index({ sellerUserId: 1, status: 1, createdAt: -1 });
dealSchema.index({ agencyId: 1, status: 1, createdAt: -1 });
dealSchema.index({ listingId: 1, status: 1 });

module.exports = mongoose.model("Deal", dealSchema);
