const crypto = require("crypto");
const mongoose = require("mongoose");
const Listing = require("../models/Listing");
const Property = require("../models/Property");
const Agency = require("../models/Agency");
const AgencyMembership = require("../models/AgencyMembership");
const httpError = require("../utils/httpError");
const { assertPropertyAccess } = require("../utils/propertyAccess");

const ACTIVE_LISTING_STATUSES = ["draft", "pending_review", "published", "paused"];
const PROPERTY_PUBLIC_FIELDS = "propertyCode propertyName propertyType address location details media";
const AGENCY_PUBLIC_FIELDS = "name description logoUrl website address verificationStatus status isPublicProfile";

function makeListingNumber() {
  return `LST-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function populateListing(query) {
  return query
    .populate("propertyId", PROPERTY_PUBLIC_FIELDS)
    .populate("agencyId", AGENCY_PUBLIC_FIELDS)
    .populate("assignedAgentId", "fullName profile.avatarUrl");
}

async function loadListingAndCheckAccess(user, listingId) {
  if (!mongoose.isValidObjectId(listingId)) throw httpError(400, "Invalid listing ID");
  const listing = await Listing.findById(listingId);
  if (!listing) throw httpError(404, "Listing not found");
  const property = await Property.findById(listing.propertyId);
  if (!property) throw httpError(404, "The property for this listing no longer exists");
  await assertPropertyAccess(user, property);
  return { listing, property };
}

async function validateAssignedAgent(agencyId, assignedAgentId) {
  if (!assignedAgentId) return null;
  if (!agencyId) throw httpError(400, "A direct seller listing cannot be assigned to an agency agent");
  if (!mongoose.isValidObjectId(assignedAgentId)) throw httpError(400, "Invalid assignedAgentId");

  const membership = await AgencyMembership.findOne({
    agencyId,
    userId: assignedAgentId,
    role: "agent",
    status: "active",
  });
  if (!membership) throw httpError(400, "The assigned user must be an active agent in this agency");
  return assignedAgentId;
}

exports.createListingForProperty = async (req, res, next) => {
  try {
    const { propertyId } = req.params;
    if (!mongoose.isValidObjectId(propertyId)) throw httpError(400, "Invalid property ID");
    const property = await Property.findById(propertyId);
    if (!property) throw httpError(404, "Property not found");
    if (property.status !== "active") throw httpError(409, "Archived properties cannot be listed");
    await assertPropertyAccess(req.user, property);

    const body = req.body || {};
    const listingType = typeof body.listingType === "string" ? body.listingType.trim().toLowerCase() : "";
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const price = Number(body.price);

    const errors = [];
    if (!["sale", "rent"].includes(listingType)) errors.push("listingType must be sale or rent");
    if (title.length < 8) errors.push("title must contain at least 8 characters");
    if (description.length < 30) errors.push("description must contain at least 30 characters");
    if (!Number.isFinite(price) || price <= 0) errors.push("price must be greater than zero");
    if (listingType === "rent" && body.rentPeriod !== undefined && !["month", "year"].includes(body.rentPeriod)) {
      errors.push("rentPeriod must be month or year");
    }
    if (body.negotiable !== undefined && typeof body.negotiable !== "boolean") errors.push("negotiable must be a boolean");
    if (errors.length) return res.status(400).json({ success: false, message: "Validation failed", errors });

    const existing = await Listing.findOne({
      propertyId: property._id,
      listingType,
      status: { $in: ACTIVE_LISTING_STATUSES },
    }).select("_id status");
    if (existing) {
      throw httpError(409, `This property already has a ${listingType} listing that is ${existing.status}. Update or withdraw it before creating another.`);
    }

    const assignedAgentId = await validateAssignedAgent(property.agencyId, body.assignedAgentId);
    let availableFrom = null;
    if (body.availableFrom) {
      availableFrom = new Date(body.availableFrom);
      if (Number.isNaN(availableFrom.getTime())) throw httpError(400, "availableFrom must be a valid date");
    }
    let expiresAt = null;
    if (body.expiresAt) {
      expiresAt = new Date(body.expiresAt);
      if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) throw httpError(400, "expiresAt must be a future date");
    }

    const listing = await Listing.create({
      listingNumber: makeListingNumber(),
      propertyId: property._id,
      listingType,
      title,
      description,
      price,
      currency: "ETB",
      rentPeriod: listingType === "rent" ? (body.rentPeriod || "month") : undefined,
      negotiable: body.negotiable === true,
      availableFrom,
      expiresAt,
      agencyId: property.agencyId,
      assignedAgentId,
      createdBy: req.user._id,
      status: "draft",
    });

    return res.status(201).json({
      success: true,
      message: "Listing draft created. Submit it for administrator review when it is ready.",
      listing,
    });
  } catch (error) {
    return next(error);
  }
};

exports.getMyListings = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const memberships = await AgencyMembership.find({ userId: req.user._id, status: "active" }).select("agencyId");
    const agencyIds = memberships.map((item) => item.agencyId);
    const filter = {
      $or: [
        { createdBy: req.user._id },
        { assignedAgentId: req.user._id },
        ...(agencyIds.length ? [{ agencyId: { $in: agencyIds } }] : []),
      ],
    };
    if (req.query.status && ["draft", "pending_review", "published", "rejected", "paused", "withdrawn", "sold", "rented", "expired"].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const [listings, total] = await Promise.all([
      populateListing(Listing.find(filter))
        .sort({ createdAt: -1 })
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

exports.getPublicListings = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 50);
    const filter = {
      status: "published",
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
    };

    if (req.query.listingType) {
      if (!["sale", "rent"].includes(req.query.listingType)) throw httpError(400, "listingType must be sale or rent");
      filter.listingType = req.query.listingType;
    }
    if (req.query.minPrice !== undefined) {
      const minPrice = Number(req.query.minPrice);
      if (!Number.isFinite(minPrice) || minPrice < 0) throw httpError(400, "minPrice must be a non-negative number");
      filter.price = { ...(filter.price || {}), $gte: minPrice };
    }
    if (req.query.maxPrice !== undefined) {
      const maxPrice = Number(req.query.maxPrice);
      if (!Number.isFinite(maxPrice) || maxPrice < 0) throw httpError(400, "maxPrice must be a non-negative number");
      filter.price = { ...(filter.price || {}), $lte: maxPrice };
    }
    if (filter.price && filter.price.$gte !== undefined && filter.price.$lte !== undefined && filter.price.$gte > filter.price.$lte) {
      throw httpError(400, "minPrice cannot be greater than maxPrice");
    }

    const propertyFilter = { status: "active" };
    if (req.query.propertyType) propertyFilter.propertyType = req.query.propertyType;
    for (const field of ["city", "region", "subCity"]) {
      if (req.query[field]) {
        const escaped = String(req.query[field]).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        propertyFilter[`address.${field}`] = { $regex: escaped, $options: "i" };
      }
    }
    for (const [queryField, detailField] of [["minBedrooms", "bedrooms"], ["minBathrooms", "bathrooms"]]) {
      if (req.query[queryField] !== undefined) {
        const value = Number(req.query[queryField]);
        if (!Number.isInteger(value) || value < 0) throw httpError(400, `${queryField} must be a non-negative integer`);
        propertyFilter[`details.${detailField}`] = { $gte: value };
      }
    }
    if (Object.keys(propertyFilter).length > 1) {
      const propertyIds = await Property.find(propertyFilter).distinct("_id");
      if (!propertyIds.length) {
        return res.status(200).json({ success: true, listings: [], pagination: { page, limit, total: 0, pages: 0 } });
      }
      filter.propertyId = { $in: propertyIds };
    }

    if (req.query.keyword) {
      const keyword = String(req.query.keyword).trim().slice(0, 100);
      if (keyword) {
        const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filter.$and = (filter.$and || []).concat([{ $or: [
          { title: { $regex: escaped, $options: "i" } },
          { description: { $regex: escaped, $options: "i" } },
        ] }]);
      }
    }

    const sortOptions = {
      newest: { publishedAt: -1, createdAt: -1 },
      price_asc: { price: 1, publishedAt: -1 },
      price_desc: { price: -1, publishedAt: -1 },
    };
    const sort = sortOptions[req.query.sort] || sortOptions.newest;

    const [listings, total] = await Promise.all([
      populateListing(Listing.find(filter))
        .sort(sort)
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

exports.getPublicListingById = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.listingId)) throw httpError(400, "Invalid listing ID");
    const listing = await populateListing(Listing.findOne({
      _id: req.params.listingId,
      status: "published",
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
    }));
    if (!listing) throw httpError(404, "Published listing not found");
    return res.status(200).json({ success: true, listing });
  } catch (error) {
    return next(error);
  }
};

exports.getManagedListingById = async (req, res, next) => {
  try {
    const { listing } = await loadListingAndCheckAccess(req.user, req.params.listingId);
    const populated = await populateListing(Listing.findById(listing._id));
    return res.status(200).json({ success: true, listing: populated });
  } catch (error) {
    return next(error);
  }
};

exports.updateListing = async (req, res, next) => {
  try {
    const { listing, property } = await loadListingAndCheckAccess(req.user, req.params.listingId);
    if (!["draft", "rejected", "paused"].includes(listing.status)) {
      throw httpError(409, "Only draft, rejected, or paused listings can be edited. Pause or withdraw a published listing first.");
    }
    if (property.status !== "active") throw httpError(409, "Listings for archived properties cannot be edited");

    const body = req.body || {};
    const originalListingType = listing.listingType;
    if (body.title !== undefined) {
      if (typeof body.title !== "string" || body.title.trim().length < 8) throw httpError(400, "title must contain at least 8 characters");
      listing.title = body.title.trim();
    }
    if (body.description !== undefined) {
      if (typeof body.description !== "string" || body.description.trim().length < 30) throw httpError(400, "description must contain at least 30 characters");
      listing.description = body.description.trim();
    }
    if (body.listingType !== undefined) {
      if (!["sale", "rent"].includes(body.listingType)) throw httpError(400, "listingType must be sale or rent");
      listing.listingType = body.listingType;
    }
    if (body.price !== undefined) {
      const price = Number(body.price);
      if (!Number.isFinite(price) || price <= 0) throw httpError(400, "price must be greater than zero");
      listing.price = price;
    }
    if (body.rentPeriod !== undefined) {
      if (!(["month", "year"].includes(body.rentPeriod)) || listing.listingType !== "rent") {
        throw httpError(400, "rentPeriod must be month or year and is only valid for rental listings");
      }
      listing.rentPeriod = body.rentPeriod;
    }
    if (body.negotiable !== undefined) {
      if (typeof body.negotiable !== "boolean") throw httpError(400, "negotiable must be a boolean");
      listing.negotiable = body.negotiable;
    }
    if (body.availableFrom !== undefined) {
      if (body.availableFrom === null || body.availableFrom === "") listing.availableFrom = null;
      else {
        const date = new Date(body.availableFrom);
        if (Number.isNaN(date.getTime())) throw httpError(400, "availableFrom must be a valid date");
        listing.availableFrom = date;
      }
    }
    if (body.expiresAt !== undefined) {
      if (body.expiresAt === null || body.expiresAt === "") listing.expiresAt = null;
      else {
        const date = new Date(body.expiresAt);
        if (Number.isNaN(date.getTime()) || date <= new Date()) throw httpError(400, "expiresAt must be a future date");
        listing.expiresAt = date;
      }
    }
    if (body.assignedAgentId !== undefined) {
      listing.assignedAgentId = await validateAssignedAgent(property.agencyId, body.assignedAgentId);
    }

    if (listing.listingType === "rent" && !listing.rentPeriod) listing.rentPeriod = "month";
    if (listing.listingType === "sale") listing.rentPeriod = undefined;

    if (listing.listingType !== originalListingType) {
      const duplicate = await Listing.findOne({
        _id: { $ne: listing._id },
        propertyId: property._id,
        listingType: listing.listingType,
        status: { $in: ACTIVE_LISTING_STATUSES },
      });
      if (duplicate) throw httpError(409, `An active ${listing.listingType} listing already exists for this property`);
    }

    listing.status = "draft";
    listing.submittedAt = null;
    listing.reviewedAt = null;
    listing.reviewedBy = null;
    listing.reviewNote = "";
    await listing.save();
    return res.status(200).json({ success: true, message: "Listing updated and saved as a draft", listing });
  } catch (error) {
    return next(error);
  }
};

exports.submitListing = async (req, res, next) => {
  try {
    const { listing, property } = await loadListingAndCheckAccess(req.user, req.params.listingId);
    if (!["draft", "rejected"].includes(listing.status)) {
      throw httpError(409, "Only draft or rejected listings can be submitted for review");
    }
    if (property.status !== "active") throw httpError(409, "Archived properties cannot be submitted");

    if (property.agencyId) {
      const agency = await Agency.findById(property.agencyId);
      if (!agency || agency.status !== "active" || agency.verificationStatus !== "verified") {
        throw httpError(403, "The agency must be active and verified before it can submit listings");
      }
    }

    listing.status = "pending_review";
    listing.submittedAt = new Date();
    listing.reviewedAt = null;
    listing.reviewedBy = null;
    listing.reviewNote = "";
    await listing.save();
    return res.status(200).json({ success: true, message: "Listing submitted for administrator review", listing });
  } catch (error) {
    return next(error);
  }
};

exports.pauseListing = async (req, res, next) => {
  try {
    const { listing } = await loadListingAndCheckAccess(req.user, req.params.listingId);
    if (listing.acceptedOfferId) throw httpError(409, "An offer has been accepted. The listing cannot be paused until the transaction is completed or cancelled.");
    if (listing.status !== "published") throw httpError(409, "Only published listings can be paused");
    listing.status = "paused";
    await listing.save();
    return res.status(200).json({ success: true, message: "Listing paused and removed from public search", listing });
  } catch (error) {
    return next(error);
  }
};

exports.withdrawListing = async (req, res, next) => {
  try {
    const { listing } = await loadListingAndCheckAccess(req.user, req.params.listingId);
    if (listing.acceptedOfferId) throw httpError(409, "An offer has been accepted. The listing cannot be withdrawn until the transaction is completed or cancelled.");
    if (["withdrawn", "sold", "rented", "expired"].includes(listing.status)) {
      throw httpError(409, "This listing can no longer be withdrawn");
    }
    listing.status = "withdrawn";
    listing.withdrawnAt = new Date();
    await listing.save();
    return res.status(200).json({ success: true, message: "Listing withdrawn successfully", listing });
  } catch (error) {
    return next(error);
  }
};
