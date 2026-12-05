const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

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

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: [true, "Full name is required"],
      trim: true,
      minlength: [2, "Full name must contain at least 2 characters"],
      maxlength: [100, "Full name cannot exceed 100 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email address"],
      index: true,
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [30, "Phone number is too long"],
      default: "",
    },
    // This field temporarily receives the plain password during registration.
    // The pre-save hook hashes it before MongoDB stores it.
    passwordHash: {
      type: String,
      required: [true, "Password is required"],
      select: false,
    },
    roles: {
      type: [
        {
          type: String,
          enum: ["buyer", "seller", "agent"],
        },
      ],
      default: ["buyer"],
      validate: {
        validator: (roles) => Array.isArray(roles) && roles.length > 0,
        message: "A user must have at least one role",
      },
    },
    // Never accept platformRole from public registration or profile updates.
    platformRole: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
      select: true,
    },
    profile: {
      avatarUrl: { type: String, trim: true, default: "" },
      bio: { type: String, trim: true, maxlength: 500, default: "" },
      address: { type: addressSchema, default: () => ({}) },
    },
    accountStatus: {
      type: String,
      enum: ["active", "suspended", "deactivated"],
      default: "active",
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: ["unverified", "pending", "verified", "rejected"],
      default: "unverified",
      index: true,
    },
    emailVerified: { type: Boolean, default: false },
    phoneVerified: { type: Boolean, default: false },
    lastLogin: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Normalize roles and make sure every marketplace user can act as a buyer.
userSchema.pre("validate", function () {
  if (Array.isArray(this.roles)) {
    this.roles = [...new Set(this.roles)];
    if (!this.roles.includes("buyer")) this.roles.unshift("buyer");
  }
});

// Hash only when the password field is new or has changed.
userSchema.pre("save", async function () {
  if (!this.isModified("passwordHash")) return;
  this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
});

userSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.passwordHash);
};

module.exports = mongoose.model("User", userSchema);
