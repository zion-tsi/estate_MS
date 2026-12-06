const mongoose = require("mongoose");
const SavedSearch = require("../models/SavedSearch");
const Property = require("../models/Property");
const Listing = require("../models/Listing");

const ALLOWED_FILTERS = new Set([
  "listingType", "propertyType", "country", "region", "city", "subCity",
  "minPrice", "maxPrice", "minBedrooms", "maxBedrooms", "minBathrooms", "amenities", "keyword",
]);

function sanitizeFilters(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const clean = {};
  for (const [key, value] of Object.entries(input)) {
    if (!ALLOWED_FILTERS.has(key) || value === undefined || value === null || value === "") continue;
    if (["minPrice", "maxPrice", "minBedrooms", "maxBedrooms", "minBathrooms"].includes(key)) {
      const numeric = Number(value);
      if (!Number.isFinite(numeric) || numeric < 0) throw new Error(`${key} must be a non-negative number`);
      clean[key] = numeric;
    } else if (key === "amenities") {
      const list = Array.isArray(value) ? value : String(value).split(",");
      clean.amenities = [...new Set(list.map((v) => String(v).trim()).filter(Boolean))].slice(0, 30);
    } else {
      clean[key] = String(value).trim();
    }
  }
  if (clean.minPrice != null && clean.maxPrice != null && clean.minPrice > clean.maxPrice) throw new Error("minPrice cannot exceed maxPrice");
  if (clean.minBedrooms != null && clean.maxBedrooms != null && clean.minBedrooms > clean.maxBedrooms) throw new Error("minBedrooms cannot exceed maxBedrooms");
  return clean;
}

exports.createSavedSearch = async (req, res, next) => {
  try {
    const { name, alertFrequency = "off" } = req.body || {};
    if (!name || String(name).trim().length < 2) return res.status(400).json({ success: false, message: "A search name of at least 2 characters is required" });
    if (!["off", "immediate", "daily", "weekly"].includes(alertFrequency)) return res.status(400).json({ success: false, message: "Invalid alertFrequency" });
    let filters;
    try { filters = sanitizeFilters(req.body.filters); } catch (error) { return res.status(400).json({ success: false, message: error.message }); }

    const savedSearch = await SavedSearch.create({ userId: req.user._id, name: String(name).trim(), filters, alertFrequency });
    return res.status(201).json({ success: true, message: "Search saved successfully", savedSearch });
  } catch (error) {
    return next(error);
  }
};

exports.getMySavedSearches = async (req, res, next) => {
  try {
    const savedSearches = await SavedSearch.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
    return res.json({ success: true, savedSearches });
  } catch (error) { return next(error); }
};

exports.getSavedSearch = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.searchId)) return res.status(400).json({ success: false, message: "Invalid saved search ID" });
    const savedSearch = await SavedSearch.findOne({ _id: req.params.searchId, userId: req.user._id });
    if (!savedSearch) return res.status(404).json({ success: false, message: "Saved search not found" });
    return res.json({ success: true, savedSearch });
  } catch (error) { return next(error); }
};

exports.updateSavedSearch = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.searchId)) return res.status(400).json({ success: false, message: "Invalid saved search ID" });
    const savedSearch = await SavedSearch.findOne({ _id: req.params.searchId, userId: req.user._id });
    if (!savedSearch) return res.status(404).json({ success: false, message: "Saved search not found" });

    if (req.body.name !== undefined) {
      if (String(req.body.name).trim().length < 2) return res.status(400).json({ success: false, message: "Search name must contain at least 2 characters" });
      savedSearch.name = String(req.body.name).trim();
    }
    if (req.body.filters !== undefined) {
      try { savedSearch.filters = sanitizeFilters(req.body.filters); } catch (error) { return res.status(400).json({ success: false, message: error.message }); }
    }
    if (req.body.alertFrequency !== undefined) {
      if (!["off", "immediate", "daily", "weekly"].includes(req.body.alertFrequency)) return res.status(400).json({ success: false, message: "Invalid alertFrequency" });
      savedSearch.alertFrequency = req.body.alertFrequency;
    }
    if (req.body.isActive !== undefined) savedSearch.isActive = Boolean(req.body.isActive);
    await savedSearch.save();
    return res.json({ success: true, message: "Saved search updated", savedSearch });
  } catch (error) { return next(error); }
};

exports.deleteSavedSearch = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.searchId)) return res.status(400).json({ success: false, message: "Invalid saved search ID" });
    const deleted = await SavedSearch.findOneAndDelete({ _id: req.params.searchId, userId: req.user._id });
    if (!deleted) return res.status(404).json({ success: false, message: "Saved search not found" });
    return res.json({ success: true, message: "Saved search deleted" });
  } catch (error) { return next(error); }
};

exports.getSavedSearchMatches = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.searchId)) return res.status(400).json({ success: false, message: "Invalid saved search ID" });
    const savedSearch = await SavedSearch.findOne({ _id: req.params.searchId, userId: req.user._id, isActive: true });
    if (!savedSearch) return res.status(404).json({ success: false, message: "Active saved search not found" });

    const f = savedSearch.filters || {};
    const propertyQuery = { status: "active" };
    if (f.propertyType) propertyQuery.propertyType = f.propertyType;
    for (const key of ["country", "region", "city", "subCity"]) {
      if (f[key]) propertyQuery[`address.${key}`] = new RegExp(`^${String(f[key]).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    }
    if (f.minBedrooms != null || f.maxBedrooms != null) {
      propertyQuery["details.bedrooms"] = {};
      if (f.minBedrooms != null) propertyQuery["details.bedrooms"].$gte = f.minBedrooms;
      if (f.maxBedrooms != null) propertyQuery["details.bedrooms"].$lte = f.maxBedrooms;
    }
    if (f.minBathrooms != null) propertyQuery["details.bathrooms"] = { $gte: f.minBathrooms };
    if (f.amenities && f.amenities.length) propertyQuery["details.amenities"] = { $all: f.amenities };

    const properties = await Property.find(propertyQuery).select("_id").lean();
    const propertyIds = properties.map((p) => p._id);
    const listingQuery = { status: "published", propertyId: { $in: propertyIds } };
    if (f.listingType) listingQuery.listingType = f.listingType;
    if (f.minPrice != null || f.maxPrice != null) {
      listingQuery.price = {};
      if (f.minPrice != null) listingQuery.price.$gte = f.minPrice;
      if (f.maxPrice != null) listingQuery.price.$lte = f.maxPrice;
    }
    if (f.keyword) {
      const escaped = String(f.keyword).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      listingQuery.$or = [{ title: new RegExp(escaped, "i") }, { description: new RegExp(escaped, "i") }];
    }

    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
    const [listings, total] = await Promise.all([
      Listing.find(listingQuery).sort({ publishedAt: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit)
        .populate({ path: "propertyId", select: "propertyCode propertyName propertyType address details media" }).lean(),
      Listing.countDocuments(listingQuery),
    ]);

    savedSearch.lastMatchedAt = new Date();
    await savedSearch.save();
    return res.json({ success: true, savedSearchId: savedSearch._id, listings, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { return next(error); }
};
