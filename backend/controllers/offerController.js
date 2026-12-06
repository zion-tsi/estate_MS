const crypto = require("crypto");
const mongoose = require("mongoose");
const Offer = require("../models/Offer");
const Inquiry = require("../models/Inquiry");
const Listing = require("../models/Listing");
const httpError = require("../utils/httpError");
const {
  loadListingContext,
  getAgencyMembership,
  canManageListing,
} = require("../utils/marketplaceAccess");

function makeOfferNumber() {
  return `OFR-${Date.now()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function paginationFrom(query) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  return { page, limit, skip: (page - 1) * limit };
}

function populateOffer(query) {
  return query
    .populate("listingId", "listingNumber title listingType price currency rentPeriod status")
    .populate("propertyId", "propertyCode propertyName propertyType address media")
    .populate("inquiryId", "inquiryNumber status")
    .populate("agencyId", "name")
    .populate("buyerId", "fullName email phone")
    .populate("recipientUserId", "fullName email phone")
    .populate("lastActionBy", "fullName email");
}

async function determineActorSide(user, offer, listing, property) {
  if (String(offer.buyerId) === String(user._id)) return "buyer";
  if (offer.recipientUserId && String(offer.recipientUserId) === String(user._id)) return "seller";
  if (await canManageListing(user, listing, property)) return "seller";
  throw httpError(403, "You are not a participant authorized to access this offer");
}

async function loadOfferContext(offerId) {
  if (!mongoose.isValidObjectId(offerId)) throw httpError(400, "Invalid offer ID");
  const offer = await Offer.findById(offerId);
  if (!offer) throw httpError(404, "Offer not found");
  const { listing, property } = await loadListingContext(offer.listingId);
  return { offer, listing, property };
}

async function ensureListingCanBeNegotiated(listing, offer) {
  const unavailable = listing.status !== "published"
    || Boolean(listing.acceptedOfferId)
    || (listing.expiresAt && listing.expiresAt <= new Date());
  if (!unavailable) return;
  if (offer && ["submitted", "countered"].includes(offer.status)) {
    offer.status = "expired";
    offer.negotiationHistory.push({
      action: "expired",
      amount: offer.amount,
      message: "Listing is no longer available for negotiation",
      actorSide: "system",
    });
    await offer.save();
  }
  throw httpError(409, "The listing is no longer accepting offers");
}

async function ensureOfferIsOpen(offer) {
  if (["accepted", "rejected", "withdrawn", "expired"].includes(offer.status)) {
    throw httpError(409, `This offer is already ${offer.status}`);
  }
  if (offer.expiresAt <= new Date()) {
    offer.status = "expired";
    offer.negotiationHistory.push({
      action: "expired",
      amount: offer.amount,
      message: "Offer expired automatically",
      actorSide: "system",
    });
    await offer.save();
    throw httpError(409, "This offer has expired");
  }
}

function validateAmount(value) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000000000) {
    throw httpError(400, "amount must be a positive number no greater than 1,000,000,000,000 ETB");
  }
  return amount;
}

exports.createOffer = async (req, res, next) => {
  try {
    if (!req.user.roles.includes("buyer")) throw httpError(403, "A buyer account is required to submit an offer");
    const body = req.body || {};
    const { listing, property } = await loadListingContext(body.listingId, { requirePublished: true });

    if (await canManageListing(req.user, listing, property)) {
      throw httpError(400, "You cannot submit an offer on a listing you manage");
    }
    if (listing.acceptedOfferId) throw httpError(409, "An offer has already been accepted for this listing; it is awaiting transaction paperwork");

    const amount = validateAmount(body.amount);
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (message.length > 1500) throw httpError(400, "message cannot exceed 1500 characters");

    let inquiry = null;
    if (body.inquiryId !== undefined && body.inquiryId !== null && body.inquiryId !== "") {
      if (!mongoose.isValidObjectId(body.inquiryId)) throw httpError(400, "Invalid inquiryId");
      inquiry = await Inquiry.findById(body.inquiryId);
      if (!inquiry || String(inquiry.listingId) !== String(listing._id)) throw httpError(400, "The inquiry does not belong to this listing");
      if (!inquiry.requesterUserId || String(inquiry.requesterUserId) !== String(req.user._id)) {
        throw httpError(403, "The offer must reference an inquiry submitted by your account");
      }
      if (["closed", "spam", "converted"].includes(inquiry.status)) throw httpError(409, "You cannot make an offer through a closed inquiry");
    }

    let proposedMoveInDate = null;
    let leaseDurationMonths = null;
    if (listing.listingType === "rent") {
      if (body.proposedMoveInDate) {
        proposedMoveInDate = new Date(body.proposedMoveInDate);
        if (Number.isNaN(proposedMoveInDate.getTime()) || proposedMoveInDate < new Date()) {
          throw httpError(400, "proposedMoveInDate must be a valid future date");
        }
      }
      if (body.leaseDurationMonths !== undefined && body.leaseDurationMonths !== null && body.leaseDurationMonths !== "") {
        leaseDurationMonths = Number(body.leaseDurationMonths);
        if (!Number.isInteger(leaseDurationMonths) || leaseDurationMonths < 1 || leaseDurationMonths > 600) {
          throw httpError(400, "leaseDurationMonths must be an integer between 1 and 600");
        }
      }
    } else if (body.proposedMoveInDate !== undefined || body.leaseDurationMonths !== undefined) {
      throw httpError(400, "Move-in date and lease duration apply only to rental listings");
    }

    // Expire stale offers before checking for an existing open offer from this buyer.
    const staleOffers = await Offer.find({
      listingId: listing._id,
      buyerId: req.user._id,
      status: { $in: ["submitted", "countered"] },
      expiresAt: { $lte: new Date() },
    });
    for (const staleOffer of staleOffers) {
      staleOffer.status = "expired";
      staleOffer.negotiationHistory.push({
        action: "expired",
        amount: staleOffer.amount,
        message: "Offer expired automatically",
        actorSide: "system",
      });
      await staleOffer.save();
    }
    const existingOpenOffer = await Offer.findOne({
      listingId: listing._id,
      buyerId: req.user._id,
      status: { $in: ["submitted", "countered"] },
      expiresAt: { $gt: new Date() },
    }).select("offerNumber");
    if (existingOpenOffer) throw httpError(409, `You already have an open offer for this listing (${existingOpenOffer.offerNumber}). Counter or withdraw it first.`);

    const recipientUserId = inquiry && inquiry.assignedAgentId
      ? inquiry.assignedAgentId
      : (listing.assignedAgentId || (!listing.agencyId ? (property.ownerUserId || property.createdBy) : null));

    const offer = await Offer.create({
      offerNumber: makeOfferNumber(),
      listingId: listing._id,
      propertyId: property._id,
      inquiryId: inquiry ? inquiry._id : null,
      agencyId: listing.agencyId,
      buyerId: req.user._id,
      recipientUserId,
      listingType: listing.listingType,
      rentPeriod: listing.listingType === "rent" ? listing.rentPeriod : null,
      amount,
      proposedMoveInDate,
      leaseDurationMonths,
      message,
      status: "submitted",
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      lastActionBy: req.user._id,
      lastActionSide: "buyer",
      negotiationHistory: [{ action: "submitted", amount, message: message || "Initial offer submitted", actorUserId: req.user._id, actorSide: "buyer" }],
    });

    if (inquiry) {
      inquiry.status = "offer_submitted";
      inquiry.activities.push({ action: "offer_submitted", note: `Offer ${offer.offerNumber} submitted`, performedBy: req.user._id });
      await inquiry.save();
    }

    return res.status(201).json({ success: true, message: "Offer submitted successfully", offer });
  } catch (error) {
    return next(error);
  }
};

exports.getMyOffers = async (req, res, next) => {
  try {
    const { page, limit, skip } = paginationFrom(req.query);
    const filter = { buyerId: req.user._id };
    if (req.query.status) filter.status = req.query.status;
    const [offers, total] = await Promise.all([
      populateOffer(Offer.find(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Offer.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, offers, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

exports.getReceivedOffers = async (req, res, next) => {
  try {
    const memberships = await require("../models/AgencyMembership").find({
      userId: req.user._id,
      status: "active",
      role: { $in: ["owner", "manager"] },
    }).select("agencyId");
    const agencyIds = memberships.map((membership) => membership.agencyId);
    const orFilters = [{ recipientUserId: req.user._id }];
    if (agencyIds.length) orFilters.push({ agencyId: { $in: agencyIds } });

    const filter = { $or: orFilters };
    if (req.query.status) filter.status = req.query.status;
    const { page, limit, skip } = paginationFrom(req.query);
    const [offers, total] = await Promise.all([
      populateOffer(Offer.find(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Offer.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, offers, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

exports.getAgencyOffers = async (req, res, next) => {
  try {
    const { agencyId } = req.params;
    if (!mongoose.isValidObjectId(agencyId)) throw httpError(400, "Invalid agency ID");
    const membership = await getAgencyMembership(req.user, agencyId);
    if (!membership && req.user.platformRole !== "admin") throw httpError(403, "You are not an active member of this agency");

    const filter = { agencyId };
    if (membership && membership.role === "agent") filter.recipientUserId = req.user._id;
    if (req.query.status) filter.status = req.query.status;
    const { page, limit, skip } = paginationFrom(req.query);
    const [offers, total] = await Promise.all([
      populateOffer(Offer.find(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Offer.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, offers, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

exports.getOffer = async (req, res, next) => {
  try {
    const { offer, listing, property } = await loadOfferContext(req.params.offerId);
    await determineActorSide(req.user, offer, listing, property);
    await offer.populate([
      { path: "listingId", select: "listingNumber title listingType price currency rentPeriod status" },
      { path: "propertyId", select: "propertyCode propertyName propertyType address media" },
      { path: "inquiryId", select: "inquiryNumber status" },
      { path: "agencyId", select: "name" },
      { path: "buyerId", select: "fullName email phone" },
      { path: "recipientUserId", select: "fullName email phone" },
      { path: "lastActionBy", select: "fullName email" },
      { path: "negotiationHistory.actorUserId", select: "fullName" },
    ]);
    return res.status(200).json({ success: true, offer });
  } catch (error) {
    return next(error);
  }
};

exports.counterOffer = async (req, res, next) => {
  try {
    const { offer, listing, property } = await loadOfferContext(req.params.offerId);
    await ensureListingCanBeNegotiated(listing, offer);
    await ensureOfferIsOpen(offer);
    const actorSide = await determineActorSide(req.user, offer, listing, property);
    if (actorSide === offer.lastActionSide) throw httpError(409, "It is the other party's turn to respond to this offer");

    const amount = validateAmount(req.body && req.body.amount);
    const message = typeof (req.body && req.body.message) === "string" ? req.body.message.trim() : "";
    if (message.length > 1500) throw httpError(400, "message cannot exceed 1500 characters");

    const updatedOffer = await Offer.findOneAndUpdate(
      {
        _id: offer._id,
        status: { $in: ["submitted", "countered"] },
        lastActionSide: offer.lastActionSide,
        expiresAt: { $gt: new Date() },
      },
      {
        $set: { amount, status: "countered", lastActionBy: req.user._id, lastActionSide: actorSide, respondedAt: new Date() },
        $push: { negotiationHistory: { action: "countered", amount, message, actorUserId: req.user._id, actorSide } },
      },
      { new: true, runValidators: true }
    );
    if (!updatedOffer) throw httpError(409, "This offer changed while you were responding. Refresh it and try again.");
    return res.status(200).json({ success: true, message: "Counter-offer submitted", offer: updatedOffer });
  } catch (error) {
    return next(error);
  }
};

exports.respondToOffer = async (req, res, next) => {
  try {
    const { offer, listing, property } = await loadOfferContext(req.params.offerId);
    await ensureListingCanBeNegotiated(listing, offer);
    await ensureOfferIsOpen(offer);
    const actorSide = await determineActorSide(req.user, offer, listing, property);
    if (actorSide === offer.lastActionSide) throw httpError(409, "It is the other party's turn to respond to this offer");

    const decision = req.body && req.body.decision;
    if (!["accept", "reject"].includes(decision)) throw httpError(400, "decision must be either accept or reject");
    const action = decision === "accept" ? "accepted" : "rejected";
    const message = typeof (req.body && req.body.message) === "string" ? req.body.message.trim() : "";
    if (message.length > 1500) throw httpError(400, "message cannot exceed 1500 characters");

    let listingReserved = false;
    if (action === "accepted") {
      // Atomically ensure that only one offer can be accepted for this listing.
      const reservation = await Listing.findOneAndUpdate(
        { _id: listing._id, status: "published", acceptedOfferId: null },
        { $set: { acceptedOfferId: offer._id } },
        { new: true }
      );
      if (!reservation) {
        throw httpError(409, "Another offer has already been accepted for this listing, or the listing is no longer available");
      }
      listingReserved = true;
    }

    let updatedOffer;
    try {
      updatedOffer = await Offer.findOneAndUpdate(
        {
          _id: offer._id,
          status: { $in: ["submitted", "countered"] },
          lastActionSide: offer.lastActionSide,
          expiresAt: { $gt: new Date() },
        },
        {
          $set: { status: action, lastActionBy: req.user._id, lastActionSide: actorSide, respondedAt: new Date() },
          $push: { negotiationHistory: { action, amount: offer.amount, message, actorUserId: req.user._id, actorSide } },
        },
        { new: true, runValidators: true }
      );
      if (!updatedOffer) throw httpError(409, "This offer changed while you were responding. Refresh it and try again.");
    } catch (saveError) {
      if (listingReserved) {
        await Listing.updateOne({ _id: listing._id, acceptedOfferId: offer._id }, { $set: { acceptedOfferId: null } });
      }
      throw saveError;
    }

    if (action === "accepted") {
      const otherOpenOffers = await Offer.find({
        listingId: listing._id,
        _id: { $ne: offer._id },
        status: { $in: ["submitted", "countered"] },
      });
      for (const otherOffer of otherOpenOffers) {
        otherOffer.status = "expired";
        otherOffer.negotiationHistory.push({
          action: "expired",
          amount: otherOffer.amount,
          message: `Listing is reserved by accepted offer ${offer.offerNumber}`,
          actorSide: "system",
        });
        await otherOffer.save();
      }
    }

    if (action === "accepted" && updatedOffer.inquiryId) {
      const inquiry = await Inquiry.findById(updatedOffer.inquiryId);
      if (inquiry && !["closed", "spam"].includes(inquiry.status)) {
        inquiry.status = "converted";
        inquiry.activities.push({ action: "status_changed", note: `Offer ${updatedOffer.offerNumber} was accepted`, performedBy: req.user._id });
        await inquiry.save();
      }
    }

    return res.status(200).json({ success: true, message: `Offer ${action}`, offer: updatedOffer });
  } catch (error) {
    return next(error);
  }
};

exports.withdrawOffer = async (req, res, next) => {
  try {
    const { offer } = await loadOfferContext(req.params.offerId);
    if (String(offer.buyerId) !== String(req.user._id)) throw httpError(403, "Only the buyer who submitted this offer can withdraw it");
    await ensureOfferIsOpen(offer);
    const message = typeof (req.body && req.body.message) === "string" ? req.body.message.trim() : "Offer withdrawn by buyer";
    const updatedOffer = await Offer.findOneAndUpdate(
      { _id: offer._id, buyerId: req.user._id, status: { $in: ["submitted", "countered"] }, expiresAt: { $gt: new Date() } },
      {
        $set: { status: "withdrawn", lastActionBy: req.user._id, lastActionSide: "buyer", respondedAt: new Date() },
        $push: { negotiationHistory: { action: "withdrawn", amount: offer.amount, message: message.slice(0, 1500), actorUserId: req.user._id, actorSide: "buyer" } },
      },
      { new: true, runValidators: true }
    );
    if (!updatedOffer) throw httpError(409, "This offer changed or expired while you were withdrawing it. Refresh and try again.");
    return res.status(200).json({ success: true, message: "Offer withdrawn", offer: updatedOffer });
  } catch (error) {
    return next(error);
  }
};
