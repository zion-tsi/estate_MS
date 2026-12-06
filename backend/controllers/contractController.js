const mongoose = require("mongoose");
const Contract = require("../models/Contract");
const Deal = require("../models/Deal");
const User = require("../models/User");
const httpError = require("../utils/httpError");
const { makeNumber, paginationFrom } = require("../utils/transactionHelpers");
const {
  loadDealContext,
  assertCanAccessDeal,
  assertSellerSide,
} = require("../utils/transactionAccess");

function parseOptionalDate(value, fieldName) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw httpError(400, `${fieldName} must be a valid date`);
  return parsed;
}

function populateContract(query) {
  return query
    .populate("dealId", "dealNumber status listingType agreedAmount currency")
    .populate("createdBy", "fullName email")
    .populate("parties.userId", "fullName email")
    .populate("parties.signedByUserId", "fullName email")
    .populate("history.performedBy", "fullName");
}

exports.createContract = async (req, res, next) => {
  try {
    const { deal, listing, property } = await loadDealContext(req.params.dealId);
    await assertSellerSide(req.user, deal, listing, property);
    if (["completed", "cancelled", "disputed", "contract_signed"].includes(deal.status)) {
      throw httpError(409, `A contract cannot be created while the deal is ${deal.status}`);
    }

    const activeContract = await Contract.findOne({ dealId: deal._id, isActive: true });
    if (activeContract) throw httpError(409, `An active contract already exists for this deal (${activeContract.contractNumber})`);

    const body = req.body || {};
    const title = typeof body.title === "string" && body.title.trim()
      ? body.title.trim()
      : `${deal.listingType === "sale" ? "Property Sale" : "Rental"} Agreement - ${deal.dealNumber}`;
    const termsSummary = typeof body.termsSummary === "string" ? body.termsSummary.trim() : "";
    if (termsSummary.length < 20) throw httpError(400, "termsSummary must contain at least 20 characters");
    if (termsSummary.length > 10000) throw httpError(400, "termsSummary cannot exceed 10000 characters");

    const effectiveDate = parseOptionalDate(body.effectiveDate, "effectiveDate");
    const expiryDate = parseOptionalDate(body.expiryDate, "expiryDate");
    if (effectiveDate && expiryDate && expiryDate <= effectiveDate) {
      throw httpError(400, "expiryDate must be later than effectiveDate");
    }

    const [buyer, sellerAccount] = await Promise.all([
      User.findById(deal.buyerId).select("fullName email"),
      User.findById(deal.sellerUserId).select("fullName email"),
    ]);
    if (!buyer || !sellerAccount) throw httpError(409, "The buyer or seller account linked to this deal no longer exists");

    const sellerPartyUserId = property.ownerUserId || deal.sellerUserId;
    const sellerName = property.ownerDetails && property.ownerDetails.fullName
      ? property.ownerDetails.fullName
      : sellerAccount.fullName;
    const sellerEmail = property.ownerDetails && property.ownerDetails.email
      ? property.ownerDetails.email
      : sellerAccount.email;

    const contract = await Contract.create({
      contractNumber: makeNumber("CTR"),
      dealId: deal._id,
      contractType: deal.listingType === "sale" ? "sale_agreement" : "rental_agreement",
      title,
      termsSummary,
      documentUrl: typeof body.documentUrl === "string" ? body.documentUrl.trim() : "",
      effectiveDate,
      expiryDate,
      parties: [
        { role: "buyer", userId: buyer._id, name: buyer.fullName, email: buyer.email, required: true },
        { role: "seller", userId: sellerPartyUserId, name: sellerName, email: sellerEmail, required: true },
      ],
      status: "draft",
      isActive: true,
      createdBy: req.user._id,
      history: [{ action: "created", note: "Draft contract created for the accepted offer", performedBy: req.user._id }],
    });

    if (deal.status === "initiated") {
      deal.status = "documentation";
      deal.statusHistory.push({ status: "documentation", note: `Draft contract ${contract.contractNumber} created`, changedBy: req.user._id });
      try {
        await deal.save();
      } catch (saveError) {
        // The draft has not been shared yet; remove it if the deal transition fails.
        await Contract.deleteOne({ _id: contract._id, status: "draft" });
        throw saveError;
      }
    }

    return res.status(201).json({ success: true, message: "Draft contract created", contract });
  } catch (error) {
    if (error && error.code === 11000) return next(httpError(409, "An active contract already exists for this deal"));
    return next(error);
  }
};

exports.getDealContracts = async (req, res, next) => {
  try {
    const { deal, listing, property } = await loadDealContext(req.params.dealId);
    await assertCanAccessDeal(req.user, deal, listing, property);
    const { page, limit, skip } = paginationFrom(req.query);
    const filter = { dealId: deal._id };
    if (req.query.includeVoided !== "true") filter.isActive = true;
    const [contracts, total] = await Promise.all([
      populateContract(Contract.find(filter)).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Contract.countDocuments(filter),
    ]);
    return res.status(200).json({ success: true, contracts, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) {
    return next(error);
  }
};

exports.getContract = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.contractId)) throw httpError(400, "Invalid contract ID");
    const contract = await Contract.findById(req.params.contractId);
    if (!contract) throw httpError(404, "Contract not found");
    const { deal, listing, property } = await loadDealContext(contract.dealId);
    await assertCanAccessDeal(req.user, deal, listing, property);
    const populatedContract = await populateContract(Contract.findById(contract._id));
    return res.status(200).json({ success: true, contract: populatedContract });
  } catch (error) {
    return next(error);
  }
};

exports.updateDraftContract = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.contractId)) throw httpError(400, "Invalid contract ID");
    const contract = await Contract.findById(req.params.contractId);
    if (!contract) throw httpError(404, "Contract not found");
    const { deal, listing, property } = await loadDealContext(contract.dealId);
    await assertSellerSide(req.user, deal, listing, property);
    if (contract.status !== "draft") throw httpError(409, "Only a draft contract can be edited");

    const body = req.body || {};
    const allowedFields = ["title", "termsSummary", "documentUrl", "effectiveDate", "expiryDate"];
    const changed = [];
    for (const field of allowedFields) {
      if (body[field] === undefined) continue;
      if (field === "title") {
        const value = String(body[field]).trim();
        if (value.length < 5 || value.length > 180) throw httpError(400, "title must contain between 5 and 180 characters");
        contract.title = value;
      } else if (field === "termsSummary") {
        const value = String(body[field]).trim();
        if (value.length < 20 || value.length > 10000) throw httpError(400, "termsSummary must contain between 20 and 10000 characters");
        contract.termsSummary = value;
      } else if (field === "documentUrl") {
        contract.documentUrl = String(body[field]).trim();
      } else {
        contract[field] = parseOptionalDate(body[field], field);
      }
      changed.push(field);
    }
    if (!changed.length) throw httpError(400, "Provide at least one editable contract field");
    if (contract.effectiveDate && contract.expiryDate && contract.expiryDate <= contract.effectiveDate) {
      throw httpError(400, "expiryDate must be later than effectiveDate");
    }
    contract.history.push({ action: "updated", note: `Updated fields: ${changed.join(", ")}`, performedBy: req.user._id });
    await contract.save();
    return res.status(200).json({ success: true, message: "Draft contract updated", contract });
  } catch (error) {
    return next(error);
  }
};

exports.sendForSignature = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.contractId)) throw httpError(400, "Invalid contract ID");
    const contract = await Contract.findById(req.params.contractId);
    if (!contract) throw httpError(404, "Contract not found");
    const { deal, listing, property } = await loadDealContext(contract.dealId);
    await assertSellerSide(req.user, deal, listing, property);
    if (contract.status !== "draft") throw httpError(409, "Only a draft contract can be sent for signature");
    if (["completed", "cancelled", "disputed", "contract_signed"].includes(deal.status)) {
      throw httpError(409, `The deal cannot progress to signature while it is ${deal.status}`);
    }
    if (!contract.termsSummary || contract.termsSummary.length < 20) throw httpError(400, "Contract terms are required before sending for signature");

    contract.status = "awaiting_signatures";
    contract.sentForSignatureAt = new Date();
    contract.history.push({ action: "sent_for_signature", note: "Contract sent to the buyer and seller parties for acknowledgement", performedBy: req.user._id });
    await contract.save();

    deal.status = "awaiting_signature";
    deal.statusHistory.push({ status: "awaiting_signature", note: `Contract ${contract.contractNumber} sent for signature`, changedBy: req.user._id });
    await deal.save();

    return res.status(200).json({ success: true, message: "Contract sent for signature", contract, deal });
  } catch (error) {
    return next(error);
  }
};

exports.signContract = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.contractId)) throw httpError(400, "Invalid contract ID");
    let contract = await Contract.findById(req.params.contractId);
    if (!contract) throw httpError(404, "Contract not found");
    const { deal, listing, property } = await loadDealContext(contract.dealId);
    await assertCanAccessDeal(req.user, deal, listing, property);
    if (["completed", "cancelled", "disputed"].includes(deal.status)) {
      throw httpError(409, `The deal is ${deal.status} and cannot receive contract signatures`);
    }
    if (!["awaiting_signatures", "partially_signed"].includes(contract.status)) {
      throw httpError(409, "This contract is not currently accepting signatures");
    }
    if (!req.body || req.body.confirmation !== true) {
      throw httpError(400, "Set confirmation to true to record your acknowledgement of the contract");
    }

    let partyRole;
    if (String(deal.buyerId) === String(req.user._id)) {
      partyRole = "buyer";
    } else {
      await assertSellerSide(req.user, deal, listing, property);
      partyRole = "seller";
    }

    const currentParty = contract.parties.find((item) => item.role === partyRole && item.required);
    if (!currentParty) throw httpError(409, `No required ${partyRole} signature is configured for this contract`);
    if (currentParty.signedAt) throw httpError(409, `The ${partyRole} party has already signed this contract`);

    // Update only this party's signature fields atomically. This prevents simultaneous
    // buyer/seller requests from overwriting one another's embedded party updates.
    const signedAt = new Date();
    const updateResult = await Contract.updateOne(
      {
        _id: contract._id,
        status: { $in: ["awaiting_signatures", "partially_signed"] },
        parties: { $elemMatch: { role: partyRole, required: true, signedAt: null } },
      },
      {
        $set: {
          "parties.$.signedAt": signedAt,
          "parties.$.signedByUserId": req.user._id,
          "parties.$.signedByName": req.user.fullName,
          "parties.$.signingNote": typeof req.body.note === "string"
            ? req.body.note.trim().slice(0, 1000)
            : "Acknowledged by authenticated account",
        },
        $push: {
          history: {
            action: "signed",
            note: `${partyRole} party acknowledgement recorded`,
            performedBy: req.user._id,
          },
        },
      },
      { runValidators: true }
    );

    if (!updateResult.modifiedCount) {
      contract = await Contract.findById(contract._id);
      const latestParty = contract && contract.parties.find((item) => item.role === partyRole && item.required);
      if (latestParty && latestParty.signedAt) throw httpError(409, `The ${partyRole} party has already signed this contract`);
      throw httpError(409, "The contract changed while you were signing it. Refresh and try again.");
    }

    contract = await Contract.findById(contract._id);
    const allSigned = contract.parties.filter((item) => item.required).every((item) => Boolean(item.signedAt));
    if (allSigned) {
      await Contract.updateOne(
        { _id: contract._id, status: { $in: ["awaiting_signatures", "partially_signed"] } },
        { $set: { status: "signed", signedAt: new Date() } }
      );
      const dealUpdate = await Deal.findOneAndUpdate(
        { _id: deal._id, status: "awaiting_signature" },
        {
          $set: { status: "contract_signed" },
          $push: { statusHistory: { status: "contract_signed", note: `All required parties signed contract ${contract.contractNumber}`, changedBy: req.user._id } },
        },
        { new: true }
      );
      if (dealUpdate) deal.status = dealUpdate.status;
      else {
        const latestDeal = await Deal.findById(deal._id);
        if (latestDeal) deal.status = latestDeal.status;
      }
    } else {
      await Contract.updateOne(
        { _id: contract._id, status: "awaiting_signatures" },
        { $set: { status: "partially_signed" } }
      );
    }

    const updatedContract = await Contract.findById(contract._id);
    return res.status(200).json({
      success: true,
      message: allSigned ? "All parties have signed the contract" : `${partyRole} acknowledgement recorded; waiting for the other party`,
      contract: updatedContract,
      dealStatus: deal.status,
    });
  } catch (error) {
    return next(error);
  }
};

exports.voidContract = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.contractId)) throw httpError(400, "Invalid contract ID");
    const contract = await Contract.findById(req.params.contractId);
    if (!contract) throw httpError(404, "Contract not found");
    const { deal, listing, property } = await loadDealContext(contract.dealId);
    await assertSellerSide(req.user, deal, listing, property);
    if (["signed", "partially_signed"].includes(contract.status) || contract.parties.some((party) => party.signedAt)) {
      throw httpError(409, "A contract with recorded signatures cannot be voided through this endpoint. Raise a deal dispute instead.");
    }
    if (contract.status === "voided") throw httpError(409, "This contract is already voided");
    const reason = typeof (req.body && req.body.reason) === "string" ? req.body.reason.trim() : "";
    if (reason.length < 10) throw httpError(400, "A void reason of at least 10 characters is required");

    contract.status = "voided";
    contract.isActive = false;
    contract.voidedAt = new Date();
    contract.voidReason = reason;
    contract.history.push({ action: "voided", note: reason, performedBy: req.user._id });
    await contract.save();

    if (deal.status === "awaiting_signature") {
      deal.status = "documentation";
      deal.statusHistory.push({ status: "documentation", note: `Contract ${contract.contractNumber} was voided: ${reason}`, changedBy: req.user._id });
      await deal.save();
    }

    return res.status(200).json({ success: true, message: "Contract voided", contract });
  } catch (error) {
    return next(error);
  }
};
