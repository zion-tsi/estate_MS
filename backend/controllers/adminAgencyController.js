const Agency = require("../models/Agency");

exports.listAgenciesForAdmin = async (req, res, next) => {
  try {
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
    const filter = {};

    if (req.query.verificationStatus) {
      const allowed = ["pending", "verified", "rejected"];
      if (!allowed.includes(req.query.verificationStatus)) {
        return res.status(400).json({ success: false, message: "Invalid verificationStatus filter" });
      }
      filter.verificationStatus = req.query.verificationStatus;
    } else {
      filter.verificationStatus = "pending";
    }

    if (req.query.status) {
      const allowed = ["active", "suspended", "closed"];
      if (!allowed.includes(req.query.status)) {
        return res.status(400).json({ success: false, message: "Invalid agency status filter" });
      }
      filter.status = req.query.status;
    }

    const [agencies, total] = await Promise.all([
      Agency.find(filter)
        .populate("createdBy", "fullName email phone")
        .populate("verifiedBy", "fullName email")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Agency.countDocuments(filter),
    ]);

    return res.status(200).json({
      success: true,
      agencies,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

exports.reviewAgencyVerification = async (req, res, next) => {
  try {
    const { decision, note } = req.body || {};
    if (!["verified", "rejected"].includes(decision)) {
      return res.status(400).json({ success: false, message: "Decision must be verified or rejected" });
    }
    if (note !== undefined && typeof note !== "string") {
      return res.status(400).json({ success: false, message: "Note must be a string" });
    }

    const agency = await Agency.findById(req.params.agencyId);
    if (!agency) {
      return res.status(404).json({ success: false, message: "Agency not found" });
    }

    const wasRejected = agency.verificationStatus === "rejected";
    agency.verificationStatus = decision;
    agency.verificationNote = typeof note === "string" ? note.trim().slice(0, 1000) : "";
    agency.verifiedBy = decision === "verified" ? req.user._id : null;
    agency.verifiedAt = decision === "verified" ? new Date() : null;
    if (decision === "rejected") agency.status = "suspended";
    // Re-activate only when reversing a previous verification rejection.
    // Do not silently reactivate an agency that an administrator suspended manually.
    else if (wasRejected && agency.status === "suspended") agency.status = "active";

    await agency.save();
    return res.status(200).json({
      success: true,
      message: decision === "verified" ? "Agency verified successfully" : "Agency verification rejected",
      agency,
    });
  } catch (error) {
    return next(error);
  }
};

exports.updateAgencyStatus = async (req, res, next) => {
  try {
    const { status } = req.body || {};
    if (!["active", "suspended", "closed"].includes(status)) {
      return res.status(400).json({ success: false, message: "Status must be active, suspended, or closed" });
    }

    const agency = await Agency.findById(req.params.agencyId);
    if (!agency) {
      return res.status(404).json({ success: false, message: "Agency not found" });
    }
    if (status === "active" && agency.verificationStatus !== "verified") {
      return res.status(400).json({ success: false, message: "An agency must be verified before it can be activated" });
    }

    agency.status = status;
    await agency.save();
    return res.status(200).json({ success: true, message: "Agency status updated", agency });
  } catch (error) {
    return next(error);
  }
};
