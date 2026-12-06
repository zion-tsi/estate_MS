const mongoose = require("mongoose");
const VerificationRequest = require("../models/VerificationRequest");
const Document = require("../models/Document");
const User = require("../models/User");
const Agency = require("../models/Agency");
const AgencyMembership = require("../models/AgencyMembership");

exports.submitVerificationRequest = async (req, res, next) => {
  try {
    const { targetType, targetId, note = "", documentIds = [] } = req.body || {};
    if (!["user", "agency"].includes(targetType)) {
      return res.status(400).json({ success: false, message: "targetType must be user or agency" });
    }
    if (!Array.isArray(documentIds) || documentIds.length > 10 || documentIds.some((id) => !mongoose.isValidObjectId(id))) {
      return res.status(400).json({ success: false, message: "documentIds must be an array of at most 10 valid document IDs" });
    }

    let target;
    let resolvedId;
    if (targetType === "user") {
      resolvedId = req.user._id;
      target = await User.findById(resolvedId).select("+passwordHash");
      if (!target) return res.status(404).json({ success: false, message: "User not found" });
      if (target.verificationStatus === "verified") return res.status(409).json({ success: false, message: "This user is already verified" });
    } else {
      if (!mongoose.isValidObjectId(targetId)) return res.status(400).json({ success: false, message: "A valid agency targetId is required" });
      resolvedId = targetId;
      const membership = await AgencyMembership.findOne({ agencyId: resolvedId, userId: req.user._id, status: "active", role: { $in: ["owner", "manager"] } });
      if (!membership && req.user.platformRole !== "admin") return res.status(403).json({ success: false, message: "Only an active agency owner or manager can request agency verification" });
      target = await Agency.findById(resolvedId);
      if (!target) return res.status(404).json({ success: false, message: "Agency not found" });
      if (target.verificationStatus === "verified") return res.status(409).json({ success: false, message: "This agency is already verified" });
    }

    const expectedDocumentCategory = targetType === "user" ? "identity_document" : "agency_license";
    if (documentIds.length === 0) {
      return res.status(400).json({ success: false, message: `Upload at least one ${expectedDocumentCategory} before submitting verification` });
    }
    const matchingDocs = await Document.countDocuments({
      _id: { $in: documentIds },
      uploadedBy: req.user._id,
      entityType: targetType,
      entityId: resolvedId,
      category: expectedDocumentCategory,
      isPublic: false,
    });
    if (matchingDocs !== new Set(documentIds.map(String)).size) {
      return res.status(400).json({ success: false, message: `Every verification document must be a private ${expectedDocumentCategory} uploaded by your account for this record` });
    }

    const existing = await VerificationRequest.findOne({ targetType, targetId: resolvedId, status: "pending" });
    if (existing) return res.status(409).json({ success: false, message: "A verification request is already pending", verificationRequest: existing });

    const verificationRequest = await VerificationRequest.create({
      targetType,
      targetId: resolvedId,
      submittedBy: req.user._id,
      note: String(note).slice(0, 2000),
      documentIds,
    });
    target.verificationStatus = "pending";
    await target.save();

    return res.status(201).json({ success: true, message: "Verification request submitted", verificationRequest });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: "A pending verification request already exists for this record" });
    return next(error);
  }
};

exports.getMyVerificationRequests = async (req, res, next) => {
  try {
    const requests = await VerificationRequest.find({ submittedBy: req.user._id })
      .sort({ createdAt: -1 })
      .populate("documentIds", "category originalName mimeType sizeBytes createdAt")
      .lean();
    return res.json({ success: true, verificationRequests: requests });
  } catch (error) { return next(error); }
};
