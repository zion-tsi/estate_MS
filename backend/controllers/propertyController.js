const crypto = require("crypto");
const mongoose = require("mongoose");
const Property = require("../models/Property");
const Listing = require("../models/Listing");
const Agency = require("../models/Agency");
const AgencyMembership = require("../models/AgencyMembership");
const httpError = require("../utils/httpError");
const { assertPropertyAccess } = require("../utils/propertyAccess");

const PROPERTY_TYPES = [
  "apartment", "house", "villa", "townhouse", "condominium", "office",
  "retail", "warehouse", "industrial", "land", "building", "other",
];

function makePropertyCode() {
  return `PRP-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function cleanAddress(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const allowed = ["country", "region", "city", "subCity", "woreda", "kebele", "street", "landmark"];
  const result = {};
  for (const key of allowed) {
    if (typeof input[key] === "string") result[key] = input[key].trim();
  }
  return result;
}

function cleanDetails(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const result = {};
  const numericFields = [
    "bedrooms", "bathrooms", "areaSqm", "lotAreaSqm", "floorNumber",
    "totalFloors", "parkingSpaces", "yearBuilt",
  ];
  for (const field of numericFields) {
    if (input[field] === undefined || input[field] === null || input[field] === "") continue;
    const value = Number(input[field]);
    if (!Number.isFinite(value)) throw httpError(400, `${field} must be a valid number`);
    result[field] = value;
  }
  if (input.furnished !== undefined) result.furnished = input.furnished;
  if (input.amenities !== undefined) {
    if (!Array.isArray(input.amenities) || input.amenities.length > 50) {
      throw httpError(400, "amenities must be an array containing no more than 50 items");
    }
    result.amenities = [...new Set(input.amenities
      .filter((item) => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean))];
  }
  return result;
}

function cleanMedia(input) {
  if (input === undefined) return undefined;
  if (!Array.isArray(input) || input.length > 30) {
    throw httpError(400, "media must be an array containing no more than 30 items");
  }
  return input.map((item) => {
    if (!item || typeof item !== "object" || typeof item.url !== "string") {
      throw httpError(400, "Each media item must contain a URL");
    }
    return {
      url: item.url.trim(),
      caption: typeof item.caption === "string" ? item.caption.trim() : "",
      isPrimary: item.isPrimary === true,
    };
  });
}

function cleanLocation(input) {
  if (input === undefined || input === null) return undefined;
  if (!input || !Array.isArray(input.coordinates) || input.coordinates.length !== 2) {
    throw httpError(400, "location.coordinates must be [longitude, latitude]");
  }
  const coordinates = input.coordinates.map(Number);
  if (coordinates.some((value) => !Number.isFinite(value))) {
    throw httpError(400, "Location coordinates must be valid numbers");
  }
  const [longitude, latitude] = coordinates;
  if (longitude < -180 || longitude > 180 || latitude < -90 || latitude > 90) {
    throw httpError(400, "Location coordinates are outside the valid geographic range");
  }
  return { type: "Point", coordinates };
}

async function assertAgencyMembership(user, agencyId) {
  if (!mongoose.isValidObjectId(agencyId)) throw httpError(400, "Invalid agency ID");
  const agency = await Agency.findById(agencyId);
  if (!agency) throw httpError(404, "Agency not found");
  if (agency.status !== "active") throw httpError(403, "This agency is not active");

  const membership = await AgencyMembership.findOne({
    agencyId: agency._id,
    userId: user._id,
    status: "active",
  });
  if (!membership) throw httpError(403, "You must be an active member of this agency to register its properties");
  return { agency, membership };
}

exports.createProperty = async (req, res, next) => {
  try {
    const body = req.body || {};
    const propertyName = typeof body.propertyName === "string" ? body.propertyName.trim() : "";
    const propertyType = typeof body.propertyType === "string" ? body.propertyType.trim().toLowerCase() : "";
    const address = cleanAddress(body.address);
    const details = cleanDetails(body.details);
    const media = cleanMedia(body.media) || [];
    const location = cleanLocation(body.location);

    const errors = [];
    if (propertyName.length < 3) errors.push("propertyName must contain at least 3 characters");
    if (!PROPERTY_TYPES.includes(propertyType)) errors.push(`propertyType must be one of: ${PROPERTY_TYPES.join(", ")}`);
    if (!address.region) errors.push("address.region is required");
    if (!address.city) errors.push("address.city is required");
    if (!Number.isFinite(details.areaSqm) || details.areaSqm <= 0) errors.push("details.areaSqm must be greater than zero");
    if (errors.length) return res.status(400).json({ success: false, message: "Validation failed", errors });

    let agencyId = null;
    let ownerUserId = req.user._id;
    let ownerDetails;

    if (body.agencyId) {
      const { agency } = await assertAgencyMembership(req.user, body.agencyId);
      agencyId = agency._id;
      const suppliedOwner = body.ownerDetails || {};
      ownerDetails = {
        fullName: typeof suppliedOwner.fullName === "string" ? suppliedOwner.fullName.trim() : "",
        email: typeof suppliedOwner.email === "string" ? suppliedOwner.email.trim().toLowerCase() : "",
        phone: typeof suppliedOwner.phone === "string" ? suppliedOwner.phone.trim() : "",
      };
      if (ownerDetails.fullName.length < 2 || !ownerDetails.phone) {
        return res.status(400).json({
          success: false,
          message: "For an agency-managed property, ownerDetails.fullName and ownerDetails.phone are required",
        });
      }
      // Agency-listed properties may belong to a property owner who does not have a platform account.
      ownerUserId = null;
    } else {
      if (req.user.platformRole !== "admin" && !req.user.roles.includes("seller")) {
        return res.status(403).json({ success: false, message: "A seller account or agency membership is required to register a property" });
      }
      ownerDetails = {
        fullName: req.user.fullName,
        email: req.user.email,
        phone: req.user.phone || "",
      };
      if (!ownerDetails.phone) {
        return res.status(400).json({ success: false, message: "Add a phone number to your user profile before registering your property" });
      }
    }

    const property = await Property.create({
      propertyCode: makePropertyCode(),
      propertyName,
      propertyType,
      address,
      location,
      details,
      media,
      ownerUserId,
      ownerDetails,
      agencyId,
      createdBy: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: "Property registered successfully. Create a listing to advertise it on the marketplace.",
      property: {
        ...property.toObject(),
        ownerDetails,
      },
    });
  } catch (error) {
    return next(error);
  }
};

exports.getMyProperties = async (req, res, next) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const memberships = await AgencyMembership.find({ userId: req.user._id, status: "active" }).select("agencyId");
    const agencyIds = memberships.map((item) => item.agencyId);
    const filter = {
      $or: [
        { createdBy: req.user._id },
        { ownerUserId: req.user._id },
        ...(agencyIds.length ? [{ agencyId: { $in: agencyIds } }] : []),
      ],
    };
    if (["active", "archived"].includes(req.query.status)) filter.status = req.query.status;

    const [properties, total] = await Promise.all([
      Property.find(filter)
        .select("+ownerDetails")
        .populate("agencyId", "name logoUrl verificationStatus status")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Property.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      properties,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

exports.getProperty = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.propertyId)) throw httpError(400, "Invalid property ID");
    const property = await Property.findById(req.params.propertyId).select("+ownerDetails");
    if (!property) throw httpError(404, "Property not found");
    await assertPropertyAccess(req.user, property);
    await property.populate("agencyId", "name logoUrl verificationStatus status");
    return res.status(200).json({ success: true, property });
  } catch (error) {
    return next(error);
  }
};

exports.updateProperty = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.propertyId)) throw httpError(400, "Invalid property ID");
    const property = await Property.findById(req.params.propertyId).select("+ownerDetails");
    if (!property) throw httpError(404, "Property not found");
    const access = await assertPropertyAccess(req.user, property);

    const activeListing = await Listing.findOne({
      propertyId: property._id,
      status: { $in: ["pending_review", "published"] },
    }).select("_id status");
    if (activeListing) {
      throw httpError(409, "Withdraw the pending or published listing before changing property details");
    }

    const body = req.body || {};
    if (body.propertyName !== undefined) {
      if (typeof body.propertyName !== "string" || body.propertyName.trim().length < 3) {
        throw httpError(400, "propertyName must contain at least 3 characters");
      }
      property.propertyName = body.propertyName.trim();
    }
    if (body.propertyType !== undefined) {
      const type = typeof body.propertyType === "string" ? body.propertyType.trim().toLowerCase() : "";
      if (!PROPERTY_TYPES.includes(type)) throw httpError(400, "Invalid propertyType");
      property.propertyType = type;
    }
    if (body.address !== undefined) {
      const address = cleanAddress(body.address);
      if (!address.region || !address.city) throw httpError(400, "address.region and address.city are required");
      property.address = address;
    }
    if (body.details !== undefined) {
      const details = cleanDetails(body.details);
      if (details.areaSqm === undefined) details.areaSqm = property.details.areaSqm;
      if (details.areaSqm <= 0) throw httpError(400, "details.areaSqm must be greater than zero");
      property.details = { ...property.details.toObject(), ...details };
    }
    if (body.media !== undefined) property.media = cleanMedia(body.media);
    if (body.location !== undefined) property.location = cleanLocation(body.location);

    if (body.ownerDetails !== undefined) {
      if (!property.agencyId) throw httpError(403, "Self-listed property owner details are taken from your user account");
      if (!["owner", "manager"].includes(access.role) && req.user.platformRole !== "admin") {
        throw httpError(403, "Only an agency owner or manager can update property owner contact details");
      }
      const suppliedOwner = body.ownerDetails || {};
      const fullName = typeof suppliedOwner.fullName === "string" ? suppliedOwner.fullName.trim() : "";
      const phone = typeof suppliedOwner.phone === "string" ? suppliedOwner.phone.trim() : "";
      const email = typeof suppliedOwner.email === "string" ? suppliedOwner.email.trim().toLowerCase() : "";
      if (fullName.length < 2 || !phone) throw httpError(400, "ownerDetails.fullName and ownerDetails.phone are required");
      property.ownerDetails = { fullName, phone, email };
    }

    property.updatedBy = req.user._id;
    await property.save();
    return res.status(200).json({ success: true, message: "Property updated successfully", property });
  } catch (error) {
    return next(error);
  }
};

exports.archiveProperty = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.propertyId)) throw httpError(400, "Invalid property ID");
    const property = await Property.findById(req.params.propertyId);
    if (!property) throw httpError(404, "Property not found");
    await assertPropertyAccess(req.user, property);

    const unresolvedListing = await Listing.findOne({
      propertyId: property._id,
      status: { $in: ["pending_review", "published"] },
    }).select("_id");
    if (unresolvedListing) throw httpError(409, "Withdraw pending or published listings before archiving this property");

    property.status = "archived";
    property.updatedBy = req.user._id;
    await property.save();
    return res.status(200).json({ success: true, message: "Property archived successfully", propertyId: property._id });
  } catch (error) {
    return next(error);
  }
};
