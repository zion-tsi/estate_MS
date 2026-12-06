const mongoose = require("mongoose");

const viewingActivitySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ["requested", "confirmed", "rescheduled", "cancelled", "completed", "no_show"],
      required: true,
    },
    note: { type: String, trim: true, maxlength: 1000, default: "" },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const viewingSchema = new mongoose.Schema(
  {
    viewingNumber: { type: String, required: true, unique: true, trim: true, uppercase: true, index: true },
    inquiryId: { type: mongoose.Schema.Types.ObjectId, ref: "Inquiry", required: true, index: true },
    listingId: { type: mongoose.Schema.Types.ObjectId, ref: "Listing", required: true, index: true },
    propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", required: true, index: true },
    agencyId: { type: mongoose.Schema.Types.ObjectId, ref: "Agency", default: null, index: true },
    requesterUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    customerName: { type: String, required: true, trim: true, maxlength: 120 },
    customerEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    customerPhone: { type: String, required: true, trim: true, maxlength: 30 },
    agentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    responsibleUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    scheduledAt: { type: Date, required: true, index: true },
    endsAt: { type: Date, required: true, index: true },
    durationMinutes: { type: Number, min: 15, max: 180, default: 30 },
    status: {
      type: String,
      enum: ["requested", "confirmed", "rescheduled", "completed", "cancelled", "no_show"],
      default: "requested",
      index: true,
    },
    customerNote: { type: String, trim: true, maxlength: 1200, default: "" },
    staffNote: { type: String, trim: true, maxlength: 1200, default: "" },
    cancellationReason: { type: String, trim: true, maxlength: 500, default: "" },
    feedback: { type: String, trim: true, maxlength: 1500, default: "" },
    activities: { type: [viewingActivitySchema], default: [] },
  },
  { timestamps: true, versionKey: false }
);

viewingSchema.index({ agentId: 1, status: 1, scheduledAt: 1 });
viewingSchema.index({ responsibleUserId: 1, status: 1, scheduledAt: 1 });
viewingSchema.index({ requesterUserId: 1, scheduledAt: -1 });
viewingSchema.index({ agencyId: 1, status: 1, scheduledAt: 1 });
viewingSchema.index({ listingId: 1, scheduledAt: -1 });

module.exports = mongoose.model("Viewing", viewingSchema);
