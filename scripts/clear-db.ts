import { connectDB, mongoose } from "@/integrations/mongodb/connection";

async function clearDatabase() {
  await connectDB();
  const db = mongoose.connection.db;

  const collections = await db.listCollections().toArray();

  for (const collection of collections) {
    if (collection.name === "setting") {
      continue;
    }
    await db.collection(collection.name).deleteMany({});
  }

  console.log("Database cleared successfully (setting collection untouched).");
  await mongoose.connection.close();
}

clearDatabase().catch((err) => {
  console.error("Failed to clear database:", err);
  process.exit(1);
});
