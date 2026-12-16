import { describe, expect, it } from "vitest";
import { defaultProductFor, productKey } from "../src/modules/products/productKey";

/* Matching the admin's products with the website's built-in ones: the same product may be saved under another slug
   or with or without the brand word, and must still count as that product (no second copy on the website). */

describe("productKey", () => {
  it("gives one key for the name, the slug and the slug with the brand word", () => {
    expect(productKey("Vaidyashala Noni Juice")).toBe("nonijuice");
    expect(productKey("noni-juice")).toBe("nonijuice");
    expect(productKey("vaidyashala-noni-juice")).toBe("nonijuice");
    expect(productKey("Vaidhyashala Noni Juice")).toBe("nonijuice");
  });

  it("ignores the & of a name and the amp it leaves in a slug", () => {
    expect(productKey("Vaidyashala Cholesterol Reduction & Powerful Heart Juice")).toBe(
      productKey("vaidyashala-cholesterol-reduction-amp-powerful-heart-juice"),
    );
  });

  it("keeps words that only contain amp or the brand", () => {
    expect(productKey("Camphor Balm")).toBe("camphorbalm");
  });
});

describe("defaultProductFor", () => {
  it("finds the built-in product of one renamed and saved under another slug", () => {
    expect(defaultProductFor({ slug: "vaidyashala-diabetic-care-juice", title: "Diabetic Care Juice" })?.slug).toBe("diabetic-care-juice");
    expect(defaultProductFor({ slug: "vaidyashala-women-glow-herbal-juice", title: "Women Glow" })?.slug).toBe("women-glow-herbal-juice");
  });

  it("finds nothing for a product the website does not have", () => {
    expect(defaultProductFor({ slug: "herbal-tea", title: "Herbal Tea" })).toBeUndefined();
  });
});
