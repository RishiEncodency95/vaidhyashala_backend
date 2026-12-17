import { describe, expect, it } from "vitest";
import { treatmentsPage } from "../src/modules/pageContent/pages/treatments";

const legacyConcern = { label: "Women’s Health", iconImage: "", link: "" };
const schema = treatmentsPage.sections.healthConcerns.partial();
const resolveConcerns = (items: unknown[], forWebsite: boolean) =>
  treatmentsPage.resolveSections!({ healthConcerns: { items } }, forWebsite).healthConcerns;

describe("Treatments health concern cards", () => {
  it("returns icon image paths and dimensions for previously saved cards", () => {
    const dimensions = { icon: "womens-health", iconWidth: 24, iconHeight: 24 };
    expect(resolveConcerns([legacyConcern], true)).toEqual({
      items: [{ ...legacyConcern, ...dimensions, iconImage: "/treatment/concerns/womens-health.webp" }],
    });
    expect(resolveConcerns([legacyConcern], false)).toEqual({ items: [{ ...legacyConcern, ...dimensions }] });
  });

  it("keeps a custom image and link with numeric dimensions", () => {
    const item = { ...legacyConcern, icon: "leaf", iconImage: "/custom.webp", link: "/contact" };
    const parsed = schema.parse({ items: [{ ...item, iconWidth: "34", iconHeight: "28" }] });
    expect(resolveConcerns(parsed.items as unknown[], true)).toEqual({
      items: [{ ...item, iconWidth: 34, iconHeight: 28 }],
    });
  });

  it("keeps an intentionally empty card list empty", () => {
    expect(resolveConcerns([], true)).toEqual({ items: [] });
  });
});
