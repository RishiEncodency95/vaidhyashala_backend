import { z } from "zod";
import { contactMobileSchema, contactNameSchema } from "../../utils/contactFields";

/** One website page managed from Pages & CMS */
export interface PageContentDefinition {
  /** URL key: /api/cms/pages/<key>, /api/website/pages/<key> */
  key: string;
  title: string;
  /** Path on the website */
  path: string;
  /** Section key → full schema of that section (isActive included) */
  sections: Record<string, z.ZodObject<z.ZodRawShape>>;
  /** Website content, used by the seed and "Sync / Reset Website Data" */
  defaults: Record<string, Record<string, unknown>>;
  /** Resolve fields added after a page was saved and prepare section data for consumers. */
  resolveSections?: (sections: Record<string, unknown>, forWebsite: boolean) => Record<string, unknown>;
  seoDefaults: Record<string, unknown>;
}

// ─── Small builders for section schemas ──────────────────────────────────────

export const text = (max = 500) => z.string().trim().max(max);
export const required = (max: number, message: string) => z.string().trim().min(1, message).max(max);
export const list = <T extends z.ZodRawShape>(shape: T, max = 30) => z.array(z.object(shape).strict()).max(max);
export const section = <T extends z.ZodRawShape>(shape: T) => z.object({ isActive: z.boolean(), ...shape });
export const pixelDimension = (max: number) => z.union([z.number(), z.string().trim().regex(/^\d+$/).transform(Number)])
  .pipe(z.number().int().min(1).max(max));
export const iconDimension = pixelDimension(256);

/** Publish box + Page Settings. Unlike the home pages, these pages may be set to Draft. */
export const pagePublishSchema = z.object({
  body: z
    .object({
      status: z.enum(["Published", "Draft"]),
      visibility: z.enum(["Public", "Private"]),
      publishedAt: z.coerce.date(),
      author: text(120),
      showInNavigation: z.boolean(),
      menuOrder: z.coerce.number().int().min(0).max(999),
    })
    .partial()
    .strict(),
});

/** Panchakarma "Request a Consultation" form */
const clinicDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });

export const consultationRequestSchema = z.object({
  body: z
    .object({
      name: contactNameSchema,
      mobile: contactMobileSchema,
      therapy: text(120).optional(),
      preferredDate: z.preprocess(
        (value) => value === "" ? undefined : value,
        z.iso.date("Enter a valid preferred date.")
          .pipe(z.string().refine((date) => date >= clinicDate.format(new Date()), "Choose today or a future date."))
          .optional(),
      ),
    })
    .strict(),
});

/** Contact Us "Send us an enquiry" form */
export const contactEnquirySchema = z.object({
  body: z
    .object({
      name: contactNameSchema,
      mobile: contactMobileSchema,
      email: z.preprocess(
        (value) => typeof value === "string" && !value.trim() ? undefined : value,
        z.string().trim().toLowerCase().max(200, "Use 200 characters or fewer for the email address.")
          .pipe(z.email("Enter a valid email address.")).optional(),
      ),
      enquiryAbout: required(120, "Select what your enquiry is about."),
      message: z.string().trim().min(1, "Enter your message.").max(3000, "Use 3,000 characters or fewer for the message."),
      consent: z.literal(true, "Please agree to be contacted about your enquiry."),
    })
    .strict(),
});
