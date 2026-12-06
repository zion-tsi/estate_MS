const crypto = require("crypto");
const mongoose = require("mongoose");
const Inquiry = require("../models/Inquiry");
const AgencyMembership = require("../models/AgencyMembership");
const httpError = require("../utils/httpError");
const {
  loadListingContext,
  getAgencyMembership,
  canManageListing,
  assertCanManageListing,
} = require("../utils/marketplaceAccess");

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INQUIRY_STATUSES = ["new", "contacted", "viewing_scheduled", "offer_submitted", "converted", "closed", "spam"];

function makeInquiryNumber() {
  return `INQ-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function paginationFrom(query) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  return { page, limit, skip: (page - 1) * limit };
}

function populateInquiry(query) {
  return query
    .populate("listingId", "listingNumber title listingType price currency status assignedAgentId")
    .populate("propertyId", "propertyCode propertyName propertyType address media")
    .populate("agencyId", "name logoUrl phone email")
    .populate("requesterUserId", "fullName email phone")
    .populate("assignedAgentId", "fullName email phone profile.avatarUrl")
    .populate("responsibleUserId", "fullName email phone");
}

async function populateInquiryDocument(inquiry) {
  await inquiry.populate([
    { path: "listingId", select: "listingNumber title listingType price currency status assignedAgentId" },
    { path: "propertyId", select: "propertyCode propertyName propertyType address media" },
    { path: "agencyId", select: "name logoUrl phone email" },
    { path: "requesterUserId", select: "fullName email phone" },
    { path: "assignedAgentId", select: "fullName email phone profile.avatarUrl" },
    { path: "responsibleUserId", select: "fullName email phone" },
  ]);
  return inquiry;
}

async function assertInquiryAccess(user, inquiry, listing, property) {
  if (inquiry.requesterUserId && String(inquiry.requesterUserId) === String(user._id)) return "requester";
  if (inquiry.assignedAgentId && String(inquiry.assignedAgentId) === String(user._id)) return "staff";
  if (inquiry.responsibleUserId && String(inquiry.responsibleUserId) === String(user._id)) return "staff";
  if (await canManageListing(user, listing, property)) return "staff";
  throw httpError(403, "You do not have permission to access this inquiry");
}

exports.createInquiry = async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const { listing, property } = await loadListingContext(body.listingId, { requirePublished: true });

    if (req.user && !req.user.roles.includes("buyer")) {
      throw httpError(403, "Your account cannot submit marketplace inquiries");
    }
    if (req.user && await canManageListing(req.user, listing, property)) {
      throw httpError(400, "You cannot submit an inquiry on a listing you manage");
    }

    const customerName = typeof body.customerName === "string" ? body.customerName.trim() : (req.user ? req.user.fullName : "");
    const customerEmail = typeof body.customerEmail === "string" ? body.customerEmail.trim().toLowerCase() : (req.user ? req.user.email : "");
    const customerPhone = typeof body.customerPhone === "string" ? body.customerPhone.trim() : (req.user ? req.user.phone : "");
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const inquiryType = typeof body.inquiryType === "string"
      ? body.inquiryType.trim().toLowerCase()
      : (listing.listingType === "sale" ? "purchase" : "rental");
    const contactPreference = typeof body.contactPreference === "string" ? body.contactPreference.trim().toLowerCase() : "phone";
    const source = typeof body.source === "string" ? body.source.trim().toLowerCase() : "marketplace";

    const errors = [];
    if (customerName.length < 2 || customerName.length > 120) errors.push("customerName must contain 2 to 120 characters");
    if (!EMAIL_PATTERN.test(customerEmail)) errors.push("A valid customerEmail is required");
    if (!customerPhone || customerPhone.length > 30) errors.push("A valid customerPhone is required");
    if (message.length < 10 || message.length > 2500) errors.push("message must contain 10 to 2500 characters");
    if (!["general", "purchase", "rental"].includes(inquiryType)) errors.push("inquiryType must be general, purchase, or rental");
    if (!["phone", "email", "whatsapp"].includes(contactPreference)) errors.push("contactPreference must be phone, email, or whatsapp");
    if (!["marketplace", "agent", "referral", "other"].includes(source)) errors.push("source must be marketplace, agent, referral, or other");
    if (inquiryType === "purchase" && listing.listingType !== "sale") errors.push("Purchase inquiries can only be submitted for sale listings");
    if (inquiryType === "rental" && listing.listingType !== "rent") errors.push("Rental inquiries can only be submitted for rental listings");
    if (errors.length) return res.status(400).json({ success: false, message: "Validation failed", errors });

    // Avoid repeated accidental submissions from the same contact for the same listing.
    const duplicateSince = new Date(Date.now() - 2 * 60 * 1000);
    const duplicate = await Inquiry.findOne({
      listingId: listing._id,
      customerEmail,
      createdAt: { $gte: duplicateSince },
      status: { $nin: ["closed", "spam"] },
    }).select("_id inquiryNumber");
    if (duplicate) {
      throw httpError(409, `An inquiry was recently submitted for this listing (reference ${duplicate.inquiryNumber})`);
    }

    const responsibleUserId = listing.assignedAgentId || (!listing.agencyId ? (property.ownerUserId || property.createdBy) : null);
    const inquiry = await Inquiry.create({
      inquiryNumber: makeInquiryNumber(),
      listingId: listing._id,
      propertyId: property._id,
      agencyId: listing.agencyId,
      requesterUserId: req.user ? req.user._id : null,
      customerName,
      customerEmail,
      customerPhone,
      message,
      inquiryType,
      contactPreference,
      source,
      assignedAgentId: listing.assignedAgentId || null,
      responsibleUserId,
      status: "new",
      activities: [{ action: "created", note: "Customer submitted an inquiry", performedBy: req.user ? req.user._id : null }],
    });

    return res.status(201).json({
      success: true,
      message: "Your inquiry has been sent to the property contact",
      inquiry: {
        _id: inquiry._id,
        inquiryNumber: inquiry.inquiryNumber,
        listingId: inquiry.listingId,
        status: inquiry.status,
        createdAt: inquiry.createdAt,
      },
    });
  } catch (error) {
    return next(error);
  }
};

exports.getMyInquiries = async (req, res, next) => {
  try {
    const { page, limit, skip } = paginationFrom(req.query);
    const filter = { requesterUserId: req.user._id };
    if (req.query.status) {
      if (!INQUIRY_STATUSES.includes(req.query.status)) throw httpError(400, "Invalid inquiry status filter");
      filter.status = req.query.status;
    }
    const [inquiries, total] = await Promise.all([
      populateInquiry(Inquiry.find(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Inquiry.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, inquiries, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

exports.getAssignedInquiries = async (req, res, next) => {
  try {
    const { page, limit, skip } = paginationFrom(req.query);
    const filter = { $or: [{ assignedAgentId: req.user._id }, { responsibleUserId: req.user._id }] };
    if (req.query.status) {
      if (!INQUIRY_STATUSES.includes(req.query.status)) throw httpError(400, "Invalid inquiry status filter");
      filter.status = req.query.status;
    }
    const [inquiries, total] = await Promise.all([
      populateInquiry(Inquiry.find(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Inquiry.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, inquiries, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

exports.getAgencyInquiries = async (req, res, next) => {
  try {
    const { agencyId } = req.params;
    if (!mongoose.isValidObjectId(agencyId)) throw httpError(400, "Invalid agency ID");
    const membership = await getAgencyMembership(req.user, agencyId);
    if (!membership && req.user.platformRole !== "admin") throw httpError(403, "You are not an active member of this agency");

    const filter = { agencyId };
    if (membership && membership.role === "agent") filter.assignedAgentId = req.user._id;
    if (req.query.status) {
      if (!INQUIRY_STATUSES.includes(req.query.status)) throw httpError(400, "Invalid inquiry status filter");
      filter.status = req.query.status;
    }
    const { page, limit, skip } = paginationFrom(req.query);
    const [inquiries, total] = await Promise.all([
      populateInquiry(Inquiry.find(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Inquiry.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, inquiries, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

exports.getInquiry = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.inquiryId)) throw httpError(400, "Invalid inquiry ID");
    const inquiry = await Inquiry.findById(req.params.inquiryId);
    if (!inquiry) throw httpError(404, "Inquiry not found");
    const { listing, property } = await loadListingContext(inquiry.listingId);
    const accessSide = await assertInquiryAccess(req.user, inquiry, listing, property);
    await populateInquiryDocument(inquiry);
    // Internal staff notes must never be exposed to the customer-facing requester.
    if (accessSide === "requester") {
      inquiry.activities = inquiry.activities.filter((activity) => activity.action !== "note");
    }
    return res.status(200).json({ success: true, inquiry });
  } catch (error) {
    return next(error);
  }
};

exports.assignInquiry = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.inquiryId)) throw httpError(400, "Invalid inquiry ID");
    const inquiry = await Inquiry.findById(req.params.inquiryId);
    if (!inquiry) throw httpError(404, "Inquiry not found");
    const { listing, property } = await loadListingContext(inquiry.listingId);
    await assertCanManageListing(req.user, listing, property);

    if (!inquiry.agencyId) throw httpError(400, "Direct seller inquiries cannot be assigned to agency agents");
    const requesterMembership = await getAgencyMembership(req.user, inquiry.agencyId);
    if (req.user.platformRole !== "admin" && (!requesterMembership || !["owner", "manager"].includes(requesterMembership.role))) {
      throw httpError(403, "Only an agency owner or manager can assign inquiries");
    }

    const body = req.body || {};
    const agentId = body.agentId;
    if (agentId === null || agentId === "") {
      inquiry.assignedAgentId = null;
      inquiry.responsibleUserId = null;
      inquiry.activities.push({ action: "unassigned", note: "Inquiry was unassigned", performedBy: req.user._id });
    } else {
      if (!mongoose.isValidObjectId(agentId)) throw httpError(400, "A valid agentId is required");
      const agentMembership = await AgencyMembership.findOne({
        agencyId: inquiry.agencyId,
        userId: agentId,
        role: "agent",
        status: "active",
      });
      if (!agentMembership) throw httpError(400, "The selected user must be an active agent in this agency");
      inquiry.assignedAgentId = agentId;
      inquiry.responsibleUserId = agentId;
      inquiry.activities.push({ action: "assigned", note: "Inquiry assigned to an agency agent", performedBy: req.user._id });
    }

    await inquiry.save();
    return res.status(200).json({ success: true, message: "Inquiry assignment updated", inquiry });
  } catch (error) {
    return next(error);
  }
};

exports.updateInquiryStatus = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.inquiryId)) throw httpError(400, "Invalid inquiry ID");
    const inquiry = await Inquiry.findById(req.params.inquiryId);
    if (!inquiry) throw httpError(404, "Inquiry not found");
    const { listing, property } = await loadListingContext(inquiry.listingId);
    const side = await assertInquiryAccess(req.user, inquiry, listing, property);
    const newStatus = req.body && req.body.status;

    if (side === "requester") {
      if (newStatus !== "closed" || ["converted", "closed", "spam"].includes(inquiry.status)) {
        throw httpError(403, "Customers can only close their own open inquiry");
      }
    } else if (!["contacted", "closed", "spam"].includes(newStatus)) {
      throw httpError(400, "Staff can set inquiry status to contacted, closed, or spam; viewing and offer statuses update automatically");
    }

    const previousStatus = inquiry.status;
    inquiry.status = newStatus;
    if (newStatus === "contacted") inquiry.lastContactedAt = new Date();
    if (["closed", "spam"].includes(newStatus)) inquiry.closedAt = new Date();
    inquiry.activities.push({
      action: "status_changed",
      note: `Inquiry status changed from ${previousStatus} to ${newStatus}`,
      performedBy: req.user._id,
    });
    await inquiry.save();
    return res.status(200).json({ success: true, message: "Inquiry status updated", inquiry });
  } catch (error) {
    return next(error);
  }
};

exports.addInquiryNote = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.inquiryId)) throw httpError(400, "Invalid inquiry ID");
    const inquiry = await Inquiry.findById(req.params.inquiryId);
    if (!inquiry) throw httpError(404, "Inquiry not found");
    const { listing, property } = await loadListingContext(inquiry.listingId);
    if (!(await canManageListing(req.user, listing, property)) && String(inquiry.assignedAgentId || "") !== String(req.user._id)) {
      throw httpError(403, "Only authorized listing staff can add internal notes");
    }
    const note = typeof (req.body && req.body.note) === "string" ? req.body.note.trim() : "";
    if (note.length < 2 || note.length > 1000) throw httpError(400, "note must contain 2 to 1000 characters");
    inquiry.activities.push({ action: "note", note, performedBy: req.user._id });
    await inquiry.save();
    return res.status(201).json({ success: true, message: "Internal note added", inquiry });
  } catch (error) {
    return next(error);
  }
};
