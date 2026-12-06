const mongoose = require("mongoose");
const Favorite = require("../models/Favorite");
const Listing = require("../models/Listing");

const getPage = (value, fallback, max) => Math.min(Math.max(Number.parseInt(value, 10) || fallback, 1), max);

exports.addFavorite = async (req, res, next) => {
  try {
    const { listingId } = req.params;
    if (!mongoose.isValidObjectId(listingId)) {
      return res.status(400).json({ success: false, message: "Invalid listing ID" });
    }

    const listing = await Listing.findOne({ _id: listingId, status: "published" }).select("_id propertyId");
    if (!listing) return res.status(404).json({ success: false, message: "Published listing not found" });

    const existing = await Favorite.findOne({ userId: req.user._id, listingId: listing._id });
    if (existing) {
      return res.status(200).json({ success: true, message: "Listing is already in your favorites", alreadySaved: true, favorite: existing });
    }
    const favorite = await Favorite.create({ userId: req.user._id, listingId: listing._id, propertyId: listing.propertyId });
    return res.status(201).json({ success: true, message: "Listing saved to favorites", alreadySaved: false, favorite });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: "This listing is already in your favorites" });
    return next(error);
  }
};

exports.getMyFavorites = async (req, res, next) => {
  try {
    const page = getPage(req.query.page, 1, 100000);
    const limit = getPage(req.query.limit, 20, 100);
    const [items, total] = await Promise.all([
      Favorite.find({ userId: req.user._id })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate({ path: "listingId", select: "listingNumber listingType title description price currency rentPeriod status publishedAt" })
        .populate({ path: "propertyId", select: "propertyCode propertyName propertyType address details media" })
        .lean(),
      Favorite.countDocuments({ userId: req.user._id }),
    ]);

    return res.json({ success: true, favorites: items.filter((item) => item.listingId && item.listingId.status === "published"), pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

exports.removeFavorite = async (req, res, next) => {
  try {
    const { listingId } = req.params;
    if (!mongoose.isValidObjectId(listingId)) return res.status(400).json({ success: false, message: "Invalid listing ID" });
    const result = await Favorite.findOneAndDelete({ userId: req.user._id, listingId });
    if (!result) return res.status(404).json({ success: false, message: "Favorite not found" });
    return res.json({ success: true, message: "Listing removed from favorites" });
  } catch (error) {
    return next(error);
  }
};

exports.checkFavorite = async (req, res, next) => {
  try {
    const favorite = await Favorite.exists({ userId: req.user._id, listingId: req.params.listingId });
    return res.json({ success: true, isFavorite: Boolean(favorite) });
  } catch (error) {
    return next(error);
  }
};
