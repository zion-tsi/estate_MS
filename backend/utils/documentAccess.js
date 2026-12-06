const AgencyMembership = require("../models/AgencyMembership");
const Property = require("../models/Property");
const Listing = require("../models/Listing");
const Inquiry = require("../models/Inquiry");
const Deal = require("../models/Deal");
const Contract = require("../models/Contract");

const sameId = (a, b) => Boolean(a && b && String(a) === String(b));

async function hasAgencyAccess(userId, agencyId) {
  if (!agencyId) return false;
  return Boolean(await AgencyMembership.exists({ userId, agencyId, status: "active" }));
}

async function canAccessDeal(user, deal) {
  if (!deal) return false;
  if (user.platformRole === "admin") return true;
  if (sameId(deal.buyerId, user._id) || sameId(deal.sellerUserId, user._id) || sameId(deal.createdBy, user._id)) return true;
  return hasAgencyAccess(user._id, deal.agencyId);
}

async function canAccessEntity(user, entityType, entityId) {
  if (!user || !entityId) return false;
  if (user.platformRole === "admin") return true;

  switch (entityType) {
    case "user":
      return sameId(user._id, entityId);

    case "agency":
      return hasAgencyAccess(user._id, entityId);

    case "property": {
      const property = await Property.findById(entityId).select("ownerUserId createdBy agencyId").lean();
      if (!property) return false;
      if (sameId(property.ownerUserId, user._id) || sameId(property.createdBy, user._id)) return true;
      if (await hasAgencyAccess(user._id, property.agencyId)) return true;
      return Boolean(await Listing.exists({ propertyId: property._id, $or: [{ createdBy: user._id }, { assignedAgentId: user._id }] }));
    }

    case "listing": {
      const listing = await Listing.findById(entityId).select("createdBy assignedAgentId agencyId propertyId").lean();
      if (!listing) return false;
      if (sameId(listing.createdBy, user._id) || sameId(listing.assignedAgentId, user._id)) return true;
      if (await hasAgencyAccess(user._id, listing.agencyId)) return true;
      const property = await Property.findById(listing.propertyId).select("ownerUserId").lean();
      return Boolean(property && sameId(property.ownerUserId, user._id));
    }

    case "inquiry": {
      const inquiry = await Inquiry.findById(entityId).select("requesterUserId assignedAgentId responsibleUserId agencyId").lean();
      if (!inquiry) return false;
      if ([inquiry.requesterUserId, inquiry.assignedAgentId, inquiry.responsibleUserId].some((id) => sameId(id, user._id))) return true;
      return hasAgencyAccess(user._id, inquiry.agencyId);
    }

    case "deal": {
      const deal = await Deal.findById(entityId).lean();
      return canAccessDeal(user, deal);
    }

    case "contract": {
      const contract = await Contract.findById(entityId).select("dealId").lean();
      if (!contract) return false;
      const deal = await Deal.findById(contract.dealId).lean();
      return canAccessDeal(user, deal);
    }

    default:
      return false;
  }
}

module.exports = { canAccessEntity, hasAgencyAccess, canAccessDeal };
