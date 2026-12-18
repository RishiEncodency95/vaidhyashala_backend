import { z } from "zod";
import { contactMobileSchema, contactNameSchema } from "../../utils/contactFields";

const text = (max = 500) => z.string().trim().max(max);
const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");
const mediaSlot = z.string().max(64).regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/, "Invalid product media placement");
const mediaUrl = text(1000).refine((value) => {
  if (!value) return true;
  if (/\s|\\|[\u0000-\u001f\u007f]/.test(value)) return false;
  if (value.startsWith("/")) return !value.startsWith("//");
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname && !url.username && !url.password);
  } catch {
    return false;
  }
}, "Enter an HTTP(S) image URL or a site-relative image path.");
const slug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug may only contain lowercase letters, numbers and hyphens")
  .max(160);

const categoryBody = z.object({
  name: text(80).min(1, "Category name is required"),
  slug: slug.optional(),
  order: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const createCategorySchema = z.object({ body: categoryBody.strict() });
export const updateCategorySchema = z.object({ params: z.object({ id: objectId }), body: categoryBody.partial().strict() });

const productBody = z.object({
  title: text(160).min(1, "Product name is required"),
  slug: slug.optional(),
  category: objectId,
  shortDescription: text(300).optional(),
  description: text(2000).optional(),
  productType: text(120).optional(),
  packOptions: text(300).optional(),
  availability: text(200).optional(),
  price: z.number().min(0).max(10000000).optional(),
  mrp: z.number().min(0).max(10000000).optional(),
  productInfo: text(3000).optional(),
  directions: text(3000).optional(),
  usageNotes: text(1000).optional(),
  image: text(1000).optional(),
  imageAlt: text(300).optional(),
  galleryImage1: text(1000).optional(),
  galleryImage2: text(1000).optional(),
  galleryImage3: text(1000).optional(),
  video: text(1000).optional(),
  howToStep1: text(300).optional(),
  howToStep2: text(300).optional(),
  howToStep3: text(300).optional(),
  additionalHowToSteps: text(3000).optional(),
  guideImage: text(1000).optional(),
  keyIngredients: text(1500).optional(),
  precautions: text(2000).optional(),
  netQuantity: text(120).optional(),
  formulationType: text(160).optional(),
  manufacturer: text(200).optional(),
  shelfLife: text(120).optional(),
  batchExpiry: text(160).optional(),
  countryOfOrigin: text(120).optional(),
  additionalSpecifications: text(3000).refine(
    (value) => value.split("\n").every((line) => !line.trim() || /^[^:]+:\s*\S/.test(line.trim())),
    "Enter each additional specification as Label: Value.",
  ).optional(),
  benefits: text(1500).optional(),
  rating: z.number().min(0).max(5).optional(),
  reviewCount: z.number().int().min(0).max(100000000).optional(),
  happyCustomers: text(60).optional(),
  aboutImage: text(1000).optional(),
  mediaOverrides: z.record(mediaSlot, mediaUrl).optional(),
  isActive: z.boolean().optional(),
  order: z.number().int().min(0).optional(),
});

export const createProductSchema = z.object({ body: productBody.strict() });
export const updateProductSchema = z.object({ params: z.object({ id: objectId }), body: productBody.partial().strict() });

export const idParamSchema = z.object({ params: z.object({ id: objectId }) });

/** One of the website's built-in products saved from the admin: the category may be a built-in category's slug */
export const saveDefaultProductSchema = z.object({
  params: z.object({ slug }),
  body: productBody.extend({ category: z.union([objectId, slug]) }).strict(),
});

export const createEnquirySchema = z.object({
  body: z
    .object({
      name: contactNameSchema,
      mobile: contactMobileSchema,
      email: z.string().trim().email("Invalid email").max(200).optional().or(z.literal("")),
      // Free text on the page form; the modal also sends the product's id
      productName: z.string().trim().min(1, "Enter the product you are interested in.")
        .max(160, "Use 160 characters or fewer for the product.")
        .pipe(z.string().regex(/[\p{L}\p{N}]/u, "Enter a product name or code.")),
      productId: objectId.optional(),
      enquiryType: text(120).optional(),
      message: z.string().trim().max(2000, "Use 2,000 characters or fewer for the message.").optional(),
      source: z.enum(["page-form", "product-modal"]).optional(),
    })
    .strict(),
});

export const updateEnquirySchema = z.object({
  params: z.object({ id: objectId }),
  body: z
    .object({ status: z.enum(["new", "contacted", "closed"]).optional(), adminNote: text(1000).optional() })
    .strict(),
});

export type CategoryInput = z.infer<typeof categoryBody>;
export type ProductInput = z.infer<typeof productBody>;
