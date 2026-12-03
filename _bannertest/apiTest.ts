/* Home Banners: end-to-end API test against a throwaway database (vedhshala_banner_test).
   The real database is never opened. Run: npx tsx _bannertest/apiTest.ts */
import { config } from "dotenv";
import path from "path";

config({ path: path.join(__dirname, "..", ".env") });
const TEST_DB = "vedhshala_banner_test";
process.env.MONGODB_URI = process.env.MONGODB_URI!.replace(/(mongodb(?:\+srv)?:\/\/[^/]+\/)([^?]*)/, `$1${TEST_DB}`);

let pass = 0;
let fail = 0;
const check = (name: string, ok: boolean, detail?: unknown) => {
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || detail === undefined ? "" : `  →  ${JSON.stringify(detail).slice(0, 300)}`}`);
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const mongoose = (await import("mongoose")).default;
  const jwt = (await import("jsonwebtoken")).default;
  const app = (await import("../src/app")).default;
  const { Home2Page } = await import("../src/models/home2/Home2Page.model");
  const { HomeBanner } = await import("../src/models/home2/HomeBanner.model");
  const { defaultHome2Sections, defaultHome2Seo } = await import("../src/modules/home2/home2.defaults");

  // src/config/cloudinary.ts reloads .env with override: point at the test database again
  process.env.MONGODB_URI = process.env.MONGODB_URI!.replace(/(mongodb(?:\+srv)?:\/\/[^/]+\/)([^?]*)/, `$1${TEST_DB}`);
  await mongoose.connect(process.env.MONGODB_URI!, { serverSelectionTimeoutMS: 10000 });
  const dbName = mongoose.connection.db!.databaseName;
  if (dbName !== TEST_DB) throw new Error(`Refusing to run: connected to ${dbName}`);
  await mongoose.connection.db!.dropDatabase();
  console.log(`(using throwaway database ${dbName})\n`);

  // Old layout: one hero on the page, no banners yet (like the real site before the upgrade)
  const legacyHero = {
    ...defaultHome2Sections.hero,
    eyebrow: "Rooted in Ayurven yo",
    titleLine1: "Your ca",
    image: "",
  } as Record<string, unknown>;
  delete legacyHero.autoplaySeconds;
  await Home2Page.create({ key: "home2", sections: { ...defaultHome2Sections, hero: legacyHero }, seo: defaultHome2Seo });

  const server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://localhost:${(server.address() as { port: number }).port}/api/v1`;
  const secret = process.env.ACCESS_TOKEN_SECRET!;
  const superToken = jwt.sign({ id: new mongoose.Types.ObjectId().toString(), role: "superadmin" }, secret, { expiresIn: "10m" });
  const staffToken = jwt.sign({ id: new mongoose.Types.ObjectId().toString(), role: "admin" }, secret, { expiresIn: "10m" });

  const call = async (method: string, url: string, body?: unknown, token: string | null = superToken) => {
    const res = await fetch(base + url, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await res.json().catch(() => null)) as { data?: any; message?: string; errors?: string[] } | null;
    return { status: res.status, data: json?.data, message: json?.message, errors: json?.errors ?? [] };
  };
  const publicHero = async () => (await call("GET", "/website/home2", undefined, null)).data.hero;
  const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();
  const IMG = "https://res.cloudinary.com/demo/banner.webp";

  // ── 1. Old hero becomes the first banner ───────────────────────────────────
  console.log("── Migration of the old single hero");
  const parallel = await Promise.all([1, 2, 3, 4, 5].map(() => publicHero()));
  const hero = parallel[0];
  check("public hero is { autoplaySeconds, slides }", Array.isArray(hero?.slides) && typeof hero.autoplaySeconds === "number", hero);
  check("slide time defaults to 5 seconds", hero.autoplaySeconds === 5, hero.autoplaySeconds);
  check("old hero text copied as it was", hero.slides[0]?.titleLine1 === "Your ca" && hero.slides[0]?.eyebrow === "Rooted in Ayurven yo", hero.slides[0]);
  check("5 requests at once still create only ONE banner", (await HomeBanner.countDocuments()) === 1, await HomeBanner.countDocuments());
  const page = await Home2Page.findOne({ key: "home2" }).lean();
  check("page marked as migrated", (page?.sections as any)?.hero?.bannersMigrated === true);
  await publicHero();
  check("reading again does not add another banner", (await HomeBanner.countDocuments()) === 1);
  const firstId = String(hero.slides[0]._id);

  // ── 2. Login and permissions ────────────────────────────────────────────────
  console.log("\n── Login and permissions");
  check("no login → 401", (await call("GET", "/cms/home2/banners", undefined, null)).status === 401);
  check("bad token → 401", (await call("GET", "/cms/home2/banners", undefined, "abc")).status === 401);
  check("staff without Content permission → 403", (await call("GET", "/cms/home2/banners", undefined, staffToken)).status === 403);
  check("staff cannot create → 403", (await call("POST", "/cms/home2/banners", { titleLine1: "X" }, staffToken)).status === 403);
  const list0 = await call("GET", "/cms/home2/banners");
  check("super admin lists banners", list0.status === 200 && list0.data.length === 1, list0);

  // ── 3. Validation and character limits ─────────────────────────────────────
  console.log("\n── Validation and character limits");
  const bad = async (name: string, body: unknown, expect: string) => {
    const r = await call("POST", "/cms/home2/banners", body);
    check(name, r.status === 400 && r.errors.join(" ").includes(expect), { status: r.status, errors: r.errors });
  };
  // Only the banner image is required
  await bad("no image (only a schedule) → rejected", { startAt: iso(3600e3), isActive: false }, "image: Please upload the banner image");
  await bad("title, text and buttons but no image → rejected", { titleLine1: "Sale", subtitle: "Big sale", primaryButtonLabel: "Shop" }, "image: Please upload the banner image");
  await bad("only spaces as the image → rejected", { image: "   " }, "image: Please upload the banner image");
  const pictureOnly = await call("POST", "/cms/home2/banners", { image: IMG, isActive: false });
  check("image only, no title / text / buttons / dates → saved", pictureOnly.status === 201 && pictureOnly.data.titleLine1 === "" && pictureOnly.data.primaryButtonLabel === "", pictureOnly);
  const pictureScheduled = await call("POST", "/cms/home2/banners", { image: IMG, startAt: iso(3600e3), endAt: iso(7200e3) });
  check("image + schedule only → saved", pictureScheduled.status === 201, pictureScheduled);
  for (const b of [pictureOnly, pictureScheduled]) if (b.data?._id) await call("DELETE", `/cms/home2/banners/${b.data._id}`);
  await bad("title line 1 with 16 chars → rejected", { image: IMG, titleLine1: "x".repeat(16) }, "titleLine1: Keep it within 15");
  await bad("title line 2 with 17 chars → rejected", { image: IMG, titleLine1: "A", titleLine2: "x".repeat(17) }, "titleLine2: Keep it within 16");
  await bad("highlight with 15 chars → rejected", { image: IMG, titleLine1: "A", titleHighlight: "x".repeat(15) }, "titleHighlight: Keep it within 14");
  await bad("eyebrow with 41 chars → rejected", { image: IMG, titleLine1: "A", eyebrow: "x".repeat(41) }, "eyebrow: Keep it within 40");
  await bad("subtitle with 101 chars → rejected", { image: IMG, titleLine1: "A", subtitle: "x".repeat(101) }, "subtitle: Keep it within 100");
  await bad("button 1 with 25 chars → rejected", { image: IMG, titleLine1: "A", primaryButtonLabel: "x".repeat(25) }, "primaryButtonLabel: Keep it within 24");
  await bad("button 2 with 23 chars → rejected", { image: IMG, titleLine1: "A", secondaryButtonLabel: "x".repeat(23) }, "secondaryButtonLabel: Keep it within 22");
  await bad("unknown field → rejected", { image: IMG, titleLine1: "A", order: 5 }, "Unrecognized key");
  await bad("wrong date → rejected", { image: IMG, titleLine1: "A", startAt: "tomorrow" }, "startAt: Invalid date and time");
  await bad("end before start → rejected", { image: IMG, titleLine1: "A", startAt: iso(3600e3), endAt: iso(1800e3) }, "endAt: The end date must be after the start date");
  const exact = await call("POST", "/cms/home2/banners", {
    eyebrow: "x".repeat(40),
    titleLine1: "x".repeat(15),
    titleLine2: "x".repeat(16),
    titleHighlight: "x".repeat(14),
    subtitle: "x".repeat(100),
    primaryButtonLabel: "x".repeat(24),
    secondaryButtonLabel: "x".repeat(22),
    image: IMG,
    isActive: false,
  });
  check("text exactly at every limit → accepted", exact.status === 201, exact);
  const spaces = await call("POST", "/cms/home2/banners", { image: IMG, titleLine1: "   Trimmed   ", isActive: false });
  check("extra spaces are trimmed", spaces.status === 201 && spaces.data.titleLine1 === "Trimmed", spaces.data?.titleLine1);

  // ── 4. Schedule ─────────────────────────────────────────────────────────────
  console.log("\n── Schedule");
  const mk = async (body: Record<string, unknown>) => (await call("POST", "/cms/home2/banners", { image: IMG, ...body })).data;
  const live = await mk({ titleLine1: "Live now", primaryButtonLink: "/products" });
  const window_ = await mk({ titleLine1: "In window", startAt: iso(-3600e3), endAt: iso(3600e3) });
  const future = await mk({ titleLine1: "Starts later", startAt: iso(3600e3) });
  const ended = await mk({ titleLine1: "Ended", endAt: iso(-60e3) });
  const off = await mk({ titleLine1: "Switched off", isActive: false });
  const titles = (await publicHero()).slides.map((s: { titleLine1: string }) => s.titleLine1);
  check("live banner shown", titles.includes("Live now"), titles);
  check("banner inside its dates shown", titles.includes("In window"), titles);
  check("banner starting later hidden", !titles.includes("Starts later"), titles);
  check("ended banner hidden", !titles.includes("Ended"), titles);
  check("switched-off banner hidden", !titles.includes("Switched off"), titles);
  check("public slides carry no admin fields", (await publicHero()).slides.every((s: object) => !("order" in s) && !("isActive" in s) && !("updatedBy" in s)));
  check("public slides in banner order", JSON.stringify(titles) === JSON.stringify(["Your ca", "Live now", "In window"]), titles);

  check("website is told when the next banner starts (not its content)", new Date((await publicHero()).nextStartAt).getTime() === new Date(future.startAt).getTime(), (await publicHero()).nextStartAt);
  const soon = await mk({ titleLine1: "Starts in 3s", startAt: iso(3000) });
  check("next start time moves to the sooner banner", new Date((await publicHero()).nextStartAt).getTime() === new Date(soon.startAt).getTime());
  check("future banner content is not sent early", !JSON.stringify(await publicHero()).includes("Starts in 3s"));
  const short = await mk({ titleLine1: "Ends in 3s", endAt: iso(3000) });
  let t = (await publicHero()).slides.map((s: { titleLine1: string }) => s.titleLine1);
  check("before its start time → hidden", !t.includes("Starts in 3s"), t);
  check("before its end time → shown", t.includes("Ends in 3s"), t);
  await sleep(4000);
  t = (await publicHero()).slides.map((s: { titleLine1: string }) => s.titleLine1);
  check("after its start time → shown by itself", t.includes("Starts in 3s"), t);
  check("after its end time → hidden by itself", !t.includes("Ends in 3s"), t);
  check("after it starts, next start time points to the later banner", new Date((await publicHero()).nextStartAt).getTime() === new Date(future.startAt).getTime());

  // ── 5. Edit ─────────────────────────────────────────────────────────────────
  console.log("\n── Edit");
  let r = await call("PUT", `/cms/home2/banners/${future._id}`, { endAt: iso(1800e3) });
  check("only end date sent, before saved start → rejected", r.status === 400 && r.errors.join().includes("endAt"), r);
  r = await call("PUT", `/cms/home2/banners/${live._id}`, { image: "" });
  check("removing the image → rejected", r.status === 400 && r.errors.join().includes("image: Please upload the banner image"), r);
  r = await call("PUT", `/cms/home2/banners/${live._id}`, { image: "", titleLine1: "Still text" });
  check("removing the image is rejected even with text", r.status === 400 && r.errors.join().includes("image"), r);
  r = await call("PUT", `/cms/home2/banners/${live._id}`, { titleLine1: "", subtitle: "", primaryButtonLabel: "", primaryButtonLink: "" });
  check("clearing all text and buttons (image stays) → saved", r.status === 200 && r.data.titleLine1 === "" && r.data.image === IMG, r.data);
  await call("PUT", `/cms/home2/banners/${live._id}`, { titleLine1: "Live now", primaryButtonLink: "/products" });
  // An image-only banner: saved, live, and on the website without any text
  const pic = (await call("POST", "/cms/home2/banners", { image: "https://res.cloudinary.com/demo/sale.webp", imageAlt: "Monsoon sale" })).data;
  const picSlide = (await publicHero()).slides.find((s: { _id: string }) => s._id === pic._id);
  check("image-only banner goes live on the website", picSlide && picSlide.image.endsWith("sale.webp") && picSlide.titleLine1 === "" && picSlide.primaryButtonLabel === "", picSlide);
  await call("DELETE", `/cms/home2/banners/${pic._id}`);
  // The migrated old banner has no image: its on/off switch still works, a full save needs one
  r = await call("PUT", `/cms/home2/banners/${firstId}`, { isActive: false });
  check("old banner without image: switch off works", r.status === 200 && r.data.isActive === false, r);
  r = await call("PUT", `/cms/home2/banners/${firstId}`, { isActive: true });
  check("old banner without image: switch on works", r.status === 200 && r.data.isActive === true, r);
  r = await call("PUT", `/cms/home2/banners/${firstId}`, { titleLine1: "Your ca", image: "" });
  check("old banner without image: saving the form asks for the image", r.status === 400 && r.errors.join().includes("image"), r);
  r = await call("PUT", `/cms/home2/banners/${live._id}`, { titleLine1: "x".repeat(16) });
  check("edit over the limit → rejected", r.status === 400, r);
  r = await call("PUT", `/cms/home2/banners/${live._id}`, { subtitle: "New subtitle" });
  check("partial edit saved, other fields kept", r.status === 200 && r.data.subtitle === "New subtitle" && r.data.titleLine1 === "Live now", r.data);
  r = await call("PUT", `/cms/home2/banners/${future._id}`, { startAt: null });
  check("clearing the start date makes it live", r.status === 200 && (await publicHero()).slides.some((s: { titleLine1: string }) => s.titleLine1 === "Starts later"));
  r = await call("PUT", `/cms/home2/banners/${live._id}`, { isActive: false });
  check("switching off hides it from the website", r.status === 200 && !(await publicHero()).slides.some((s: { titleLine1: string }) => s.titleLine1 === "Live now"));
  await call("PUT", `/cms/home2/banners/${live._id}`, { isActive: true });
  check("bad id → 400", (await call("GET", "/cms/home2/banners/123")).status === 400);
  check("unknown id → 404", (await call("GET", `/cms/home2/banners/${new mongoose.Types.ObjectId()}`)).status === 404);
  check("get one banner", (await call("GET", `/cms/home2/banners/${window_._id}`)).data?.titleLine1 === "In window");

  // ── 6. Order ────────────────────────────────────────────────────────────────
  console.log("\n── Order");
  const all = (await call("GET", "/cms/home2/banners")).data as Array<{ _id: string; titleLine1: string; order: number }>;
  const reversed = [...all].reverse().map((b) => b._id);
  r = await call("PUT", "/cms/home2/banners/reorder", { ids: reversed });
  check("reorder saves the new order", r.status === 200 && JSON.stringify(r.data.map((b: { _id: string }) => b._id)) === JSON.stringify(reversed), r.data?.map((b: any) => b.titleLine1));
  check("orders are 1..n", JSON.stringify(r.data.map((b: { order: number }) => b.order)) === JSON.stringify(all.map((_, i) => i + 1)));
  r = await call("PUT", "/cms/home2/banners/reorder", { ids: [String(window_._id)] });
  check("reorder with one id → it goes first, the rest keep their order", r.status === 200 && r.data[0]._id === String(window_._id) && r.data.length === all.length);
  const pub = (await publicHero()).slides.map((s: { titleLine1: string }) => s.titleLine1);
  check("website follows the new order", pub[0] === "In window", pub);
  const created = await mk({ titleLine1: "Newest" });
  check("new banner goes to the end", created.order === all.length + 2 || created.order > Math.max(...all.map((b) => b.order)), created.order);

  // ── 7. Delete ───────────────────────────────────────────────────────────────
  console.log("\n── Delete");
  r = await call("DELETE", `/cms/home2/banners/${created._id}`);
  check("delete works", r.status === 200 && r.data.deleted === true);
  check("deleted banner is gone (404)", (await call("GET", `/cms/home2/banners/${created._id}`)).status === 404);
  check("delete again → 404", (await call("DELETE", `/cms/home2/banners/${created._id}`)).status === 404);

  // ── 8. Hero settings ────────────────────────────────────────────────────────
  console.log("\n── Hero settings (on/off, slide time)");
  r = await call("PUT", "/cms/home2/sections/hero", { autoplaySeconds: 2 });
  check("slide time 2s → rejected (min 3)", r.status === 400, r);
  r = await call("PUT", "/cms/home2/sections/hero", { autoplaySeconds: 31 });
  check("slide time 31s → rejected (max 30)", r.status === 400, r);
  r = await call("PUT", "/cms/home2/sections/hero", { autoplaySeconds: 7 });
  check("slide time 7s saved", r.status === 200 && (await publicHero()).autoplaySeconds === 7);
  r = await call("PUT", "/cms/home2/sections/hero", { isActive: false });
  check("hero off → website gets no hero", r.status === 200 && (await publicHero()) === null);
  await call("PUT", "/cms/home2/sections/hero", { isActive: true, autoplaySeconds: 5 });
  check("hero on again", (await publicHero())?.slides?.length > 0);
  check("first banner still there", (await call("GET", `/cms/home2/banners/${firstId}`)).status === 200);

  // ── 9. Upload route ─────────────────────────────────────────────────────────
  console.log("\n── Upload route");
  const up = await fetch(`${base}/uploads?folder=bharat-organic%2Fcontent`, { method: "POST" });
  check("upload route exists (no file → 400, not 404)", up.status === 400, up.status);

  // Clean up: the throwaway database only
  server.close();
  await mongoose.connection.db!.dropDatabase();
  await mongoose.disconnect();
  console.log(`\n${pass} passed, ${fail} failed  (test database dropped)`);
  process.exit(fail ? 1 : 0);
})().catch(async (e) => {
  console.error("TEST CRASHED:", e);
  process.exit(2);
});
