import { describe, expect, it } from "vitest";
import { panchakarmaPage } from "../src/modules/pageContent/pages/panchakarma";

const legacyStep = {
  number: "01", title: "Preparation", description: "Consultation and preparatory care.",
  iconImage: "", image: "", imageAlt: "",
};
const schema = panchakarmaPage.sections.understanding.partial();
const resolveSteps = (items: unknown[], forWebsite: boolean) =>
  panchakarmaPage.resolveSections!({ understanding: { items } }, forWebsite).understanding;

describe("Understanding Panchakarma cards", () => {
  it("assigns a photo and icon to a legacy step with no saved media", () => {
    const media = { icon: "preparation", iconWidth: 32, iconHeight: 32, image: "/about/i2.webp", imageWidth: 640, imageHeight: 320 };
    expect(resolveSteps([legacyStep], true)).toEqual({
      items: [expect.objectContaining({ ...legacyStep, ...media, iconImage: "/panchakarma/steps/preparation.webp", imageAlt: expect.any(String) })],
    });
    expect(resolveSteps([{ ...legacyStep, title: "Initial assessment" }], false)).toEqual({
      items: [expect.objectContaining({ ...media, title: "Initial assessment", iconImage: "" })],
    });
  });

  it("validates dimensions and preserves independently uploaded photo and icon images", () => {
    const step = { ...legacyStep, icon: "aftercare", iconImage: "/custom-icon.webp", image: "/custom-photo.webp", imageAlt: "Custom photo" };
    const parsed = schema.parse({ items: [{ ...step, iconWidth: "48", iconHeight: "36", imageWidth: "600", imageHeight: "400" }] });
    expect(resolveSteps(parsed.items as unknown[], true)).toEqual({
      items: [{ ...step, iconWidth: 48, iconHeight: 36, imageWidth: 600, imageHeight: 400 }],
    });
    expect(schema.safeParse({ items: [{ ...step, imageHeight: "0" }] }).success).toBe(false);
  });

  it("keeps an intentionally empty step list empty", () => {
    expect(resolveSteps([], true)).toEqual({ items: [] });
  });
});
