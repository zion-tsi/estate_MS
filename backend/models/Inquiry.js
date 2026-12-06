const mongoose = require("mongoose");

const inquiryActivitySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ["created", "assigned", "unassigned", "status_changed", "viewing_requested", "offer_submitted", "note"],
      required: true,
    },
    note: { type: String, trim: true, maxlength: 1000, default: "" },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const inquirySchema = new mongoose.Schema(
  {
    inquiryNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    listingId: { type: mongoose.Schema.Types.ObjectId, ref: "Listing", required: true, index: true },
    propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    agencyId: { type: mongoose.Schema.Types.ObjectId, ref: "Agency", default: null, index: true },
    requesterUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    // Contact details are snapshots so guest inquiries remain usable without an account.
    customerName: { type: String, required: true, trim: true, maxlength: 120 },
    customerEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    customerPhone: { type: String, required: true, trim: true, maxlength: 30 },
    message: { type: String, required: true, trim: true, minlength: 10, maxlength: 2500 },
    inquiryType: { type: String, enum: ["general", "purchase", "rental"], required: true },
    contactPreference: { type: String, enum: ["phone", "email", "whatsapp"], default: "phone" },
    source: { type: String, enum: ["marketplace", "agent", "referral", "other"], default: "marketplace" },
    assignedAgentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    responsibleUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    status: {
      type: String,
      enum: ["new", "contacted", "viewing_scheduled", "offer_submitted", "converted", "closed", "spam"],
      default: "new",
      index: true,
    },
    activities: { type: [inquiryActivitySchema], default: [] },
    lastContactedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);

inquirySchema.index({ agencyId: 1, status: 1, createdAt: -1 });
inquirySchema.index({ assignedAgentId: 1, status: 1, createdAt: -1 });
inquirySchema.index({ requesterUserId: 1, createdAt: -1 });
inquirySchema.index({ listingId: 1, customerEmail: 1, createdAt: -1 });

module.exports = mongoose.model("Inquiry", inquirySchema);
