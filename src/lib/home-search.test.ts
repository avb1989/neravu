import { describe, expect, it } from "vitest";
import { distance, matchPeople, owing, score, wantsDues, wordMatch } from "./home-search";

const tile = (title: string, keywords = "", status = "") => ({ title, keywords, status });

describe("home search", () => {
  it("counts typing mistakes, including two letters swapped", () => {
    expect(distance("tenant", "tenant")).toBe(0);
    expect(distance("tenat", "tenant")).toBe(1);
    expect(distance("paymnet", "payment")).toBe(1);
    expect(distance("elecricity", "electricity")).toBe(1);
  });
  it("matches the start of a word best, then inside a word, then a near miss", () => {
    expect(wordMatch("pay", ["payments"])).toBe(3);
    expect(wordMatch("ment", ["payments"])).toBe(2);
    expect(wordMatch("paymnt", ["payments"])).toBe(1);
    expect(wordMatch("xyz", ["payments"])).toBe(0);
    expect(wordMatch("ab", ["payments"])).toBe(0); // too short to guess
  });
  it("scores tiles: a title word beats a keyword, and every typed word must match", () => {
    const pay = tile("Payments", "receipt upi cash");
    expect(score(pay, "pay")).toBeGreaterThan(score(pay, "receipt"));
    expect(score(pay, "paymnt")).toBeGreaterThan(0); // a typo still finds it
    expect(score(pay, "pay banana")).toBe(0);
    expect(score(pay, "")).toBe(0);
  });
  it("finds by everyday words in other scripts and languages", () => {
    const collect = tile("Collect", "baki kiraya ಬಾಕಿ बाकी");
    expect(score(collect, "baki")).toBeGreaterThan(0);
    expect(score(collect, "ಬಾಕಿ")).toBeGreaterThan(0);
    expect(score(collect, "बाकी")).toBeGreaterThan(0);
  });
  const people = [
    { id: "1", name: "Ananya Deshpande", phone: "9822011128", place: "Room A1 · Bed A", due: 4000 },
    { id: "2", name: "Ravi Kumar", phone: "9900112233", place: "Room 101 · Bed B", due: 0 },
    { id: "3", name: "Rahul Verma", phone: "9811122299", place: "Room 101 · Bed A", due: 9000 },
  ];
  it("finds tenants by any name word, room, bed or part of the phone, even misspelt", () => {
    expect(matchPeople(people, "desh").map((p) => p.id)).toEqual(["1"]);
    expect(matchPeople(people, "ananaya").map((p) => p.id)).toEqual(["1"]); // swapped letters
    expect(matchPeople(people, "101").map((p) => p.id).sort()).toEqual(["2", "3"]);
    expect(matchPeople(people, "room 101 bed b").map((p) => p.id)).toEqual(["2"]);
    expect(matchPeople(people, "2233").map((p) => p.id)).toEqual(["2"]);
    expect(matchPeople(people, "tenant ravi").map((p) => p.id)).toEqual(["2"]); // "tenant" is only a helper word
    expect(matchPeople(people, "zzzz")).toEqual([]);
  });
  it("understands 'who owes' in a few languages, and lists the biggest dues first", () => {
    for (const q of ["who owes", "unpaid", "dues", "pending rent", "late", "baki", "ಬಾಕಿ", "बाकी", "owes me"]) expect(wantsDues(q), q).toBe(true);
    for (const q of ["tenant", "expense", "electricity", "ananya"]) expect(wantsDues(q), q).toBe(false);
    expect(owing(people).map((p) => p.id)).toEqual(["3", "1"]);
  });
});
