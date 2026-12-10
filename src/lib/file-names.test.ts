import { describe, expect, it } from "vitest";
import { contentDisposition, documentFileName } from "./file-names";

describe("documentFileName", () => {
  it("uses the application number and document name", () => {
    expect(documentFileName("APP-3060", "Passport bio page", "IMG_1234.JPG", "image/jpeg")).toBe("APP-3060 - Passport bio page.jpg");
    expect(documentFileName("APP-3060", "Bank statements (last 6 months)", "scan.pdf", "application/pdf", 2)).toBe("APP-3060 - Bank statements (last 6 months) v2.pdf");
  });
  it("strips characters files can't have and falls back to the type", () => {
    expect(documentFileName("APP-1", "Employment letter / business registration", "blob", "application/pdf")).toBe("APP-1 - Employment letter business registration.pdf");
  });
});

describe("contentDisposition", () => {
  it("only puts ASCII in the header", () => {
    const h = contentDisposition("TVC — Design Audit.pdf");
    expect(/^[\x20-\x7e]*$/.test(h)).toBe(true);
    expect(h).toContain('filename="TVC - Design Audit.pdf"');
    expect(h).toContain("filename*=UTF-8''TVC%20%E2%80%94%20Design%20Audit.pdf");
  });
});
