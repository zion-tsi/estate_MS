const mongoose = require("mongoose");

const addressSchema = new mongoose.Schema(
  {
    country: { type: String, trim: true, default: "Ethiopia" },
    region: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    subCity: { type: String, trim: true, default: "" },
    woreda: { type: String, trim: true, default: "" },
    kebele: { type: String, trim: true, default: "" },
    street: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const agencySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Agency name is required"],
      trim: true,
      minlength: [2, "Agency name must contain at least 2 characters"],
      maxlength: [120, "Agency name cannot exceed 120 characters"],
    },
    legalName: { type: String, trim: true, maxlength: 160, default: "" },
    description: { type: String, trim: true, maxlength: 2000, default: "" },
    email: {
      type: String,
      required: [true, "Agency email is required"],
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid agency email address"],
    },
    phone: {
      type: String,
      required: [true, "Agency phone number is required"],
      trim: true,
      maxlength: 30,
    },
    website: { type: String, trim: true, maxlength: 255, default: "" },
    logoUrl: { type: String, trim: true, maxlength: 1000, default: "" },
    licenseNumber: {
      type: String,
      trim: true,
      maxlength: 100,
      default: undefined,
    },
    address: { type: addressSchema, default: () => ({}) },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: ["pending", "verified", "rejected"],
      default: "pending",
      index: true,
    },
    verificationNote: { type: String, trim: true, maxlength: 1000, default: "" },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    verifiedAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ["active", "suspended", "closed"],
      default: "active",
      index: true,
    },
    isPublicProfile: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false }
);

// A license number is optional during initial application, but if supplied it must be unique.
agencySchema.index(
  { licenseNumber: 1 },
  { unique: true, sparse: true, name: "uniq_agency_license_number" }
);
agencySchema.index({ name: 1, "address.city": 1 });

module.exports = mongoose.model("Agency", agencySchema);
