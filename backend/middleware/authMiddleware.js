const jwt = require("jsonwebtoken");
const User = require("../models/User");

exports.protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ success: false, message: "Authentication token is required" });
    }

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ success: false, message: "Authentication is not configured" });
    }

    const token = authHeader.slice(7).trim();
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.sub);

    if (!user) {
      return res.status(401).json({ success: false, message: "The account for this token no longer exists" });
    }
    if (user.accountStatus !== "active") {
      return res.status(403).json({ success: false, message: "This account is not active" });
    }

    req.user = user;
    return next();
  } catch (error) {
    if (error.name === "TokenExpiredError" || error.name === "JsonWebTokenError") {
      return res.status(401).json({ success: false, message: "Invalid or expired authentication token" });
    }
    return next(error);
  }
};

// Checks marketplace roles stored on the user. Agency-specific access will
// additionally be checked through AgencyMemberships when that module is built.
exports.authorizeRoles = (...allowedRoles) => (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: "Authentication is required" });
  }

  const isPlatformAdmin = req.user.platformRole === "admin";
  const hasAllowedRole = allowedRoles.some((role) => req.user.roles.includes(role));

  if (!isPlatformAdmin && !hasAllowedRole) {
    return res.status(403).json({ success: false, message: "You do not have permission to perform this action" });
  }
  return next();
};

exports.requirePlatformAdmin = (req, res, next) => {
  if (!req.user || req.user.platformRole !== "admin") {
    return res.status(403).json({ success: false, message: "Platform administrator access is required" });
  }
  return next();
};
