const mongoose = require("mongoose");
const User = require("../models/User");
const Agency = require("../models/Agency");
const AgencyMembership = require("../models/AgencyMembership");
const Property = require("../models/Property");
const Listing = require("../models/Listing");
const Inquiry = require("../models/Inquiry");
const Viewing = require("../models/Viewing");
const Offer = require("../models/Offer");
const Deal = require("../models/Deal");
const Favorite = require("../models/Favorite");
const SavedSearch = require("../models/SavedSearch");
const Conversation = require("../models/Conversation");
const Notification = require("../models/Notification");
const Document = require("../models/Document");
const VerificationRequest = require("../models/VerificationRequest");

const id = (value) => new mongoose.Types.ObjectId(value);

async function countStatuses(Model, filter, field = "status") {
  const rows = await Model.aggregate([
    { $match: filter },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  ]);
  return rows.reduce((result, row) => { result[row._id || "unknown"] = row.count; return result; }, {});
}

function dateFilter(query) {
  const filter = {};
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) {
      const from = new Date(query.from);
      if (Number.isNaN(from.getTime())) throw new Error("Invalid from date");
      filter.createdAt.$gte = from;
    }
    if (query.to) {
      const to = new Date(query.to);
      if (Number.isNaN(to.getTime())) throw new Error("Invalid to date");
      filter.createdAt.$lte = to;
    }
    if (filter.createdAt.$gte && filter.createdAt.$lte && filter.createdAt.$gte > filter.createdAt.$lte) throw new Error("from date cannot be later than to date");
  }
  return filter;
}

async function assertAgencyDashboardAccess(user, agencyId, financial = false) {
  if (user.platformRole === "admin") return true;
  if (!mongoose.isValidObjectId(agencyId)) return false;
  const membership = await AgencyMembership.findOne({ agencyId, userId: user._id, status: "active" }).select("role").lean();
  if (!membership) return false;
  if (financial && !["owner", "manager"].includes(membership.role)) return false;
  return true;
}

exports.getMyDashboard = async (req, res, next) => {
  try {
    const userId = req.user._id;
    const userFilter = { $or: [{ createdBy: userId }, { assignedAgentId: userId }] };
    const [favorites, savedSearches, inquiries, viewings, buyerOffers, receivedOffers, dealsAsBuyer, dealsAsSeller, listings, conversations, unreadNotifications, activeDocuments] = await Promise.all([
      Favorite.countDocuments({ userId }),
      SavedSearch.countDocuments({ userId, isActive: true }),
      Inquiry.countDocuments({ requesterUserId: userId }),
      Viewing.countDocuments({ requesterUserId: userId }),
      Offer.countDocuments({ buyerId: userId }),
      Offer.countDocuments({ recipientUserId: userId }),
      Deal.countDocuments({ buyerId: userId }),
      Deal.countDocuments({ sellerUserId: userId }),
      Listing.countDocuments(userFilter),
      Conversation.countDocuments({ "participants.userId": userId, status: "active" }),
      Notification.countDocuments({ recipientId: userId, readAt: null }),
      Document.countDocuments({ $or: [{ uploadedBy: userId }, { ownerUserId: userId }] }),
    ]);

    return res.json({ success: true, dashboard: {
      user: { id: userId, fullName: req.user.fullName, roles: req.user.roles, platformRole: req.user.platformRole },
      counts: { favorites, savedSearches, inquiries, viewings, buyerOffers, receivedOffers, deals: dealsAsBuyer + dealsAsSeller, dealsAsBuyer, dealsAsSeller, listings, activeConversations: conversations, unreadNotifications, documents: activeDocuments },
    } });
  } catch (error) { return next(error); }
};

exports.getAgencyDashboard = async (req, res, next) => {
  try {
    const { agencyId } = req.params;
    if (!mongoose.isValidObjectId(agencyId)) return res.status(400).json({ success: false, message: "Invalid agency ID" });
    if (!(await assertAgencyDashboardAccess(req.user, agencyId, false))) return res.status(403).json({ success: false, message: "Active agency membership is required" });
    const membership = req.user.platformRole === "admin" ? null : await AgencyMembership.findOne({ agencyId, userId: req.user._id, status: "active" }).select("role").lean();
    const canViewFinancials = req.user.platformRole === "admin" || ["owner", "manager"].includes(membership?.role);
    const agency = await Agency.findById(agencyId).select("name verificationStatus status").lean();
    if (!agency) return res.status(404).json({ success: false, message: "Agency not found" });
    const filter = { agencyId: id(agencyId) };
    const now = new Date();
    const [listingStatuses, inquiryStatuses, viewingStatuses, offerStatuses, dealStatuses, totalListings, completedDealSummary, upcomingViewings] = await Promise.all([
      countStatuses(Listing, filter),
      countStatuses(Inquiry, filter),
      countStatuses(Viewing, filter),
      countStatuses(Offer, filter),
      countStatuses(Deal, filter),
      Listing.countDocuments(filter),
      Deal.aggregate([
        { $match: { ...filter, status: "completed" } },
        { $group: { _id: "$listingType", count: { $sum: 1 }, value: { $sum: "$agreedAmount" } } },
      ]),
      Viewing.countDocuments({ ...filter, status: { $in: ["requested", "confirmed", "rescheduled"] }, scheduledAt: { $gte: now } }),
    ]);
    return res.json({ success: true, agency, dashboard: {
      listings: { total: totalListings, byStatus: listingStatuses },
      inquiries: { byStatus: inquiryStatuses },
      viewings: { byStatus: viewingStatuses, upcoming: upcomingViewings },
      offers: { byStatus: offerStatuses },
      deals: { byStatus: dealStatuses, ...(canViewFinancials ? { completedSummary: completedDealSummary } : {}) },
    } });
  } catch (error) { return next(error); }
};

exports.getAdminOverview = async (_req, res, next) => {
  try {
    const now = new Date();
    const [users, activeUsers, agencies, pendingAgencies, properties, listings, pendingListings, publishedListings, inquiries, viewings, offers, deals, completedDeals, disputedDeals, completedVolume, pendingVerifications, documents, unreadNotifications] = await Promise.all([
      User.countDocuments({}),
      User.countDocuments({ accountStatus: "active" }),
      Agency.countDocuments({}),
      Agency.countDocuments({ verificationStatus: "pending" }),
      Property.countDocuments({ status: "active" }),
      Listing.countDocuments({}),
      Listing.countDocuments({ status: "pending_review" }),
      Listing.countDocuments({ status: "published" }),
      Inquiry.countDocuments({}),
      Viewing.countDocuments({}),
      Offer.countDocuments({}),
      Deal.countDocuments({}),
      Deal.countDocuments({ status: "completed" }),
      Deal.countDocuments({ status: "disputed" }),
      Deal.aggregate([{ $match: { status: "completed" } }, { $group: { _id: null, total: { $sum: "$agreedAmount" } } }]),
      VerificationRequest.countDocuments({ status: "pending" }),
      Document.countDocuments({}),
      Notification.countDocuments({ readAt: null }),
    ]);
    const [dealStatuses, listingStatuses] = await Promise.all([countStatuses(Deal, {}), countStatuses(Listing, {})]);
    return res.json({ success: true, generatedAt: now, dashboard: {
      users: { total: users, active: activeUsers },
      agencies: { total: agencies, pendingVerification: pendingAgencies },
      properties: { active: properties },
      listings: { total: listings, pendingReview: pendingListings, published: publishedListings, byStatus: listingStatuses },
      marketplace: { inquiries, viewings, offers },
      transactions: { total: deals, completed: completedDeals, disputed: disputedDeals, byStatus: dealStatuses, completedValueETB: completedVolume[0]?.total || 0 },
      operations: { pendingVerificationRequests: pendingVerifications, documents, unreadNotifications },
    } });
  } catch (error) { return next(error); }
};

async function buildDealReport(req) {
  const filter = dateFilter(req.query);
  const isAdmin = req.user.platformRole === "admin";
  if (req.query.agencyId) {
    if (!mongoose.isValidObjectId(req.query.agencyId)) throw new Error("Invalid agencyId");
    if (!(await assertAgencyDashboardAccess(req.user, req.query.agencyId, true))) {
      const error = new Error("Agency owner, manager, or platform admin access is required for financial reports");
      error.status = 403;
      throw error;
    }
    filter.agencyId = id(req.query.agencyId);
  } else if (!isAdmin) {
    const error = new Error("Provide an agencyId to access an agency report");
    error.status = 403;
    throw error;
  }

  const deals = await Deal.find(filter)
    .select("dealNumber listingType agreedAmount currency status createdAt completedAt buyerId sellerUserId agencyId")
    .populate("buyerId", "fullName email")
    .populate("sellerUserId", "fullName email")
    .sort({ createdAt: -1 }).limit(5000).lean();
  const summary = deals.reduce((acc, deal) => {
    acc.totalDeals += 1;
    acc.byStatus[deal.status] = (acc.byStatus[deal.status] || 0) + 1;
    if (deal.status === "completed") {
      acc.completedDeals += 1;
      acc.completedValueETB += Number(deal.agreedAmount || 0);
    }
    return acc;
  }, { totalDeals: 0, completedDeals: 0, completedValueETB: 0, byStatus: {} });
  return { deals, summary, filters: { from: req.query.from || null, to: req.query.to || null, agencyId: req.query.agencyId || null } };
}

exports.getDealReport = async (req, res, next) => {
  try {
    const report = await buildDealReport(req);
    return res.json({ success: true, report });
  } catch (error) { return res.status(error.status || 400).json({ success: false, message: error.message }); }
};

exports.exportDealReportCsv = async (req, res, next) => {
  try {
    const report = await buildDealReport(req);
    const cell = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const lines = [
      ["Deal Number", "Listing Type", "Agreed Amount ETB", "Status", "Buyer", "Buyer Email", "Seller", "Seller Email", "Created At", "Completed At"].map(cell).join(","),
      ...report.deals.map((deal) => [
        deal.dealNumber, deal.listingType, deal.agreedAmount, deal.status,
        deal.buyerId?.fullName, deal.buyerId?.email, deal.sellerUserId?.fullName, deal.sellerUserId?.email,
        deal.createdAt?.toISOString(), deal.completedAt?.toISOString(),
      ].map(cell).join(",")),
    ];
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="estate-deals-report-${Date.now()}.csv"`);
    return res.send(`\uFEFF${lines.join("\r\n")}`);
  } catch (error) { return res.status(error.status || 400).json({ success: false, message: error.message }); }
};
