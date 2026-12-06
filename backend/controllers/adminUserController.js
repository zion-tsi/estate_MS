const mongoose = require("mongoose");
const User = require("../models/User");

exports.listUsers = async (req, res, next) => {
  try {
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
    const filter = {};
    if (["active", "suspended", "deactivated"].includes(req.query.accountStatus)) filter.accountStatus = req.query.accountStatus;
    if (["unverified", "pending", "verified", "rejected"].includes(req.query.verificationStatus)) filter.verificationStatus = req.query.verificationStatus;
    if (["buyer", "seller", "agent"].includes(req.query.role)) filter.roles = req.query.role;
    if (["user", "admin"].includes(req.query.platformRole)) filter.platformRole = req.query.platformRole;
    if (req.query.q) {
      const escaped = String(req.query.q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [{ fullName: new RegExp(escaped, "i") }, { email: new RegExp(escaped, "i") }, { phone: new RegExp(escaped, "i") }];
    }
    const [users, total] = await Promise.all([
      User.find(filter).select("fullName email phone roles platformRole accountStatus verificationStatus emailVerified phoneVerified lastLogin createdAt")
        .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    return res.json({ success: true, users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { return next(error); }
};

exports.getUserDetails = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ success: false, message: "Invalid user ID" });
    const user = await User.findById(req.params.userId).select("fullName email phone roles platformRole profile accountStatus verificationStatus emailVerified phoneVerified lastLogin createdAt updatedAt").lean();
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    return res.json({ success: true, user });
  } catch (error) { return next(error); }
};

exports.updateUserStatus = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) return res.status(400).json({ success: false, message: "Invalid user ID" });
    const { accountStatus, reason = "" } = req.body || {};
    if (!["active", "suspended", "deactivated"].includes(accountStatus)) return res.status(400).json({ success: false, message: "accountStatus must be active, suspended, or deactivated" });
    if (String(req.params.userId) === String(req.user._id) && accountStatus !== "active") return res.status(400).json({ success: false, message: "An administrator cannot suspend or deactivate their own account" });
    const user = await User.findByIdAndUpdate(req.params.userId, { $set: { accountStatus } }, { new: true, runValidators: true })
      .select("fullName email roles platformRole accountStatus verificationStatus");
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    return res.json({ success: true, message: `User account status changed to ${accountStatus}`, reason: String(reason).slice(0, 1000), user });
  } catch (error) { return next(error); }
};
