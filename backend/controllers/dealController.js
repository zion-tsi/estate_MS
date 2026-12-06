const mongoose = require("mongoose");
const Deal = require("../models/Deal");
const Offer = require("../models/Offer");
const Contract = require("../models/Contract");
const Listing = require("../models/Listing");
const AgencyMembership = require("../models/AgencyMembership");
const httpError = require("../utils/httpError");
const { makeNumber, paginationFrom } = require("../utils/transactionHelpers");
const {
  loadListingContext,
  canManageListing,
} = require("../utils/marketplaceAccess");
const {
  loadDealContext,
  isSellerSide,
  canAccessDeal,
  assertCanAccessDeal,
  assertSellerSide,
  getActiveAgencyMembership,
} = require("../utils/transactionAccess");

function populateDeal(query) {
  return query
    .populate("offerId", "offerNumber amount status listingType rentPeriod")
    .populate("listingId", "listingNumber title listingType price currency status")
    .populate("propertyId", "propertyCode propertyName propertyType address")
    .populate("agencyId", "name")
    .populate("buyerId", "fullName email phone")
    .populate("sellerUserId", "fullName email phone")
    .populate("assignedAgentId", "fullName email phone")
    .populate("createdBy", "fullName email");
}

exports.createDealFromAcceptedOffer = async (req, res, next) => {
  try {
    const { offerId } = req.params;
    if (!mongoose.isValidObjectId(offerId)) throw httpError(400, "Invalid offer ID");

    const offer = await Offer.findById(offerId);
    if (!offer) throw httpError(404, "Offer not found");
    const { listing, property } = await loadListingContext(offer.listingId);

    const isBuyer = String(offer.buyerId) === String(req.user._id);
    const isRecipient = offer.recipientUserId && String(offer.recipientUserId) === String(req.user._id);
    const isListingManager = await canManageListing(req.user, listing, property);
    if (!isBuyer && !isRecipient && !isListingManager && req.user.platformRole !== "admin") {
      throw httpError(403, "Only a participant in this accepted offer can create its deal");
    }

    const existing = await Deal.findOne({ offerId: offer._id });
    if (existing) {
      await assertCanAccessDeal(req.user, existing, listing, property);
      return res.status(200).json({ success: true, message: "A deal already exists for this accepted offer", deal: existing, alreadyExists: true });
    }

    if (offer.status !== "accepted") throw httpError(409, "A deal can only be created from an accepted offer");
    if (String(listing.acceptedOfferId || "") !== String(offer._id)) {
      throw httpError(409, "The listing is not currently reserved by this accepted offer");
    }

    const sellerUserId = offer.recipientUserId || listing.assignedAgentId || property.ownerUserId || property.createdBy;
    if (!sellerUserId) throw httpError(409, "A seller-side account could not be identified for this transaction");
    if (String(sellerUserId) === String(offer.buyerId)) throw httpError(409, "Buyer and seller accounts cannot be the same user");

    try {
      const deal = await Deal.create({
        dealNumber: makeNumber("DEAL"),
        offerId: offer._id,
        listingId: listing._id,
        propertyId: property._id,
        agencyId: offer.agencyId || listing.agencyId || null,
        buyerId: offer.buyerId,
        sellerUserId,
        assignedAgentId: listing.assignedAgentId || offer.recipientUserId || null,
        listingType: offer.listingType,
        rentPeriod: offer.listingType === "rent" ? (offer.rentPeriod || "month") : null,
        agreedAmount: offer.amount,
        currency: offer.currency || "ETB",
        proposedMoveInDate: offer.proposedMoveInDate || null,
        leaseDurationMonths: offer.leaseDurationMonths || null,
        status: "initiated",
        createdBy: req.user._id,
        statusHistory: [{ status: "initiated", note: `Created from accepted offer ${offer.offerNumber}`, changedBy: req.user._id }],
      });

      return res.status(201).json({ success: true, message: "Deal created from accepted offer", deal });
    } catch (error) {
      // The unique offerId index makes this endpoint safe against duplicate requests.
      if (error && error.code === 11000) {
        const duplicate = await Deal.findOne({ offerId: offer._id });
        if (duplicate) {
          return res.status(200).json({ success: true, message: "A deal already exists for this accepted offer", deal: duplicate, alreadyExists: true });
        }
      }
      throw error;
    }
  } catch (error) {
    return next(error);
  }
};

exports.getMyDeals = async (req, res, next) => {
  try {
    const filter = {};
    const memberships = await AgencyMembership.find({ userId: req.user._id, status: "active" }).select("agencyId role");
    if (req.user.platformRole !== "admin") {
      const orFilters = [
        { buyerId: req.user._id },
        { agencyId: null, sellerUserId: req.user._id },
        { agencyId: null, assignedAgentId: req.user._id },
      ];
      const managerAgencyIds = memberships.filter((item) => ["owner", "manager"].includes(item.role)).map((item) => item.agencyId);
      const agentAgencyIds = memberships.filter((item) => item.role === "agent").map((item) => item.agencyId);
      if (managerAgencyIds.length) orFilters.push({ agencyId: { $in: managerAgencyIds } });
      if (agentAgencyIds.length) {
        orFilters.push({
          agencyId: { $in: agentAgencyIds },
          $or: [{ assignedAgentId: req.user._id }, { sellerUserId: req.user._id }],
        });
      }
      filter.$or = orFilters;
    }

    if (req.query.status) filter.status = req.query.status;
    if (req.query.listingType && ["sale", "rent"].includes(req.query.listingType)) filter.listingType = req.query.listingType;
    const { page, limit, skip } = paginationFrom(req.query);
    const [deals, total] = await Promise.all([
      populateDeal(Deal.find(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Deal.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, deals, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

exports.getAgencyDeals = async (req, res, next) => {
  try {
    const { agencyId } = req.params;
    if (!mongoose.isValidObjectId(agencyId)) throw httpError(400, "Invalid agency ID");
    const membership = await getActiveAgencyMembership(req.user, agencyId);
    if (req.user.platformRole !== "admin" && !membership) throw httpError(403, "You are not an active member of this agency");

    const filter = { agencyId };
    if (membership && membership.role === "agent" && req.user.platformRole !== "admin") {
      filter.$or = [{ assignedAgentId: req.user._id }, { sellerUserId: req.user._id }];
    }
    if (req.query.status) filter.status = req.query.status;
    const { page, limit, skip } = paginationFrom(req.query);
    const [deals, total] = await Promise.all([
      populateDeal(Deal.find(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Deal.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, deals, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

exports.getDeal = async (req, res, next) => {
  try {
    const { deal, listing, property } = await loadDealContext(req.params.dealId);
    await assertCanAccessDeal(req.user, deal, listing, property);
    await deal.populate([
      { path: "offerId", select: "offerNumber amount status listingType rentPeriod negotiationHistory" },
      { path: "listingId", select: "listingNumber title listingType price currency status" },
      { path: "propertyId", select: "propertyCode propertyName propertyType address" },
      { path: "agencyId", select: "name" },
      { path: "buyerId", select: "fullName email phone" },
      { path: "sellerUserId", select: "fullName email phone" },
      { path: "assignedAgentId", select: "fullName email phone" },
      { path: "createdBy", select: "fullName email" },
      { path: "statusHistory.changedBy", select: "fullName" },
    ]);
    const contracts = await Contract.find({ dealId: deal._id }).select("contractNumber contractType title status isActive signedAt createdAt").sort({ createdAt: -1 });
    return res.status(200).json({ success: true, deal, contracts });
  } catch (error) {
    return next(error);
  }
};

exports.updateDealStatus = async (req, res, next) => {
  try {
    const { deal, listing, property } = await loadDealContext(req.params.dealId);
    const requestedStatus = req.body && req.body.status;
    const note = typeof (req.body && req.body.note) === "string" ? req.body.note.trim() : "";

    if (["completed", "documentation", "under_review"].includes(requestedStatus)) {
      await assertSellerSide(req.user, deal, listing, property);
    } else {
      await assertCanAccessDeal(req.user, deal, listing, property);
    }

    let reservationReleased = false;
    let listingClosed = false;
    let releasedListingStatus = null;
    let contractVoided = null;
    let previousContractStatus = null;

    if (["completed", "cancelled", "disputed"].includes(deal.status)) {
      throw httpError(409, `This deal is already ${deal.status}`);
    }

    if (requestedStatus === "documentation") {
      if (!["initiated", "under_review"].includes(deal.status)) throw httpError(409, "This deal cannot move to documentation from its current status");
      if (note.length > 1500) throw httpError(400, "note cannot exceed 1500 characters");
      deal.status = "documentation";
      deal.statusHistory.push({ status: "documentation", note, changedBy: req.user._id });
    } else if (requestedStatus === "under_review") {
      if (deal.status !== "documentation") throw httpError(409, "A deal must be in documentation before it can enter review");
      deal.status = "under_review";
      deal.statusHistory.push({ status: "under_review", note, changedBy: req.user._id });
    } else if (requestedStatus === "disputed") {
      if (note.length < 10) throw httpError(400, "A dispute note of at least 10 characters is required");
      deal.status = "disputed";
      deal.disputedAt = new Date();
      deal.disputeReason = note;
      deal.statusHistory.push({ status: "disputed", note, changedBy: req.user._id });
    } else if (requestedStatus === "cancelled") {
      if (note.length < 10) throw httpError(400, "A cancellation reason of at least 10 characters is required");
      const signedContract = await Contract.findOne({ dealId: deal._id, status: "signed", isActive: true });
      const partiallySignedContract = await Contract.findOne({ dealId: deal._id, status: "partially_signed", isActive: true });
      if (signedContract || partiallySignedContract || deal.status === "contract_signed") {
        throw httpError(409, "A deal with recorded contract signatures cannot be cancelled directly. Mark it disputed for administrator review.");
      }
      const activeContract = await Contract.findOne({ dealId: deal._id, isActive: true });
      if (activeContract) {
        previousContractStatus = activeContract.status;
        activeContract.status = "voided";
        activeContract.isActive = false;
        activeContract.voidedAt = new Date();
        activeContract.voidReason = `Deal cancelled: ${note}`;
        activeContract.history.push({ action: "voided", note: `Deal cancelled: ${note}`, performedBy: req.user._id });
        contractVoided = activeContract;
      }
      deal.status = "cancelled";
      deal.cancelledAt = new Date();
      deal.cancellationReason = note;
      deal.statusHistory.push({ status: "cancelled", note, changedBy: req.user._id });
      const listingStatus = listing.expiresAt && listing.expiresAt <= new Date() ? "expired" : "published";
      const released = await Listing.findOneAndUpdate(
        { _id: listing._id, status: "published", acceptedOfferId: deal.offerId },
        { $set: { status: listingStatus, acceptedOfferId: null } },
        { new: true }
      );
      if (!released) throw httpError(409, "The listing reservation changed. Refresh the deal before cancelling it.");
      reservationReleased = true;
      releasedListingStatus = listingStatus;
    } else if (requestedStatus === "completed") {
      if (deal.status !== "contract_signed") throw httpError(409, "The deal can only be completed after all required contract parties have signed");
      if (note.length < 10) throw httpError(400, "A completion note of at least 10 characters is required");
      const signedContract = await Contract.findOne({ dealId: deal._id, status: "signed", isActive: true });
      if (!signedContract) throw httpError(409, "A fully signed active contract is required before completion");
      const terminalListingStatus = deal.listingType === "sale" ? "sold" : "rented";
      const updatedListing = await Listing.findOneAndUpdate(
        { _id: listing._id, status: "published", acceptedOfferId: deal.offerId },
        { $set: { status: terminalListingStatus, closedAt: new Date() } },
        { new: true }
      );
      if (!updatedListing) throw httpError(409, "The listing is no longer reserved by this deal and cannot be closed");
      listingClosed = true;
      deal.status = "completed";
      deal.completedAt = new Date();
      deal.completionNote = note;
      deal.statusHistory.push({ status: "completed", note, changedBy: req.user._id });
    } else {
      throw httpError(400, "status must be documentation, under_review, disputed, cancelled, or completed");
    }

    try {
      if (contractVoided) await contractVoided.save();
      await deal.save();
    } catch (saveError) {
      // Compensate related records if persisting the deal transition fails.
      if (reservationReleased) {
        await Listing.updateOne(
          { _id: listing._id, status: releasedListingStatus, acceptedOfferId: null },
          { $set: { status: "published", acceptedOfferId: deal.offerId } }
        );
      } else if (listingClosed) {
        await Listing.updateOne(
          { _id: listing._id, status: deal.listingType === "sale" ? "sold" : "rented", acceptedOfferId: deal.offerId },
          { $set: { status: "published", closedAt: null } }
        );
      }
      if (contractVoided) {
        contractVoided.status = previousContractStatus;
        contractVoided.isActive = true;
        contractVoided.voidedAt = null;
        contractVoided.voidReason = "";
        if (contractVoided.history.length && contractVoided.history[contractVoided.history.length - 1].action === "voided") {
          contractVoided.history.pop();
        }
        await contractVoided.save();
      }
      throw saveError;
    }
    return res.status(200).json({ success: true, message: `Deal ${deal.status}`, deal });
  } catch (error) {
    return next(error);
  }
};

exports._internal = { populateDeal, loadDealContext, isSellerSide, canAccessDeal };
