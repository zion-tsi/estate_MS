const mongoose = require("mongoose");

const agencyMembershipSchema = new mongoose.Schema(
  {
    agencyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Agency",
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    role: {
      type: String,
      enum: ["owner", "manager", "agent"],
      required: true,
    },
    status: {
      type: String,
      enum: ["invited", "active", "suspended", "declined", "removed"],
      default: "invited",
      index: true,
    },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    acceptedAt: { type: Date, default: null },
    removedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);

agencyMembershipSchema.index({ agencyId: 1, userId: 1 }, { unique: true });
agencyMembershipSchema.index({ userId: 1, status: 1 });
agencyMembershipSchema.index({ agencyId: 1, status: 1, role: 1 });

module.exports = mongoose.model("AgencyMembership", agencyMembershipSchema);
