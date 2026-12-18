import { Types } from "mongoose";
import { Product } from "../../models/products/Product.model";
import { ProductCategory } from "../../models/products/ProductCategory.model";
import { ProductEnquiry, ProductEnquiryStatus } from "../../models/products/ProductEnquiry.model";
import { ApiError } from "../../utils/ApiError";
import { slugify } from "../home1/home1.service";
import { createEnquirySchema, type CategoryInput, type ProductInput } from "./products.schema";
import { defaultProductCategories, defaultProducts } from "./products.defaults";
import { keysOf } from "./productKey";

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ─── Categories ──────────────────────────────────────────────────────────────

const assertCategorySlugFree = async (slug: string, exceptId?: string) => {
  if (await ProductCategory.exists({ slug, ...(exceptId ? { _id: { $ne: exceptId } } : {}) })) {
    throw ApiError.badRequest(`A category with the slug "${slug}" already exists.`);
  }
};

export const listCategories = async (onlyActive = false) => {
  const categories = await ProductCategory.find(onlyActive ? { isActive: true } : {}).sort({ order: 1, name: 1 }).lean();
  const counts = await Product.aggregate<{ _id: Types.ObjectId; count: number }>([
    ...(onlyActive ? [{ $match: { isActive: true } }] : []),
    { $group: { _id: "$category", count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
  return categories.map((c) => ({ ...c, productCount: countMap.get(String(c._id)) ?? 0 }));
};

export const createCategory = async (input: CategoryInput) => {
  const slug = input.slug || slugify(input.name);
  if (!slug) throw ApiError.badRequest("Please give the category a name with letters or numbers.");
  await assertCategorySlugFree(slug);
  const order = input.order ?? (await ProductCategory.countDocuments()) + 1;
  return (await ProductCategory.create({ ...input, slug, order })).toObject();
};

export const updateCategory = async (id: string, input: Partial<CategoryInput>) => {
  const category = await ProductCategory.findById(id);
  if (!category) throw ApiError.notFound("Category not found.");
  if (input.slug !== undefined || input.name !== undefined) {
    const nextSlug = input.slug || (input.name ? slugify(input.name) : category.slug);
    if (nextSlug !== category.slug) await assertCategorySlugFree(nextSlug, id);
    category.slug = nextSlug;
  }
  if (input.name !== undefined) category.name = input.name;
  if (input.order !== undefined) category.order = input.order;
  if (input.isActive !== undefined) category.isActive = input.isActive;
  await category.save();
  return category.toObject();
};

export const deleteCategory = async (id: string) => {
  const category = await ProductCategory.findById(id);
  if (!category) throw ApiError.notFound("Category not found.");
  const inUse = await Product.countDocuments({ category: id });
  if (inUse > 0) {
    throw ApiError.badRequest(
      `"${category.name}" is used by ${inUse} product${inUse === 1 ? "" : "s"}. Move or delete those products first.`
    );
  }
  await category.deleteOne();
  return { deleted: true };
};

// ─── Products ────────────────────────────────────────────────────────────────

const assertProductSlugFree = async (slug: string, exceptId?: string) => {
  if (await Product.exists({ slug, ...(exceptId ? { _id: { $ne: exceptId } } : {}) })) {
    throw ApiError.badRequest(`A product with the slug "${slug}" already exists.`);
  }
};

const assertCategoryExists = async (id: string) => {
  if (!(await ProductCategory.exists({ _id: id }))) throw ApiError.badRequest("The selected category does not exist.");
};

export interface ListProductsQuery {
  search?: string;
  category?: string; // id or slug
  status?: "active" | "inactive";
  page?: number;
  limit?: number;
}

export const listProducts = async (query: ListProductsQuery, publicView = false) => {
  const filter: Record<string, unknown> = {};
  if (publicView || query.status === "active") filter.isActive = true;
  else if (query.status === "inactive") filter.isActive = false;

  if (query.category && query.category !== "all") {
    const category = Types.ObjectId.isValid(query.category)
      ? await ProductCategory.findById(query.category).lean()
      : await ProductCategory.findOne({ slug: query.category.toLowerCase() }).lean();
    if (!category || (publicView && !category.isActive)) return { items: [], total: 0, page: 1, limit: 0, totalPages: 0 };
    filter.category = category._id;
  } else if (publicView) {
    filter.category = { $in: await ProductCategory.find({ isActive: true }).distinct("_id") };
  }

  if (query.search?.trim()) {
    const re = new RegExp(escapeRegex(query.search.trim()), "i");
    const categoryIds = await ProductCategory.find({ name: re }).distinct("_id");
    filter.$or = [{ title: re }, { shortDescription: re }, { description: re }, { category: { $in: categoryIds } }];
  }

  const limit = Math.min(Math.max(Number(query.limit) || 0, 0), 100);
  const page = Math.max(Number(query.page) || 1, 1);
  const total = await Product.countDocuments(filter);
  let cursor = Product.find(filter).sort({ order: 1, createdAt: -1 }).populate("category", "name slug isActive");
  if (limit > 0) cursor = cursor.skip((page - 1) * limit).limit(limit);
  const result = { items: await cursor.lean(), total, page, limit, totalPages: limit > 0 ? Math.ceil(total / limit) : 1 };
  return publicView ? { ...result, hidden: await hiddenFromWebsite() } : result;
};

/**
 * What the admin has hidden, as match keys (productKey), not names: products turned off or in a hidden category, and the
 * hidden categories. The website shows its own copy of a product missing from the admin's list, so it needs these to
 * leave the hidden ones out.
 */
const hiddenFromWebsite = async () => {
  const hiddenCategories = await ProductCategory.find({ isActive: false }).select("name slug").lean();
  const products = await Product.find({ $or: [{ isActive: false }, { category: { $in: hiddenCategories.map((c) => c._id) } }] })
    .select("slug title")
    .lean();
  return {
    products: Array.from(new Set(products.flatMap(keysOf))),
    categories: Array.from(new Set(hiddenCategories.flatMap((c) => keysOf({ slug: c.slug, title: c.name })))),
  };
};

export const getProduct = async (id: string) => {
  const product = await Product.findById(id).populate("category", "name slug isActive").lean();
  if (!product) throw ApiError.notFound("Product not found.");
  return product;
};

export const getPublicProductBySlug = async (slug: string) => {
  const isObjectId = /^[a-f\d]{24}$/i.test(slug);
  const filter = isObjectId
    ? { $or: [{ _id: slug }, { slug: slug.toLowerCase() }], isActive: true }
    : { slug: slug.toLowerCase(), isActive: true };
  const product = await Product.findOne(filter)
    .populate("category", "name slug isActive")
    .lean();
  const category = product?.category as unknown as { isActive?: boolean } | undefined;
  if (!product || category?.isActive === false) throw ApiError.notFound("Product not found.");
  return product;
};

export const createProduct = async (input: ProductInput) => {
  await assertCategoryExists(input.category);
  const slug = input.slug || slugify(input.title);
  if (!slug) throw ApiError.badRequest("Please give the product a name with letters or numbers.");
  await assertProductSlugFree(slug);
  const order = input.order ?? (await Product.countDocuments()) + 1;
  const { mediaOverrides, ...fields } = input;
  const media = mediaOverrides && Object.fromEntries(Object.entries(mediaOverrides).filter(([, url]) => url));
  const product = await Product.create({ ...fields, slug, order, ...(media ? { mediaOverrides: media } : {}) });
  return getProduct(String(product._id));
};

export const updateProduct = async (id: string, input: Partial<ProductInput>) => {
  const product = await Product.findById(id).select("slug").lean();
  if (!product) throw ApiError.notFound("Product not found.");
  if (input.category) await assertCategoryExists(input.category);
  if (input.slug !== undefined && input.slug !== product.slug) await assertProductSlugFree(input.slug, id);
  const { mediaOverrides, ...fields } = input;
  const set: Record<string, string | number | boolean | undefined> = { ...fields };
  const unset: Record<string, 1> = {};
  // Update each path atomically, including on older products without a media map yet.
  for (const [placement, url] of Object.entries(mediaOverrides ?? {})) {
    const path = `mediaOverrides.${placement}`;
    if (url) set[path] = url;
    else unset[path] = 1;
  }
  if (Object.keys(set).length || Object.keys(unset).length) {
    await Product.updateOne({ _id: id }, { $set: set, $unset: unset }, { runValidators: true });
  }
  return getProduct(id);
};

export const deleteProduct = async (id: string) => {
  if (!(await Product.findByIdAndDelete(id))) throw ApiError.notFound("Product not found.");
  return { deleted: true };
};

// ─── Enquiries ───────────────────────────────────────────────────────────────

export const createEnquiry = async (
  body: unknown,
  ip?: string,
) => {
  const parsed = createEnquirySchema.shape.body.safeParse(body);
  if (!parsed.success) {
    throw ApiError.badRequest("Validation failed", parsed.error.issues.map(({ path, message }) => `${path.join(".") || "body"}: ${message}`));
  }
  const input = parsed.data;
  const { productId, ...rest } = input;
  if (productId && !(await Product.exists({ _id: productId, isActive: true }))) {
    throw ApiError.badRequest("This product is not available.");
  }
  const doc = await ProductEnquiry.create({
    ...rest,
    source: input.source ?? (productId ? "product-modal" : "page-form"),
    product: productId,
    ip,
  });
  return { _id: doc._id, status: doc.status };
};

export const listEnquiries = async (query: { status?: string; page?: number; limit?: number }) => {
  const filter: Record<string, unknown> = {};
  if (query.status && ["new", "contacted", "closed"].includes(query.status)) filter.status = query.status;
  const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 100);
  const page = Math.max(Number(query.page) || 1, 1);
  const [items, total, counts] = await Promise.all([
    ProductEnquiry.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).select("-ip").populate("product", "title slug").lean(),
    ProductEnquiry.countDocuments(filter),
    ProductEnquiry.aggregate<{ _id: ProductEnquiryStatus; count: number }>([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);
  return { items, total, page, limit, totalPages: Math.ceil(total / limit), counts: Object.fromEntries(counts.map((c) => [c._id, c.count])) };
};

export const updateEnquiry = async (id: string, data: { status?: ProductEnquiryStatus; adminNote?: string }) => {
  const doc = await ProductEnquiry.findByIdAndUpdate(id, { $set: data }, { new: true, runValidators: true }).select("-ip").lean();
  if (!doc) throw ApiError.notFound("Enquiry not found.");
  return doc;
};

export const deleteEnquiry = async (id: string) => {
  if (!(await ProductEnquiry.findByIdAndDelete(id))) throw ApiError.notFound("Enquiry not found.");
  return { deleted: true };
};

// ─── Seed ────────────────────────────────────────────────────────────────────

/** Loads the website catalogue. Without `reset` it only adds what is missing. */
export const seedProducts = async ({ reset = false } = {}) => {
  if (reset) await Promise.all([Product.deleteMany({}), ProductCategory.deleteMany({})]);
  const summary = { categoriesCreated: 0, productsCreated: 0 };
  const idBySlug = new Map<string, Types.ObjectId>();
  for (const category of defaultProductCategories) {
    let doc = await ProductCategory.findOne({ slug: category.slug });
    if (!doc) {
      doc = await ProductCategory.create(category);
      summary.categoriesCreated++;
    }
    idBySlug.set(category.slug, doc._id as Types.ObjectId);
  }
  for (const { category, ...product } of await missingDefaultProducts()) {
    await Product.create({ ...product, category: idBySlug.get(category) });
    summary.productsCreated++;
  }
  return summary;
};

// ─── The website's own products ──────────────────────────────────────────────

/**
 * The website's built-in products that are not in the admin's list (matched by slug or name, so one added by hand
 * as "Vaidyashala Noni Juice" counts as "noni-juice"). The website shows these as they are until one is saved here.
 */
export const missingDefaultProducts = async () => {
  const existing = await Product.find().select("slug title").lean();
  const taken = new Set(existing.flatMap(keysOf));
  return defaultProducts.filter((d) => !keysOf(d).some((k) => taken.has(k)));
};

/** The missing built-in products for the admin's list, with their category's name */
export const listMissingDefaultProducts = async () => {
  const names = new Map(defaultProductCategories.map((c) => [c.slug, c.name]));
  return (await missingDefaultProducts()).map((d) => ({ ...d, categoryName: names.get(d.category) ?? d.category }));
};

/**
 * Saves one of the website's built-in products into the admin's list, with the admin's edits.
 * `category` is a category id, or the slug of a built-in category, which is added when it is not in the list yet.
 */
export const saveDefaultProduct = async (defaultSlug: string, input: ProductInput) => {
  const original = defaultProducts.find((d) => d.slug === defaultSlug);
  if (!original) throw ApiError.notFound("This website product was not found.");
  if (!(await missingDefaultProducts()).some((d) => d.slug === defaultSlug)) {
    throw ApiError.badRequest("This product is already in the list. Please reload the page.");
  }
  let categoryId = input.category;
  if (!Types.ObjectId.isValid(categoryId)) {
    const builtIn = defaultProductCategories.find((c) => c.slug === categoryId);
    if (!builtIn) throw ApiError.badRequest("The selected category does not exist.");
    const existing = await ProductCategory.findOne({ slug: builtIn.slug });
    categoryId = String(
      existing?._id ?? (await ProductCategory.create({ ...builtIn, order: (await ProductCategory.countDocuments()) + 1 }))._id,
    );
  }
  return createProduct({ ...input, slug: input.slug || original.slug, category: categoryId });
};
