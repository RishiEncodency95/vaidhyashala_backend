import { describe, expect, it } from "vitest";
import { createProductSchema, saveDefaultProductSchema, updateProductSchema } from "../src/modules/products/products.schema";
import { productsPage } from "../src/modules/pageContent/pages/products";
import { Product } from "../src/models/products/Product.model";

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

describe("product: additional usage steps", () => {
  const product = { title: "Fixture product", category: "6ad1afbd55cbafe58ac0a94e", howToStep1: "First step" };
  const additionalHowToSteps = "Fourth step\nFifth step";

  it("accepts additional steps when creating, importing or updating a product", () => {
    const body = { ...product, additionalHowToSteps };
    expect(createProductSchema.parse({ body }).body).toEqual(body);
    expect(saveDefaultProductSchema.parse({ params: { slug: "fixture-product" }, body }).body).toEqual(body);
    expect(update({ additionalHowToSteps: ` ${additionalHowToSteps} ` })).toMatchObject({
      success: true, data: { body: { additionalHowToSteps } },
    });
  });

  it("allows clearing extra steps without changing the original steps", () => {
    const stored = Product.hydrate({ ...product, _id: id });
    expect(stored.additionalHowToSteps).toBe("");
    stored.additionalHowToSteps = additionalHowToSteps;
    expect(stored.$getChanges().$set).toMatchObject({ additionalHowToSteps });
    expect(stored.howToStep1).toBe("First step");
    expect(stored.isModified("howToStep1")).toBe(false);
    expect(update({ additionalHowToSteps: "" })).toMatchObject({
      success: true, data: { body: { additionalHowToSteps: "" } },
    });
    expect(update({ additionalHowToSteps: 4 }).success).toBe(false);
    expect(update({ additionalHowToSteps: "x".repeat(3001) }).success).toBe(false);
  });
});

describe("product: additional specification rows", () => {
  const product = { title: "Fixture product", category: "6ad1afbd55cbafe58ac0a94e", netQuantity: "750 ml" };
  const additionalSpecifications = "Packaging: Glass bottle\n\nStorage: Keep cool: below 25°C";

  it("accepts multiple rows alongside the standard fields on create, import and update", () => {
    const body = { ...product, additionalSpecifications };
    expect(createProductSchema.parse({ body }).body).toEqual(body);
    expect(saveDefaultProductSchema.parse({ params: { slug: "fixture-product" }, body }).body).toEqual(body);
    expect(update({ additionalSpecifications })).toMatchObject({ success: true, data: { body: { additionalSpecifications } } });
    const stored = Product.hydrate({ ...product, _id: id });
    expect(stored.additionalSpecifications).toBe("");
    stored.additionalSpecifications = additionalSpecifications;
    expect(stored.$getChanges().$set).toMatchObject({ additionalSpecifications });
    expect(stored.isModified("netQuantity")).toBe(false);
  });

  it("clears extra rows and rejects incomplete entries", () => {
    expect(update({ additionalSpecifications: "" })).toMatchObject({
      success: true, data: { body: { additionalSpecifications: "" } },
    });
    for (const invalid of ["Packaging", "Packaging: ", ": Glass bottle", "Packaging: Glass bottle\nStorage"]) {
      expect(update({ additionalSpecifications: invalid }).success).toBe(false);
    }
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
