import type { Part } from "./types";

// Titles and placeholders on the maintenance, WhatsApp-messages and staff screens.
export const maintenance = {
  mtWaTitle: { en: "WhatsApp messages", kn: "WhatsApp ಸಂದೇಶಗಳು", te: "WhatsApp సందేశాలు", hi: "WhatsApp संदेश" },
  mtStaff: { en: "Staff", kn: "Staff", te: "Staff", hi: "Staff" },
  mtWaPhonePh: { en: "WhatsApp mobile number", kn: "WhatsApp ಮೊಬೈಲ್ ನಂಬರ್", te: "WhatsApp మొబైల్ నంబర్", hi: "WhatsApp मोबाइल नंबर" },
  mtProgressTitle: { en: "Send progress update", kn: "Progress update ಕಳುಹಿಸಿ", te: "Progress update పంపండి", hi: "Progress update भेजें" },
  mtProgressPh: { en: "On the way / work started / waiting for parts / completed...", kn: "ದಾರಿಯಲ್ಲಿ ಇದ್ದೇನೆ / ಕೆಲಸ ಶುರು / parts ಗೆ ಕಾಯುತ್ತಿದ್ದೇನೆ / ಮುಗಿಯಿತು...", te: "దారిలో ఉన్నాను / పని మొదలు / parts కోసం ఎదురుచూస్తున్నాను / పూర్తయింది...", hi: "रास्ते में हूँ / काम शुरू / parts का इंतज़ार / पूरा हुआ..." },
  mtRecentTitle: { en: "Your recent updates", kn: "ನಿಮ್ಮ ಇತ್ತೀಚಿನ updates", te: "మీ ఇటీవలి updates", hi: "आपके हाल के updates" },
  mtRequestsTitle: { en: "Maintenance requests", kn: "Maintenance ಮನವಿಗಳು", te: "Maintenance అభ్యర్థనలు", hi: "Maintenance अनुरोध" },
  mtAttachAudio: { en: "Attach audio note", kn: "Audio note ಸೇರಿಸಿ", te: "Audio note జోడించండి", hi: "Audio note जोड़ें" },
  mtVendorPh: { en: "e.g. Ramesh Plumber", kn: "ಉದಾ. ರಮೇಶ್ Plumber", te: "ఉదా. రమేష్ Plumber", hi: "जैसे रमेश Plumber" },
  mtOptional: { en: "Optional", kn: "ಐಚ್ಛಿಕ", te: "ఐచ్ఛికం", hi: "वैकल्पिक" },
  mtProgressPh2: { en: "On the way, work started, waiting for parts...", kn: "ದಾರಿಯಲ್ಲಿ ಇದ್ದೇನೆ, ಕೆಲಸ ಶುರು, parts ಗೆ ಕಾಯುತ್ತಿದ್ದೇನೆ...", te: "దారిలో ఉన్నాను, పని మొదలు, parts కోసం ఎదురుచూస్తున్నాను...", hi: "रास्ते में हूँ, काम शुरू, parts का इंतज़ार..." },
} satisfies Part;
