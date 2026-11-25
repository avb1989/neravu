import { describe, expect, it } from "vitest";
import { aadhaarValid, normalizeIdNumber, signIdRead, verhoeffCheckDigit, verhoeffValid, verifyIdRead } from "./id-number";

// A number that passes the Aadhaar check: eleven digits and the check digit worked out from them.
const BASE = "23456789012";
const GOOD = BASE + verhoeffCheckDigit(BASE);
const GOOD_SPACED = `${GOOD.slice(0, 4)} ${GOOD.slice(4, 8)} ${GOOD.slice(8)}`;

describe("ID numbers read from photos", () => {
  it("formats Aadhaar, including masked ones, and rejects wrong lengths", () => {
    expect(normalizeIdNumber("Aadhaar", GOOD_SPACED)).toBe(GOOD_SPACED);
    expect(normalizeIdNumber("Aadhaar", GOOD)).toBe(GOOD_SPACED);
    expect(normalizeIdNumber("Aadhaar", "xxxx xxxx 9012")).toBe("XXXX XXXX 9012");
    expect(normalizeIdNumber("Aadhaar", "1234 5678")).toBeNull();
  });
  it("checks an Aadhaar number's check digit, so a misread digit is caught", () => {
    expect(verhoeffValid("2363")).toBe(true); // a classic Verhoeff example
    expect(verhoeffValid("2364")).toBe(false);
    expect(aadhaarValid(GOOD)).toBe(true);
    // one digit read wrongly
    const wrong = GOOD.slice(0, 5) + ((Number(GOOD[5]) + 1) % 10) + GOOD.slice(6);
    expect(aadhaarValid(wrong)).toBe(false);
    expect(normalizeIdNumber("Aadhaar", wrong)).toBeNull();
    // two neighbouring digits swapped
    const swapped = GOOD.slice(0, 3) + GOOD[4] + GOOD[3] + GOOD.slice(5);
    expect(GOOD[3] === GOOD[4] || aadhaarValid(swapped)).toBe(false);
    // an Aadhaar number never starts with 0 or 1
    const one = "1" + GOOD.slice(1);
    expect(aadhaarValid(one)).toBe(false);
    expect(normalizeIdNumber("Aadhaar", "123456789012")).toBeNull();
  });
  it("checks PAN, passport and voter ID shapes", () => {
    expect(normalizeIdNumber("PAN", "abcde1234f")).toBe("ABCDE1234F");
    expect(normalizeIdNumber("PAN", "ABCDE12345")).toBeNull();
    expect(normalizeIdNumber("Passport", "K1234567")).toBe("K1234567");
    expect(normalizeIdNumber("Voter ID", "ABC1234567")).toBe("ABC1234567");
    expect(normalizeIdNumber("Driving licence", "KA01 20190012345")).toBe("KA0120190012345");
    expect(normalizeIdNumber("Driving licence", "")).toBeNull();
  });
  it("signs what was read so it cannot be changed on the way", () => {
    const sig = signIdRead("abc", "Aadhaar", "1234 5678 9012");
    expect(verifyIdRead("abc", "Aadhaar", "1234 5678 9012", sig)).toBe(true);
    expect(verifyIdRead("abc", "Aadhaar", "1111 5678 9012", sig)).toBe(false);
    expect(verifyIdRead("other-photo", "Aadhaar", "1234 5678 9012", sig)).toBe(false);
    expect(verifyIdRead("abc", "Aadhaar", "1234 5678 9012", "nonsense")).toBe(false);
  });
});
