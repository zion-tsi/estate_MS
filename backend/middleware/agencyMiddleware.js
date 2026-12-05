const Agency = require("../models/Agency");
const AgencyMembership = require("../models/AgencyMembership");

// Loads an active membership for the authenticated user and checks its agency role.
// Use after the global protect middleware.
exports.requireAgencyMembership = (...allowedRoles) => async (req, res, next) => {
  try {
    const { agencyId } = req.params;
    if (!agencyId) {
      return res.status(400).json({ success: false, message: "Agency ID is required" });
    }

    const agency = await Agency.findById(agencyId);
    if (!agency) {
      return res.status(404).json({ success: false, message: "Agency not found" });
    }

    const membership = await AgencyMembership.findOne({
      agencyId: agency._id,
      userId: req.user._id,
      status: "active",
    });

    if (!membership) {
      return res.status(403).json({
        success: false,
        message: "You are not an active member of this agency",
      });
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(membership.role)) {
      return res.status(403).json({
        success: false,
        message: "Your agency role does not permit this action",
      });
    }

    if (agency.status !== "active") {
      return res.status(403).json({
        success: false,
        message: "This agency is not currently active",
      });
    }

    req.agency = agency;
    req.agencyMembership = membership;
    return next();
  } catch (error) {
    return next(error);
  }
};
