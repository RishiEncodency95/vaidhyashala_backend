/* Test backend for the browser tests: the real app on port 5099, using ONLY the throwaway
   database vedhshala_banner_test, filled with known banners and one test admin. */
import { config } from "dotenv";
import path from "path";

config({ path: path.join(__dirname, "..", ".env") });
const TEST_DB = "vedhshala_banner_test";
process.env.MONGODB_URI = process.env.MONGODB_URI!.replace(/(mongodb(?:\+srv)?:\/\/[^/]+\/)([^?]*)/, `$1${TEST_DB}`);
process.env.PORT = "5099";

(async () => {
  const mongoose = (await import("mongoose")).default;
  const app = (await import("../src/app")).default;
  const { Home2Page } = await import("../src/models/home2/Home2Page.model");
  const { HomeBanner } = await import("../src/models/home2/HomeBanner.model");
  const { Admin } = await import("../src/models/Admin.model");
  const { defaultHome2Sections, defaultHome2Seo } = await import("../src/modules/home2/home2.defaults");

  // src/config/cloudinary.ts reloads .env with override: point at the test database again
  process.env.MONGODB_URI = process.env.MONGODB_URI!.replace(/(mongodb(?:\+srv)?:\/\/[^/]+\/)([^?]*)/, `$1${TEST_DB}`);
  await mongoose.connect(process.env.MONGODB_URI!, { serverSelectionTimeoutMS: 10000 });
  if (mongoose.connection.db!.databaseName !== TEST_DB) throw new Error("Refusing: not the test database");
  await mongoose.connection.db!.dropDatabase();

  await Home2Page.create({
    key: "home2",
    sections: { ...defaultHome2Sections, hero: { ...defaultHome2Sections.hero, bannersMigrated: true } },
    seo: defaultHome2Seo,
  });
  await HomeBanner.create([
    {
      order: 1,
      eyebrow: "Rooted in Ayurveda. Focused on you.",
      titleLine1: "Your care.",
      titleLine2: "Our Ayurvedic",
      titleHighlight: "approach.",
      subtitle: "Doctor consultations, Panchakarma therapies and Ayurvedic medicines, with care tailored to you.",
      primaryButtonLabel: "Book a Consultation",
      primaryButtonLink: "",
      secondaryButtonLabel: "Explore Therapies",
      secondaryButtonLink: "/treatments",
      image: "/home/hm0.webp",
      imageAlt: "Clinic reception",
    },
    {
      order: 2,
      eyebrow: "Second banner",
      titleLine1: "Healing roots.",
      titleHighlight: "Pure care.",
      subtitle: "Test banner two.",
      primaryButtonLabel: "Shop Products",
      primaryButtonLink: "/products",
      secondaryButtonLabel: "",
      image: "/home/i2.webp",
      mobileImage: "/a1.webp",
      imageAlt: "Products",
    },
    { order: 3, titleLine1: "Switched off", isActive: false },
    { order: 4, titleLine1: "Already ended", endAt: new Date(Date.now() - 60_000) },
  ]);
  await Admin.create({
    name: "Banner Tester",
    email: "banner.tester@example.test",
    password: "BannerTest@2026",
    role: "superadmin",
    isActive: true,
  });

  app.listen(5099, () => console.log("E2E backend ready on 5099 (database: " + TEST_DB + ")"));
})().catch((e) => {
  console.error("E2E server failed:", e);
  process.exit(1);
});
