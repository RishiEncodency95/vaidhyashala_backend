import { describe, expect, it } from "vitest";
import { productsPage } from "../src/modules/pageContent/pages/products";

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
