import type { Part } from "./types";

// Strings that used to be written straight into the page (placeholders, accessibility labels, alt text,
// enquiry errors, the privacy page and the PDF pitch). Everyday code-mixed style: see docs/LOCALISATION.md.
export const coverage = {
  phPropName: { en: "e.g. Sunrise Men’s PG", kn: "ಉದಾ. ಸನ್‌ರೈಸ್ ಮೆನ್ಸ್ ಪಿಜಿ", te: "ఉదా. సన్‌రైజ్ మెన్స్ పిజి", hi: "जैसे सनराइज़ मेन्स पीजी" },
  phAddress: { en: "Street, area", kn: "ರಸ್ತೆ, ಏರಿಯಾ", te: "వీధి, ఏరియా", hi: "गली, इलाका" },
  phCity: { en: "Bengaluru", kn: "ಬೆಂಗಳೂರು", te: "బెంగళూరు", hi: "बेंगलुरु" },
  phDueDay: { en: "e.g. 5", kn: "ಉದಾ. 5", te: "ఉదా. 5", hi: "जैसे 5" },
  qrAlt: { en: "UPI QR code", kn: "ಯುಪಿಐ ಕ್ಯೂಆರ್ ಕೋಡ್", te: "యూపీఐ క్యూఆర్ కోడ్", hi: "यूपीआई क्यूआर कोड" },
  errLeadName: { en: "Please enter your name.", kn: "ದಯವಿಟ್ಟು ನಿಮ್ಮ ಹೆಸರು ಬರೆಯಿರಿ.", te: "దయచేసి మీ పేరు రాయండి.", hi: "कृपया अपना नाम लिखें।" },
  errLeadPhone: { en: "Please enter a valid phone number.", kn: "ದಯವಿಟ್ಟು ಸರಿಯಾದ ಫೋನ್ ನಂಬರ್ ಬರೆಯಿರಿ.", te: "దయచేసి సరైన ఫోన్ నంబర్ రాయండి.", hi: "कृपया सही फ़ोन नंबर लिखें।" },
} satisfies Part;
