import { describe, expect, it } from "vitest";
import { updateProductSchema } from "../src/modules/products/products.schema";
import { productsPage } from "../src/modules/pageContent/pages/products";

/* What the admin can save for a product page: the product's own benefits and rating, and the texts shared by
   every product page (Pages & CMS → Products → Product Page). */

const id = "6ad1afbd55cbafe58ac0a94f";
const update = (body: unknown) => updateProductSchema.safeParse({ params: { id }, body });

describe("product: benefits, rating and About picture", () => {
  it("accepts them", () => {
    const result = update({
      benefits: "Healthy Digestion\nBowel Regularity",
      rating: 4.8,
      reviewCount: 120,
      happyCustomers: "10,000+",
      aboutImage: "https://res.cloudinary.com/demo/image/upload/a.webp",
    });
    expect(result.success).toBe(true);
  });

  it("refuses a rating above 5 or a broken review count", () => {
    expect(update({ rating: 6 }).success).toBe(false);
    expect(update({ reviewCount: 2.5 }).success).toBe(false);
    expect(update({ reviewCount: -1 }).success).toBe(false);
  });
});

describe("Products page: Product Page texts", () => {
  it("has defaults for every field it allows", () => {
    const section = productsPage.sections.productPage;
    const defaults = productsPage.defaults.productPage;
    expect(section.safeParse(defaults).success).toBe(true);
    expect(Object.keys(defaults).sort()).toEqual(Object.keys(section.shape).sort());
  });
});
