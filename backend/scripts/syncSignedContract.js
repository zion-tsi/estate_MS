require("dotenv").config();

const mongoose = require("mongoose");
const Contract = require("../models/Contract");
const Deal = require("../models/Deal");

async function main() {
  const contractId = process.argv[2];

  if (!mongoose.isValidObjectId(contractId)) {
    throw new Error("Usage: node scripts/syncSignedContract.js <CONTRACT_MONGODB_ID>");
  }

  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is missing from your .env file");
  }

  await mongoose.connect(process.env.MONGO_URI);

  const contract = await Contract.findById(contractId);
  if (!contract) {
    throw new Error("Contract not found");
  }

  const requiredParties = contract.parties.filter((party) => party.required);
  const allRequiredPartiesSigned =
    requiredParties.length > 0 && requiredParties.every((party) => Boolean(party.signedAt));

  if (contract.status !== "signed" || !allRequiredPartiesSigned) {
    throw new Error(
      "Refusing to update the deal: the contract is not signed by every required party"
    );
  }

  const deal = await Deal.findById(contract.dealId);
  if (!deal) {
    throw new Error("The deal linked to this contract was not found");
  }

  if (deal.status === "contract_signed") {
    console.log("No change needed: the deal is already contract_signed.");
    return;
  }

  if (deal.status !== "awaiting_signature") {
    throw new Error(
      `Refusing to change deal status from '${deal.status}'. Expected 'awaiting_signature'.`
    );
  }

  deal.status = "contract_signed";
  deal.statusHistory.push({
    status: "contract_signed",
    note: `Status synchronized after all required parties acknowledged contract ${contract.contractNumber}`,
    changedBy: contract.createdBy,
  });

  await deal.save();

  console.log("Deal successfully synchronized.");
  console.log(`Deal ID: ${deal._id}`);
  console.log(`Deal number: ${deal.dealNumber}`);
  console.log(`New status: ${deal.status}`);
}

main()
  .catch((error) => {
    console.error("Synchronization failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });
