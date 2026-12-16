import { beforeEach, describe, expect, it, vi } from "vitest";

/* The website's built-in products that are not in the admin's list: which ones are missing (matched by slug or name),
   and saving one from the admin (its category is added when missing). In-memory models, no database. */

type Doc = Record<string, unknown> & { _id: string };

const h = vi.hoisted(() => ({
  products: [] as Doc[],
  categories: [] as Doc[],
  nextId: 1,
}));

const newId = () => (h.nextId++).toString(16).padStart(24, "0");
const matches = (doc: Doc, q: Record<string, unknown>) =>
  Object.entries(q).every(([k, v]) => {
    if (v && typeof v === "object" && "$ne" in v) return String(doc[k]) !== String((v as { $ne: unknown }).$ne);
    return String(doc[k]) === String(v);
  });
const query = <T,>(value: T) => {
  const chain = { select: () => chain, populate: () => chain, lean: async () => value };
  return chain;
};

vi.mock("../src/models/products/Product.model", () => ({
  Product: {
    find: () => query(h.products),
    exists: async (q: Record<string, unknown>) => (h.products.some((p) => matches(p, q)) ? { _id: "x" } : null),
    countDocuments: async () => h.products.length,
    create: async (data: Record<string, unknown>) => {
      const doc = { _id: newId(), ...data } as Doc;
      h.products.push(doc);
      return doc;
    },
    findById: (id: string) => query(h.products.find((p) => p._id === id) ?? null),
  },
}));
vi.mock("../src/models/products/ProductCategory.model", () => ({
  ProductCategory: {
    exists: async (q: Record<string, unknown>) => (h.categories.some((c) => matches(c, q)) ? { _id: "x" } : null),
    findOne: async (q: Record<string, unknown>) => h.categories.find((c) => matches(c, q)) ?? null,
    countDocuments: async () => h.categories.length,
    create: async (data: Record<string, unknown>) => {
      const doc = { _id: newId(), ...data } as Doc;
      h.categories.push(doc);
      return doc;
    },
  },
}));

import { missingDefaultProducts, saveDefaultProduct } from "../src/modules/products/products.service";

/** The live list on 16 Dec 2026: 8 juices, some under other slugs or renamed */
const LIVE = [
  ["triphala-juice", "Triphala Juice"],
  ["vaidyashala-diabetic-care-juice", "Diabetic Care Juice"],
  ["vaidyashala-cholesterol-reduction-amp-powerful-heart-juice", "Vaidyashala Cholesterol Reduction & Powerful Heart Juice"],
  ["aloe-vera-wheatgrass-juice", "Aloe Vera Wheatgrass Juice"],
  ["vaidyashala-noni-juice", "Vaidyashala Noni Juice"],
  ["vaidyashala-women-glow-herbal-juice", "Vaidyashala Women Glow Herbal Juice"],
  ["vaidyashala-kidney-gall-stone-crusher-juice", "Vaidyashala Kidney/Gall Stone Crusher Juice"],
  ["vaidyashala-kalp-amrit-juice", "Vaidyashala Kalp Amrit Juice"],
];

const juices = { _id: "c".repeat(24), name: "Ayurvedic Herbal Juices", slug: "ayurvedic-herbal-juices", isActive: true };

beforeEach(() => {
  h.nextId = 1;
  h.categories = [{ ...juices }];
  h.products = LIVE.map(([slug, title]) => ({ _id: newId(), slug, title, category: juices._id, isActive: true }));
});

describe("missingDefaultProducts", () => {
  it("leaves out the products already listed under another slug or name", async () => {
    const missing = (await missingDefaultProducts()).map((d) => d.slug);
    expect(missing).toHaveLength(12);
    expect(missing).not.toContain("diabetic-care-juice");
    expect(missing).not.toContain("kalp-amrit-juice");
    expect(missing).toContain("acacia-honey");
    expect(missing).toContain("haldiveda-turmeric-latte-blend");
  });
});

describe("saveDefaultProduct", () => {
  const input = (category: string) => ({ title: "Acacia Honey – Raw & Unfiltered", category, price: 349, image: "/a.webp" });

  it("adds the product with its own slug and adds its built-in category when missing", async () => {
    const saved = await saveDefaultProduct("acacia-honey", input("honey-natural-sweeteners"));
    expect(saved).toMatchObject({ slug: "acacia-honey", price: 349 });
    const category = h.categories.find((c) => c.slug === "honey-natural-sweeteners");
    expect(category).toBeTruthy();
    expect(String(saved.category)).toBe(category!._id);
    expect((await missingDefaultProducts()).map((d) => d.slug)).not.toContain("acacia-honey");
  });

  it("uses the category chosen from the list", async () => {
    const saved = await saveDefaultProduct("acacia-honey", input(juices._id));
    expect(String(saved.category)).toBe(juices._id);
    expect(h.categories).toHaveLength(1);
  });

  it("refuses a product already in the list, also under another slug", async () => {
    await saveDefaultProduct("acacia-honey", input(juices._id));
    await expect(saveDefaultProduct("acacia-honey", input(juices._id))).rejects.toThrow(/already in the list/);
    await expect(saveDefaultProduct("diabetic-care-juice", { title: "Diabetic Care Juice", category: juices._id })).rejects.toThrow(
      /already in the list/,
    );
  });

  it("refuses an unknown product or category", async () => {
    await expect(saveDefaultProduct("no-such-product", input(juices._id))).rejects.toThrow(/not found/);
    await expect(saveDefaultProduct("acacia-honey", input("no-such-category"))).rejects.toThrow(/category does not exist/);
  });
});
