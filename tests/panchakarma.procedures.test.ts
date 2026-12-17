import { describe, expect, it } from "vitest";
import { panchakarmaPage } from "../src/modules/pageContent/pages/panchakarma";

const legacyProcedure = { title: "Vamana", description: "Therapeutic emesis.", iconImage: "" };
const schema = panchakarmaPage.sections.classicalProcedures.partial();
const resolveProcedures = (items: unknown[], forWebsite: boolean) =>
  panchakarmaPage.resolveSections!({ classicalProcedures: { items } }, forWebsite).classicalProcedures;

describe("Panchakarma classical procedure cards", () => {
  it("provides an icon and pixel dimensions for existing cards", () => {
    const card = { ...legacyProcedure, icon: "stomach", iconWidth: 64, iconHeight: 64 };
    expect(resolveProcedures([legacyProcedure], true)).toEqual({
      items: [{ ...card, iconImage: "/panchakarma/procedures/stomach.webp" }],
    });
    expect(resolveProcedures([legacyProcedure], false)).toEqual({ items: [card] });
  });

  it("preserves the uploaded icon and saves dimensions as numbers", () => {
    const card = { ...legacyProcedure, icon: "nose", iconImage: "/custom.webp" };
    const parsed = schema.parse({ items: [{ ...card, iconWidth: "52", iconHeight: "40" }] });
    expect(resolveProcedures(parsed.items as unknown[], true)).toEqual({
      items: [{ ...card, iconWidth: 52, iconHeight: 40 }],
    });
    expect(schema.safeParse({ items: [{ ...card, iconWidth: 0 }] }).success).toBe(false);
  });

  it("preserves an intentional empty list", () => {
    expect(resolveProcedures([], true)).toEqual({ items: [] });
  });
});
