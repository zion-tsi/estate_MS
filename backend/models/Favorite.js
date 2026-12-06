const mongoose = require("mongoose");

const favoriteSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    listingId: { type: mongoose.Schema.Types.ObjectId, ref: "Listing", required: true, index: true },
    propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", required: true, index: true },
  },
  { timestamps: true, versionKey: false }
);

favoriteSchema.index({ userId: 1, listingId: 1 }, { unique: true, name: "uniq_favorite_user_listing" });
favoriteSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("Favorite", favoriteSchema);
