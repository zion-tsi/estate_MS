const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const mongoose = require("mongoose");
const Document = require("../models/Document");
const Property = require("../models/Property");
const Listing = require("../models/Listing");
const { canAccessEntity } = require("../utils/documentAccess");

function publicBaseUrl(req) {
  const configured = process.env.API_PUBLIC_URL;
  if (configured) return configured.replace(/\/$/, "");
  return `${req.protocol}://${req.get("host")}`;
}

function safeDelete(filePath) {
  if (!filePath) return;
  fs.promises.unlink(filePath).catch(() => {});
}

exports.uploadDocument = async (req, res, next) => {
  let createdDocument = null;
  try {
    if (!req.file) return res.status(400).json({ success: false, message: "Select a file using the form-data field named 'file'" });
    const { entityType, entityId, category, caption = "" } = req.body || {};
    const isPublic = String(req.body.isPublic || "false").toLowerCase() === "true";
    const entityTypes = ["user", "agency", "property", "listing", "inquiry", "deal", "contract"];
    const categories = ["property_photo", "floor_plan", "ownership_proof", "agency_license", "identity_document", "contract", "payment_receipt", "other"];

    if (!entityTypes.includes(entityType) || !mongoose.isValidObjectId(entityId)) {
      safeDelete(req.file.path);
      return res.status(400).json({ success: false, message: "A valid entityType and entityId are required" });
    }
    if (!categories.includes(category)) {
      safeDelete(req.file.path);
      return res.status(400).json({ success: false, message: "Invalid document category" });
    }
    if (isPublic && !(entityType === "property" && category === "property_photo")) {
      safeDelete(req.file.path);
      return res.status(400).json({ success: false, message: "Only property photos may be marked public" });
    }
    if (!(await canAccessEntity(req.user, entityType, entityId))) {
      safeDelete(req.file.path);
      return res.status(403).json({ success: false, message: "You do not have permission to attach a file to this record" });
    }

    let agencyId = null;
    let ownerUserId = null;
    if (entityType === "property") {
      const property = await Property.findById(entityId).select("agencyId ownerUserId").lean();
      agencyId = property?.agencyId || null;
      ownerUserId = property?.ownerUserId || null;
    } else if (entityType === "listing") {
      const listing = await Listing.findById(entityId).select("agencyId propertyId").lean();
      agencyId = listing?.agencyId || null;
      const property = listing ? await Property.findById(listing.propertyId).select("ownerUserId").lean() : null;
      ownerUserId = property?.ownerUserId || null;
    } else if (entityType === "agency") {
      agencyId = entityId;
    } else if (entityType === "user") {
      ownerUserId = entityId;
    }

    const checksum = crypto.createHash("sha256").update(await fs.promises.readFile(req.file.path)).digest("hex");
    const document = await Document.create({
      uploadedBy: req.user._id,
      ownerUserId,
      agencyId,
      entityType,
      entityId,
      category,
      originalName: path.basename(req.file.originalname).slice(0, 255),
      storedFilename: req.file.filename,
      storagePath: path.resolve(req.file.path),
      mimeType: req.file.mimetype,
      sizeBytes: req.file.size,
      caption: String(caption).slice(0, 250),
      isPublic,
      checksum,
    });

    createdDocument = document;
    const contentUrl = `${publicBaseUrl(req)}/api/documents/${document._id}/content`;
    if (isPublic && category === "property_photo") {
      const property = await Property.findById(entityId).select("+ownerDetails");
      if (property) {
        if (req.body.isPrimary === "true") property.media.forEach((media) => { media.isPrimary = false; });
        property.media.push({ url: contentUrl, caption: document.caption, isPrimary: req.body.isPrimary === "true" });
        await property.save();
      }
    }

    return res.status(201).json({ success: true, message: "Document uploaded successfully", document: { ...document.toJSON(), contentUrl } });
  } catch (error) {
    if (createdDocument) await Document.deleteOne({ _id: createdDocument._id }).catch(() => {});
    if (req.file?.path) safeDelete(req.file.path);
    return next(error);
  }
};

exports.getMyDocuments = async (req, res, next) => {
  try {
    const page = Math.max(Number.parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 20, 1), 100);
    const filter = { $or: [{ uploadedBy: req.user._id }, { ownerUserId: req.user._id }] };
    const [documents, total] = await Promise.all([
      Document.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Document.countDocuments(filter),
    ]);
    return res.json({ success: true, documents, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (error) { return next(error); }
};

exports.getDocumentMetadata = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.documentId)) return res.status(400).json({ success: false, message: "Invalid document ID" });
    const document = await Document.findById(req.params.documentId).lean();
    if (!document) return res.status(404).json({ success: false, message: "Document not found" });
    if (!(await canAccessEntity(req.user, document.entityType, document.entityId)) && String(document.uploadedBy) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "You cannot view this document" });
    }
    return res.json({ success: true, document });
  } catch (error) { return next(error); }
};

exports.getDocumentContent = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.documentId)) return res.status(400).json({ success: false, message: "Invalid document ID" });
    const document = await Document.findById(req.params.documentId).select("+storagePath +storedFilename");
    if (!document) return res.status(404).json({ success: false, message: "Document not found" });

    if (document.isPublic) {
      if (document.entityType !== "property" || document.category !== "property_photo") {
        return res.status(403).json({ success: false, message: "This file is not publicly accessible" });
      }
      const publishedListing = await Listing.exists({ propertyId: document.entityId, status: "published" });
      if (!publishedListing) return res.status(404).json({ success: false, message: "Public property media is unavailable" });
    } else {
      if (!req.user) return res.status(401).json({ success: false, message: "Authentication is required to access this file" });
      if (!(await canAccessEntity(req.user, document.entityType, document.entityId)) && String(document.uploadedBy) !== String(req.user._id)) {
        return res.status(403).json({ success: false, message: "You do not have permission to access this file" });
      }
    }

    if (!fs.existsSync(document.storagePath)) return res.status(404).json({ success: false, message: "File is missing from storage" });
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", document.mimeType);
    const disposition = req.query.download === "true" ? "attachment" : "inline";
    const safeName = document.originalName.replace(/[\r\n"\\]/g, "_");
    res.setHeader("Content-Disposition", `${disposition}; filename="${safeName}"`);
    return res.sendFile(path.resolve(document.storagePath));
  } catch (error) { return next(error); }
};

exports.deleteDocument = async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.documentId)) return res.status(400).json({ success: false, message: "Invalid document ID" });
    const document = await Document.findById(req.params.documentId).select("+storagePath");
    if (!document) return res.status(404).json({ success: false, message: "Document not found" });
    const isUploader = String(document.uploadedBy) === String(req.user._id);
    const isAdmin = req.user.platformRole === "admin";
    const isPropertyOrAgencyManager = ["property", "listing", "agency"].includes(document.entityType)
      && await canAccessEntity(req.user, document.entityType, document.entityId);
    if (!isUploader && !isAdmin && !isPropertyOrAgencyManager) return res.status(403).json({ success: false, message: "Only the uploader, an authorized property/agency manager, or a platform admin can delete this document" });

    if (document.entityType === "property" && document.category === "property_photo" && document.isPublic) {
      createdDocument = document;
    const contentUrl = `${publicBaseUrl(req)}/api/documents/${document._id}/content`;
      await Property.updateOne({ _id: document.entityId }, { $pull: { media: { url: contentUrl } } });
    }
    const storagePath = document.storagePath;
    await document.deleteOne();
    safeDelete(storagePath);
    return res.json({ success: true, message: "Document deleted" });
  } catch (error) { return next(error); }
};
