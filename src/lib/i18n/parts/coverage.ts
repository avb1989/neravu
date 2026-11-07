import type { Part } from "./types";

// Strings that used to be written straight into the page (placeholders, accessibility labels, alt text,
// enquiry errors, the privacy page and the PDF pitch). Everyday code-mixed style: see docs/LOCALISATION.md.
export const coverage = {
  phPropName: { en: "e.g. Sunrise Men's PG", kn: "ಉದಾ. Sunrise Men's PG", te: "ఉదా. Sunrise Men's PG", hi: "जैसे Sunrise Men's PG" },
  phAddress: { en: "Street, area", kn: "Street, ಏರಿಯಾ", te: "Street, ఏరియా", hi: "Street, एरिया" },
  phCity: { en: "Bengaluru", kn: "ಬೆಂಗಳೂರು", te: "బెంగళూరు", hi: "बेंगलुरु" },
  phDueDay: { en: "e.g. 5", kn: "ಉದಾ. 5", te: "ఉదా. 5", hi: "जैसे 5" },
  qrAlt: { en: "UPI QR code", kn: "UPI QR code", te: "UPI QR code", hi: "UPI QR code" },
  errLeadName: { en: "Please enter your name.", kn: "ನಿಮ್ಮ ಹೆಸರು ಬರೆಯಿರಿ.", te: "మీ పేరు రాయండి.", hi: "अपना नाम लिखें।" },
  errLeadPhone: { en: "Please enter a valid phone number.", kn: "ಸರಿಯಾದ ಫೋನ್ ನಂಬರ್ ಬರೆಯಿರಿ.", te: "సరైన ఫోన్ నంబర్ రాయండి.", hi: "सही फ़ोन नंबर लिखें।" },
} satisfies Part;
