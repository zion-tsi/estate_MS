const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
  {
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    action: { type: String, required: true, trim: true, maxlength: 220, index: true },
    method: { type: String, required: true, enum: ["POST", "PUT", "PATCH", "DELETE"] },
    route: { type: String, required: true, trim: true, maxlength: 500 },
    statusCode: { type: Number, required: true },
    outcome: { type: String, enum: ["success", "failure"], required: true, index: true },
    resourceType: { type: String, trim: true, maxlength: 80, default: "" },
    resourceId: { type: String, trim: true, maxlength: 100, default: "" },
    requestId: { type: String, trim: true, maxlength: 100, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actorUserId: 1, createdAt: -1 });
auditLogSchema.index({ resourceType: 1, resourceId: 1, createdAt: -1 });

module.exports = mongoose.model("AuditLog", auditLogSchema);
