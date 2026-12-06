const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    type: {
      type: String,
      enum: [
        "message_received",
        "inquiry_received",
        "viewing_requested",
        "viewing_updated",
        "offer_received",
        "offer_updated",
        "deal_updated",
        "contract_ready",
        "system",
      ],
      default: "system",
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    body: { type: String, required: true, trim: true, maxlength: 1000 },
    resourceType: {
      type: String,
      enum: ["conversation", "message", "inquiry", "viewing", "offer", "deal", "contract", "listing", "system"],
      default: "system",
    },
    resourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
    readAt: { type: Date, default: null, index: true },
  },
  { timestamps: true, versionKey: false }
);

notificationSchema.index({ recipientId: 1, readAt: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
