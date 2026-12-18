import { describe, expect, it, vi } from "vitest";
import { Product } from "../src/models/products/Product.model";
import { createProductSchema, saveDefaultProductSchema, updateProductSchema } from "../src/modules/products/products.schema";
import { updateProduct } from "../src/modules/products/products.service";

const id = "6ad1afbd55cbafe58ac0a94f";
const category = "6ad1afbd55cbafe58ac0a94e";
const upload = "https://res.cloudinary.com/example/image/upload/icon.webp";
const update = (mediaOverrides: unknown) => updateProductSchema.safeParse({ params: { id }, body: { mediaOverrides } });

describe("Product media uploads", () => {
  it("accepts image placements on create, import and partial update", () => {
    const mediaOverrides = { "delivery-artwork": upload, "ingredient-10": "/product-v2/ing-amla.png" };
    const body = { title: "Fixture", category, mediaOverrides };
    expect(createProductSchema.parse({ body }).body).toEqual(body);
    expect(saveDefaultProductSchema.parse({ params: { slug: "fixture" }, body }).body).toEqual(body);
    expect(update(mediaOverrides)).toMatchObject({ success: true, data: { body: { mediaOverrides } } });
    expect(update({ "delivery-artwork": "" })).toMatchObject({ success: true, data: { body: { mediaOverrides: { "delivery-artwork": "" } } } });
  });

  it.each([
    { "delivery.artwork": upload },
    { "$set": upload },
    { "delivery-artwork": "data:image/svg+xml,content" },
    { "delivery-artwork": "//example.test/icon.png" },
    { "delivery-artwork": "https://user:password@example.test/icon.png" },
    { "delivery-artwork": 123 },
  ])("rejects invalid keys or image links", (media) => {
    expect(update(media).success).toBe(false);
  });

  it("excludes prototype keys from parsed updates", () => {
    const input = JSON.parse('{"__proto__":"https://example.test/icon.png"}');
    expect(update(input)).toMatchObject({ success: true, data: { body: { mediaOverrides: {} } } });
  });

  it("uses an empty map for products created before media overrides", () => {
    const legacy = Product.hydrate({ _id: id, category });
    expect(legacy.mediaOverrides.size).toBe(0);
  });

  it("writes individual placements without replacing the map on legacy products", async () => {
    const find = vi.spyOn(Product.collection, "findOne").mockResolvedValue({ _id: id, slug: "fixture" });
    const write = vi.spyOn(Product.collection, "updateOne").mockResolvedValue({
      acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0, upsertedId: null,
    });
    try {
      await updateProduct(id, { mediaOverrides: { "cart-add": upload, "delivery-artwork": "" } });
      expect(write).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
        $set: { "mediaOverrides.cart-add": upload, updatedAt: expect.any(Date) },
        $unset: { "mediaOverrides.delivery-artwork": 1 },
      }, expect.anything());
    } finally {
      find.mockRestore();
      write.mockRestore();
    }
  });
});
