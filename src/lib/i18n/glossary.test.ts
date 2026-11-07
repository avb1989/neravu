import { describe, expect, it } from "vitest";
import { messages } from "./messages";

// Neravu speaks everyday code-mixed language: the core business nouns stay in English
// ("Tenant ಸೇರಿಸಿ", "Rent बाकी है", "Payment వచ్చింది"). This test fails if a pure-vocabulary
// word slips back in. See docs/LOCALISATION.md for the rules and the glossary.
const PURE: Record<"kn" | "te" | "hi", Record<string, string>> = {
  kn: { ಬಾಡಿಗೆದಾರ: "Tenant", ಬಾಡಿಗೆ: "Rent", ಪಾವತಿ: "Payment / Pay ಮಾಡ", ಕೋಣೆ: "Room", ಠೇವಣಿ: "Deposit", ನಿರ್ವಹಣೆ: "Maintenance", ವರದಿ: "Report", ರಸೀದಿ: "Receipt", ನಗದು: "Cash" },
  te: { అద్దె: "Rent / Tenant", చెల్లింపు: "Payment", గది: "Room", నిర్వహణ: "Maintenance", నివేదిక: "Report", రసీదు: "Receipt", నగదు: "Cash", బకాయి: "pending" },
  hi: { किराय: "Rent / Tenant", भुगतान: "Payment", कमर: "Room", रखरखाव: "Maintenance", रसीद: "Receipt", नकद: "Cash", बकाया: "बाकी" },
};

describe("code-mixed glossary", () => {
  for (const lang of ["kn", "te", "hi"] as const) {
    it(`${lang}: core business words stay English`, () => {
      const bad: string[] = [];
      for (const [key, entry] of Object.entries(messages)) {
        for (const [pure, use] of Object.entries(PURE[lang])) {
          if ((entry as Record<string, string>)[lang].includes(pure)) bad.push(`${key}: "${pure}" -> use ${use}`);
        }
      }
      expect(bad).toEqual([]);
    });
  }
});
