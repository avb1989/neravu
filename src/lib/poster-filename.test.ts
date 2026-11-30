import { describe, expect, it } from "vitest";
import { contentDisposition, posterFileName } from "./poster-filename";

describe("poster file name", () => {
  it("is current tenant qr or new tenant qr, then the PG name, then the owner's name", () => {
    expect(posterFileName("stay", "Elite Gents PG", "Ravi Kumar", "pdf")).toBe("current tenant qr-Elite Gents PG-Ravi Kumar.pdf");
    expect(posterFileName("new", "Elite Gents PG", "Ravi Kumar", "png")).toBe("new tenant qr-Elite Gents PG-Ravi Kumar.png");
  });
  it("drops characters a file name cannot hold, and extra spaces", () => {
    expect(posterFileName("new", "  N1 / Building: Gents*PG  ", "A\\B  \"C\"", "pdf")).toBe("new tenant qr-N1 Building GentsPG-AB C.pdf");
  });
  it("keeps letters of any language", () => {
    expect(posterFileName("new", "ಸನ್‌ರೈಸ್ PG", "लक्ष्मी राव", "pdf")).toBe("new tenant qr-ಸನ್‌ರೈಸ್ PG-लक्ष्मी राव.pdf");
  });
  it("cuts very long names and never leaves a part empty", () => {
    const n = posterFileName("stay", "P".repeat(200), "O".repeat(200), "pdf");
    expect(n).toBe(`current tenant qr-${"P".repeat(60)}-${"O".repeat(60)}.pdf`);
    expect(posterFileName("stay", "///", "   ", "pdf")).toBe("current tenant qr-PG-owner.pdf");
  });
});

describe("content disposition", () => {
  it("carries a plain name and the real name", () => {
    const h = contentDisposition("attachment", "current tenant qr-Elite Gents PG-Ravi Kumar.pdf");
    expect(h).toBe("attachment; filename=\"current tenant qr-Elite Gents PG-Ravi Kumar.pdf\"; filename*=UTF-8''current%20tenant%20qr-Elite%20Gents%20PG-Ravi%20Kumar.pdf");
  });
  it("gives a safe plain name for a name with no plain letters, and keeps the real one", () => {
    const h = contentDisposition("inline", "ಸನ್‌ರೈಸ್-ಲಕ್ಷ್ಮಿ.pdf");
    expect(h).toContain("inline; filename=\"poster.pdf\"");
    expect(h).toContain("filename*=UTF-8''%E0%B2%B8");
  });
  it("never lets a quote or a new line into the header", () => {
    const h = contentDisposition("attachment", 'a"b\r\nc.pdf');
    expect(h).not.toMatch(/[\r\n]/);
    expect(h.split("filename=\"")[1].split("\"")[0]).not.toContain("\"");
  });
});

describe("the enquiry poster", () => {
  it("is named enquiry qr-<PG>-<owner>", () => {
    expect(posterFileName("enquiry", "Elite Gents PG", "Ravi Kumar", "pdf")).toBe("enquiry qr-Elite Gents PG-Ravi Kumar.pdf");
    expect(posterFileName("enquiry", "Elite Gents PG", "Ravi Kumar", "png")).toBe("enquiry qr-Elite Gents PG-Ravi Kumar.png");
  });
});
