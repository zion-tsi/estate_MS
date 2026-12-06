const mongoose = require("mongoose");
const AgencyMembership = require("../models/AgencyMembership");
const httpError = require("./httpError");
const { loadListingContext, canManageListing } = require("./marketplaceAccess");
const { loadDealContext, assertCanAccessDeal } = require("./transactionAccess");

function addParticipant(map, userId, role) {
  if (!userId) return;
  const key = String(userId._id || userId);
  if (!mongoose.isValidObjectId(key)) return;
  const existing = map.get(key);
  const priority = { buyer: 5, seller: 4, agent: 3, agency_staff: 2 };
  if (!existing || priority[role] > priority[existing.role]) {
    map.set(key, { userId: key, role });
  }
}

async function getAgencyStaff(agencyId) {
  if (!agencyId) return [];
  return AgencyMembership.find({
    agencyId,
    status: "active",
    role: { $in: ["owner", "manager"] },
  }).select("userId role").lean();
}

async function buildInquiryConversationContext(user, inquiry) {
  if (!inquiry.requesterUserId) {
    throw httpError(409, "This is a guest inquiry and is not linked to a user account. The customer must register or sign in and have the inquiry linked before in-app messaging can start.");
  }

  const { listing, property } = await loadListingContext(inquiry.listingId);
  const participantMap = new Map();
  addParticipant(participantMap, inquiry.requesterUserId, "buyer");

  addParticipant(participantMap, inquiry.assignedAgentId || listing.assignedAgentId, "agent");
  addParticipant(participantMap, inquiry.responsibleUserId, "seller");

  if (listing.agencyId || inquiry.agencyId) {
    const staff = await getAgencyStaff(listing.agencyId || inquiry.agencyId);
    for (const member of staff) addParticipant(participantMap, member.userId, "agency_staff");
  } else {
    addParticipant(participantMap, property.ownerUserId || property.createdBy, "seller");
  }

  const isRequester = String(inquiry.requesterUserId) === String(user._id);
  const isNamedStaff = [...participantMap.keys()].some((id) => id === String(user._id) && id !== String(inquiry.requesterUserId));
  const canManage = await canManageListing(user, listing, property);
  if (!isRequester && !isNamedStaff && !canManage && user.platformRole !== "admin") {
    throw httpError(403, "You do not have permission to start a conversation for this inquiry");
  }

  const participants = [...participantMap.values()];
  if (participants.length < 2) throw httpError(409, "The inquiry does not have enough registered participants for in-app messaging");

  return {
    participants,
    listing,
    property,
    agencyId: listing.agencyId || inquiry.agencyId || null,
  };
}

async function buildDealConversationContext(user, dealId) {
  const { deal, listing, property } = await loadDealContext(dealId);
  await assertCanAccessDeal(user, deal, listing, property);

  const participantMap = new Map();
  addParticipant(participantMap, deal.buyerId, "buyer");
  addParticipant(participantMap, deal.sellerUserId, "seller");
  addParticipant(participantMap, deal.assignedAgentId, "agent");

  if (deal.agencyId) {
    const staff = await getAgencyStaff(deal.agencyId);
    for (const member of staff) addParticipant(participantMap, member.userId, "agency_staff");
  }

  const participants = [...participantMap.values()];
  if (participants.length < 2) throw httpError(409, "The deal does not have enough registered participants for in-app messaging");

  return { deal, listing, property, participants };
}

function assertConversationParticipant(user, conversation) {
  const isParticipant = conversation.participants.some(
    (participant) => String(participant.userId) === String(user._id)
  );
  if (!isParticipant) throw httpError(403, "You are not a participant in this conversation");
  return true;
}

module.exports = {
  addParticipant,
  buildInquiryConversationContext,
  buildDealConversationContext,
  assertConversationParticipant,
};
