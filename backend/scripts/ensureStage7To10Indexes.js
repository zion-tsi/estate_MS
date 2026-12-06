require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");

// Import only the Stage 7-10 models. createIndexes() adds declared indexes
// without dropping indexes that may already exist in the user's database.
const models = [
  require("../models/Favorite"),
  require("../models/SavedSearch"),
  require("../models/Document"),
  require("../models/VerificationRequest"),
  require("../models/AuditLog"),
];

async function run() {
  try {
    if (!process.env.MONGO_URI) throw new Error("MONGO_URI is missing from .env");
    await connectDB();
    for (const Model of models) {
      await Model.createIndexes();
      console.log(`Indexes ready: ${Model.collection.collectionName}`);
    }
    console.log("Stage 7-10 indexes created successfully.");
  } catch (error) {
    console.error("Index setup failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

run();
