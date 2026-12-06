const AuditLog = require("../models/AuditLog");

exports.listAuditLogs = async (req, res, next) => {
  try {
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 50, 1), 100);
    const filter = {};
    if (req.query.actorUserId) filter.actorUserId = req.query.actorUserId;
    if (["POST", "PUT", "PATCH", "DELETE"].includes(req.query.method)) filter.method = req.query.method;
    if (["success", "failure"].includes(req.query.outcome)) filter.outcome = req.query.outcome;
    if (req.query.resourceType) filter.resourceType = String(req.query.resourceType).slice(0, 80);
    if (req.query.from || req.query.to) {
      filter.createdAt = {};
      if (req.query.from) {
        const from = new Date(req.query.from);
        if (Number.isNaN(from.getTime())) return res.status(400).json({ success: false, message: "Invalid from date" });
        filter.createdAt.$gte = from;
      }
      if (req.query.to) {
        const to = new Date(req.query.to);
        if (Number.isNaN(to.getTime())) return res.status(400).json({ success: false, message: "Invalid to date" });
        filter.createdAt.$lte = to;
      }
    }
    const [logs, total] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit)
        .populate("actorUserId", "fullName email platformRole").lean(),
      AuditLog.countDocuments(filter),
    ]);
    return res.json({ success: true, auditLogs: logs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { return next(error); }
};
