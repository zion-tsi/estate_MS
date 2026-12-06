const mongoose = require("mongoose");

const addressSchema = new mongoose.Schema(
  {
    country: { type: String, trim: true, default: "Ethiopia" },
    region: { type: String, trim: true, required: true, maxlength: 100 },
    city: { type: String, trim: true, required: true, maxlength: 100 },
    subCity: { type: String, trim: true, default: "", maxlength: 100 },
    woreda: { type: String, trim: true, default: "", maxlength: 50 },
    kebele: { type: String, trim: true, default: "", maxlength: 50 },
    street: { type: String, trim: true, default: "", maxlength: 150 },
    landmark: { type: String, trim: true, default: "", maxlength: 150 },
  },
  { _id: false }
);

const detailsSchema = new mongoose.Schema(
  {
    bedrooms: { type: Number, min: 0, default: 0 },
    bathrooms: { type: Number, min: 0, default: 0 },
    areaSqm: { type: Number, min: [0.01, "Area must be greater than zero"], required: true },
    lotAreaSqm: { type: Number, min: 0, default: null },
    floorNumber: { type: Number, min: 0, default: null },
    totalFloors: { type: Number, min: 1, default: null },
    parkingSpaces: { type: Number, min: 0, default: 0 },
    yearBuilt: { type: Number, min: 1800, max: new Date().getFullYear() + 5, default: null },
    furnished: {
      type: String,
      enum: ["furnished", "semi_furnished", "unfurnished", "not_applicable"],
      default: "not_applicable",
    },
    amenities: { type: [String], default: [] },
  },
  { _id: false }
);

const ownerDetailsSchema = new mongoose.Schema(
  {
    fullName: { type: String, trim: true, required: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, default: "", maxlength: 254 },
    phone: { type: String, trim: true, required: true, maxlength: 30 },
  },
  { _id: false }
);

const mediaSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1500,
      validate: {
        validator(value) {
          try {
            const parsed = new URL(value);
            return ["http:", "https:"].includes(parsed.protocol);
          } catch (_error) {
            return false;
          }
        },
        message: "Media URL must be a valid HTTP or HTTPS URL",
      },
    },
    caption: { type: String, trim: true, default: "", maxlength: 180 },
    isPrimary: { type: Boolean, default: false },
  },
  { _id: false }
);

const geoPointSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["Point"], default: "Point" },
    // GeoJSON order is [longitude, latitude].
    coordinates: {
      type: [Number],
      validate: {
        validator(value) {
          if (!Array.isArray(value) || value.length !== 2) return false;
          const [longitude, latitude] = value;
          return longitude >= -180 && longitude <= 180 && latitude >= -90 && latitude <= 90;
        },
        message: "Coordinates must be [longitude, latitude] within valid geographic ranges",
      },
    },
  },
  { _id: false }
);

const propertySchema = new mongoose.Schema(
  {
    propertyCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    propertyName: {
      type: String,
      required: [true, "Property name is required"],
      trim: true,
      minlength: [3, "Property name must contain at least 3 characters"],
      maxlength: [150, "Property name cannot exceed 150 characters"],
    },
    propertyType: {
      type: String,
      required: true,
      enum: [
        "apartment",
        "house",
        "villa",
        "townhouse",
        "condominium",
        "office",
        "retail",
        "warehouse",
        "industrial",
        "land",
        "building",
        "other",
      ],
      index: true,
    },
    address: { type: addressSchema, required: true },
    location: { type: geoPointSchema, default: undefined },
    details: { type: detailsSchema, required: true },
    media: {
      type: [mediaSchema],
      default: [],
      validate: {
        validator(value) {
          return Array.isArray(value) && value.length <= 30;
        },
        message: "A property can have at most 30 media items",
      },
    },
    // When a property is self-listed, ownerUserId points to the signed-in owner.
    // For agency-managed listings, owner details can represent an owner who has no platform account.
    ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    ownerDetails: { type: ownerDetailsSchema, required: true, select: false },
    agencyId: { type: mongoose.Schema.Types.ObjectId, ref: "Agency", default: null, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    status: { type: String, enum: ["active", "archived"], default: "active", index: true },
  },
  { timestamps: true, versionKey: false }
);

propertySchema.index({ "address.city": 1, propertyType: 1, status: 1 });
propertySchema.index({ location: "2dsphere" });
propertySchema.index({ agencyId: 1, createdAt: -1 });

module.exports = mongoose.model("Property", propertySchema);
