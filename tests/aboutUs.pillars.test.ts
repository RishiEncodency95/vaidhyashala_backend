import { describe, expect, it } from "vitest";
import { aboutUsPage } from "../src/modules/pageContent/pages/aboutUs";

const legacyPillar = { title: "Listen with care", description: "Our care approach.", iconImage: "" };
const schema = aboutUsPage.sections.holisticCare.partial();
const readPillars = (items: unknown[], forWebsite: boolean) =>
  aboutUsPage.resolveSections!({ holisticCare: { items } }, forWebsite).holisticCare;

describe("About Us pillar icons", () => {
  it("provides a backend image and dimensions for legacy cards while keeping the upload field separate in CMS", () => {
    const dimensions = { icon: "flower", iconWidth: 48, iconHeight: 48 };
    expect(readPillars([legacyPillar], true)).toEqual({
      items: [{ ...legacyPillar, ...dimensions, iconImage: "/about/pillars/flower.webp" }],
    });
    expect(readPillars([legacyPillar], false)).toEqual({ items: [{ ...legacyPillar, ...dimensions }] });
  });

  it("preserves a custom image and stores submitted pixel values as numbers", () => {
    const parsed = schema.parse({ items: [{ ...legacyPillar, iconImage: "/custom.webp", iconWidth: "72", iconHeight: "56" }] });
    expect(readPillars(parsed.items as unknown[], true)).toEqual({
      items: [{ ...legacyPillar, icon: "flower", iconImage: "/custom.webp", iconWidth: 72, iconHeight: 56 }],
    });
  });

  it("keeps an intentionally empty list empty", () => {
    expect(readPillars([], true)).toEqual({ items: [] });
  });

  it.each([0, 257, 4.5, true, "30px"])("rejects an invalid pixel width of %s", (iconWidth) => {
    expect(schema.safeParse({ items: [{ ...legacyPillar, iconWidth }] }).success).toBe(false);
  });
});
