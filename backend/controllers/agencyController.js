const Agency = require("../models/Agency");
const AgencyMembership = require("../models/AgencyMembership");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanAddress(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return {};
  const allowed = ["country", "region", "city", "subCity", "woreda", "kebele", "street"];
  const result = {};
  for (const key of allowed) {
    if (typeof input[key] === "string") result[key] = input[key].trim();
  }
  return result;
}

exports.createAgency = async (req, res, next) => {
  let createdAgency;
  try {
    const body = req.body || {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";

    const errors = [];
    if (name.length < 2) errors.push("Agency name must contain at least 2 characters");
    if (!EMAIL_PATTERN.test(email)) errors.push("A valid agency email is required");
    if (!phone) errors.push("Agency phone number is required");
    if (body.licenseNumber !== undefined && typeof body.licenseNumber !== "string") {
      errors.push("License number must be a string");
    }
    if (errors.length) {
      return res.status(400).json({ success: false, message: "Validation failed", errors });
    }

    const agencyData = {
      name,
      legalName: typeof body.legalName === "string" ? body.legalName.trim() : "",
      description: typeof body.description === "string" ? body.description.trim() : "",
      email,
      phone,
      website: typeof body.website === "string" ? body.website.trim() : "",
      licenseNumber: typeof body.licenseNumber === "string" && body.licenseNumber.trim()
        ? body.licenseNumber.trim()
        : undefined,
      address: cleanAddress(body.address),
      createdBy: req.user._id,
      // New agencies must be verified by a platform administrator before they are trusted.
      verificationStatus: "pending",
      status: "active",
    };

    createdAgency = await Agency.create(agencyData);

    try {
      await AgencyMembership.create({
        agencyId: createdAgency._id,
        userId: req.user._id,
        role: "owner",
        status: "active",
        acceptedAt: new Date(),
      });
    } catch (membershipError) {
      // Compensating cleanup: standalone local MongoDB may not support transactions.
      await Agency.deleteOne({ _id: createdAgency._id });
      throw membershipError;
    }

    return res.status(201).json({
      success: true,
      message: "Agency created. It is awaiting platform verification.",
      agency: createdAgency,
      membership: {
        role: "owner",
        status: "active",
      },
    });
  } catch (error) {
    return next(error);
  }
};

exports.getMyAgencies = async (req, res, next) => {
  try {
    const memberships = await AgencyMembership.find({
      userId: req.user._id,
      status: "active",
    })
      .populate("agencyId")
      .sort({ createdAt: -1 });

    return res.status(200).json({ success: true, agencies: memberships });
  } catch (error) {
    return next(error);
  }
};

exports.getAgency = async (req, res) => {
  return res.status(200).json({
    success: true,
    agency: req.agency,
    membership: req.agencyMembership,
  });
};

exports.updateAgency = async (req, res, next) => {
  try {
    const body = req.body || {};
    const allowedFields = ["name", "legalName", "description", "email", "phone", "website", "licenseNumber", "logoUrl", "address", "isPublicProfile"];

    for (const field of allowedFields) {
      if (body[field] === undefined) continue;

      if (["name", "legalName", "description", "email", "phone", "website", "licenseNumber", "logoUrl"].includes(field)) {
        if (typeof body[field] !== "string") {
          return res.status(400).json({ success: false, message: `${field} must be a string` });
        }
        req.agency[field] = body[field].trim();
      } else if (field === "address") {
        req.agency.address = cleanAddress(body.address);
      } else if (field === "isPublicProfile") {
        if (typeof body.isPublicProfile !== "boolean") {
          return res.status(400).json({ success: false, message: "isPublicProfile must be a boolean" });
        }
        req.agency.isPublicProfile = body.isPublicProfile;
      }
    }

    if (body.email !== undefined) {
      req.agency.email = req.agency.email.toLowerCase();
      if (!EMAIL_PATTERN.test(req.agency.email)) {
        return res.status(400).json({ success: false, message: "Enter a valid agency email address" });
      }
    }
    if (body.name !== undefined && req.agency.name.length < 2) {
      return res.status(400).json({ success: false, message: "Agency name must contain at least 2 characters" });
    }

    // Changing the license details invalidates a previous verification decision.
    if (body.licenseNumber !== undefined) {
      req.agency.verificationStatus = "pending";
      req.agency.verificationNote = "License details updated; re-verification is required.";
      req.agency.verifiedBy = null;
      req.agency.verifiedAt = null;
    }

    await req.agency.save();
    return res.status(200).json({ success: true, message: "Agency updated successfully", agency: req.agency });
  } catch (error) {
    return next(error);
  }
};
