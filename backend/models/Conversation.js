const mongoose = require("mongoose");

const participantSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    role: {
      type: String,
      enum: ["buyer", "seller", "agent", "agency_staff"],
      required: true,
    },
    joinedAt: { type: Date, default: Date.now },
    lastReadAt: { type: Date, default: null },
    archivedAt: { type: Date, default: null },
    mutedUntil: { type: Date, default: null },
  },
  { _id: false }
);

const conversationSchema = new mongoose.Schema(
  {
    // A deterministic key ensures one thread per inquiry or deal.
    conversationKey: { type: String, required: true, unique: true, trim: true },
    type: { type: String, enum: ["inquiry", "deal"], required: true, index: true },
    subject: { type: String, trim: true, maxlength: 180, default: "" },
    participants: {
      type: [participantSchema],
      required: true,
      validate: {
        validator(value) {
          return Array.isArray(value) && value.length >= 2;
        },
        message: "A conversation must have at least two participants",
      },
    },
    listingId: { type: mongoose.Schema.Types.ObjectId, ref: "Listing", default: null, index: true },
    propertyId: { type: mongoose.Schema.Types.ObjectId, ref: "Property", default: null, index: true },
    inquiryId: { type: mongoose.Schema.Types.ObjectId, ref: "Inquiry", default: null, index: true },
    dealId: { type: mongoose.Schema.Types.ObjectId, ref: "Deal", default: null, index: true },
    agencyId: { type: mongoose.Schema.Types.ObjectId, ref: "Agency", default: null, index: true },
    status: { type: String, enum: ["active", "closed"], default: "active", index: true },
    lastMessageAt: { type: Date, default: null, index: true },
    lastMessagePreview: { type: String, trim: true, maxlength: 180, default: "" },
    lastMessageSenderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true, versionKey: false }
);

conversationSchema.index({ "participants.userId": 1, status: 1, lastMessageAt: -1, createdAt: -1 });
conversationSchema.index({ inquiryId: 1 });
conversationSchema.index({ dealId: 1 });

module.exports = mongoose.model("Conversation", conversationSchema);
