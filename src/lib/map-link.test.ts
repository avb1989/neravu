import { describe, expect, it } from "vitest";
import { parseMapInput, placeFromCoords } from "./map-link";

describe("map links", () => {
  it("reads coordinates from the common Google Maps links", () => {
    expect(parseMapInput("https://www.google.com/maps/place/Sunrise+PG/@12.9716,77.5946,17z/data=!3m1")).toMatchObject({ lat: 12.9716, lng: 77.5946 });
    expect(parseMapInput("https://www.google.com/maps?q=12.9716,77.5946")).toMatchObject({ lat: 12.9716, lng: 77.5946 });
    expect(parseMapInput("https://www.google.com/maps/place/X/data=!3d12.9716!4d77.5946")).toMatchObject({ lat: 12.9716, lng: 77.5946 });
  });
  it("keeps a short link as it is (no coordinates)", () => {
    expect(parseMapInput("https://maps.app.goo.gl/AbCd123")).toEqual({ url: "https://maps.app.goo.gl/AbCd123", lat: null, lng: null });
  });
  it("accepts two numbers", () => {
    expect(parseMapInput("12.9716, 77.5946")).toEqual({ url: "https://www.google.com/maps?q=12.971600,77.594600", lat: 12.9716, lng: 77.5946 });
    expect(parseMapInput("91.5, 10.1")).toBeNull();
  });
  it("refuses anything that is not a Google Maps link", () => {
    expect(parseMapInput("https://evil.example.com/maps?q=12.9,77.5")).toBeNull();
    expect(parseMapInput("http://www.google.com/maps?q=12.9716,77.5946")).toBeNull();
    expect(parseMapInput("https://www.google.com/search?q=pg+near+me")).toBeNull();
    expect(parseMapInput("javascript:alert(1)")).toBeNull();
    expect(parseMapInput("my pg near the temple")).toBeNull();
    expect(parseMapInput("")).toBeNull();
  });
  it("builds a place from the current-location button", () => {
    expect(placeFromCoords("12.9716", "77.5946")).toMatchObject({ lat: 12.9716, lng: 77.5946 });
    expect(placeFromCoords("", "")).toBeNull();
    expect(placeFromCoords("abc", "77")).toBeNull();
    expect(placeFromCoords("0", "0")).toBeNull();
  });
});
