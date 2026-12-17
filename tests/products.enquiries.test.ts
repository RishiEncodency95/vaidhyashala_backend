import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEnquiry } from "../src/modules/products/products.service";

const storage = vi.hoisted(() => ({ create: vi.fn(), productExists: vi.fn() }));

vi.mock("../src/models/products/Product.model", () => ({ Product: { exists: storage.productExists } }));
vi.mock("../src/models/products/ProductEnquiry.model", () => ({ ProductEnquiry: { create: storage.create } }));

const pageRequest = { name: "Asha Verma", mobile: "9876543210", productName: "Hair Care Oil 100 ml", source: "page-form" };

beforeEach(() => {
  storage.create.mockReset().mockResolvedValue({ _id: "enquiry-fixture", status: "new" });
  storage.productExists.mockReset().mockResolvedValue(true);
});

describe("Product enquiry validation", () => {
  it.each([
    ["name", "Asha123"],
    ["name", "   "],
    ["mobile", "987letters"],
    ["mobile", "123456"],
    ["mobile", "1234567890123456"],
    ["productName", "   "],
    ["productName", "---"],
    ["productName", "A".repeat(161)],
    ["message", "M".repeat(2001)],
  ])("rejects invalid %s before writing anything", async (field, value) => {
    await expect(createEnquiry({ ...pageRequest, [field]: value })).rejects.toMatchObject({
      statusCode: 400,
      errors: expect.arrayContaining([expect.stringMatching(new RegExp(`^${field}: `))]),
    });
    expect(storage.create).not.toHaveBeenCalled();
    expect(storage.productExists).not.toHaveBeenCalled();
  });

  it("normalizes a name and international phone with a free-text product and optional message omitted", async () => {
    await expect(createEnquiry({ ...pageRequest, name: " आशा वर्मा ", mobile: "+91 (98765) 43210", productName: " Hair Care Oil 100 ml " }))
      .resolves.toEqual({ _id: "enquiry-fixture", status: "new" });
    expect(storage.create).toHaveBeenCalledWith(expect.objectContaining({
      name: "आशा वर्मा", mobile: "+919876543210", productName: "Hair Care Oil 100 ml", source: "page-form",
    }));
    expect(storage.create.mock.calls[0][0]).not.toHaveProperty("message");
  });

  it("keeps valid modal enquiries linked to active products", async () => {
    const productId = "a".repeat(24);
    await createEnquiry({ ...pageRequest, productId, source: "product-modal", enquiryType: "Pack options", message: " Is a larger pack available? " });
    expect(storage.productExists).toHaveBeenCalledWith({ _id: productId, isActive: true });
    expect(storage.create).toHaveBeenCalledWith(expect.objectContaining({
      product: productId, source: "product-modal", enquiryType: "Pack options", message: "Is a larger pack available?",
    }));
  });
});
