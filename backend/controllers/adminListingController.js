const mongoose = require("mongoose");
const Listing = require("../models/Listing");
const Property = require("../models/Property");
const Agency = require("../models/Agency");
const User = require("../models/User");
const httpError = require("../utils/httpError");

const VALID_STATUSES = ["draft", "pending_review", "published", "rejected", "paused", "withdrawn", "sold", "rented", "expired"];

exports.getListingsForReview = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const filter = {};
    const status = req.query.status || "pending_review";
    if (!VALID_STATUSES.includes(status)) throw httpError(400, "Invalid listing status filter");
    filter.status = status;

    const [listings, total] = await Promise.all([
      Listing.find(filter)
        .populate("propertyId", "propertyCode propertyName propertyType address details media")
        .populate("agencyId", "name email phone verificationStatus status")
        .populate("createdBy", "fullName email phone")
        .sort({ submittedAt: 1, createdAt: 1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Listing.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      listings,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

exports.reviewListing = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.listingId)) throw httpError(400, "Invalid listing ID");
    const listing = await Listing.findById(req.params.listingId);
    if (!listing) throw httpError(404, "Listing not found");
    if (listing.status !== "pending_review") throw httpError(409, "Only listings pending review can be approved or rejected");

    const body = req.body || {};
    const decision = body.decision;
    const note = typeof body.note === "string" ? body.note.trim() : "";
    if (!["approve", "reject"].includes(decision)) throw httpError(400, "decision must be approve or reject");
    if (decision === "reject" && note.length < 5) throw httpError(400, "Provide a rejection note of at least 5 characters");

    const property = await Property.findById(listing.propertyId);
    if (!property || property.status !== "active") throw httpError(409, "The listing's property is missing or archived");

    const creator = await User.findById(listing.createdBy).select("accountStatus");
    if (!creator || creator.accountStatus !== "active") throw httpError(409, "The listing creator's account is not active");

    if (decision === "approve" && listing.agencyId) {
      const agency = await Agency.findById(listing.agencyId).select("status verificationStatus");
      if (!agency || agency.status !== "active" || agency.verificationStatus !== "verified") {
        throw httpError(409, "Verify and activate the agency before approving its listing");
      }
    }

    listing.reviewedAt = new Date();
    listing.reviewedBy = req.user._id;
    listing.reviewNote = note;

    if (decision === "approve") {
      listing.status = "published";
      listing.publishedAt = new Date();
      if (!listing.expiresAt || listing.expiresAt <= new Date()) {
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 30);
        listing.expiresAt = expiresAt;
      }
    } else {
      listing.status = "rejected";
      listing.publishedAt = null;
    }

    await listing.save();
    return res.status(200).json({
      success: true,
      message: decision === "approve" ? "Listing approved and published" : "Listing rejected",
      listing,
    });
  } catch (error) {
    return next(error);
  }
};
