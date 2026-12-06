const mongoose = require("mongoose");

const listingSchema = new mongoose.Schema(
  {
    listingNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    propertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Property",
      required: true,
      index: true,
    },
    listingType: { type: String, enum: ["sale", "rent"], required: true, index: true },
    title: {
      type: String,
      required: [true, "Listing title is required"],
      trim: true,
      minlength: [8, "Listing title must contain at least 8 characters"],
      maxlength: [160, "Listing title cannot exceed 160 characters"],
    },
    description: {
      type: String,
      required: [true, "Listing description is required"],
      trim: true,
      minlength: [30, "Listing description must contain at least 30 characters"],
      maxlength: [6000, "Listing description cannot exceed 6000 characters"],
    },
    price: { type: Number, required: true, min: [0.01, "Price must be greater than zero"] },
    currency: { type: String, enum: ["ETB"], default: "ETB", immutable: true },
    rentPeriod: { type: String, enum: ["month", "year"], default: undefined },
    negotiable: { type: Boolean, default: false },
    availableFrom: { type: Date, default: null },
    expiresAt: { type: Date, default: null, index: true },
    agencyId: { type: mongoose.Schema.Types.ObjectId, ref: "Agency", default: null, index: true },
    assignedAgentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    status: {
      type: String,
      enum: [
        "draft",
        "pending_review",
        "published",
        "rejected",
        "paused",
        "withdrawn",
        "sold",
        "rented",
        "expired",
      ],
      default: "draft",
      index: true,
    },
    submittedAt: { type: Date, default: null },
    publishedAt: { type: Date, default: null },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewNote: { type: String, trim: true, default: "", maxlength: 1500 },
    withdrawnAt: { type: Date, default: null },
    // Stage 4: atomically reserve a published listing when an offer is accepted.
    // Existing documents receive null by default; no data migration is required.
    acceptedOfferId: { type: mongoose.Schema.Types.ObjectId, ref: "Offer", default: null, index: true },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);

listingSchema.pre("validate", function () {
  if (this.listingType === "sale") this.rentPeriod = undefined;
  if (this.listingType === "rent" && !this.rentPeriod) this.rentPeriod = "month";
});

listingSchema.index({ status: 1, createdAt: -1 });
listingSchema.index({ listingType: 1, status: 1, price: 1 });
listingSchema.index({ agencyId: 1, status: 1, createdAt: -1 });
listingSchema.index({ title: "text", description: "text" });

module.exports = mongoose.model("Listing", listingSchema);
