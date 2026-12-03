import { Home2Page } from "../../models/home2/Home2Page.model";
import { AppointmentRequest, AppointmentStatus } from "../../models/home2/AppointmentRequest.model";
import { HomeBanner } from "../../models/home2/HomeBanner.model";
import { ApiError } from "../../utils/ApiError";
import { CONSULTATION_SERVICES, CONSULTATION_SLOTS, HOME2_PAGE_KEY, HOME2_SECTION_KEYS, Home2SectionKey, defaultHome2Sections, defaultHome2Seo } from "./home2.defaults";
import { BANNER_IMAGE_REQUIRED, type BannerInput } from "./home2.schema";

// ─── Page (sections + SEO + publish) ─────────────────────────────────────────

const getOrCreatePage = async () => {
  const existing = await Home2Page.findOne({ key: HOME2_PAGE_KEY });
  if (existing) return existing;
  return Home2Page.create({ key: HOME2_PAGE_KEY, sections: defaultHome2Sections, seo: defaultHome2Seo });
};

export const getPage = async () => (await getOrCreatePage()).toObject();

const setFields = async (prefix: string, data: Record<string, unknown>, updatedBy?: string) => {
  await getOrCreatePage();
  const $set: Record<string, unknown> = { updatedBy };
  for (const [field, value] of Object.entries(data)) $set[`${prefix}.${field}`] = value;
  const page = await Home2Page.findOneAndUpdate({ key: HOME2_PAGE_KEY }, { $set }, { new: true, runValidators: true });
  return page!.toObject();
};

export const updateSection = async (section: Home2SectionKey, data: Record<string, unknown>, updatedBy?: string) =>
  (await setFields(`sections.${section}`, data, updatedBy)).sections[section];

export const updateSeo = async (data: Record<string, unknown>, updatedBy?: string) =>
  (await setFields("seo", data, updatedBy)).seo;

export const updatePublish = async (data: Record<string, unknown>, updatedBy?: string) =>
  (await setFields("publish", data, updatedBy)).publish;

/** The website's own content, for "Sync / Reset Website Data" (nothing is saved) */
export const getDefaults = () => ({ sections: defaultHome2Sections, seo: defaultHome2Seo });

/**
 * Everything the website needs for /home in one request. Hidden sections come back as null.
 * The hero comes back as `{ autoplaySeconds, slides }`: the banners that are on and inside their schedule.
 */
export const getPublicHome2 = async () => {
  const page = await getPage();
  const sections = page.sections as Record<string, Record<string, unknown>>;
  const result: Record<string, unknown> = { seo: page.seo, updatedAt: page.updatedAt };
  for (const key of HOME2_SECTION_KEYS) {
    result[key] = sections[key]?.isActive === false ? null : sections[key];
  }
  if (result.hero) {
    const autoplay = Number(sections.hero?.autoplaySeconds);
    const now = new Date();
    const [slides, nextStartAt] = await Promise.all([liveBanners(now), nextBannerStart(now)]);
    result.hero = {
      autoplaySeconds: Number.isFinite(autoplay) && autoplay > 0 ? autoplay : DEFAULT_AUTOPLAY_SECONDS,
      slides,
      // Only the time, not the banner: an open page fetches again then, so it appears on time
      nextStartAt,
    };
  }
  return result;
};

// ─── Home banners (hero slides) ──────────────────────────────────────────────

const DEFAULT_AUTOPLAY_SECONDS = 5;

const LEGACY_HERO_FIELDS = [
  "eyebrow",
  "titleLine1",
  "titleLine2",
  "titleHighlight",
  "subtitle",
  "primaryButtonLabel",
  "primaryButtonLink",
  "secondaryButtonLabel",
  "secondaryButtonLink",
  "image",
  "imageAlt",
] as const;

/** What the website gets for each slide */
const PUBLIC_BANNER_FIELDS = [...LEGACY_HERO_FIELDS, "mobileImage", "startAt", "endAt"].join(" ");

let migration: Promise<void> | null = null;

/**
 * Before banners existed the hero was one set of fields on the page. The first time banners are
 * read, that hero becomes the first banner, so the website looks the same after the upgrade.
 * The flag is claimed atomically, so this happens once even with several server processes.
 */
const ensureBannersMigrated = () => {
  migration ??= (async () => {
    await getOrCreatePage();
    const before = await Home2Page.findOneAndUpdate(
      { key: HOME2_PAGE_KEY, "sections.hero.bannersMigrated": { $ne: true } },
      { $set: { "sections.hero.bannersMigrated": true } },
    ).lean();
    if (!before || (await HomeBanner.exists({}))) return;
    const hero = (before.sections?.hero ?? {}) as Record<string, unknown>;
    const fields = Object.fromEntries(LEGACY_HERO_FIELDS.map((f) => [f, typeof hero[f] === "string" ? hero[f] : ""]));
    await HomeBanner.create({ ...fields, isActive: true, order: 1, updatedBy: before.updatedBy });
  })().catch((error) => {
    migration = null;
    throw error;
  });
  return migration;
};

const liveBanners = async (now = new Date()) => {
  await ensureBannersMigrated();
  return HomeBanner.find({
    isActive: true,
    $and: [
      { $or: [{ startAt: null }, { startAt: { $lte: now } }] },
      { $or: [{ endAt: null }, { endAt: { $gt: now } }] },
    ],
  })
    .sort({ order: 1, createdAt: 1 })
    .select(PUBLIC_BANNER_FIELDS)
    .lean();
};

/** When the next scheduled banner that is switched on starts; null if none */
const nextBannerStart = async (now = new Date()) => {
  // The end date is always after the start date (checked on save)
  const next = await HomeBanner.findOne({ isActive: true, startAt: { $gt: now } })
    .sort({ startAt: 1 })
    .select("startAt")
    .lean();
  return next?.startAt ?? null;
};

/** Schedule dates arrive as ISO strings; null clears the limit */
const toBannerDoc = (input: Partial<BannerInput>) => {
  const { startAt, endAt, ...rest } = input;
  const doc: Record<string, unknown> = { ...rest };
  if (startAt !== undefined) doc.startAt = startAt ? new Date(startAt) : null;
  if (endAt !== undefined) doc.endAt = endAt ? new Date(endAt) : null;
  return doc;
};

export const listBanners = async () => {
  await ensureBannersMigrated();
  return HomeBanner.find().sort({ order: 1, createdAt: 1 }).lean();
};

export const getBanner = async (id: string) => {
  const banner = await HomeBanner.findById(id).lean();
  if (!banner) throw ApiError.notFound("Banner not found.");
  return banner;
};

export const createBanner = async (input: Partial<BannerInput>, updatedBy?: string) => {
  // Migrate first, otherwise the old hero would never become a banner
  await ensureBannersMigrated();
  const last = await HomeBanner.findOne().sort({ order: -1 }).select("order").lean();
  const banner = await HomeBanner.create({ ...toBannerDoc(input), order: (last?.order ?? 0) + 1, updatedBy });
  return banner.toObject();
};

export const updateBanner = async (id: string, input: Partial<BannerInput>, updatedBy?: string) => {
  const banner = await HomeBanner.findById(id);
  if (!banner) throw ApiError.notFound("Banner not found.");
  banner.set({ ...toBannerDoc(input), updatedBy });
  // The image cannot be removed. Quick changes that leave it out (on/off switch) still work on
  // older banners saved without one; saving the full form needs it.
  if (input.image !== undefined && !banner.image) {
    throw ApiError.badRequest("Validation failed", [`image: ${BANNER_IMAGE_REQUIRED}`]);
  }
  if (banner.startAt && banner.endAt && banner.endAt.getTime() <= banner.startAt.getTime()) {
    throw ApiError.badRequest("Validation failed", ["endAt: The end date must be after the start date"]);
  }
  await banner.save();
  return banner.toObject();
};

export const deleteBanner = async (id: string) => {
  const banner = await HomeBanner.findByIdAndDelete(id);
  if (!banner) throw ApiError.notFound("Banner not found.");
  return { deleted: true };
};

/** `ids` in their new order; banners left out keep their place after the listed ones */
export const reorderBanners = async (ids: string[], updatedBy?: string) => {
  const unique = [...new Set(ids)];
  await HomeBanner.bulkWrite(
    unique.map((id, index) => ({
      updateOne: { filter: { _id: id }, update: { $set: { order: index + 1, updatedBy } } },
    })),
  );
  const rest = await HomeBanner.find({ _id: { $nin: unique } }).sort({ order: 1, createdAt: 1 }).select("_id").lean();
  if (rest.length) {
    await HomeBanner.bulkWrite(
      rest.map((b, index) => ({
        updateOne: { filter: { _id: b._id }, update: { $set: { order: unique.length + index + 1 } } },
      })),
    );
  }
  return listBanners();
};

// ─── Appointment requests ────────────────────────────────────────────────────

export interface AppointmentInput {
  service: string;
  preferredDate: string;
  consultationType: "clinic" | "online";
  name?: string;
  phone?: string;
  email?: string;
  message?: string;
}

export const createAppointment = async (input: AppointmentInput, ip?: string) => {
  const page = await getPage();
  const appointment = page.sections.appointment ?? {};
  if (appointment.isActive === false) throw ApiError.badRequest("Appointment requests are closed right now.");

  // Only services offered in the form are accepted
  const services = (appointment.items ?? []) as Array<{ label: string; value: string }>;
  const service = services.find((s) => s.value === input.service.toLowerCase());
  if (!service) throw ApiError.badRequest("Please choose one of the listed services.");

  const doc = await AppointmentRequest.create({
    ...input,
    source: "home2",
    service: service.value,
    serviceLabel: service.label,
    preferredDate: new Date(`${input.preferredDate}T00:00:00`),
    ip,
  });
  return {
    _id: doc._id,
    status: doc.status,
    message: appointment.successMessage || "Your appointment request has been received.",
  };
};

export interface ConsultationInput {
  consultationType: "clinic" | "online";
  name: string;
  phone: string;
  email?: string;
  service: string;
  preferredDate: string;
  preferredTime: string;
  message?: string;
  consent: boolean;
}

/** The "Plan your consultation" popup: saved with the other appointment requests (source "consultation") */
export const createConsultation = async (input: ConsultationInput, ip?: string) => {
  const service = CONSULTATION_SERVICES.find((s) => s.value === input.service);
  const slot = CONSULTATION_SLOTS.find((s) => s.value === input.preferredTime);
  if (!service) throw ApiError.badRequest("Please choose one of the listed services.");
  if (!slot) throw ApiError.badRequest("Please choose one of the listed time slots.");

  const doc = await AppointmentRequest.create({
    source: "consultation",
    consultationType: input.consultationType,
    name: input.name,
    phone: input.phone,
    email: input.email,
    service: service.value,
    serviceLabel: service.label,
    preferredDate: new Date(`${input.preferredDate}T00:00:00`),
    preferredTime: slot.label,
    message: input.message,
    consent: input.consent,
    ip,
  });
  return {
    _id: doc._id,
    status: doc.status,
    message: "Thank you! Your consultation request has been received. Our team will contact you shortly.",
  };
};

export const listAppointments = async (query: { status?: string; source?: string; q?: string; page?: number; limit?: number }) => {
  const filter: Record<string, unknown> = {};
  if (query.source === "home2" || query.source === "panchakarma" || query.source === "consultation") filter.source = query.source;
  const q = (query.q ?? "").trim();
  if (q) {
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: re }, { phone: re }, { email: re }, { serviceLabel: re }];
  }
  if (query.status && ["new", "contacted", "confirmed", "cancelled"].includes(query.status)) filter.status = query.status;
  const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
  const page = Math.max(Number(query.page) || 1, 1);
  const [items, total, counts] = await Promise.all([
    AppointmentRequest.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).select("-ip").lean(),
    AppointmentRequest.countDocuments(filter),
    AppointmentRequest.aggregate<{ _id: AppointmentStatus; count: number }>([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);
  return {
    items,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    counts: Object.fromEntries(counts.map((c) => [c._id, c.count])),
  };
};

export const updateAppointment = async (id: string, data: { status?: AppointmentStatus; adminNote?: string }) => {
  const doc = await AppointmentRequest.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true })
    .select("-ip")
    .lean();
  if (!doc) throw ApiError.notFound("Appointment request not found.");
  return doc;
};

export const deleteAppointment = async (id: string) => {
  const doc = await AppointmentRequest.findByIdAndDelete(id);
  if (!doc) throw ApiError.notFound("Appointment request not found.");
  return { deleted: true };
};

// ─── Seed ────────────────────────────────────────────────────────────────────

/** Loads the website content. Without `reset` an existing page is kept as it is. */
export const seedHome2 = async ({ reset = false } = {}) => {
  if (reset) await Home2Page.deleteMany({ key: HOME2_PAGE_KEY });
  if (await Home2Page.exists({ key: HOME2_PAGE_KEY })) return { page: "kept" };
  await Home2Page.create({ key: HOME2_PAGE_KEY, sections: defaultHome2Sections, seo: defaultHome2Seo });
  return { page: "created" };
};
