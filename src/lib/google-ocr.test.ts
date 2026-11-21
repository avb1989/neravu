import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { googleOcrEnabled, googleOcrText } from "./google-ocr";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("googleOcrText", () => {
  it("is off without a key and does not call Google", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    expect(googleOcrEnabled()).toBe(false);
    expect(await googleOcrText("abc")).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
  it("sends the picture with the key in a header and returns the text", async () => {
    vi.stubEnv("GOOGLE_VISION_KEY", "k123");
    const f = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ responses: [{ fullTextAnnotation: { text: "₹7,000" } }] }) });
    vi.stubGlobal("fetch", f);
    expect(await googleOcrText("QUJD")).toBe("₹7,000");
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe("https://vision.googleapis.com/v1/images:annotate");
    expect(init.headers["x-goog-api-key"]).toBe("k123");
    expect(JSON.parse(init.body).requests[0].image.content).toBe("QUJD");
  });
  it("returns null, not an error, when Google refuses, errors or is down", async () => {
    vi.stubEnv("GOOGLE_VISION_KEY", "k123");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 429 }));
    expect(await googleOcrText("x")).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ responses: [{ error: { message: "bad" } }] }) }));
    expect(await googleOcrText("x")).toBeNull();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("network")));
    expect(await googleOcrText("x")).toBeNull();
  });
});
