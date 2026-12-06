require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const agencyRoutes = require("./routes/agencyRoutes");
const adminAgencyRoutes = require("./routes/adminAgencyRoutes");
const propertyRoutes = require("./routes/propertyRoutes");
const listingRoutes = require("./routes/listingRoutes");
const adminListingRoutes = require("./routes/adminListingRoutes");
const inquiryRoutes = require("./routes/inquiryRoutes");
const viewingRoutes = require("./routes/viewingRoutes");
const offerRoutes = require("./routes/offerRoutes");
const dealRoutes = require("./routes/dealRoutes");
const contractRoutes = require("./routes/contractRoutes");
const adminDealRoutes = require("./routes/adminDealRoutes");
const conversationRoutes = require("./routes/conversationRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const favoriteRoutes = require("./routes/favoriteRoutes");
const savedSearchRoutes = require("./routes/savedSearchRoutes");
const documentRoutes = require("./routes/documentRoutes");
const verificationRoutes = require("./routes/verificationRoutes");
const adminVerificationRoutes = require("./routes/adminVerificationRoutes");
const adminUserRoutes = require("./routes/adminUserRoutes");
const adminAuditRoutes = require("./routes/adminAuditRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");

const auditRequestMiddleware = require("./middleware/auditRequestMiddleware");
const { notFound, errorHandler } = require("./middleware/errorMiddleware");

const app = express();

const allowedOrigins = process.env.CLIENT_URL
  ? process.env.CLIENT_URL.split(",").map((origin) => origin.trim()).filter(Boolean)
  : process.env.NODE_ENV !== "production";

app.use(helmet());
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

app.use("/api", auditRequestMiddleware);

app.get("/", (_req, res) => {
  res.status(200).json({ success: true, message: "Real Estate Marketplace API is running" });
});

app.use("/api/auth", authRoutes);
app.use("/api/agencies", agencyRoutes);
app.use("/api/admin/agencies", adminAgencyRoutes);
app.use("/api/properties", propertyRoutes);
app.use("/api/listings", listingRoutes);
app.use("/api/admin/listings", adminListingRoutes);
app.use("/api/inquiries", inquiryRoutes);
app.use("/api/viewings", viewingRoutes);
app.use("/api/offers", offerRoutes);
app.use("/api/deals", dealRoutes);
app.use("/api/contracts", contractRoutes);
app.use("/api/admin/deals", adminDealRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/favorites", favoriteRoutes);
app.use("/api/saved-searches", savedSearchRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/verifications", verificationRoutes);

app.use("/api/admin/verifications", adminVerificationRoutes);
app.use("/api/admin/users", adminUserRoutes);
app.use("/api/admin/audit-logs", adminAuditRoutes);

app.use("/api/dashboard", dashboardRoutes);

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    if (!process.env.MONGO_URI) throw new Error("MONGO_URI is missing from the environment");
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
      throw new Error("Set JWT_SECRET in .env to a random value of at least 32 characters");
    }

    await connectDB();
    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
    });
  } catch (error) {
    console.error(`Server startup failed: ${error.message}`);
    process.exit(1);
  }
}

startServer();
