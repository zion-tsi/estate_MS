const mongoose = require("mongoose");
const VerificationRequest = require("../models/VerificationRequest");
const User = require("../models/User");
const Agency = require("../models/Agency");

exports.getVerificationQueue = async (req, res, next) => {
  try {
    const status = ["pending", "approved", "rejected"].includes(req.query.status) ? req.query.status : "pending";
    const targetType = ["user", "agency"].includes(req.query.targetType) ? req.query.targetType : undefined;
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
    const filter = { status };
    if (targetType) filter.targetType = targetType;
    const [items, total] = await Promise.all([
      VerificationRequest.find(filter).sort({ createdAt: 1 }).skip((page - 1) * limit).limit(limit)
        .populate("submittedBy", "fullName email phone")
        .populate("documentIds", "category originalName mimeType sizeBytes createdAt")
        .lean(),
      VerificationRequest.countDocuments(filter),
    ]);
    return res.json({ success: true, verificationRequests: items, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { return next(error); }
};

exports.reviewVerificationRequest = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.verificationId)) return res.status(400).json({ success: false, message: "Invalid verification request ID" });
    const { decision, note = "" } = req.body || {};
    if (!["approve", "reject"].includes(decision)) return res.status(400).json({ success: false, message: "decision must be approve or reject" });

    const request = await VerificationRequest.findOne({ _id: req.params.verificationId, status: "pending" });
    if (!request) return res.status(404).json({ success: false, message: "Pending verification request not found" });

    const nextStatus = decision === "approve" ? "approved" : "rejected";
    if (request.targetType === "user") {
      const user = await User.findById(request.targetId).select("+passwordHash");
      if (!user) return res.status(404).json({ success: false, message: "Verification target user no longer exists" });
      user.verificationStatus = decision === "approve" ? "verified" : "rejected";
      await user.save();
    } else {
      const agency = await Agency.findById(request.targetId);
      if (!agency) return res.status(404).json({ success: false, message: "Verification target agency no longer exists" });
      agency.verificationStatus = decision === "approve" ? "verified" : "rejected";
      agency.verifiedBy = decision === "approve" ? req.user._id : null;
      agency.verifiedAt = decision === "approve" ? new Date() : null;
      agency.verificationNote = String(note).slice(0, 1000);
      await agency.save();
    }

    request.status = nextStatus;
    request.reviewedBy = req.user._id;
    request.reviewedAt = new Date();
    request.reviewNote = String(note).slice(0, 2000);
    await request.save();
    return res.json({ success: true, message: `Verification request ${nextStatus}`, verificationRequest: request });
  } catch (error) { return next(error); }
};
