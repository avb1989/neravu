import { describe, expect, it } from "vitest";
import { audioResponse } from "./audio-response";

const data = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
const get = (range?: string) => audioResponse(new Request("http://x/a", { headers: range ? { range } : {} }), data, "audio/mp4;codecs=mp4a");

describe("audioResponse", () => {
  it("sends the whole file and says ranges are supported", async () => {
    const r = get();
    expect(r.status).toBe(200);
    expect(r.headers.get("accept-ranges")).toBe("bytes");
    expect(r.headers.get("content-type")).toBe("audio/mp4");
    expect((await r.arrayBuffer()).byteLength).toBe(10);
  });
  it("answers a range request with 206 and just those bytes", async () => {
    const r = get("bytes=2-4");
    expect(r.status).toBe(206);
    expect(r.headers.get("content-range")).toBe("bytes 2-4/10");
    expect([...new Uint8Array(await r.arrayBuffer())]).toEqual([2, 3, 4]);
  });
  it("handles Safari's first request for bytes 0-1, an open end and the last bytes", async () => {
    expect(get("bytes=0-1").headers.get("content-range")).toBe("bytes 0-1/10");
    expect(get("bytes=7-").headers.get("content-range")).toBe("bytes 7-9/10");
    expect(get("bytes=-3").headers.get("content-range")).toBe("bytes 7-9/10");
  });
  it("refuses a range past the end", () => {
    expect(get("bytes=50-60").status).toBe(416);
  });
});
