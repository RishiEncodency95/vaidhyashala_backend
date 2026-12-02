import { config } from "dotenv";
import path from "path";
config({ path: path.join(__dirname, "..", ".env") });
const TEST_DB = "vedhshala_banner_test";
process.env.MONGODB_URI = process.env.MONGODB_URI!.replace(/(mongodb(?:\+srv)?:\/\/[^/]+\/)([^?]*)/, `$1${TEST_DB}`);
(async () => {
  const mongoose = (await import("mongoose")).default;
  const { HomeBanner } = await import("../src/models/home2/HomeBanner.model");
  await mongoose.connect(process.env.MONGODB_URI!);
  if (mongoose.connection.db!.databaseName !== TEST_DB) throw new Error("not the test db");
  const long = "Eyebrow (small text above the title)";
  // Written straight to the database, like a banner saved before the limits existed
  const doc = await HomeBanner.create({ order: 9, eyebrow: long, titleLine1: long, titleLine2: long, titleHighlight: long, isActive: false });
  console.log("OVERLIMIT_ID=" + doc._id);
  await mongoose.disconnect();
})();
