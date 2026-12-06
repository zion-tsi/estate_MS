const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Allows public marketplace actions from guests while authenticating users who
// supply a valid Bearer token. An invalid supplied token is never ignored.
exports.optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";
    if (!authHeader) return next();

    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ success: false, message: "Authorization must use a Bearer token" });
    }
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ success: false, message: "Authentication is not configured" });
    }

    const token = authHeader.slice(7).trim();
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.sub);

    if (!user || user.accountStatus !== "active") {
      return res.status(401).json({ success: false, message: "The account for this token is unavailable" });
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
