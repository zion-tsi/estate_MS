const AuditLog = require("../models/AuditLog");

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

module.exports = function auditRequestMiddleware(req, res, next) {
  if (!req.originalUrl.startsWith("/api/") || !MUTATING_METHODS.has(req.method)) return next();

  res.once("finish", () => {
    const pathOnly = String(req.path || req.originalUrl.split("?")[0]).slice(0, 500);
    const segments = pathOnly.split("/").filter(Boolean);
    const resourceType = segments[0] === "api" ? (segments[1] || "api") : (segments[0] || "api");
    const resourceId = ["userId", "agencyId", "propertyId", "listingId", "inquiryId", "viewingId", "offerId", "dealId", "contractId", "documentId", "verificationId", "searchId"]
      .map((key) => req.params?.[key])
      .find(Boolean);

    AuditLog.create({
      actorUserId: req.user?._id || null,
      action: `${req.method} ${pathOnly}`.slice(0, 220),
      method: req.method,
      route: pathOnly,
      statusCode: res.statusCode,
      outcome: res.statusCode < 400 ? "success" : "failure",
      resourceType: String(resourceType).slice(0, 80),
      resourceId: resourceId ? String(resourceId).slice(0, 100) : "",
      requestId: String(req.get("x-request-id") || "").slice(0, 100),
    }).catch((error) => {
      // Audit persistence must never break a completed API response.
      console.error("Audit log write failed:", error.message);
    });
  });
  return next();
};
