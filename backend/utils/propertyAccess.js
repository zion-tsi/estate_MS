const AgencyMembership = require("../models/AgencyMembership");
const httpError = require("./httpError");

async function assertPropertyAccess(user, property) {
  if (!user || !property) throw httpError(404, "Property not found");
  if (user.platformRole === "admin") return { role: "admin", agencyMembership: null };

  if (property.agencyId) {
    const membership = await AgencyMembership.findOne({
      agencyId: property.agencyId,
      userId: user._id,
      status: "active",
    });

    if (!membership) {
      throw httpError(403, "You do not have active membership in the agency managing this property");
    }
    return { role: membership.role, agencyMembership: membership };
  }

  const isCreator = String(property.createdBy) === String(user._id);
  const isOwner = property.ownerUserId && String(property.ownerUserId) === String(user._id);
  if (!isCreator && !isOwner) throw httpError(403, "You do not have permission to manage this property");

  return { role: "seller", agencyMembership: null };
}

module.exports = { assertPropertyAccess };
