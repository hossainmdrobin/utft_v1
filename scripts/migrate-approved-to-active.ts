import { connectDB, mongoose } from "@/integrations/mongodb/connection";
import { Member } from "@/models/member";

async function migrateApprovedToActive() {
  await connectDB();

  const before = await Member.countDocuments({ stage: "approved" });
  console.log(`Members with stage "approved" before migration: ${before}`);

  const result = await Member.updateMany({ stage: "approved" }, { $set: { stage: "active" } });
  console.log(`Matched: ${result.matchedCount}, Modified: ${result.modifiedCount}`);

  const remaining = await Member.countDocuments({ stage: "approved" });
  console.log(`Members with stage "approved" after migration: ${remaining}`);

  const active = await Member.countDocuments({ stage: "active" });
  console.log(`Members with stage "active": ${active}`);

  await mongoose.connection.close();
  console.log("Migration complete.");
}

migrateApprovedToActive().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
