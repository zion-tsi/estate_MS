const mongoose = require("mongoose");
const Listing = require("../models/Listing");
const Property = require("../models/Property");
const AgencyMembership = require("../models/AgencyMembership");
const httpError = require("./httpError");

async function loadListingContext(listingId, { requirePublished = false } = {}) {
  if (!mongoose.isValidObjectId(listingId)) throw httpError(400, "Invalid listing ID");

  const listing = await Listing.findById(listingId);
  if (!listing) throw httpError(404, "Listing not found");

  if (requirePublished) {
    if (listing.status !== "published") {
      throw httpError(409, "This listing is not currently available for customer actions");
    }
    if (listing.expiresAt && listing.expiresAt <= new Date()) {
      throw httpError(409, "This listing has expired");
    }
  }

  const property = await Property.findById(listing.propertyId);
  if (!property || property.status !== "active") {
    throw httpError(404, "The property for this listing is unavailable");
  }

  return { listing, property };
}

async function getAgencyMembership(user, agencyId) {
  if (!agencyId || !user) return null;
  return AgencyMembership.findOne({ agencyId, userId: user._id, status: "active" });
}

async function canManageListing(user, listing, property) {
  if (!user || !listing || !property) return false;
  if (user.platformRole === "admin") return true;

  if (listing.agencyId) {
    const membership = await getAgencyMembership(user, listing.agencyId);
    if (!membership) return false;
    if (["owner", "manager"].includes(membership.role)) return true;
    return membership.role === "agent" && String(listing.assignedAgentId || "") === String(user._id);
  }

  return String(property.createdBy) === String(user._id) || String(property.ownerUserId || "") === String(user._id);
}

async function assertCanManageListing(user, listing, property) {
  const allowed = await canManageListing(user, listing, property);
  if (!allowed) throw httpError(403, "You do not have permission to manage customer activity for this listing");
  return true;
}

async function assertCanAccessInquiry(user, inquiry, listing, property, { allowRequester = true } = {}) {
  if (allowRequester && inquiry.requesterUserId && String(inquiry.requesterUserId) === String(user._id)) {
    return "requester";
  }
  if (await canManageListing(user, listing, property)) return "manager";
  throw httpError(403, "You do not have permission to access this inquiry");
}

async function getListingActorSide(user, listing, property) {
  if (listing && listing.agencyId) {
    const membership = await getAgencyMembership(user, listing.agencyId);
    if (membership && (membership.role === "owner" || membership.role === "manager")) return "seller";
    if (membership && membership.role === "agent" && String(listing.assignedAgentId || "") === String(user._id)) return "seller";
  } else if (property && (String(property.createdBy) === String(user._id) || String(property.ownerUserId || "") === String(user._id))) {
    return "seller";
  }

  if (user && user.platformRole === "admin") return "seller";
  return "buyer";
}

module.exports = {
  loadListingContext,
  getAgencyMembership,
  canManageListing,
  assertCanManageListing,
  assertCanAccessInquiry,
  getListingActorSide,
};
