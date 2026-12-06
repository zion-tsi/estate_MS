const mongoose = require("mongoose");

const savedSearchFiltersSchema = new mongoose.Schema(
  {
    listingType: { type: String, enum: ["sale", "rent"], default: undefined },
    propertyType: {
      type: String,
      enum: ["apartment", "house", "villa", "townhouse", "condominium", "office", "retail", "warehouse", "industrial", "land", "building", "other"],
      default: undefined,
    },
    country: { type: String, trim: true, maxlength: 100, default: "Ethiopia" },
    region: { type: String, trim: true, maxlength: 100, default: "" },
    city: { type: String, trim: true, maxlength: 100, default: "" },
    subCity: { type: String, trim: true, maxlength: 100, default: "" },
    minPrice: { type: Number, min: 0, default: null },
    maxPrice: { type: Number, min: 0, default: null },
    minBedrooms: { type: Number, min: 0, default: null },
    maxBedrooms: { type: Number, min: 0, default: null },
    minBathrooms: { type: Number, min: 0, default: null },
    amenities: { type: [String], default: [] },
    keyword: { type: String, trim: true, maxlength: 100, default: "" },
  },
  { _id: false }
);

const savedSearchSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    filters: { type: savedSearchFiltersSchema, required: true, default: () => ({}) },
    alertFrequency: { type: String, enum: ["off", "immediate", "daily", "weekly"], default: "off" },
    isActive: { type: Boolean, default: true, index: true },
    lastMatchedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);

savedSearchSchema.index({ userId:  1, createdAt: -1 });

module.exports = mongoose.model("SavedSearch", savedSearchSchema);
