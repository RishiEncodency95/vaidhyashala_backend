import { beforeEach, describe, expect, it, vi } from "vitest";
import { createContactEnquiry } from "../src/modules/pageContent/pageContent.service";

const storage = vi.hoisted(() => ({ findPage: vi.fn(), createEnquiry: vi.fn() }));

vi.mock("../src/models/CmsPageContent.model", () => ({ CmsPageContent: { findOne: storage.findPage } }));
vi.mock("../src/models/contact/contactEnquiry.model", () => ({ default: { create: storage.createEnquiry } }));

const request = {
  name: "Asha Verma",
  mobile: "9876543210",
  enquiryAbout: "Consultation",
  message: "I would like to make an enquiry.",
  consent: true,
};

beforeEach(() => {
  storage.findPage.mockReset().mockResolvedValue({
    toObject: () => ({
      sections: { enquiryForm: {
        isActive: true,
        items: [{ value: "Consultation", label: "Doctor Consultation" }],
      } },
    }),
  });
  storage.createEnquiry.mockReset().mockResolvedValue({ _id: "enquiry-fixture" });
});

describe("Contact page enquiry", () => {
  it.each([
    ["name", "Asha123"],
    ["mobile", "9876abc"],
    ["mobile", "123456"],
    ["mobile", "1234567890123456"],
    ["email", "asha@example"],
    ["email", "asha..verma@example.com"],
    ["email", `${"a".repeat(190)}@example.com`],
    ["enquiryAbout", "  "],
    ["message", "  \n  "],
    ["message", "A".repeat(3001)],
    ["consent", false],
    ["consent", "true"],
    ["consent", undefined],
  ])("rejects invalid %s before looking up the CMS or saving", async (field, value) => {
    await expect(createContactEnquiry({ ...request, [field]: value })).rejects.toMatchObject({
      statusCode: 400,
      errors: expect.arrayContaining([expect.stringMatching(new RegExp(`^${field}: `))]),
    });
    expect(storage.findPage).not.toHaveBeenCalled();
    expect(storage.createEnquiry).not.toHaveBeenCalled();
  });

  it("rejects an option outside the current CMS list", async () => {
    await expect(createContactEnquiry({ ...request, enquiryAbout: "Unknown" })).rejects.toMatchObject({
      statusCode: 400,
      errors: ["enquiryAbout: Choose one of the listed enquiry options."],
    });
    expect(storage.createEnquiry).not.toHaveBeenCalled();
  });

  it("accepts an omitted or blank optional email", async () => {
    await createContactEnquiry(request);
    await createContactEnquiry({ ...request, email: "   " });
    expect(storage.createEnquiry).toHaveBeenCalledTimes(2);
    expect(storage.createEnquiry.mock.calls.every(([entry]) => entry.email === "")).toBe(true);
  });

  it("saves normalized contact data, the CMS option label, and consent", async () => {
    await createContactEnquiry({
      ...request,
      name: " आशा वर्मा ",
      mobile: "+91 (98765) 43210",
      email: " Asha.Verma+Clinic@Example.com ",
      enquiryAbout: " Consultation ",
      message: " Can I speak to the clinic? \n Thank you. ",
    });
    expect(storage.createEnquiry).toHaveBeenCalledWith(expect.objectContaining({
      name: "आशा वर्मा",
      phone: "+919876543210",
      email: "asha.verma+clinic@example.com",
      subject: "Doctor Consultation",
      service: "Consultation",
      message: "Can I speak to the clinic? \n Thank you.",
      consent: true,
      source: "contact-page",
    }));
  });
});
