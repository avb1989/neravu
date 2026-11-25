import type { Part } from "./types";

// Filter buttons on the list screens (expenses, electricity, reminders, tenants, cash book).
export const filters = {
  // Expenses
  exfNoBill: { en: "No bill photo", kn: "ಬಿಲ್ ಫೋಟೋ ಇಲ್ಲ", te: "బిల్ ఫోటో లేదు", hi: "बिल फ़ोटो नहीं" },
  exfStaff: { en: "Added by caretaker", kn: "ಕೇರ್‌ಟೇಕರ್ ಸೇರಿಸಿದ್ದು", te: "కేర్‌టేకర్ చేర్చినవి", hi: "केयरटेकर ने जोड़े" },
  exfCat: { en: "Category: {cat} ✕", kn: "ವರ್ಗ: {cat} ✕", te: "కేటగిరీ: {cat} ✕", hi: "कैटेगरी: {cat} ✕" },
  exfNone: { en: "No expenses match this filter.", kn: "ಈ ಫಿಲ್ಟರ್‌ಗೆ ಯಾವ ಖರ್ಚೂ ಹೊಂದುವುದಿಲ್ಲ.", te: "ఈ ఫిల్టర్‌కు ఖర్చులు ఏవీ సరిపోలలేదు.", hi: "इस फ़िल्टर में कोई खर्च नहीं है।" },
  exfTapCat: { en: "Tap a category to see only those.", kn: "ಒಂದು ವರ್ಗ ಒತ್ತಿದರೆ ಅವು ಮಾತ್ರ ಕಾಣುತ್ತವೆ.", te: "ఒక కేటగిరీని నొక్కితే అవి మాత్రమే కనిపిస్తాయి.", hi: "किसी कैटेगरी को दबाएँ, सिर्फ़ वही दिखेंगे।" },
  // Electricity
  elfMissing: { en: "Bill not entered", kn: "ಬಿಲ್ ಹಾಕಿಲ್ಲ", te: "బిల్ ఎంటర్ చేయలేదు", hi: "बिल नहीं डाला" },
  elfSaved: { en: "Entered, not split", kn: "ಹಾಕಿದೆ, ಹಂಚಿಲ್ಲ", te: "ఎంటర్ చేశాం, పంచలేదు", hi: "डाला, बाँटा नहीं" },
  elfApplied: { en: "Split among tenants", kn: "ಟೆನೆಂಟ್‌ಗಳಿಗೆ ಹಂಚಿದೆ", te: "టెనెంట్‌లకు పంచాం", hi: "टेनेंट में बाँटा" },
  elfNone: { en: "No rooms match this filter.", kn: "ಈ ಫಿಲ್ಟರ್‌ಗೆ ಯಾವ ರೂಮೂ ಹೊಂದುವುದಿಲ್ಲ.", te: "ఈ ఫిల్టర్‌కు రూమ్‌లు ఏవీ సరిపోలలేదు.", hi: "इस फ़िल्टर में कोई रूम नहीं है।" },
  // Reminders
  rmf1: { en: "1 to 7 days", kn: "1 ರಿಂದ 7 ದಿನ", te: "1 నుండి 7 రోజులు", hi: "1 से 7 दिन" },
  rmf2: { en: "8 to 30 days", kn: "8 ರಿಂದ 30 ದಿನ", te: "8 నుండి 30 రోజులు", hi: "8 से 30 दिन" },
  rmf3: { en: "Over 30 days", kn: "30 ದಿನಕ್ಕಿಂತ ಹೆಚ್ಚು", te: "30 రోజులకు పైగా", hi: "30 दिन से ज़्यादा" },
  rmfPaid: { en: "Says paid", kn: "ಪೇಮೆಂಟ್ ಮಾಡಿದ್ದೇನೆ ಅಂದಿದ್ದಾರೆ", te: "పేమెంట్ చేశామన్నారు", hi: "कहते हैं पेमेंट किया" },
  rmfNone: { en: "Nobody is in this group.", kn: "ಈ ಗುಂಪಿನಲ್ಲಿ ಯಾರೂ ಇಲ್ಲ.", te: "ఈ గ్రూప్‌లో ఎవరూ లేరు.", hi: "इस ग्रुप में कोई नहीं है।" },
  // Cash book
  cbfCash: { en: "Cash", kn: "ಕ್ಯಾಶ್", te: "క్యాష్", hi: "कैश" },
  cbfUpi: { en: "UPI", kn: "ಯುಪಿಐ", te: "యూపీఐ", hi: "यूपीआई" },
  cbfBank: { en: "Bank", kn: "ಬ್ಯಾಂಕ್", te: "బ్యాంక్", hi: "बैंक" },
  cbfHeld: { en: "Cash with caretaker", kn: "ಕೇರ್‌ಟೇಕರ್ ಬಳಿ ಕ್ಯಾಶ್", te: "కేర్‌టేకర్ దగ్గర క్యాష్", hi: "केयरटेकर के पास कैश" },
  cbfNone: { en: "Nothing in this group.", kn: "ಈ ಗುಂಪಿನಲ್ಲಿ ಏನೂ ಇಲ್ಲ.", te: "ఈ గ్రూప్‌లో ఏమీ లేదు.", hi: "इस ग्रुप में कुछ नहीं है।" },
} satisfies Part;
