import { z } from "zod";
import { CONSULTATION_SERVICES, CONSULTATION_SLOTS, HOME2_SECTION_KEYS } from "./home2.defaults";

// SEO and Publish bodies are the same as Home 1's
export { seoSchema, publishSchema } from "../home1/home1.schema";

const text = (max = 500) => z.string().trim().max(max);
const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");
const list = <T extends z.ZodRawShape>(shape: T, max = 30) => z.array(z.object(shape).strict()).max(max);

// ─── Sections: a save sends the whole section, lists included ────────────────

export const sectionSchemas = {
  hero: z.object({
    isActive: z.boolean(),
    autoplaySeconds: z.number().int().min(3, "At least 3 seconds per slide").max(30, "At most 30 seconds per slide"),
    eyebrow: text(120),
    titleLine1: text(80),
    titleLine2: text(80),
    titleHighlight: text(80),
    subtitle: text(400),
    primaryButtonLabel: text(60),
    primaryButtonLink: text(300),
    secondaryButtonLabel: text(60),
    secondaryButtonLink: text(300),
    image: text(1000),
    imageAlt: text(300),
  }),
  highlights: z.object({
    isActive: z.boolean(),
    items: list({ label: text(100).min(1, "Highlight text is required") }, 12),
  }),
  carePillars: z.object({
    isActive: z.boolean(),
    eyebrow: text(120),
    heading: text(200),
    description: text(500),
    linkLabel: text(60),
    items: list(
      {
        number: text(20),
        title: text(120).min(1, "Card title is required"),
        description: text(500),
        image: text(1000),
        imageAlt: text(300),
        link: text(300),
      },
      12,
    ),
  }),
  approach: z.object({
    isActive: z.boolean(),
    eyebrow: text(120),
    headingLine1: text(120),
    headingHighlight: text(120),
    description: text(500),
    image: text(1000),
    imageAlt: text(300),
    items: list(
      { number: text(20), title: text(120).min(1, "Step title is required"), description: text(300) },
      10,
    ),
  }),
  concerns: z.object({
    isActive: z.boolean(),
    eyebrow: text(120),
    heading: text(200),
    description: text(500),
    image: text(1000).optional(),
    imageAlt: text(300).optional(),
    items: list({ label: text(80).min(1, "Concern name is required"), iconImage: text(1000), link: text(300) }, 20),
  }),
  products: z.object({
    isActive: z.boolean(),
    eyebrow: text(120),
    headingLine1: text(120),
    headingLine2: text(120),
    description: text(500),
    buttonLabel: text(60),
    buttonLink: text(300),
    image: text(1000),
    imageAlt: text(300),
  }),
  appointment: z.object({
    isActive: z.boolean(),
    eyebrow: text(120),
    heading: text(200),
    description: text(500),
    serviceLabel: text(60),
    servicePlaceholder: text(80),
    dateLabel: text(60),
    typeLabel: text(60),
    clinicLabel: text(60),
    onlineLabel: text(60),
    buttonLabel: text(60),
    successMessage: text(300),
    items: list(
      {
        label: text(100).min(1, "Service name is required"),
        value: text(60)
          .toLowerCase()
          .regex(/^[a-z0-9-]*$/, "Service value may only contain lowercase letters, numbers and hyphens"),
      },
      20,
    ).refine((items) => items.length > 0, "Add at least one service"),
  }),
  faq: z.object({
    isActive: z.boolean(),
    eyebrow: text(120),
    heading: text(200),
    description: text(500),
    items: list(
      { question: text(300).min(1, "Question is required"), answer: text(3000).min(1, "Answer is required") },
      40,
    ),
  }),
  cta: z.object({
    isActive: z.boolean(),
    heading: text(200),
    subtitle: text(400),
    buttonLabel: text(60),
    buttonLink: text(300),
    backgroundImage: text(1000),
    backgroundImageAlt: text(300),
  }),
};

// Every field optional (a save may send only what changed), unknown fields rejected
export const partialSectionSchemas = Object.fromEntries(
  Object.entries(sectionSchemas).map(([key, schema]) => [key, schema.partial().strict()]),
) as unknown as Record<keyof typeof sectionSchemas, z.ZodType<Record<string, unknown>>>;

export const sectionParamSchema = z.object({
  params: z.object({ section: z.enum(HOME2_SECTION_KEYS) }),
});

// ─── Home banners (hero slides) ──────────────────────────────────────────────

// An ISO date-time, or null for "no limit"
const scheduleDate = z.iso.datetime({ offset: true, error: "Invalid date and time" }).nullable();

/**
 * Longest text that still fits the Home hero design: the website's own banner text plus a few
 * characters. A title line over its limit wraps onto an extra line. Keep in step with
 * admin/components/home-banners/bannerUtils.ts (BANNER_LIMITS).
 */
export const BANNER_LIMITS = {
  eyebrow: 40, // "Rooted in Ayurveda. Focused on you." = 35
  titleLine1: 15, // "Your care." = 10
  titleLine2: 16, // "Our Ayurvedic" = 13 (one line holds about 16)
  titleHighlight: 14, // "approach." = 9
  subtitle: 100, // 95
  primaryButtonLabel: 24, // "Book a Consultation" = 19
  secondaryButtonLabel: 22, // "Explore Therapies" = 17
} as const;

const limited = (max: number) =>
  z.string().trim().max(max, `Keep it within ${max} characters so the banner design stays the same`);

const bannerBody = z.object({
  eyebrow: limited(BANNER_LIMITS.eyebrow),
  titleLine1: limited(BANNER_LIMITS.titleLine1),
  titleLine2: limited(BANNER_LIMITS.titleLine2),
  titleHighlight: limited(BANNER_LIMITS.titleHighlight),
  subtitle: limited(BANNER_LIMITS.subtitle),
  primaryButtonLabel: limited(BANNER_LIMITS.primaryButtonLabel),
  primaryButtonLink: text(300),
  secondaryButtonLabel: limited(BANNER_LIMITS.secondaryButtonLabel),
  secondaryButtonLink: text(300),
  image: text(1000),
  mobileImage: text(1000),
  imageAlt: text(300),
  isActive: z.boolean(),
  startAt: scheduleDate,
  endAt: scheduleDate,
});

/** The banner image is the only required field: text, buttons and dates are all optional */
export const BANNER_IMAGE_REQUIRED = "Please upload the banner image. Everything else is optional.";

const endAfterStart = (b: { startAt?: string | null; endAt?: string | null }) =>
  !b.startAt || !b.endAt || new Date(b.endAt).getTime() > new Date(b.startAt).getTime();
const END_AFTER_START = { message: "The end date must be after the start date", path: ["endAt"] };

export const createBannerSchema = z.object({
  body: bannerBody
    .partial()
    .strict()
    .refine((b) => Boolean(b.image), { message: BANNER_IMAGE_REQUIRED, path: ["image"] })
    .refine(endAfterStart, END_AFTER_START),
});

export const updateBannerSchema = z.object({
  params: z.object({ id: objectId }),
  body: bannerBody.partial().strict().refine(endAfterStart, END_AFTER_START),
});

export const reorderBannersSchema = z.object({
  body: z.object({ ids: z.array(objectId).min(1).max(100) }).strict(),
});

export type BannerInput = z.infer<typeof bannerBody>;

// ─── Appointment requests ────────────────────────────────────────────────────

export const createAppointmentSchema = z.object({
  body: z
    .object({
      service: text(60).min(1, "Please choose a service"),
      preferredDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Preferred date must be YYYY-MM-DD")
        .refine((v) => {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const d = new Date(`${v}T00:00:00`);
          return !Number.isNaN(d.getTime()) && d >= today;
        }, "Preferred date cannot be in the past"),
      consultationType: z.enum(["clinic", "online"]),
      // Optional contact details: the current website form does not ask for them yet
      name: text(100).optional(),
      phone: z
        .string()
        .trim()
        .regex(/^[+\d][\d\s-]{6,18}$/, "Invalid phone number")
        .optional()
        .or(z.literal("")),
      email: z.string().trim().email("Invalid email").max(200).optional().or(z.literal("")),
      message: text(1000).optional(),
    })
    .strict(),
});

/** The "Plan your consultation" popup (Navbar, Home hero, Footer) */
export const createConsultationSchema = z.object({
  body: z
    .object({
      consultationType: z.enum(["clinic", "online"]),
      name: text(100).min(1, "Please enter your full name"),
      phone: z.string().trim().regex(/^[+\d][\d\s-]{6,18}$/, "Please enter a valid mobile number"),
      email: z.string().trim().email("Please enter a valid email").max(200).optional().or(z.literal("")),
      service: z.enum(CONSULTATION_SERVICES.map((s) => s.value) as [string, ...string[]], { message: "Please choose a service" }),
      preferredDate: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Preferred date must be YYYY-MM-DD")
        .refine((v) => {
          const today = new Date();
          today.setHours(0, 0, 0, 0);
          const d = new Date(`${v}T00:00:00`);
          return !Number.isNaN(d.getTime()) && d >= today;
        }, "Preferred date cannot be in the past"),
      preferredTime: z.enum(CONSULTATION_SLOTS.map((s) => s.value) as [string, ...string[]], { message: "Please choose a time slot" }),
      message: text(1000).optional(),
      consent: z.literal(true, { message: "Please agree to be contacted about your request" }),
    })
    .strict(),
});

export const updateAppointmentSchema = z.object({
  params: z.object({ id: objectId }),
  body: z
    .object({
      status: z.enum(["new", "contacted", "confirmed", "cancelled"]).optional(),
      adminNote: text(1000).optional(),
    })
    .strict(),
});

export const idParamSchema = z.object({ params: z.object({ id: objectId }) });
