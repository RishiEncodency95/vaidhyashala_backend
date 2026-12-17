import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { consultationRequestSchema } from "../src/modules/pageContent/pageContent.types";
import { createConsultationRequest } from "../src/modules/pageContent/pageContent.service";

const storage = vi.hoisted(() => ({ findPage: vi.fn(), createRequest: vi.fn() }));

vi.mock("../src/models/CmsPageContent.model", () => ({ CmsPageContent: { findOne: storage.findPage } }));
vi.mock("../src/models/home2/AppointmentRequest.model", () => ({ AppointmentRequest: { create: storage.createRequest } }));

const request = { name: "Asha Verma", mobile: "9876543210" };
const parse = (body: unknown) => consultationRequestSchema.safeParse({ body });

beforeEach(() => {
  storage.findPage.mockReset().mockResolvedValue({
    toObject: () => ({
      sections: { requestForm: { isActive: true, items: [{ label: "Ayurvedic Consultation", value: "Consultation" }] } },
    }),
  });
  storage.createRequest.mockReset().mockResolvedValue({ _id: "fixture-id", status: "new" });
});

afterEach(() => vi.useRealTimers());

describe("Panchakarma consultation request", () => {
  it.each(["आशा वर्मा", "Anne-Marie O’Neill", "Dr. Rao"])("accepts the name %s", (name) => {
    expect(parse({ ...request, name }).success).toBe(true);
  });

  it.each(["", "   ", "Asha9", "आशा९", "...", "Asha @ Verma"])("rejects the invalid name %j", (name) => {
    expect(parse({ ...request, name }).success).toBe(false);
  });

  it.each(["", "12A3456789", "123456", "1234567890123456", "+0123456789", "98765+43210"])("rejects the invalid mobile %j", (mobile) => {
    expect(parse({ ...request, mobile }).success).toBe(false);
  });

  it("validates real calendar dates against the clinic's local day and keeps the date optional", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-06T20:00:00Z"));
    for (const preferredDate of ["2027-01-06", "2027-02-29", "2027-04-31"]) {
      expect(parse({ ...request, preferredDate }).success).toBe(false);
    }
    expect(parse({ ...request, preferredDate: "2026-02-30" }).error?.issues.map(({ message }) => message))
      .toEqual(["Enter a valid preferred date."]);
    for (const preferredDate of ["2027-01-07", "2028-02-29", ""]) {
      expect(parse({ ...request, preferredDate }).success).toBe(true);
    }
    expect(parse(request).success).toBe(true);
  });

  it("rejects malformed contact details before reading CMS data or saving a request", async () => {
    await expect(createConsultationRequest({ name: "Asha123", mobile: "phone" })).rejects.toMatchObject({
      statusCode: 400,
      errors: expect.arrayContaining(["name: Use letters and standard name punctuation.", "mobile: Enter a valid mobile number with 7 to 15 digits."]),
    });
    expect(storage.findPage).not.toHaveBeenCalled();
    expect(storage.createRequest).not.toHaveBeenCalled();
  });

  it("rejects a therapy outside the CMS choices and accepts a request with optional fields omitted", async () => {
    await expect(createConsultationRequest({ ...request, therapy: "missing" })).rejects.toMatchObject({ statusCode: 400 });
    expect(storage.createRequest).not.toHaveBeenCalled();
    await createConsultationRequest(request);
    expect(storage.createRequest).toHaveBeenCalledWith(expect.objectContaining({ source: "panchakarma", service: "", preferredDate: undefined }));
  });

  it("uses normalized contact fields and the current CMS therapy label when saving", async () => {
    await createConsultationRequest({ name: " Anne-Marie O’Neill ", mobile: "+91 (98765) 43210", therapy: " Consultation " });
    expect(storage.createRequest).toHaveBeenCalledWith(expect.objectContaining({
      name: "Anne-Marie O’Neill",
      phone: "+919876543210",
      service: "Consultation",
      serviceLabel: "Ayurvedic Consultation",
    }));
  });
});
