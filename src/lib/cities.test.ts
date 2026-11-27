import { describe, expect, it } from "vitest";
import { CITIES, findCities, isKnownCity } from "./cities";

describe("cities", () => {
  it("has the cities PG owners mostly are in", () => {
    for (const c of ["Bengaluru", "Hyderabad", "Pune", "Chennai", "Mysuru", "Mangaluru", "Hubballi", "Vijayawada", "Kochi"]) expect(CITIES.some((x) => x.name === c), c).toBe(true);
  });
  it("finds by typing the start, with other names", () => {
    expect(findCities("ben")[0].name).toBe("Bengaluru");
    expect(findCities("bangalore")[0].name).toBe("Bengaluru");
    expect(findCities("gurgaon")[0].name).toBe("Gurugram");
    expect(findCities("mys")[0].name).toBe("Mysuru");
    expect(findCities("trivandrum")[0].name).toBe("Thiruvananthapuram");
  });
  it("lists a few when nothing is typed, and none for nonsense", () => {
    expect(findCities("").length).toBeGreaterThan(0);
    expect(findCities("zzzzqq")).toEqual([]);
  });
  it("knows what is in the list", () => {
    expect(isKnownCity("Bangalore")).toBe(true);
    expect(isKnownCity("Smalltown")).toBe(false);
  });
});
