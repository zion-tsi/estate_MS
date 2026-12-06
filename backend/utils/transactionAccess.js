const mongoose = require("mongoose");
const Deal = require("../models/Deal");
const Listing = require("../models/Listing");
const Property = require("../models/Property");
const AgencyMembership = require("../models/AgencyMembership");
const httpError = require("./httpError");
const { canManageListing } = require("./marketplaceAccess");

async function loadDealContext(dealId) {
  if (!mongoose.isValidObjectId(dealId)) throw httpError(400, "Invalid deal ID");
  const deal = await Deal.findById(dealId);
  if (!deal) throw httpError(404, "Deal not found");

  const [listing, property] = await Promise.all([
    Listing.findById(deal.listingId),
    Property.findById(deal.propertyId).select("+ownerDetails"),
  ]);
  if (!listing || !property) throw httpError(404, "The listing or property associated with this deal no longer exists");
  return { deal, listing, property };
}

async function isSellerSide(user, deal, listing, property) {
  if (!user) return false;
  if (user.platformRole === "admin") return true;

  if (deal.agencyId) {
    // Agency access is membership-based. A removed/suspended employee must not
    // retain access just because their user ID was copied into an old Deal.
    const membership = await AgencyMembership.findOne({
      agencyId: deal.agencyId,
      userId: user._id,
      status: "active",
    });
    if (!membership) return false;
    if (["owner", "manager"].includes(membership.role)) return true;
    return membership.role === "agent"
      && (String(deal.assignedAgentId || "") === String(user._id)
        || String(deal.sellerUserId || "") === String(user._id));
  }

  if (String(deal.sellerUserId) === String(user._id)) return true;
  if (deal.responsibleUserId && String(deal.responsibleUserId) === String(user._id)) return true;
  return canManageListing(user, listing, property);
}

async function canAccessDeal(user, deal, listing, property) {
  if (!user) return false;
  if (user.platformRole === "admin") return true;
  if (String(deal.buyerId) === String(user._id)) return true;
  return isSellerSide(user, deal, listing, property);
}

async function assertCanAccessDeal(user, deal, listing, property) {
  if (!(await canAccessDeal(user, deal, listing, property))) {
    throw httpError(403, "You do not have permission to access this deal");
  }
}

async function assertSellerSide(user, deal, listing, property) {
  if (!(await isSellerSide(user, deal, listing, property))) {
    throw httpError(403, "Only the seller, assigned agency staff, or a platform administrator can perform this action");
  }
}

async function getActiveAgencyMembership(user, agencyId) {
  if (!agencyId || !user) return null;
  return AgencyMembership.findOne({ agencyId, userId: user._id, status: "active" });
}

module.exports = {
  loadDealContext,
  isSellerSide,
  canAccessDeal,
  assertCanAccessDeal,
  assertSellerSide,
  getActiveAgencyMembership,
};
