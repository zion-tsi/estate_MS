const mongoose = require("mongoose");
const Deal = require("../models/Deal");
const Contract = require("../models/Contract");
const Listing = require("../models/Listing");
const httpError = require("../utils/httpError");
const { paginationFrom } = require("../utils/transactionHelpers");

function populateDeal(query) {
  return query
    .populate("offerId", "offerNumber amount status listingType")
    .populate("listingId", "listingNumber title listingType status")
    .populate("propertyId", "propertyCode propertyName propertyType address")
    .populate("agencyId", "name")
    .populate("buyerId", "fullName email phone")
    .populate("sellerUserId", "fullName email phone");
}

exports.getAllDeals = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.listingType && ["sale", "rent"].includes(req.query.listingType)) filter.listingType = req.query.listingType;
    if (req.query.agencyId) {
      if (!mongoose.isValidObjectId(req.query.agencyId)) throw httpError(400, "Invalid agencyId");
      filter.agencyId = req.query.agencyId;
    }
    const { page, limit, skip } = paginationFrom(req.query);
    const [deals, total] = await Promise.all([
      populateDeal(Deal.find(filter)).sort({ updatedAt: -1 }).skip(skip).limit(limit),
      Deal.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, deals, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

exports.resolveDisputedDeal = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.dealId)) throw httpError(400, "Invalid deal ID");
    const deal = await Deal.findById(req.params.dealId);
    if (!deal) throw httpError(404, "Deal not found");
    if (deal.status !== "disputed") throw httpError(409, "Only disputed deals can be resolved here");

    const decision = req.body && req.body.decision;
    const note = typeof (req.body && req.body.note) === "string" ? req.body.note.trim() : "";
    if (!["complete", "cancel"].includes(decision)) throw httpError(400, "decision must be complete or cancel");
    if (note.length < 10) throw httpError(400, "A resolution note of at least 10 characters is required");

    const listing = await Listing.findById(deal.listingId);
    if (!listing) throw httpError(404, "The listing associated with this deal no longer exists");

    if (decision === "complete") {
      const signedContract = await Contract.findOne({ dealId: deal._id, status: "signed", isActive: true });
      if (!signedContract) throw httpError(409, "A fully signed active contract is required to resolve this deal as completed");
      const closedStatus = deal.listingType === "sale" ? "sold" : "rented";
      const updatedListing = await Listing.findOneAndUpdate(
        { _id: listing._id, status: "published", acceptedOfferId: deal.offerId },
        { $set: { status: closedStatus, closedAt: new Date() } },
        { new: true }
      );
      if (!updatedListing) throw httpError(409, "The listing is no longer reserved by this deal");
      deal.status = "completed";
      deal.completedAt = new Date();
      deal.completionNote = note;
      deal.resolutionNote = note;
      deal.resolvedBy = req.user._id;
      deal.statusHistory.push({ status: "completed", note: `Administrator resolution: ${note}`, changedBy: req.user._id });
      try {
        await deal.save();
      } catch (saveError) {
        await Listing.updateOne(
          { _id: listing._id, status: closedStatus, acceptedOfferId: deal.offerId },
          { $set: { status: "published", closedAt: null } }
        );
        throw saveError;
      }
    } else {
      const activeContract = await Contract.findOne({ dealId: deal._id, isActive: true });
      const currentStatus = listing.expiresAt && listing.expiresAt <= new Date() ? "expired" : "published";
      const released = await Listing.findOneAndUpdate(
        { _id: listing._id, status: "published", acceptedOfferId: deal.offerId },
        { $set: { status: currentStatus, acceptedOfferId: null } },
        { new: true }
      );
      if (!released) throw httpError(409, "The listing reservation is no longer held by this deal");

      const previousContractStatus = activeContract ? activeContract.status : null;
      if (activeContract) {
        // Retain party acknowledgement history; mark the document inactive rather than deleting it.
        activeContract.status = "voided";
        activeContract.isActive = false;
        activeContract.voidedAt = new Date();
        activeContract.voidReason = `Administrator dispute resolution: ${note}`;
        activeContract.history.push({ action: "voided", note: `Administrator dispute resolution: ${note}`, performedBy: req.user._id });
      }
      deal.status = "cancelled";
      deal.cancelledAt = new Date();
      deal.cancellationReason = note;
      deal.resolutionNote = note;
      deal.resolvedBy = req.user._id;
      deal.statusHistory.push({ status: "cancelled", note: `Administrator resolution: ${note}`, changedBy: req.user._id });

      try {
        if (activeContract) await activeContract.save();
        await deal.save();
      } catch (saveError) {
        await Listing.updateOne(
          { _id: listing._id, status: currentStatus, acceptedOfferId: null },
          { $set: { status: "published", acceptedOfferId: deal.offerId } }
        );
        if (activeContract) {
          activeContract.status = previousContractStatus;
          activeContract.isActive = true;
          activeContract.voidedAt = null;
          activeContract.voidReason = "";
          if (activeContract.history.length && activeContract.history[activeContract.history.length - 1].action === "voided") {
            activeContract.history.pop();
          }
          await activeContract.save();
        }
        throw saveError;
      }
    }

    return res.status(200).json({ success: true, message: `Disputed deal resolved as ${deal.status}`, deal });
  } catch (error) {
    return next(error);
  }
};
