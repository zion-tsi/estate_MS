const crypto = require("crypto");
const mongoose = require("mongoose");
const Viewing = require("../models/Viewing");
const Inquiry = require("../models/Inquiry");
const AgencyMembership = require("../models/AgencyMembership");
const httpError = require("../utils/httpError");
const {
  loadListingContext,
  getAgencyMembership,
  canManageListing,
} = require("../utils/marketplaceAccess");

const ACTIVE_VIEWING_STATUSES = ["requested", "confirmed", "rescheduled"];

function makeViewingNumber() {
  return `VW-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function paginationFrom(query) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  return { page, limit, skip: (page - 1) * limit };
}

function populateViewing(query) {
  return query
    .populate("listingId", "listingNumber title listingType price currency status")
    .populate("propertyId", "propertyCode propertyName propertyType address media")
    .populate("inquiryId", "inquiryNumber status customerName customerEmail customerPhone")
    .populate("agencyId", "name")
    .populate("requesterUserId", "fullName email phone")
    .populate("agentId", "fullName email phone")
    .populate("responsibleUserId", "fullName email phone");
}

function parseSchedule(scheduledAtInput, durationInput) {
  const scheduledAt = new Date(scheduledAtInput);
  if (!scheduledAtInput || Number.isNaN(scheduledAt.getTime())) throw httpError(400, "A valid scheduledAt date is required");
  if (scheduledAt.getTime() < Date.now() + 5 * 60 * 1000) throw httpError(400, "Viewing time must be at least five minutes in the future");
  if (scheduledAt.getTime() > Date.now() + 180 * 24 * 60 * 60 * 1000) throw httpError(400, "Viewing cannot be scheduled more than 180 days ahead");

  const durationMinutes = durationInput === undefined ? 30 : Number(durationInput);
  if (!Number.isInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 180) {
    throw httpError(400, "durationMinutes must be an integer between 15 and 180");
  }
  return {
    scheduledAt,
    durationMinutes,
    endsAt: new Date(scheduledAt.getTime() + durationMinutes * 60 * 1000),
  };
}

async function ensureAgentAvailable(agentId, scheduledAt, endsAt, excludeViewingId = null) {
  if (!agentId) return;
  const filter = {
    agentId,
    status: { $in: ACTIVE_VIEWING_STATUSES },
    scheduledAt: { $lt: endsAt },
    endsAt: { $gt: scheduledAt },
  };
  if (excludeViewingId) filter._id = { $ne: excludeViewingId };
  const conflict = await Viewing.findOne(filter).select("viewingNumber scheduledAt endsAt");
  if (conflict) {
    throw httpError(409, `The assigned agent already has a viewing during this time (${conflict.viewingNumber})`);
  }
}

async function assertCanAccessViewing(user, viewing, inquiry, listing, property) {
  if (viewing.requesterUserId && String(viewing.requesterUserId) === String(user._id)) return "requester";
  if (viewing.agentId && String(viewing.agentId) === String(user._id)) return "staff";
  if (viewing.responsibleUserId && String(viewing.responsibleUserId) === String(user._id)) return "staff";
  if (inquiry.assignedAgentId && String(inquiry.assignedAgentId) === String(user._id)) return "staff";
  if (inquiry.responsibleUserId && String(inquiry.responsibleUserId) === String(user._id)) return "staff";
  if (await canManageListing(user, listing, property)) return "staff";
  throw httpError(403, "You do not have permission to access this viewing");
}

exports.createViewing = async (req, res, next) => {
  try {
    const body = req.body || {};
    if (!mongoose.isValidObjectId(body.inquiryId)) throw httpError(400, "A valid inquiryId is required");
    const inquiry = await Inquiry.findById(body.inquiryId);
    if (!inquiry) throw httpError(404, "Inquiry not found");
    if (["closed", "spam", "converted"].includes(inquiry.status)) {
      throw httpError(409, "A viewing cannot be created for a closed, spam, or converted inquiry");
    }

    const { listing, property } = await loadListingContext(inquiry.listingId, { requirePublished: true });
    const isRequester = inquiry.requesterUserId && String(inquiry.requesterUserId) === String(req.user._id);
    const isStaff = (await canManageListing(req.user, listing, property))
      || String(inquiry.assignedAgentId || "") === String(req.user._id)
      || String(inquiry.responsibleUserId || "") === String(req.user._id);
    if (!isRequester && !isStaff) throw httpError(403, "Only the customer who submitted the inquiry or authorized listing staff can request a viewing");

    const schedule = parseSchedule(body.scheduledAt, body.durationMinutes);
    let agentId = inquiry.assignedAgentId || listing.assignedAgentId || null;

    if (body.agentId !== undefined) {
      if (!isStaff) throw httpError(403, "Customers cannot select the assigned agent");
      if (body.agentId === null || body.agentId === "") {
        agentId = null;
      } else {
        if (!inquiry.agencyId || !mongoose.isValidObjectId(body.agentId)) throw httpError(400, "A valid agency agentId is required");
        const agentMembership = await AgencyMembership.findOne({
          agencyId: inquiry.agencyId,
          userId: body.agentId,
          role: "agent",
          status: "active",
        });
        if (!agentMembership) throw httpError(400, "The selected user must be an active agent in this agency");
        agentId = body.agentId;
      }
    }

    await ensureAgentAvailable(agentId, schedule.scheduledAt, schedule.endsAt);

    const viewing = await Viewing.create({
      viewingNumber: makeViewingNumber(),
      inquiryId: inquiry._id,
      listingId: listing._id,
      propertyId: property._id,
      agencyId: inquiry.agencyId,
      requesterUserId: inquiry.requesterUserId,
      customerName: inquiry.customerName,
      customerEmail: inquiry.customerEmail,
      customerPhone: inquiry.customerPhone,
      agentId,
      responsibleUserId: inquiry.responsibleUserId || (isStaff ? req.user._id : null),
      scheduledAt: schedule.scheduledAt,
      endsAt: schedule.endsAt,
      durationMinutes: schedule.durationMinutes,
      status: "requested",
      customerNote: typeof body.customerNote === "string" ? body.customerNote.trim() : "",
      activities: [{ action: "requested", note: isRequester ? "Customer requested a property viewing" : "Staff proposed a property viewing", performedBy: req.user._id }],
    });

    inquiry.activities.push({ action: "viewing_requested", note: `Viewing ${viewing.viewingNumber} was requested`, performedBy: req.user._id });
    await inquiry.save();

    return res.status(201).json({ success: true, message: "Viewing request created. It must be confirmed by the property contact.", viewing });
  } catch (error) {
    return next(error);
  }
};

exports.getMyViewings = async (req, res, next) => {
  try {
    const { page, limit, skip } = paginationFrom(req.query);
    const filter = { requesterUserId: req.user._id };
    if (req.query.status) filter.status = req.query.status;
    const [viewings, total] = await Promise.all([
      populateViewing(Viewing.find(filter)).sort({ scheduledAt: -1 }).skip(skip).limit(limit),
      Viewing.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, viewings, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

exports.getAssignedViewings = async (req, res, next) => {
  try {
    const { page, limit, skip } = paginationFrom(req.query);
    const filter = { $or: [{ agentId: req.user._id }, { responsibleUserId: req.user._id }] };
    if (req.query.status) filter.status = req.query.status;
    const [viewings, total] = await Promise.all([
      populateViewing(Viewing.find(filter)).sort({ scheduledAt: 1 }).skip(skip).limit(limit),
      Viewing.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, viewings, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

exports.getAgencyViewings = async (req, res, next) => {
  try {
    const { agencyId } = req.params;
    if (!mongoose.isValidObjectId(agencyId)) throw httpError(400, "Invalid agency ID");
    const membership = await getAgencyMembership(req.user, agencyId);
    if (!membership && req.user.platformRole !== "admin") throw httpError(403, "You are not an active member of this agency");

    const filter = { agencyId };
    if (membership && membership.role === "agent") filter.agentId = req.user._id;
    if (req.query.status) filter.status = req.query.status;
    const { page, limit, skip } = paginationFrom(req.query);
    const [viewings, total] = await Promise.all([
      populateViewing(Viewing.find(filter)).sort({ scheduledAt: 1 }).skip(skip).limit(limit),
      Viewing.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, viewings, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

exports.updateViewingStatus = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.viewingId)) throw httpError(400, "Invalid viewing ID");
    const viewing = await Viewing.findById(req.params.viewingId);
    if (!viewing) throw httpError(404, "Viewing not found");
    const inquiry = await Inquiry.findById(viewing.inquiryId);
    if (!inquiry) throw httpError(404, "Associated inquiry not found");
    const { listing, property } = await loadListingContext(viewing.listingId);
    const side = await assertCanAccessViewing(req.user, viewing, inquiry, listing, property);

    const body = req.body || {};
    const nextStatus = body.status;
    const terminal = ["completed", "cancelled", "no_show"].includes(viewing.status);
    if (terminal) throw httpError(409, "This viewing is already closed and cannot be changed");

    if (side === "requester") {
      if (nextStatus !== "cancelled") throw httpError(403, "Customers can only cancel their own viewing requests");
      if (viewing.status === "completed" || viewing.status === "no_show") throw httpError(409, "This viewing can no longer be cancelled");
      viewing.cancellationReason = typeof body.cancellationReason === "string" ? body.cancellationReason.trim().slice(0, 500) : "Cancelled by customer";
    } else {
      const allowedStaffStatuses = ["confirmed", "rescheduled", "cancelled", "completed", "no_show"];
      if (!allowedStaffStatuses.includes(nextStatus)) throw httpError(400, `Staff status must be one of: ${allowedStaffStatuses.join(", ")}`);

      if (nextStatus === "confirmed" && !["requested", "rescheduled"].includes(viewing.status)) {
        throw httpError(409, "Only requested or rescheduled viewings can be confirmed");
      }
      if (["completed", "no_show"].includes(nextStatus) && !["confirmed", "rescheduled"].includes(viewing.status)) {
        throw httpError(409, "Only confirmed viewings can be completed or marked as no-show");
      }
      if (nextStatus === "rescheduled") {
        const schedule = parseSchedule(body.scheduledAt, body.durationMinutes === undefined ? viewing.durationMinutes : body.durationMinutes);
        await ensureAgentAvailable(viewing.agentId, schedule.scheduledAt, schedule.endsAt, viewing._id);
        viewing.scheduledAt = schedule.scheduledAt;
        viewing.endsAt = schedule.endsAt;
        viewing.durationMinutes = schedule.durationMinutes;
      }
      if (nextStatus === "cancelled") {
        viewing.cancellationReason = typeof body.cancellationReason === "string" ? body.cancellationReason.trim().slice(0, 500) : "Cancelled by property representative";
      }
      if (body.staffNote !== undefined) {
        if (typeof body.staffNote !== "string" || body.staffNote.length > 1200) throw httpError(400, "staffNote must be a string of at most 1200 characters");
        viewing.staffNote = body.staffNote.trim();
      }
      if (body.feedback !== undefined) {
        if (typeof body.feedback !== "string" || body.feedback.length > 1500) throw httpError(400, "feedback must be a string of at most 1500 characters");
        viewing.feedback = body.feedback.trim();
      }
    }

    const previousStatus = viewing.status;
    viewing.status = nextStatus;
    viewing.activities.push({
      action: nextStatus,
      note: typeof body.note === "string" ? body.note.trim().slice(0, 1000) : `Viewing status changed from ${previousStatus} to ${nextStatus}`,
      performedBy: req.user._id,
    });
    await viewing.save();

    if (nextStatus === "confirmed" || nextStatus === "rescheduled") {
      if (!["closed", "spam", "converted"].includes(inquiry.status)) inquiry.status = "viewing_scheduled";
    }
    inquiry.activities.push({ action: "status_changed", note: `Viewing ${viewing.viewingNumber} status changed to ${nextStatus}`, performedBy: req.user._id });
    await inquiry.save();

    return res.status(200).json({ success: true, message: "Viewing updated successfully", viewing });
  } catch (error) {
    return next(error);
  }
};
