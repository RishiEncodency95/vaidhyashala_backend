import { describe, expect, it } from "vitest";
import { productsPage } from "../src/modules/pageContent/pages/products";
import { Product } from "../src/models/products/Product.model";
import {
  createProductSchema,
  saveDefaultProductSchema,
  updateProductSchema,
} from "../src/modules/products/products.schema";

describe("Product usage guide artwork", () => {
  const defaults = productsPage.defaults.productPage;
  const resolve = (productPage: Record<string, unknown>, forWebsite: boolean) =>
    productsPage.resolveSections!({ productPage }, forWebsite).productPage;

  it.each([undefined, "", "/product-v2/guide-woman.png", "product-v2/guide-woman.png"])(
    "uses the composite for missing or legacy artwork %s",
    (guideImage) => {
      const expected = { ...defaults, guideImage: "/product-v2/guide-combined.webp" };
      expect(resolve({ ...defaults, guideImage }, true)).toEqual(expected);
      expect(resolve({ ...defaults, guideImage }, false)).toEqual(expected);
    },
  );

  it("preserves a custom upload for the CMS and website", () => {
    const productPage = { ...defaults, guideImage: "https://example.test/usage-guide.webp" };
    expect(productsPage.sections.productPage.partial().parse(productPage)).toEqual(productPage);
    expect(resolve(productPage, true)).toEqual(productPage);
    expect(resolve(productPage, false)).toEqual(productPage);
  });
});

describe("Product-specific usage guide artwork", () => {
  const id = "6ad1afbd55cbafe58ac0a94f";
  const product = { title: "Triphala Juice", category: "6ad1afbd55cbafe58ac0a94e" };
  const guideImage = "https://example.test/triphala-usage-guide.webp";
  const update = (body: unknown) => updateProductSchema.safeParse({ params: { id }, body });

  it("accepts the image in new and imported products and in an image-only edit", () => {
    const body = { ...product, guideImage };
    expect(createProductSchema.parse({ body }).body).toEqual(body);
    expect(saveDefaultProductSchema.parse({ params: { slug: "triphala-juice" }, body }).body).toEqual(body);
    expect(update({ guideImage: ` ${guideImage} ` })).toMatchObject({ success: true, data: { body: { guideImage } } });
  });

  it("distinguishes clearing an image from leaving it untouched", () => {
    expect(update({ guideImage: "" })).toMatchObject({ success: true, data: { body: { guideImage: "" } } });
    expect(update(product)).toMatchObject({ success: true, data: { body: product } });
    expect(update({ guideImage: 600 }).success).toBe(false);
    expect(update({ guideImage: "x".repeat(1001) }).success).toBe(false);
  });

  it("stores a guide URL independently of the product gallery and supports older records", () => {
    const image = "/product/triphala.webp";
    const stored = Product.hydrate({ ...product, _id: id, image });
    expect(stored.guideImage).toBe("");
    stored.guideImage = guideImage;
    expect(stored.$getChanges().$set).toMatchObject({ guideImage });
    expect(stored.toObject()).toMatchObject({ image, guideImage });
  });
});
