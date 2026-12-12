import { connectDB, mongoose } from "@/integrations/mongodb/connection";
import { Setting } from "@/integrations/mongodb/models/Setting";
import { Member } from "@/integrations/mongodb/models/Member";

async function clearDatabase() {
  await connectDB();
  const db = mongoose.connection.db;

  // Resolve collection names from the models so Mongoose pluralization is respected
  // (Setting -> "settings", Member -> "members").
  const keep = new Set([Setting.collection.name, Member.collection.name]);

  const collections = await db.listCollections().toArray();

  for (const collection of collections) {
    if (keep.has(collection.name)) {
      continue;
    }
    await db.collection(collection.name).deleteMany({});
  }

  console.log(
    `Database cleared successfully (${[...keep].join(", ")} collections untouched).`
  );
  await mongoose.connection.close();
}

clearDatabase().catch((err) => {
  console.error("Failed to clear database:", err);
  process.exit(1);
});
