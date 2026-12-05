const User = require("../models/User");
const generateToken = require("../utils/generateToken");

const PUBLIC_REGISTRATION_ROLES = new Set(["buyer", "seller"]);

function normalizeRequestedRoles(input) {
  if (input === undefined) return ["buyer"];
  const requested = Array.isArray(input) ? input : [input];

  if (requested.length === 0 || requested.some((role) => typeof role !== "string")) {
    const error = new Error("Roles must be a non-empty array of valid role names");
    error.statusCode = 400;
    throw error;
  }

  const roles = [...new Set(requested.map((role) => role.trim().toLowerCase()))];
  if (roles.some((role) => !PUBLIC_REGISTRATION_ROLES.has(role))) {
    const error = new Error(
      "Public registration supports buyer and seller roles. Agent access must be granted through an agency invitation."
    );
    error.statusCode = 400;
    throw error;
  }

  if (!roles.includes("buyer")) roles.unshift("buyer");
  return roles;
}

function validateRegistration({ fullName, email, password, phone }) {
  const errors = [];
  if (typeof fullName !== "string" || fullName.trim().length < 2) {
    errors.push("Full name must contain at least 2 characters");
  }
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    errors.push("A valid email address is required");
  }
  if (typeof password !== "string" || password.length < 8) {
    errors.push("Password must contain at least 8 characters");
  }
  if (typeof password === "string" && Buffer.byteLength(password, "utf8") > 72) {
    errors.push("Password must not exceed 72 bytes");
  }
  if (phone !== undefined && typeof phone !== "string") {
    errors.push("Phone must be a string");
  }
  return errors;
}

exports.register = async (req, res, next) => {
  try {
    const { fullName, email, password, phone } = req.body;
    const errors = validateRegistration({ fullName, email, password, phone });
    if (errors.length) {
      return res.status(400).json({ success: false, message: "Validation failed", errors });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail }).select("_id");
    if (existingUser) {
      return res.status(409).json({ success: false, message: "An account with this email already exists" });
    }

    const roles = normalizeRequestedRoles(req.body.roles);
    const user = await User.create({
      fullName: fullName.trim(),
      email: normalizedEmail,
      phone: phone ? phone.trim() : "",
      passwordHash: password,
      roles,
      // platformRole, accountStatus, verificationStatus and verification flags
      // deliberately use trusted schema defaults; public clients cannot set them.
    });

    const token = generateToken(user._id);
    return res.status(201).json({
      success: true,
      message: "Account created successfully",
      token,
      user,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ success: false, message: "An account with this email already exists" });
    }
    return next(error);
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required",
      });
    }

    const user = await User.findOne({ email: email.trim().toLowerCase() }).select("+passwordHash");
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ success: false, message: "Invalid email or password" });
    }

    if (user.accountStatus !== "active") {
      return res.status(403).json({
        success: false,
        message: "This account is not active. Contact platform support.",
      });
    }

    user.lastLogin = new Date();
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token: generateToken(user._id),
      user,
    });
  } catch (error) {
    return next(error);
  }
};

exports.getCurrentUser = async (req, res) => {
  return res.status(200).json({ success: true, user: req.user });
};
